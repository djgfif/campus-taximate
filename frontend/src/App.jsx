import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { api } from './api.js'
import AuthScreen from './AuthScreen.jsx'
import ProfileScreen from './ProfileScreen.jsx'
import PasswordScreen from './PasswordScreen.jsx'
import History from './History.jsx'
import DemoAccounts from './DemoAccounts.jsx'
import Home from './Home.jsx'
import FindPage from './pages/FindPage.jsx'
import TripDetailPage from './pages/TripDetailPage.jsx'
import MessagesPage from './pages/MessagesPage.jsx'
import SettlementPage from './pages/SettlementPage.jsx'
import PaymentMethodsPage from './pages/PaymentMethodsPage.jsx'
import { HomeRequest, SchoolRequest } from './RequestFlow.jsx'
import { Joining } from './Board.jsx'
import { ProfileSheet } from './People.jsx'
import { PartyDetail, PartyScreen } from './PartyScreens.jsx'
import { PayerInput } from './SettleScreens.jsx'
import PaymentResult from './PaymentScreens.jsx'
import { AdminScreen, BoardingCasesScreen } from './ReviewScreens.jsx'

const DemoPresenter = lazy(() => import('./DemoBar.jsx').then((m) => ({ default: m.DemoPresenter })))
import { isPaymentParty } from './format.js'
import { NoShow, Unmatched, Waiting } from './RequestStatus.jsx'
import { Avatar, Btn, HomeLinkContext, Confirm, Empty, Item, LoadingScreen, Say, Screen, Sheet, TabBar, Toaster, toast, useWide } from './ui.jsx'
import { formatTime, partyLabel, partyRouteLabel, savedTotal, won } from './format.js'
import { ChevronRight } from 'lucide-react'
import { disablePush, enablePush, pushGranted, pushSupported } from './push.js'
import PublicLayout from './layouts/PublicLayout.jsx'
import StudentLayout from './layouts/StudentLayout.jsx'
import DemoLayout from './layouts/DemoLayout.jsx'

const POLL_MS = 5000
const LIVE_POLL_MS = 30000

const ROUTE_TAB = {
  '/find': 'find',
  '/app/find': 'find',
  '/messages': 'messages',
  '/app/messages': 'messages',
  '/history': 'history',
  '/app/history': 'history',
  '/rides': 'rides',
  '/app/trips': 'rides',
  '/me': 'me',
  '/app/account': 'me',
  '/app/account/payments': 'payments',
  '/payments': 'payments',
  '/admin': 'admin',
  '/boarding-cases': 'boarding-cases',
  '/app/account/cases': 'boarding-cases',
}

export default function App() {
  const [config, setConfig] = useState(null)
  const [me, setMe] = useState(undefined)
  const [resetting, setResetting] = useState(false)
  const [state, setState] = useState(null)
  const location = useLocation()
  const navigate = useNavigate()
  const wide = useWide()
  const [down, setDown] = useState(false)
  const [offline, setOffline] = useState(false)
  const [menu, setMenu] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [editingProfile, setEditingProfile] = useState(false)
  // 내 정보의 "같이 타서 덜 낸 돈". 내 정보 화면·메뉴를 열 때만 읽고, 닫거나 다른 탭으로 갈 때는 불필요하게 다시 부르지 않는다.
  const [saved, setSaved] = useState(0)
  // 내 학교. 홈 지도와 등교 탭에 쓴다. 읽는 중·실패는 null(홈이 따로 다시 읽지 않는다).
  const [school, setSchool] = useState(null)

  const session = useRef(0)
  const latestRead = useRef(0)
  const messagesPartyId = Number(location.pathname.match(/^\/(?:app\/)?messages\/(\d+)$/)?.[1]) || null
  const tab = messagesPartyId ? 'messages' : (ROUTE_TAB[location.pathname] || 'home')
  const paymentReturn = ['success', 'fail'].includes(new URLSearchParams(location.search).get('payment'))
  const setTab = useCallback((next) => {
    if (next === 'home') navigate('/')
    else if (next === 'find') navigate('/app/find')
    else if (next === 'messages') navigate('/app/messages')
    else navigate(`/${next}`)
  }, [navigate])

  const refresh = useCallback(async () => {
    const current = session.current
    latestRead.current += 1
    const read = latestRead.current
    try {
      const next = await api.state()
      // 늦게 온 응답이 최신 상태를 덮지 않게 한다.
      if (current === session.current && read === latestRead.current) {
        setState(next)
        setOffline(false)
        window.dispatchEvent(new Event('taximate:state'))
      }
    } catch (e) {
      if (current !== session.current) return
      if (e.status === 401) setMe(null)
      else setOffline(true)
    }
  }, [])

  const signOut = useCallback(async (request) => {
    session.current += 1
    setMenu(false)
    try {
      await request()
    } catch {
      // 세션 정리는 서버 응답과 무관하게 로컬에서도 마친다.
    }
    setState(null)
    setMe(null)
    navigate('/', { replace: true })
  }, [navigate])

  const loadBoot = useCallback(() => {
    let active = true
    setDown(false)
    setMe(undefined)
    const retry = async (fn, delays = [150, 300]) => {
      for (let i = 0; ; i++) {
        try {
          return await fn()
        } catch (e) {
          if (e.status === 401 || e.status === 429 || i >= delays.length) throw e
          await new Promise((r) => setTimeout(r, delays[i]))
        }
      }
    }
    retry(() => api.config())
      .then((next) => { if (active) setConfig(next) })
      .catch((e) => { if (active) setDown(e.status === 429 ? 'busy' : true) })
    retry(() => api.me())
      .then((next) => { if (active) setMe(next) })
      .catch((e) => { if (active) (e.status === 401 ? setMe(null) : setDown(e.status === 429 ? 'busy' : true)) })
    return () => { active = false }
  }, [])

  useEffect(() => loadBoot(), [loadBoot])

  useEffect(() => {
    if (!me || me.needsProfile) return undefined
    refresh()
    // 서버가 바뀐 순간 알려 주면 그때 읽고, 연결이 끊기면 주기적으로 읽는다.
    let live = false
    let soon = null
    let last = Date.now()
    const source = new EventSource('/api/events')
    source.onopen = () => { live = true }
    source.onerror = () => { live = false }
    source.addEventListener('state', () => {
      clearTimeout(soon)
      soon = setTimeout(refresh, 150)
    })
    // 새 채팅·읽음은 상태 전체를 다시 읽지 않고 그 일행 채팅 창에만 알린다.
    source.addEventListener('chat', (event) => {
      window.dispatchEvent(new CustomEvent('taximate:chat', { detail: Number(event.data) }))
    })
    const timer = setInterval(() => {
      if (!live || Date.now() - last >= LIVE_POLL_MS) {
        last = Date.now()
        refresh()
      }
    }, POLL_MS)
    const wake = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', wake)
    return () => {
      source.close()
      clearTimeout(soon)
      clearInterval(timer)
      document.removeEventListener('visibilitychange', wake)
    }
  }, [me, refresh])

  /** 서버 동작을 하고 상태를 다시 읽는다. done은 성공 안내 문구다. */
  const run = useCallback(
    async (action, done) => {
      try {
        const result = await action()
        if (done) toast(typeof done === 'function' ? done(result) : done)
      } catch (e) {
        toast(e.message, 'bad')
      }
      await refresh()
    },
    [refresh],
  )

  useEffect(() => {
    if (!me || me.needsProfile || me.needsPassword) { setSchool(null); return undefined }
    let closed = false
    api.school().then((data) => !closed && setSchool(data)).catch(() => !closed && setSchool(null))
    return () => { closed = true }
  }, [me])

  useEffect(() => {
    if (!me || me.needsProfile || me.needsPassword) return undefined
    if (tab !== 'me' && !menu) return undefined
    let closed = false
    api.history().then((items) => !closed && setSaved(savedTotal(items))).catch(() => !closed && setSaved(0))
    return () => { closed = true }
  }, [me, tab, menu])

  const openMenu = useCallback(() => setMenu(true), [])
  // 휴대폰 탭바: 내 정보는 탭 화면, 넓은 화면은 오른쪽 위 팝업이다.
  const unread = (state?.parties || []).reduce((sum, p) => sum + (p.unreadChat || 0), 0)
  // 일행방(/parties/… 또는 /app/trips/…)은 홈 흐름 안에 있지만 메뉴에서는 '내 일행'으로 켠다.
  // 결제수단 관리는 내 정보 아래 화면이라 메뉴에서는 '내 정보'로 켠다.
  const navTab = /^\/(parties|app\/trips)\//.test(location.pathname) ? 'rides' : tab === 'payments' ? 'me' : tab
  const tabBar = <TabBar current={navTab} onTab={setTab} unread={unread} />
  const [pushOn, setPushOn] = useState(false)

  // 이미 허용한 기기는 다시 묻지 않고 등록을 맞춘다. 시연 서버는 실행마다 키가 바뀐다.
  useEffect(() => {
    if (!me || me.needsProfile || !pushGranted()) return
    enablePush({ ask: false }).then(() => setPushOn(true)).catch(() => setPushOn(false))
  }, [me])

  const togglePush = async () => {
    try {
      if (pushOn) {
        await disablePush()
        setPushOn(false)
        toast('알림을 껐어요')
      } else {
        await enablePush()
        setPushOn(true)
        toast('이 기기로 알림을 보내 드려요')
      }
    } catch (e) {
      toast(e.message, 'bad')
    }
  }

  /** 내 정보 목록. 넓은 화면 팝업과 모바일 '내 정보' 화면에서 목적에 맞게 구분해 보여 준다. */
  const meMenu = (close, isSheet = false) => <>
    <div className="me-head"><Avatar name={me.nickname} size={44} /><div><b>{me.nickname}</b><small>{me.email}</small></div></div>
    {saved > 0 && (
      <div className={isSheet ? 'me-saved-line' : 'me-saved-hero'}>
        <span>같이 타서 아낀 돈</span>
        <strong>{won(saved)}</strong>
      </div>
    )}
    <div className={isSheet ? '' : 'surface-box me-menu-card'}>
      <p className="me-section-title">계정</p>
      <div className="list">
        <Item title="프로필" detail="학과와 입학 연도를 같이 타는 사람에게 보여 줘요" onClick={() => { close(); setEditingProfile(true) }} />
        <Item title="결제수단 관리" detail="후불 결제에 쓸 카드를 등록하고 관리해요" onClick={() => { close(); navigate('/app/account/payments') }} />
      </div>
      <p className="me-section-title">이용</p>
      <div className="list">
        <Item title="탑승 확인" detail="탑승 기록이 잘못됐다면 이의를 낼 수 있어요" onClick={() => { close(); setTab('boarding-cases') }} />
        {pushSupported() && <Item title={pushOn ? '알림 끄기' : '알림 받기'} detail="앱을 닫아도 확정과 승차 안내를 받아요" onClick={togglePush} />}
      </div>
      {me.admin && <>
        <p className="me-section-title">운영</p>
        <div className="list">
          <Item title="관리자" detail="노쇼와 요금 검토, 신고와 제한, 승차 지점 관리" onClick={() => { close(); setTab('admin') }} />
        </div>
      </>}
    </div>
    <div className="me-out">
      <button type="button" onClick={() => signOut(api.logout)}>로그아웃</button>
      {!isSheet && <button type="button" className="me-out-secondary" onClick={() => setLeaving(true)}>모든 기기에서 로그아웃</button>}
    </div>
  </>
  const demoAccounts = config?.demo ? <DemoAccounts onLogin={async () => { session.current += 1; setState(null); setResetting(false); setMenu(false); if (!['/demo', '/presenter'].includes(location.pathname)) navigate('/'); setMe(await api.me()) }} /> : null
  const presenter = Boolean(config?.demo && (location.pathname === '/presenter' || location.pathname === '/demo'))
  const goHome = useCallback(() => navigate('/'), [navigate])
  
  return (
    <HomeLinkContext.Provider value={goHome}>
    <main className="app">
      <Toaster />
      {me === undefined && !down && <LoadingScreen />}
      {down && (
        <div className="pad">
          {down === 'busy'
            ? <Say tone="stop-tone" title="요청이 많아 잠시 멈췄어요">1분 뒤 다시 시도해 주세요.</Say>
            : <Say tone="stop-tone" title="서버에 연결하지 못했습니다">인터넷 연결을 확인한 뒤 다시 시도해 주세요.</Say>}
          <Btn onClick={loadBoot}>다시 시도</Btn>
        </div>
      )}
      {me === null && !presenter && <PublicLayout><AuthScreen config={config} onLogin={(verified) => { setResetting(verified); return api.me().then(setMe) }} /></PublicLayout>}
      {me === null && presenter && (
        <DemoLayout onBack={() => navigate('/')}>
          <div className="presenter">
            <h1>시연 콘솔</h1>
            <p className="note">시연할 계정을 선택해 주세요.</p>
            {demoAccounts}
          </div>
        </DemoLayout>
      )}
      {me && (me.needsPassword || resetting) && <PublicLayout><PasswordScreen onDone={() => { setResetting(false); return api.me().then(setMe) }} /></PublicLayout>}
      {me && !me.needsPassword && !resetting && me.needsProfile && <PublicLayout><ProfileScreen onDone={() => api.me().then(setMe)} /></PublicLayout>}
      {me && !me.needsPassword && !resetting && !me.needsProfile && presenter && (
        <DemoLayout onBack={() => navigate('/')}>
          <Suspense fallback={<LoadingScreen />}>
            <DemoPresenter now={state?.now} run={run} parties={state?.parties || []} accounts={demoAccounts} config={config} />
          </Suspense>
        </DemoLayout>
      )}
      {me && !me.needsPassword && !resetting && !me.needsProfile && !presenter && !paymentReturn && tab === 'admin' && (
        <Suspense fallback={<LoadingScreen />}><AdminScreen allowed={me.admin} config={config} onBack={() => setTab('home')} /></Suspense>
      )}
      {me && !me.needsPassword && !resetting && !me.needsProfile && !presenter && (paymentReturn || tab !== 'admin') && (
        <StudentLayout tab={navTab} onTab={setTab} onMenu={openMenu} name={me.nickname} unread={unread} admin={Boolean(me.admin)}>
          {offline && <Say tone="stop-tone">연결이 끊겼습니다. 다시 연결하는 중입니다.</Say>}
          {config?.simulatedRoute && <p className="demo-strip" role="note">예상 경로 기준 금액과 시간이에요</p>}
          {paymentReturn && <PaymentResult key={me.id + location.search} search={location.search} myId={me.id} onUpdated={refresh}
            onReturn={(id) => navigate(id ? `/parties/${id}` : '/', { replace: true })} />}
          {!paymentReturn && tab === 'history' && <History admin={me.admin} tabBar={tabBar} onHome={() => setTab('home')} onBoardingCases={() => setTab('boarding-cases')} onOpenParty={(id) => navigate('/parties/' + id)} onOpenMessages={(id) => navigate('/app/messages/' + id)} />}
          {!paymentReturn && tab === 'rides' && <Rides state={state} onOpen={(id) => navigate('/parties/' + id)} onFind={() => setTab('find')} tabBar={tabBar} />}
          {!paymentReturn && tab === 'me' && <Screen tabBar={tabBar}><header className="bar"><h1 className="bar-title">내 정보</h1></header><div className="pad me-page"><h1 className="page-heading">내 정보</h1>{meMenu(() => {}, false)}</div></Screen>}
          {!paymentReturn && tab === 'boarding-cases' && <BoardingCasesScreen now={state?.now} onBack={() => setTab('home')} />}
          {!paymentReturn && tab === 'find' && state && (
            <FindPage
              state={state}
              config={config}
              onChanged={refresh}
              onStart={(next) => navigate(next.direction === 'TO_SCHOOL' ? '/request/school' : '/request/home', { state: { initial: next.initial } })}
              tabBar={tabBar}
            />
          )}
          {!paymentReturn && tab === 'find' && !state && <LoadingScreen />}
          {!paymentReturn && tab === 'messages' && !state && <LoadingScreen />}
          {!paymentReturn && tab === 'messages' && state && (
            <MessagesPage
              key={me?.id || 'guest'}
              state={state}
              activePartyId={messagesPartyId}
              onSelectParty={(id) => navigate(id ? `/app/messages/${id}` : '/app/messages')}
              onOpenTrip={(id) => navigate(`/parties/${id}`)}
              onHome={() => setTab('find')}
              tabBar={tabBar}
            />
          )}
          {/* 계정이 바뀌면 key가 바뀌어 이전 계정의 결제수단·대화 목록을 버리고 새로 읽는다. */}
          {!paymentReturn && tab === 'payments' && (
            <PaymentMethodsPage key={me?.id || 'guest'} config={config} onBack={() => navigate(wide ? '/' : '/app/account')} tabBar={tabBar} />
          )}
          {!paymentReturn && tab === 'home' && !state && <LoadingScreen />}
          {!paymentReturn && tab === 'home' && state && (
            <Flow state={state} config={config} school={school} myId={me.id} run={run} refresh={refresh} onMenu={openMenu} onPush={togglePush} pushOn={pushOn} onHistory={() => setTab('history')} onFind={() => setTab('find')} tabBar={tabBar} />
          )}
          {menu && (
            <Sheet title={me.nickname} className="pop menu" onClose={() => setMenu(false)}>
              {meMenu(() => setMenu(false), true)}
            </Sheet>
          )}
          {editingProfile && <ProfileSheet onClose={() => setEditingProfile(false)} />}
          {leaving && (
            <Confirm title="모든 기기에서 로그아웃할까요?" action="로그아웃" onClose={() => setLeaving(false)}
              onConfirm={() => signOut(api.logoutAll)}>
              다른 기기에서도 학교 메일 코드로 다시 로그인해야 합니다.
            </Confirm>
          )}
        </StudentLayout>
      )}
    </main>
    </HomeLinkContext.Provider>
  )
}

/** 상태 이름을 화면에 노출하지 않고, 현재 서버가 허용한 동작만 연결한다. */
function Flow({ state, config, school, myId, run, refresh, onMenu, onHistory, onFind, onPush, pushOn, tabBar }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [seenRequest, setSeenRequest] = useState(null)
  const [correctingId, setCorrectingId] = useState(null)
  const [loaded, setLoaded] = useState({})
  const waitingReqId = useRef(null)
  const detailId = Number(location.pathname.match(/^\/(?:parties|app\/trips)\/(\d+)$/)?.[1]) || null
  const parties = useMemo(() => state.parties || [], [state.parties])
  const available = parties.find((p) => p.id === detailId) || (state.settledParty?.id === detailId ? state.settledParty : null)
  const latest = state.latestRequest || null
  useEffect(() => {
    if (latest?.id && ['WAITING', 'JOINING'].includes(latest.status)) {
      waitingReqId.current = latest.id
      return
    }
    const waitedId = waitingReqId.current
    if (!waitedId) return
    const matched = parties.find((p) => p.myRequestId === waitedId) || (latest?.id === waitedId && latest.status === 'MATCHED' ? parties[0] : null)
    if (matched) {
      waitingReqId.current = null
      if (!detailId) {
        toast('일행이 확정됐어요')
        navigate('/parties/' + matched.id, { replace: true })
      }
    } else if (latest && latest.id === waitedId && !['WAITING', 'JOINING', 'MATCHED'].includes(latest.status)) {
      waitingReqId.current = null
    }
  }, [latest, parties, detailId, navigate])
  useEffect(() => {
    if (!detailId || available) return undefined
    let closed = false
    api.party(detailId).then((party) => !closed && setLoaded({ id: detailId, party }))
      .catch((e) => !closed && setLoaded({ id: detailId, error: e.message }))
    return () => { closed = true }
  }, [detailId, available, state.now])
  // 홈('/')은 늘 홈이다. 일행방은 /parties/:id로만 연다. 진행 중 일행은 홈 맨 위 할 일 줄에서 들어간다.
  const party = detailId ? available || (loaded.id === detailId ? loaded.party : null) : null
  const requestPath = location.pathname.match(/^\/request\/(school|home)$/)?.[1]
  const startRequest = (next) => navigate(next.direction === 'TO_SCHOOL' ? '/request/school' : '/request/home', { state: { initial: next.initial } })
  const home = () => navigate('/')
  if (detailId && !party) return loaded.id === detailId && loaded.error
    ? <div className="pad"><Say tone="stop-tone">{loaded.error}</Say><Btn onClick={() => navigate('/')}>홈으로</Btn></div> : <LoadingScreen />
  if (party) {
    if (new URLSearchParams(location.search).get('detail') === '1') return <PartyDetail party={party} myId={myId} now={state.now} onBack={() => navigate('/parties/' + party.id)} />
    if (isPaymentParty(party) && (party.canSettle || correctingId === party.id && party.settlement?.canCorrect)) {
      return <PayerInput key={party.id + ':' + correctingId} party={party} now={state.now} run={run} onUpdated={refresh}
        onDone={() => setCorrectingId(null)} onLater={() => party.canSettle ? home() : setCorrectingId(null)} />
    }
    if (party.settlement) return <SettlementPage key={party.id} party={party} myId={myId} now={state.now} config={config}
      onUpdated={refresh} onCorrect={() => setCorrectingId(party.id)} onHome={() => navigate('/rides')}
      onDetail={() => navigate('/parties/' + party.id + '?detail=1')}
      onMessages={(id) => navigate('/app/messages/' + id)} />
    if (isPaymentParty(party)) {
      return <TripDetailPage party={party} now={state.now} myId={myId} config={config} run={run} onUpdated={refresh}
        onDetail={() => navigate('/parties/' + party.id + '?detail=1')} onHome={() => navigate('/rides')}
        onMessages={(id) => navigate('/app/messages/' + id)} />
    }
    return <PartyScreen party={party} now={state.now} myId={myId} config={config} run={run} onUpdated={refresh} onMenu={onMenu}
      onDetail={() => navigate('/parties/' + party.id + '?detail=1')} onHome={home} />
  }
  // 기다리는 동안에도 다른 탭(내 정보, 이용 내역)으로 갈 수 있게 탭바를 둔다. 홈으로 돌아오면 다시 이 화면이다.
  if (latest?.status === 'JOINING') return <Joining latest={latest} config={config} now={state.now} myId={myId} run={run} onUpdated={refresh} onMenu={onMenu} tabBar={tabBar} />
  if (latest?.status === 'WAITING') return <Waiting latest={latest} now={state.now} config={config} run={run} onMenu={onMenu} onPush={pushOn ? null : onPush} tabBar={tabBar} />
  if (requestPath && !state.restricted) {
    const Request = requestPath === 'school' ? SchoolRequest : HomeRequest
    return <Request initial={location.state?.initial} config={config} now={state.now} run={run} onClose={() => navigate('/', { replace: true })} />
  }
  const left = latest?.endReason === 'NO_SHOW'
  const routeExpired = latest?.endReason === 'ROUTE_VERIFICATION_EXPIRED'
  if ((left || routeExpired || latest?.status === 'UNMATCHED') && seenRequest !== latest.id) {
    const Ended = left ? NoShow : Unmatched
    return <Ended latest={latest} config={config} onMenu={onMenu} onHome={() => setSeenRequest(latest.id)} onRetry={() => {
      setSeenRequest(latest.id); startRequest({ direction: latest.direction, initial: latest })
    }} />
  }
  return <Home state={state} myId={myId} config={config} school={school} onChanged={refresh} onStart={startRequest} onHistory={onHistory} onFind={onFind} tabBar={tabBar}
    onReopen={(id) => navigate('/parties/' + id)} />
}

/** 내 일행: 진행 중인 일행과 최근 정산 일행. 히스토리와 같은 면·행 규격으로 표시한다. */
function Rides({ state, onOpen, onFind, tabBar }) {
  if (!state) return <LoadingScreen />
  const parties = state.parties || []
  const hasAny = parties.length > 0 || Boolean(state.settledParty)
  return (
    <Screen tabBar={tabBar}>
      <header className="bar"><h1 className="bar-title">내 일행</h1></header>
      <div className="pad rides-page">
        <h1 className="page-heading">내 일행</h1>
        {!hasAny && (
          <Empty title="같이 타는 일행이 아직 없어요" action="동승 찾기" onAction={onFind}>조건이 맞는 학생이 모이면 이곳에서 바로 확인할 수 있어요.</Empty>
        )}
        {hasAny && (
          <div className="surface-box">
            <ul className="ride-list">
              {parties.map((party) => (
                <li key={party.id}>
                  <button type="button" className="ride-row" onClick={() => onOpen(party.id)}>
                    <span className="ride-main">
                      <b>{partyRouteLabel(party)}</b>
                      <small>{party.departureAt ? `${formatTime(party.departureAt)} 출발 · ` : ''}{partyLabel(party.status)}</small>
                    </span>
                    {party.unreadChat > 0 && <span className="unread-badge" aria-label={`안 읽은 메시지 ${party.unreadChat}개`}>{party.unreadChat > 99 ? '99+' : party.unreadChat}</span>}
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              ))}
              {state.settledParty && (
                <li>
                  <button type="button" className="ride-row" onClick={() => onOpen(state.settledParty.id)}>
                    <span className="ride-main">
                      <b>최근 정산 내역 보기</b>
                      <small>{partyRouteLabel(state.settledParty)}</small>
                    </span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </button>
                </li>
              )}
            </ul>
          </div>
        )}
      </div>
    </Screen>
  )
}
