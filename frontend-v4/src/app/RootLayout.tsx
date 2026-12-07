import { lazy, Suspense } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router'
import { ChevronRight, Home, ReceiptText, User } from 'lucide-react'
import { Banner } from '@/components/overlay'
import { activePartyOf, nextActionOf, statusLabel } from '@/domain/trip'
import { timeOf } from '@/lib/format'
import { useAppState, useConfig, useMe } from '@/lib/query'
import { useOnline, useServerEvents } from '@/lib/server-events'
import { cn } from '@/lib/utils'

// 시연 도구는 시연 서버에서만 불러온다. 학생 화면 코드는 시연을 모른다.
const DemoToolbar = lazy(() => import('@/demo/DemoToolbar'))

const TABS = [
  { to: '/', label: '홈', Icon: Home, match: (p: string) => p === '/' || p.startsWith('/request') || p.startsWith('/matching') },
  { to: '/trips', label: '이용', Icon: ReceiptText, match: (p: string) => p.startsWith('/trips') },
  { to: '/account', label: '내 정보', Icon: User, match: (p: string) => p.startsWith('/account') },
]

/** 로그인한 학생 화면의 틀: 위(데스크톱) 또는 아래(휴대폰) 내비, 라이브 바, 배너 */
export function RootLayout() {
  const { data: me } = useMe()
  const { data: config } = useConfig()
  const { data: state } = useAppState()
  const { live } = useServerEvents(Boolean(me))
  const online = useOnline()
  const { pathname } = useLocation()
  const party = activePartyOf(state)
  // 일행 화면 안에서는 라이브 바가 같은 내용을 반복하므로 숨긴다.
  // 홈은 모집 시트 맨 위에 진행 중 일행을 보여 주므로 역시 숨긴다.
  const showLiveBar = party != null && pathname !== '/' && !pathname.startsWith(`/trips/${party.id}`)

  return (
    <div className="flex min-h-dvh flex-col">
      <TopNav />
      {!online ? <Banner tone="offline">인터넷 연결이 끊겼어요</Banner>
        : !live && <Banner tone="warning">실시간 연결이 끊겨 30초마다 새로 고쳐요</Banner>}
      <main className={cn('flex min-h-0 flex-1 flex-col pb-(--tabbar-h) lg:pb-0', showLiveBar && 'pb-[calc(var(--tabbar-h)+var(--livebar-h)+16px)]')}>
        <Outlet />
      </main>
      {showLiveBar && party && <LiveBar partyId={party.id!} myId={me?.id} />}
      <TabBar />
      {config?.demo && (
        <Suspense fallback={null}>
          <DemoToolbar />
        </Suspense>
      )}
    </div>
  )
}

function TopNav() {
  const { pathname } = useLocation()
  const { data: me } = useMe()
  return (
    <header className="sticky top-0 z-(--z-sticky) hidden h-(--topbar-h) items-center gap-8 border-b bg-background px-8 lg:flex">
      <NavLink to="/" className="flex items-center gap-2 text-base font-bold">
        <img src="/icon.svg" alt="" className="size-7 rounded-md" />
        택시메이트
      </NavLink>
      <nav aria-label="주요 메뉴" className="flex gap-1">
        {TABS.map(({ to, label, match }) => (
          <NavLink key={to} to={to} aria-current={match(pathname) ? 'page' : undefined}
            className={cn('rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted', match(pathname) && 'bg-accent text-accent-foreground')}>
            {label}
          </NavLink>
        ))}
      </nav>
      <span className="ml-auto text-sm text-muted-foreground">{me?.nickname}</span>
    </header>
  )
}

function TabBar() {
  const { pathname } = useLocation()
  return (
    <nav aria-label="주요 메뉴" className="fixed inset-x-0 bottom-0 z-(--z-livebar) grid h-(--tabbar-h) grid-cols-3 border-t bg-background pb-safe lg:hidden">
      {TABS.map(({ to, label, Icon, match }) => {
        const current = match(pathname)
        return (
          <NavLink key={to} to={to} aria-current={current ? 'page' : undefined}
            className={cn('flex flex-col items-center justify-center gap-1 text-xs font-medium text-muted-foreground', current && 'text-primary')}>
            <Icon className="size-6" strokeWidth={current ? 2.4 : 1.8} aria-hidden />
            {label}
          </NavLink>
        )
      })}
    </nav>
  )
}

/** 진행 중 일행이 있으면 모든 화면에서 탭바 위에 붙는다(미니 플레이어형 모달리스). */
function LiveBar({ partyId, myId }: { partyId: number; myId?: number }) {
  const { data: state } = useAppState()
  const navigate = useNavigate()
  const party = state?.parties.find((p) => p.id === partyId)
  if (!party) return null
  const action = nextActionOf(party, myId)
  return (
    <button
      type="button"
      onClick={() => navigate(`/trips/${partyId}`)}
      className="fixed inset-x-3 bottom-[calc(var(--tabbar-h)+8px)] z-(--z-livebar) flex h-(--livebar-h) items-center gap-3 rounded-lg bg-primary px-4 text-left text-primary-foreground shadow-float lg:inset-x-auto lg:right-8 lg:bottom-8 lg:w-96"
    >
      <span className="flex size-2.5 shrink-0 rounded-full bg-primary-foreground motion-safe:animate-pulse" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{action?.label ?? statusLabel(party.status)}</span>
        <span className="block truncate text-xs opacity-80">
          <span className="num">{timeOf(party.departureAt)}</span> {party.anchorName} 출발
          {party.unreadChat ? ` · 새 메시지 ${party.unreadChat}` : ''}
        </span>
      </span>
      <ChevronRight className="size-5 shrink-0" aria-hidden />
    </button>
  )
}
