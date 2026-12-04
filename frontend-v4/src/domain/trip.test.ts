import { describe, expect, it } from 'vitest'
import type { AppState, Party } from '@/api/types'
import { activePartyOf, nextActionOf, phaseOfParty, phaseOfState, stepOfParty } from './trip'

const party = (fields: Partial<Party>): Party => ({ id: 1, paymentFlowVersion: 3, ...fields }) as Party
const state = (fields: Partial<AppState>): AppState => ({
  now: '2026-11-30T00:00:00Z', latestRequest: null, restricted: false, restriction: null,
  transferRestricted: false, settledParty: null, parties: [], ...fields,
})

describe('trip 도메인', () => {
  it('서버 상태를 일행 세부 단계로 투영한다', () => {
    expect(stepOfParty(party({ status: 'CONFIRMED' }))).toBe('CONFIRMED')
    expect(stepOfParty(party({ status: 'READY' }))).toBe('PREPARATION')
    expect(stepOfParty(party({ status: 'PAYER_PENDING' }))).toBe('PREPARATION')
    expect(stepOfParty(party({ status: 'READY', calledAt: '2026-11-25T10:00:00Z' }))).toBe('BOARDING')
    expect(stepOfParty(party({ status: 'READY', startedAt: '2026-11-25T10:05:00Z' }))).toBe('RIDE')
    expect(stepOfParty(party({ status: 'RIDE_UNCONFIRMED' }))).toBe('RIDE')
    for (const status of ['AWAITING_FARE', 'OBJECTION_WINDOW', 'REVIEW_PENDING', 'FARE_MISSING'] as const) {
      expect(stepOfParty(party({ status }))).toBe('SETTLEMENT')
    }
    expect(stepOfParty(party({ status: 'SETTLED' }))).toBe('DONE')
    expect(stepOfParty(party({ status: 'COMPLETED' }))).toBe('DONE')
    expect(stepOfParty(party({ status: 'DISSOLVED' }))).toBe('CANCELED')
  })

  it('세부 단계를 앱 단계 6개로 묶는다', () => {
    expect(phaseOfParty(party({ status: 'READY' }))).toBe('BOARDING')
    expect(phaseOfParty(party({ status: 'RIDE_UNCONFIRMED' }))).toBe('RIDING')
    expect(phaseOfParty(party({ status: 'OBJECTION_WINDOW' }))).toBe('SETTLING')
    expect(phaseOfParty(party({ status: 'SETTLED' }))).toBe('DONE')
  })

  it('진행 중 일행이 없으면 요청 상태로 앱 단계를 정한다', () => {
    expect(phaseOfState(state({}))).toBe('IDLE')
    expect(phaseOfState(state({ latestRequest: { status: 'WAITING' } }))).toBe('MATCHING')
    expect(phaseOfState(state({ latestRequest: { status: 'JOINING' } }))).toBe('MATCHING')
    const live = party({ id: 7, status: 'READY' })
    const s = state({ latestRequest: { status: 'MATCHED' }, parties: [party({ id: 6, status: 'SETTLED' }), live] })
    expect(activePartyOf(s)).toBe(live)
    expect(phaseOfState(s)).toBe('BOARDING')
  })

  it('결제자는 요금 입력, 모두 모이면 호출을 안내한다', () => {
    expect(nextActionOf(party({ status: 'AWAITING_FARE', payer: true, canSettle: true }), 1)?.kind).toBe('SUBMIT_FARE')
    expect(nextActionOf(party({ status: 'READY', payer: true, canCall: true }), 1)?.kind).toBe('CALL_TAXI')
    expect(nextActionOf(party({ status: 'READY', payer: false, departureAt: '2026-11-30T10:00:00Z' }), 1))
      .toEqual({ kind: 'MEET', label: '승차 지점으로 모여 주세요', deadlineAt: '2026-11-30T10:00:00Z' })
    expect(nextActionOf(party({ status: 'RIDE_UNCONFIRMED' }), 1)?.kind).toBe('CONFIRM_RIDE')
  })

  it('동승자에게는 확인하고 결제를, 결제자에게는 결제 현황 확인을 안내한다', () => {
    const settlement = { myConfirmed: false, payable: true, autoFinalizeAt: '2026-11-25T16:00:00Z', objectionDeadlineAt: '2026-11-25T15:00:00Z' }
    const rider = party({ id: 3, status: 'OBJECTION_WINDOW', payer: false, settlement })
    expect(nextActionOf(rider, 1)).toEqual({ kind: 'CONFIRM_AND_PAY', label: '금액을 확인하고 결제해 주세요', deadlineAt: '2026-11-25T16:00:00Z' })
    expect(nextActionOf({ ...rider, settlement: { ...settlement, autoFinalizeAt: null } }, 1)?.deadlineAt).toBe('2026-11-25T15:00:00Z')
    expect(nextActionOf({ ...rider, settlement: { ...settlement, myConfirmed: true } }, 1)?.kind).toBe('VIEW_SETTLEMENT')
    expect(nextActionOf({ ...rider, settlement: { ...settlement, payable: false } }, 1)?.kind).toBe('VIEW_SETTLEMENT')
    expect(nextActionOf({ ...rider, payer: true }, 1)?.kind).toBe('VIEW_SETTLEMENT')
  })

  it('결제자 승계는 이어받을 사람에게만 응답을 묻는다', () => {
    const pending = party({ status: 'PAYER_PENDING', successorId: 5, successionDeadlineAt: '2026-11-30T10:03:00Z' })
    expect(nextActionOf(pending, 5)?.kind).toBe('SUCCESSION')
    expect(nextActionOf(pending, 9)?.kind).toBe('WAIT_SUCCESSION')
  })
})
