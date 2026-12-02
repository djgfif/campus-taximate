import React from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { HomeRequest, RequestForm } from './RequestFlow.jsx'
import { searchPlaces } from './MapPicker.jsx'
import { api } from './api.js'

vi.mock('./MapView.jsx', () => ({ default: () => <div>지도</div> }))
vi.mock('./MapPicker.jsx', () => ({ default: () => <div>위치 고르기</div>, searchPlaces: vi.fn().mockResolvedValue([]) }))
const hubs = [{ id: 1, name: '정문', lat: 37.8, lon: 127.1 }]
const nearby = [1, 2, 3].map((id) => ({ id, name: '승차 지점 ' + id, walkSeconds: id * 60, walkEstimated: true }))
const props = { now: '2026-11-11T00:00:00Z', config: { demo: true, sampleDropoffs: [{ name: '역전', lat: 37.9, lon: 127.2 }] }, run: vi.fn().mockResolvedValue(), onClose: vi.fn() }

beforeEach(() => {
  window.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  searchPlaces.mockResolvedValue([])
  vi.spyOn(api, 'hubs').mockResolvedValue(hubs)
  vi.spyOn(api, 'school').mockResolvedValue({ name: '학교', lat: 37.8, lon: 127.1 })
  vi.spyOn(api, 'nearbyPoints').mockResolvedValue(nearby)
  vi.spyOn(api, 'previewRequest').mockResolvedValue({ soloFare: 16800, soloMinutes: 30, resultBy: '2026-11-11T00:05:00Z' })
  vi.spyOn(api, 'createRequest').mockResolvedValue({ id: 1 })
  vi.spyOn(api, 'board').mockResolvedValue({ parties: [], waiting: [] })
  props.run.mockClear(); props.onClose.mockClear()
})
afterEach(() => { cleanup(); vi.restoreAllMocks() })
async function chooseOrigin() {
  const input = await screen.findByRole('textbox', { name: /^출발지/ })
  fireEvent.change(input, { target: { value: '정문' } })
  fireEvent.click(await screen.findByRole('button', { name: '정문' }))
}
/** 가장 가까운 지점은 미리 골라져 있다. 이미 골라진 상자는 다시 누르지 않는다. */
const check = (box) => { if (!box.checked) fireEvent.click(box) }
async function chooseDestination() {
  fireEvent.change(screen.getByRole('textbox', { name: /^도착지/ }), { target: { value: '역전' } })
  fireEvent.click(await screen.findByRole('button', { name: '역전' }))
}

describe('장소 입력', () => {
  it('하교 요청은 출발지를 학교로 채워 둔다', async () => {
    render(<HomeRequest {...props} />)
    await waitFor(() => expect(screen.getByRole('textbox', { name: /^출발지/ }).value).toBe('학교'))
    expect(screen.getByRole('textbox', { name: /^도착지/ }).value).toBe('')
  })

  it('검색 결과가 없거나 검색을 쓸 수 없으면 이유를 알려 준다', async () => {
    render(<RequestForm {...props} />)
    const input = await screen.findByRole('textbox', { name: /^출발지/ })
    searchPlaces.mockResolvedValueOnce([])
    fireEvent.change(input, { target: { value: '없는곳' } })
    expect(await screen.findByText('검색 결과가 없어요. 다른 이름으로 찾거나 지도에서 골라 주세요.')).toBeTruthy()
    searchPlaces.mockRejectedValueOnce(new Error('장소 검색에 실패했어요.'))
    fireEvent.change(input, { target: { value: '대진대' } })
    expect(await screen.findByText('지금은 장소 검색을 쓸 수 없어요. 지도에서 골라 주세요.')).toBeTruthy()
  })
})

describe('새 탑승 요청', () => {
  it('근처 지점이 0곳이면 안내하고 요청할 수 없다', async () => {
    api.nearbyPoints.mockResolvedValue([])
    render(<RequestForm {...props} />)
    await chooseOrigin(); await chooseDestination()
    await screen.findByText('근처에 승차 지점이 없어요')
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
    expect(screen.getByRole('button', { name: '일행 찾기' }).disabled).toBe(true)
    expect(api.previewRequest).not.toHaveBeenCalled()
    expect(api.createRequest).not.toHaveBeenCalled()
  })

  it('장소를 선택하면 확인 표시가 뜨고, 다시 입력하면 선택이 해제된다', async () => {
    render(<RequestForm {...props} />)
    await chooseOrigin(); await chooseDestination()
    expect(screen.getAllByLabelText('위치 선택됨')).toHaveLength(2)
    fireEvent.change(screen.getByRole('textbox', { name: /^도착지/ }), { target: { value: '다른 곳' } })
    expect(screen.getAllByLabelText('위치 선택됨')).toHaveLength(1)
  })

  it('요청 전에 같이 탈 때의 상한(최소 절약 규칙)을 보여 준다', async () => {
    render(<RequestForm {...props} />)
    await chooseOrigin(); await chooseDestination()
    // 16,800원 × 0.9 = 15,120원 → 반올림 여유를 두고 100원 단위로 올림
    expect(await screen.findByText('15,200원 이하')).toBeTruthy()
    expect(screen.getByText(/10% 이상 싸고 15분 넘게 늦어지지 않을 때만/)).toBeTruthy()
  })

  it('출발 가능 범위를 30분보다 좁히면 넓히라고 알려 준다', async () => {
    render(<RequestForm {...props} />)
    await chooseOrigin(); await chooseDestination()
    // 이 시각(출발까지 25분)에는 여유 안내가 이미 있다. 범위까지 좁으면 두 안내를 한 문장으로 묶는다.
    expect(screen.queryByText(/출발 가능 범위 \d+분/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: '직접' }))
    fireEvent.change(screen.getByLabelText('출발 가능 범위 직접 고르기'), { target: { value: '20' } })
    expect(screen.getByText('출발까지 25분, 출발 가능 범위 20분이라 같이 탈 학생을 찾기 어려워요. 40분 넘게 여유를 두고 범위를 30분 넘게 잡으면 일행이 생기기 쉬워요.')).toBeTruthy()
    expect(document.querySelectorAll('.lead-note')).toHaveLength(1)
    fireEvent.click(screen.getByRole('button', { name: '30분' }))
    expect(screen.queryByText(/출발 가능 범위 \d+분/)).toBeNull()
    expect(screen.getByText(/출발까지 25분이라 같이 탈 사람을 찾을 시간이 짧아요/)).toBeTruthy()
  })

  it('출발지를 고르면 가장 가까운 승차 지점 하나가 미리 골라진다', async () => {
    render(<RequestForm {...props} />)
    await chooseOrigin(); await chooseDestination()
    const choices = await screen.findAllByRole('checkbox')
    expect(choices.map((c) => c.checked)).toEqual([true, false, false])
  })

  it('3곳을 선택하면 추정 걷기 시간과 미리보기를 보이고 출발지와 함께 보낸다', async () => {
    render(<RequestForm {...props} />)
    await chooseOrigin(); await chooseDestination()
    const choices = await screen.findAllByRole('checkbox')
    expect(choices).toHaveLength(3)
    for (const choice of choices) check(choice)
    expect(screen.getByText('걸어서 약 3분, 추정')).toBeTruthy()
    await screen.findByText('15,200원 이하')
    expect(api.nearbyPoints).toHaveBeenCalledWith({ lat: 37.8, lon: 127.1 })
    fireEvent.click(screen.getByRole('button', { name: '일행 찾기' }))
    await waitFor(() => expect(api.createRequest).toHaveBeenCalledOnce())
    const body = api.createRequest.mock.calls[0][0]
    expect(body).toMatchObject({ direction: 'FROM_HUB', mode: 'RESERVATION', timeBasis: 'DEPART', origin: { lat: 37.8, lon: 127.1, name: '정문' }, pointIds: [1, 2, 3], pointName: '역전' })
    expect(new Date(body.windowEnd) - new Date(body.windowStart)).toBe(60 * 60000)
    expect(new Date(body.windowStart) - new Date(props.now)).toBeGreaterThanOrEqual(25 * 60000)
    expect(props.onClose).toHaveBeenCalledOnce()
  })

  it('즉시는 5분 모집을 안내하고 시간 입력 없이 출발 기준으로 보낸다', async () => {
    render(<RequestForm {...props} />)
    fireEvent.click(screen.getByRole('button', { name: '즉시', exact: true }))
    expect(screen.getByText(/5분 동안 같이 탈 사람을 찾아요/)).toBeTruthy()
    expect(screen.queryByLabelText('출발 가능 시작')).toBeNull()
    expect(screen.queryByRole('group',{name:'시간 기준'})).toBeNull()
    await chooseOrigin(); await chooseDestination()
    check((await screen.findAllByRole('checkbox'))[0])
    await waitFor(() => expect(api.previewRequest).toHaveBeenCalledWith(expect.objectContaining({ mode: 'INSTANT',timeBasis:'DEPART' })))
    const body=api.previewRequest.mock.calls.at(-1)[0]
    expect(body).not.toHaveProperty('windowStart');expect(body).not.toHaveProperty('windowEnd');expect(body).not.toHaveProperty('arriveBy')
  })

  it('도착 기준은 허용 10분을 기본으로 하고 출발 범위를 보내지 않는다', async () => {
    render(<RequestForm {...props} schoolDestination />)
    await chooseOrigin()
    check((await screen.findAllByRole('checkbox'))[0])
    expect(within(screen.getByRole('group', { name: '일찍 도착 허용' })).getByRole('button', { name: '10분' }).getAttribute('aria-pressed')).toBe('true')
    await waitFor(() => expect(api.previewRequest).toHaveBeenCalledWith(expect.objectContaining({ direction: 'FROM_HUB', timeBasis: 'ARRIVE', earlyArrivalMinutes: 10, pointName: '학교' })))
    const body = api.previewRequest.mock.calls.at(-1)[0]
    expect(body.arriveBy).toBeTruthy()
    expect(body).not.toHaveProperty('windowStart')
    expect(body).not.toHaveProperty('windowEnd')
  })

  it('출발지 좌표를 지우면 기존 승차 지점과 미리보기로 제출하지 못한다', async () => {
    render(<RequestForm {...props} />)
    await chooseOrigin(); await chooseDestination()
    check((await screen.findAllByRole('checkbox'))[0])
    await screen.findByText('15,200원 이하')
    fireEvent.change(screen.getByLabelText('출발지', { selector: 'input' }), { target: { value: '다른 출발지' } })
    expect(screen.queryByText('15,200원 이하')).toBeNull()
    expect(screen.getByRole('button', { name: '일행 찾기' }).disabled).toBe(true)
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('즉시로 바꾸면 5분 초과 지점은 선택할 수 없고 제출 목록에서도 빠진다',async()=>{
    api.nearbyPoints.mockResolvedValue([{id:1,name:'가까운 지점',walkSeconds:300,walkEstimated:true},{id:2,name:'먼 지점',walkSeconds:360,walkEstimated:true}])
    render(<RequestForm {...props} />)
    await chooseOrigin();await chooseDestination()
    const choices=await screen.findAllByRole('checkbox')
    check(choices[0]);check(choices[1])
    fireEvent.click(screen.getByRole('button',{name:'즉시',exact:true}))
    expect(choices[0].disabled).toBe(false);expect(choices[1].disabled).toBe(true);expect(choices[1].checked).toBe(false)
    await waitFor(()=>expect(api.previewRequest).toHaveBeenLastCalledWith(expect.objectContaining({mode:'INSTANT',pointIds:[1]})))
    expect(screen.getByText('즉시 선택 불가')).toBeTruthy()
  })
  it('도착 기준을 고른 뒤 즉시로 바꿔도 도착 기준을 보내지 않는다',async()=>{
    render(<RequestForm {...props} schoolDestination />)
    await chooseOrigin();check((await screen.findAllByRole('checkbox'))[0])
    fireEvent.click(screen.getByRole('button',{name:'즉시',exact:true}))
    expect(screen.queryByLabelText('늦어도 도착 시각')).toBeNull()
    await waitFor(()=>expect(api.previewRequest).toHaveBeenLastCalledWith(expect.objectContaining({mode:'INSTANT',timeBasis:'DEPART'})))
    expect(api.previewRequest.mock.calls.at(-1)[0]).not.toHaveProperty('arriveBy')
  })
})

describe('미리 올리기 안내 (모의실험 C9)', () => {
  it('출발이 40분 안이면 미리 올리라고 알리고, 1시간 뒤로 바꾸면 안내가 사라진다', async () => {
    render(<HomeRequest {...props} />)
    expect(await screen.findByText(/출발까지 25분이라 같이 탈 사람을 찾을 시간이 짧아요/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '1시간 뒤' }))
    expect(screen.queryByText(/찾을 시간이 짧아요/)).toBeNull()
  })

  it('즉시 요청에는 미리 올리기 안내를 띄우지 않는다', async () => {
    render(<HomeRequest {...props} />)
    await screen.findByText(/찾을 시간이 짧아요/)
    fireEvent.click(screen.getByRole('button', { name: '즉시', exact: true }))
    expect(screen.queryByText(/찾을 시간이 짧아요/)).toBeNull()
  })

  it('같은 방향으로 기다리는 사람이 있는 시간대에 인원을 보인다(반대 방향은 세지 않는다)', async () => {
    api.board.mockResolvedValue({ parties: [], waiting: [
      { direction: 'FROM_HUB', anchorName: '정문', hour: '2026-11-11T00:00:00Z', count: 2 },
      { direction: 'TO_SCHOOL', anchorName: '정문', hour: '2026-11-11T00:00:00Z', count: 5 },
    ] })
    render(<HomeRequest {...props} />)
    expect(await screen.findByText('9시대에 하교하는 학생 2명이 기다리고 있어요.')).toBeTruthy()
    expect(screen.getByRole('option', { name: '9시 · 2명 대기' })).toBeTruthy()
  })
})
