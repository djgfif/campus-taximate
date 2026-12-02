import { expect, test } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

// 1x1 PNG. 서버가 파일 앞부분으로 형식을 확인한다.
const PNG = Buffer.from('89504e470d0a1a0a0000000d4948445200000001000000010806000000'
  + '1f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4c50000000049454e44ae426082', 'hex')

const ACCOUNTS = { pc: ['demo-f3', 'demo-f4'], phone: ['demo-m3', 'demo-m4'] }

async function login(page, id, { activeParty = false } = {}) {
  await page.goto('/')
  await page.getByLabel('학교 메일').fill(`${id}@daejin.ac.kr`)
  await page.getByLabel('비밀번호').fill('demo1234')
  await page.getByRole('button', { name: '로그인', exact: true }).click()
  // 홈은 늘 홈이다. 진행 중 일행은 홈 맨 위 '내 일행' 줄을 눌러 들어간다.
  if (activeParty) {
    await page.getByRole('list', { name: '내 일행' }).getByRole('button').first().click({ timeout: 15000 })
    await expect(page.getByRole('button', { name: /일행 메시지 열기/ })).toBeVisible({ timeout: 15000 })
  }
  else await expect(homeDirections(page)).toBeVisible({ timeout: 15000 })
}

/** 결제자의 기사님 화면. */
async function openDriver(page) {
  await page.getByRole('button', { name: '기사님께 보여 줄 화면', exact: true }).click()
}

/** 홈의 등교·하교 전환. 홈이 떠 있는지 이것으로 확인한다. */
const homeDirections = (page) => page.getByRole('tablist', { name: '방향' })

/** 홈에서 하교를 고르고 목적지 입력으로 들어간다. */
async function startHomeRequest(page) {
  await homeDirections(page).getByRole('tab', { name: '하교', exact: true }).click()
  await page.getByRole('button', { name: /어디로 가세요\?/ }).click()
}

const DEMO_ACTIONS = {
  '일행 만들기': ['/api/demo/match', { role: 'PAYER' }],
  '다른 일행이 움직이기': ['/api/demo/act', undefined],
  '5분 뒤': ['/api/demo/advance', { minutes: 5 }],
  '하루 뒤': ['/api/demo/advance', { minutes: 1440 }],
}

async function reloadAndWaitState(page) {
  const stateLoaded = page.waitForResponse(
    (r) => new URL(r.url()).pathname === '/api/state' && r.request().method() === 'GET' && r.ok(),
    { timeout: 15000 },
  )
  await page.reload({ waitUntil: 'domcontentloaded' })
  await stateLoaded
  if (/\/parties\/\d+/.test(page.url())) {
    await expect(page.locator('.trip-status-pill').or(page.getByLabel('실제 요금'))).toBeVisible({ timeout: 15000 })
  }
}

async function demo(page, action) {
  const spec = DEMO_ACTIONS[action]
  expect(spec, `알 수 없는 시연 동작: ${action}`).toBeTruthy()
  const [url, data] = spec
  const response = await page.request.post(url, { ...(data ? { data } : {}), timeout: 60000 })
  expect(response.status(), `${action} 응답`).toBeLessThan(400)
  if (action === '일행 만들기') {
    await expect(page).toHaveURL(/\/parties\/\d+/, { timeout: 15000 })
    await expect(page.locator('.trip-status-pill')).toBeVisible({ timeout: 15000 })
  } else {
    await reloadAndWaitState(page)
  }
}

async function currentParty(page) {
  const response = await page.request.get('/api/state')
  expect(response.ok(), '현재 일행 상태 조회').toBeTruthy()
  const state = await response.json()
  expect(state.parties).toHaveLength(1)
  return state.parties[0]
}

async function advanceUntil(page, predicate, label) {
  for (let i = 0; i < 30; i++) {
    if (await predicate(await currentParty(page))) break
    const response = await page.request.post('/api/demo/advance', { data: { minutes: 5 }, timeout: 60000 })
    expect(response.status(), label).toBeLessThan(400)
  }
  await reloadAndWaitState(page)
}

async function boardingState(page, partyId) {
  const response = await page.request.get(`/api/parties/${partyId}/boarding-code`)
  expect(response.ok(), '본인 탑승 인증 상태 조회').toBeTruthy()
  return response.json()
}

async function callTaxiWhenReady(page) {
  // 호출 버튼은 부를 수 있을 때만 나타난다. 그 전에는 카드에 언제 부를 수 있는지가 쓰여 있다.
  await advanceUntil(page, (p) => Boolean(p.canCall), '택시 호출 가능 시각까지 이동')
  const button = page.getByRole('button', { name: '택시 불렀어요', exact: true })
  await expect(button).toBeVisible({ timeout: 15000 })
  await expect(button).toBeEnabled()
  const callResponse = page.waitForResponse(
    (r) => /\/api\/parties\/\d+\/call$/.test(new URL(r.url()).pathname) && r.request().method() === 'POST',
    { timeout: 15000 },
  )
  await button.click()
  expect((await callResponse).status(), '택시 호출 응답').toBeLessThan(400)
  await expect(page.getByRole('dialog', { name: '기사님께 보여 줄 화면' })).toBeVisible({ timeout: 15000 })
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog', { name: '기사님께 보여 줄 화면' })).toBeHidden()
}

async function evidence(page, project, name, info) {
  const directory = new URL('../../output/playwright/', import.meta.url)
  await mkdir(directory, { recursive: true })
  const path = fileURLToPath(new URL(`${project}-${name}.png`, directory))
  await page.screenshot({ path, fullPage: true })
  await info.attach(name, { path, contentType: 'image/png' })
}

test('승차 지점 요청부터 이의 기간과 정산 완료까지 화면으로 끝낸다', async ({ page }, info) => {
  await login(page, ACCOUNTS[info.project.name][0])
  await startHomeRequest(page)
  await expect(page).toHaveURL(/\/request\/home$/)
  await page.getByRole('textbox', { name: /^도착지/ }).fill('역전 버스 정류장')
  await page.locator('.places button').first().click()
  await page.getByRole('checkbox').first().check()
  // 미리보기가 오면 같이 탈 때의 상한(최소 절약 규칙)이 보인다
  await expect(page.getByText(/^[\d,]+원 이하$/)).toBeVisible()
  await page.locator('.foot').getByRole('button', { name: '일행 찾기' }).click()
  await expect(page.getByRole('heading', { name: '같이 탈 학생을 찾고 있어요' })).toBeVisible()

  await demo(page, '일행 만들기')
  await expect(page.locator('.trip-role-pill')).toContainText('내가 결제자')
  await expect(page.locator('.trip-status-pill')).toContainText('모이는 중')
  await expect(page.getByText('무료 취소 마감', { exact: true })).toBeVisible()
  // v3는 선결제 없이 즉시 출발 준비(READY)가 열리며, 다른 일행 도착은 실제 회원과 같은 API로 처리한다.
  await demo(page, '다른 일행이 움직이기')
  await openDriver(page)
  await expect(page.getByRole('dialog', { name: '기사님께 보여 줄 화면' })).toBeVisible()
  await page.keyboard.press('Escape')
  await page.getByRole('button', { name: '도착했어요', exact: true }).click()

  // 도착만으로 운행이 시작되지 않는다. 호출·실제 탑승·명시적 출발을 각각 진행한다.
  expect((await currentParty(page)).startedAt).toBeNull()
  await callTaxiWhenReady(page)
  await page.getByRole('button', { name: '택시 탔어요 · 탑승 번호 열기', exact: true }).click()
  await demo(page, '다른 일행이 움직이기')
  await page.getByRole('button', { name: '운행 시작', exact: true }).click()

  await advanceUntil(page, (p) => Boolean(p.canSettle), '실제 요금 입력 가능 시각까지 이동')
  const amount = page.getByLabel('실제 요금')
  await expect(amount).toBeVisible({ timeout: 15000 })
  // 예상 합계보다 조금 더 나온 현실적인 요금. 1.5배를 넘으면 관리자 검토로 가므로 그 안에서 고른다.
  const riding = await currentParty(page)
  await amount.fill(String(riding.expectedTotal + 700))
  await page.getByLabel('영수증 사진').setInputFiles({ name: 'r.png', mimeType: 'image/png', buffer: PNG })
  await expect(page.getByLabel('은행', { exact: true })).toHaveCount(0)
  await expect(page.getByLabel('받을 계좌', { exact: true })).toHaveCount(0)
  await page.getByRole('button', { name: /정산 요청/ }).click()
  await expect(page.locator('.trip-status-pill')).toContainText('요금 확인 기간')
  await expect(page.getByText('확인·결제 현황', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('예정 수령액', { exact: true }).first()).toBeVisible()
  await expect(page.getByRole('button', { name: '요금 이의', exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^(보냄|받음)$/ })).toHaveCount(0)
  await expect(page.getByText(/앱 정산 기록상 받을 돈/)).toHaveCount(0)

  await demo(page, '하루 뒤')
  await demo(page, '5분 뒤')
  // 샘플 동승자들도 후불 분담금을 확인하고 결제한다.
  await demo(page, '다른 일행이 움직이기')
  await demo(page, '5분 뒤')
  await page.goto('/history')
  await expect(page.getByText('정산 완료', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('확인·결제 현황', { exact: true }).first()).toBeVisible()
  await expect(page.getByText('수령 확정액', { exact: true }).first()).toBeVisible()
  // 전체 요금 통계는 관리자에게만 보인다. 학생 계정에는 없어야 한다.
  await expect(page.getByText(/전체 정산 \d+건 중/)).toHaveCount(0)
})

test('서로 다른 사용자 화면에서 번호 공개·탑승 인증·명시적 출발·정산 완료를 검증한다', async ({ page, browser }, info) => {
  const prefix = info.project.name === 'phone' ? 'demo-m' : 'demo-f'
  await login(page, `${prefix}1`)
  const problems = []
  const watch = (target, role) => {
    target.on('pageerror', (error) => problems.push(`${role}: ${error.message}`))
    target.on('console', (message) => {
      if (message.type() === 'error') problems.push(`${role}: ${message.text()}`)
    })
  }
  // 첫 로그인 화면의 정상적인 /me 401은 제외하고 인증된 사용자 흐름부터 기록한다.
  watch(page, '결제자')
  await startHomeRequest(page)
  await page.getByRole('textbox', { name: /^도착지/ }).fill('역전 버스 정류장')
  await page.locator('.places button').first().click()
  await page.getByRole('checkbox').first().check()
  await expect(page.getByText(/^[\d,]+원 이하$/)).toBeVisible()
  await page.locator('.foot').getByRole('button', { name: '일행 찾기' }).click()
  await expect(page.getByRole('heading', { name: '같이 탈 학생을 찾고 있어요' })).toBeVisible()
  await demo(page, '일행 만들기')
  await expect(page.locator('.trip-role-pill')).toContainText('내가 결제자')
  await expect(page.locator('.trip-status-pill')).toContainText('모이는 중')
  // 샘플 도착만 시연 도구로 준비한다. 실제 검증 대상 동작은 각 사용자 UI에서 수행한다.
  await demo(page, '다른 일행이 움직이기')
  await page.getByRole('button', { name: '도착했어요', exact: true }).click()
  const party = await currentParty(page)
  expect(party.payer).toBe(true)
  expect(party.startedAt).toBeNull()
  expect(party.boardedAt).toBeNull()
  expect((await boardingState(page, party.id)).code).toBeNull()
  await evidence(page, info.project.name, '01-arrival-is-not-boarding', info)

  const riderContext = await browser.newContext({
    baseURL: new URL(page.url()).origin,
    viewport: page.viewportSize(), locale: 'ko-KR', timezoneId: 'Asia/Seoul',
    ...(info.project.name === 'phone' ? { isMobile: true, hasTouch: true } : {}),
  })
  try {
    const rider = await riderContext.newPage()
    await login(rider, `${prefix}2`, { activeParty: true })
    watch(rider, '동승자')
    const riderParty = await currentParty(rider)
    expect(riderParty.id).toBe(party.id)
    expect(riderParty.payer).toBe(false)
    await expect(rider.getByRole('button', { name: '택시 탔어요 · 탑승 번호 열기', exact: true })).toHaveCount(0)
    await expect(rider.getByRole('button', { name: '운행 시작', exact: true })).toHaveCount(0)

    await callTaxiWhenReady(page)
    await page.getByRole('button', { name: '택시 탔어요 · 탑승 번호 열기', exact: true }).click()
    const payerPanel = page.getByRole('region', { name: '탑승 번호 확인' }).filter({ visible: true })
    const displayedCode = payerPanel.getByLabel('탑승 번호', { exact: true })
    await expect(displayedCode).toHaveText(/^\d{6}$/)
    const code = await displayedCode.innerText()
    const opened = await boardingState(page, party.id)
    expect(opened.status).toBe('OPEN')
    expect(opened.code).toBe(code)
    expect((await currentParty(page)).startedAt).toBeNull()
    await evidence(page, info.project.name, '02-payer-code-before-departure', info)

    // 독립된 세션에는 번호 원문이 전달되지 않으며 결제자 화면을 보고 직접 입력해야 한다.
    await rider.reload()
    const riderPanel = rider.getByRole('region', { name: '탑승 번호 확인' }).filter({ visible: true })
    await expect(riderPanel.getByLabel('6자리 탑승 번호', { exact: true })).toBeVisible()
    const hiddenCode = await boardingState(rider, party.id)
    expect(hiddenCode.code).toBeNull()
    expect(hiddenCode.canOpen).toBe(false)
    expect(hiddenCode.canStart).toBe(false)
    expect(hiddenCode.confirmed).toBe(false)
    expect(hiddenCode.generation).toBe(opened.generation)
    await expect(rider.getByLabel('탑승 번호', { exact: true })).toHaveCount(0)
    const confirmation = rider.waitForResponse((response) => response.url().endsWith(`/parties/${party.id}/boarding-code`)
      && response.request().method() === 'POST')
    await riderPanel.getByLabel('6자리 탑승 번호', { exact: true }).fill(code)
    await riderPanel.getByRole('button', { name: '탑승 확인', exact: true }).click()
    expect((await confirmation).status()).toBeLessThan(400)
    await expect(riderPanel.getByText('탑승 확인 완료', { exact: true })).toBeVisible()
    expect((await boardingState(rider, party.id)).confirmed).toBe(true)
    expect((await currentParty(rider)).startedAt).toBeNull()
    await evidence(rider, info.project.name, '03-rider-confirmed', info)

    // 남은 샘플만 준비한 뒤 출발 버튼은 결제자가 직접 누른다.
    await demo(page, '다른 일행이 움직이기')
    await page.getByRole('button', { name: '운행 시작', exact: true }).click()
    await expect.poll(async () => (await currentParty(page)).status).toBe('AWAITING_FARE')
    expect((await currentParty(page)).startedAt).not.toBeNull()
    const afterStart = await boardingState(rider, party.id)
    expect(afterStart.status).toBe('OPEN')
    expect(afterStart.deadlineAt).toBe(opened.deadlineAt)
    expect(afterStart.code).toBeNull()
    await expect(page.getByLabel('실제 요금')).toHaveCount(0)
    await evidence(page, info.project.name, '04-explicit-start-window-open', info)

    await demo(page, '5분 뒤')
    const amount = page.getByLabel('실제 요금')
    await expect(amount).toBeVisible()
    expect((await boardingState(rider, party.id)).status).toBe('EXPIRED')
    await amount.fill(String(party.expectedTotal))
    await page.getByLabel('영수증 사진').setInputFiles({ name: 'demo-receipt.png', mimeType: 'image/png', buffer: PNG })
    await page.getByRole('button', { name: /정산 요청/ }).click()
    await expect(page.locator('.trip-status-pill')).toContainText('요금 확인 기간')

    // 동승자 화면에서도 실제 요금 기준 후불 분담금 확인과 결제를 직접 누른다.
    await rider.reload()
    await expect(rider.locator('.trip-status-pill')).toContainText('요금 확인 기간')
    const confirmPayBtn = rider.getByRole('button', { name: /확인하고 결제/ })
    await expect(confirmPayBtn).toBeVisible()
    const payResponse = rider.waitForResponse((response) => response.url().endsWith(`/parties/${party.id}/settlement/confirm-and-pay`)
      && response.request().method() === 'POST')
    await confirmPayBtn.click()
    expect((await payResponse).status()).toBeLessThan(400)
    await expect(rider.getByText('정산 확인과 결제를 마쳤어요')).toBeVisible()

    // 남은 샘플 일행도 후불 확인·결제를 마친다.
    await demo(page, '다른 일행이 움직이기')
    await expect.poll(async () => {
      const response = await page.request.get(`/api/parties/${party.id}`)
      expect(response.ok()).toBeTruthy()
      return (await response.json()).status
    }).toBe('COMPLETED')
    await page.goto('/history')
    await expect(page.getByText('정산 완료', { exact: true }).first()).toBeVisible()
    await expect(page.getByText('확인·결제 현황', { exact: true }).first()).toBeVisible()
    await evidence(page, info.project.name, '05-settlement-completed', info)
    expect(problems, '인증된 다중 사용자 흐름의 콘솔·미처리 오류').toEqual([])
  } finally {
    await riderContext.close()
  }
})

test('주소로 이동하고 뒤로 가기가 앱 안에서 동작한다', async ({ page }, info) => {
  await page.goto('/history')
  await expect(page.getByLabel('학교 메일')).toBeVisible()

  await login(page, ACCOUNTS[info.project.name][1])
  await startHomeRequest(page)
  await expect(page).toHaveURL(/\/request\/home$/)
  await page.goBack()
  await expect(homeDirections(page)).toBeVisible()
  await page.goto('/history')
  await expect(page.getByText('아직 탄 기록이 없어요')).toBeVisible()
})
