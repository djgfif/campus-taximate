import type { AppState, Party, PartyStatus } from '@/api/types'

/**
 * 서버 상태(일행 16종 + 요청 상태)를 사용자 단계로 투영한다.
 * 표시 전용이며, 실제 허용 행동은 서버 권한 플래그(canSettle, canCall 등)를 따른다.
 * v4는 후불 정산 v3만 지원한다(선결제 PREPAYING 단계 없음).
 */

/** 앱 전체 단계 (docs/03-design/frontend-redesign.md 9.3) */
export type Phase = 'IDLE' | 'MATCHING' | 'BOARDING' | 'RIDING' | 'SETTLING' | 'DONE' | 'CANCELED'

/** 일행 화면 스테퍼의 세부 단계 */
export const TRIP_STEPS = [
  { id: 'CONFIRMED', label: '일행 확정' },
  { id: 'PREPARATION', label: '승차 준비' },
  { id: 'BOARDING', label: '탑승 인증' },
  { id: 'RIDE', label: '운행' },
  { id: 'SETTLEMENT', label: '정산·결제' },
  { id: 'DONE', label: '이용 완료' },
] as const

export type TripStep = (typeof TRIP_STEPS)[number]['id'] | 'CANCELED'

const CANCELED: PartyStatus[] = ['DISSOLVED', 'NOT_OPERATED', 'CANCELED']
const DONE: PartyStatus[] = ['SETTLED', 'COMPLETED']
const SETTLING: PartyStatus[] = ['AWAITING_FARE', 'OBJECTION_WINDOW', 'REVIEW_PENDING', 'SETTLING', 'UNSETTLED', 'FARE_MISSING']

export function stepOfParty(party: Party | null | undefined): TripStep {
  if (!party) return 'CONFIRMED'
  const status = party.status
  if (status && CANCELED.includes(status)) return 'CANCELED'
  if (status && DONE.includes(status)) return 'DONE'
  if (status && SETTLING.includes(status)) return 'SETTLEMENT'
  if (status === 'RIDE_UNCONFIRMED' || party.startedAt) return 'RIDE'
  if (party.calledAt || party.boardedAt) return 'BOARDING'
  if (status === 'READY' || status === 'PAYER_PENDING') return 'PREPARATION'
  return 'CONFIRMED'
}

export function phaseOfParty(party: Party | null | undefined): Exclude<Phase, 'IDLE' | 'MATCHING'> {
  switch (stepOfParty(party)) {
    case 'CANCELED': return 'CANCELED'
    case 'DONE': return 'DONE'
    case 'SETTLEMENT': return 'SETTLING'
    case 'RIDE': return 'RIDING'
    default: return 'BOARDING'
  }
}

const isLive = (party: Party) => !['DONE', 'CANCELED'].includes(phaseOfParty(party))

/** 지금 진행 중인 일행. 라이브 바와 홈 분기에 쓴다. */
export function activePartyOf(state: AppState | null | undefined): Party | null {
  return state?.parties.find(isLive) ?? null
}

export function phaseOfState(state: AppState | null | undefined): Phase {
  const party = activePartyOf(state)
  if (party) return phaseOfParty(party)
  const status = state?.latestRequest?.status
  if (status === 'WAITING' || status === 'JOINING') return 'MATCHING'
  return 'IDLE'
}

export type NextActionKind =
  | 'SUCCESSION' | 'WAIT_SUCCESSION'
  | 'CONFIRM_AND_PAY' | 'VIEW_SETTLEMENT' | 'SUBMIT_FARE'
  | 'CONFIRM_RIDE' | 'CALL_TAXI' | 'MEET'

export interface NextAction {
  kind: NextActionKind
  label: string
  deadlineAt: string | null
}

/** 이 일행에서 내가 지금 해야 할 일 하나. 없으면 null. */
export function nextActionOf(party: Party | null | undefined, myId: number | null | undefined): NextAction | null {
  if (!party) return null
  if (party.status === 'PAYER_PENDING') {
    const deadlineAt = party.successionDeadlineAt ?? null
    return party.successorId === myId
      ? { kind: 'SUCCESSION', label: '결제를 이어받을지 알려 주세요', deadlineAt }
      : { kind: 'WAIT_SUCCESSION', label: '새 결제자를 정하고 있어요', deadlineAt }
  }
  const settlement = party.settlement
  if (settlement) {
    const deadlineAt = settlement.autoFinalizeAt || settlement.objectionDeadlineAt || null
    if (!party.payer && !settlement.myConfirmed && settlement.payable) {
      return { kind: 'CONFIRM_AND_PAY', label: '금액을 확인하고 결제해 주세요', deadlineAt }
    }
    if (party.payer && !party.canSettle) {
      return { kind: 'VIEW_SETTLEMENT', label: '일행의 결제 현황을 확인하세요', deadlineAt }
    }
  }
  if (party.canSettle) {
    return { kind: 'SUBMIT_FARE', label: '실제 택시요금을 입력해 주세요', deadlineAt: null }
  }
  if (party.canConfirmRide || party.status === 'RIDE_UNCONFIRMED') {
    return { kind: 'CONFIRM_RIDE', label: '택시를 탔는지 알려 주세요', deadlineAt: null }
  }
  if (party.status === 'READY') {
    if (party.payer && party.canCall) {
      return { kind: 'CALL_TAXI', label: '모두 모였으면 택시를 부르세요', deadlineAt: null }
    }
    return { kind: 'MEET', label: '승차 지점으로 모여 주세요', deadlineAt: party.departureAt ?? null }
  }
  if (settlement) {
    return { kind: 'VIEW_SETTLEMENT', label: '정산 내역을 확인하세요', deadlineAt: settlement.objectionDeadlineAt ?? null }
  }
  return null
}

const STATUS_LABEL: Partial<Record<PartyStatus, string>> = {
  CONFIRMED: '일행 확정',
  READY: '승차 준비',
  PAYER_PENDING: '결제자 다시 정하는 중',
  RIDE_UNCONFIRMED: '탑승 확인 중',
  AWAITING_FARE: '요금 입력 기다리는 중',
  OBJECTION_WINDOW: '요금 확인 기간',
  REVIEW_PENDING: '관리자 검토 중',
  FARE_MISSING: '요금 미입력',
  SETTLING: '정산 중',
  UNSETTLED: '미정산',
  SETTLED: '정산 완료',
  COMPLETED: '이용 완료',
  DISSOLVED: '일행 해산',
  NOT_OPERATED: '운행 안 함',
  CANCELED: '취소됨',
}

export const statusLabel = (status: PartyStatus | undefined) => (status && STATUS_LABEL[status]) || '진행 중'
