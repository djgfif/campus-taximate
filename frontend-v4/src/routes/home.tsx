import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ChevronRight, MapPin, Search, Users } from 'lucide-react'
import type { BoardCard, Direction } from '@/api/types'
import { BottomSheet, ModelessSheet, Toggletip, toast, useOverlayParam } from '@/components/overlay'
import { EmptyState } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { activePartyOf, nextActionOf } from '@/domain/trip'
import { timeOf } from '@/lib/format'
import { useAppState, useBoard, useMe } from '@/lib/query'
import { useWide } from '@/lib/use-media'

/** 서버의 seats는 남은 자리 수다. 정원 = 탄 사람 + 남은 자리 */
const capacity = (card: BoardCard) => (card.riders ?? 0) + (card.seats ?? 0)

type Way = 'home' | 'school'
const DIRECTION: Record<Way, Direction> = { home: 'FROM_HUB', school: 'TO_SCHOOL' }

/** 홈 = 동승 찾기. 지도가 화면을 채우고, 모집 목록은 지도 위 모달리스 시트에 둔다. */
export default function HomePage() {
  const [way, setWay] = useState<Way>('home')
  const navigate = useNavigate()
  const { data: board, isPending } = useBoard()
  const { data: state } = useAppState()
  const { data: me } = useMe()
  const wide = useWide()
  const active = activePartyOf(state)
  const cards = (board?.parties ?? []).filter((c) => c.direction === DIRECTION[way])

  const search = (
    <div className="flex flex-col gap-3">
      <ToggleGroup value={[way]} onValueChange={(v) => v[0] && setWay(v[0] as Way)} aria-label="방향"
        className="w-fit rounded-full bg-background p-1 shadow-float lg:shadow-none lg:ring-1 lg:ring-border">
        <ToggleGroupItem value="home" className="h-9 rounded-full px-4 text-sm font-semibold data-pressed:bg-primary data-pressed:text-primary-foreground">하교</ToggleGroupItem>
        <ToggleGroupItem value="school" className="h-9 rounded-full px-4 text-sm font-semibold data-pressed:bg-primary data-pressed:text-primary-foreground">등교</ToggleGroupItem>
      </ToggleGroup>
      <button type="button" onClick={() => navigate(`/request?dir=${way}`)}
        className="flex h-14 items-center gap-3 rounded-lg bg-background px-4 text-left shadow-float ring-1 ring-border lg:shadow-none">
        <Search className="size-5 text-primary" aria-hidden />
        <span className="flex-1 text-base font-semibold">{way === 'home' ? '어디로 가세요?' : '어디서 출발하세요?'}</span>
      </button>
    </div>
  )

  const list = (
    <>
      {active && (
        <Link to={`/trips/${active.id}`} className="mb-3 flex items-center gap-3 rounded-lg bg-primary p-4 text-primary-foreground">
          <span className="min-w-0 flex-1">
            <span className="block text-xs opacity-80">진행 중인 일행</span>
            <span className="block truncate text-base font-semibold">{nextActionOf(active, me?.id)?.label ?? '일행 화면 보기'}</span>
          </span>
          <ChevronRight className="size-5" aria-hidden />
        </Link>
      )}
      <h2 className="pb-1 text-base font-bold">지금 모집 중 <span className="num text-primary">{cards.length}</span></h2>
      {isPending ? <ListSkeleton /> : cards.length === 0 ? (
        <EmptyState icon={<Users />} title="모집 중인 일행이 없어요">먼저 길을 올리면 같은 방향 학생과 이어 드려요</EmptyState>
      ) : (
        <ul className="divide-y">
          {cards.map((card) => <BoardRow key={card.id} card={card} />)}
        </ul>
      )}
    </>
  )

  // 지도 자리. 카카오 지도는 다음 단계에서 붙인다.
  const map = <div className="absolute inset-0 z-(--z-map) bg-map" role="img" aria-label="지도" />

  return (
    <>
      {wide ? (
        // 넓은 화면: 왼쪽 패널(검색 + 목록) + 오른쪽 지도
        <div className="flex h-[calc(100dvh-var(--topbar-h))]">
          <aside aria-label="동승 찾기" className="flex w-100 shrink-0 flex-col border-r">
            <div className="p-6 pb-4">{search}</div>
            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-6">{list}</div>
          </aside>
          <div className="relative flex-1">{map}</div>
        </div>
      ) : (
        // 휴대폰: 지도 위에 검색, 아래에 모달리스 시트
        <div className="relative flex-1 overflow-hidden">
          {map}
          <div className="absolute inset-x-0 top-0 z-(--z-sticky) p-4">{search}</div>
          <ModelessSheet label="지금 모집 중" defaultLevel="half">{list}</ModelessSheet>
        </div>
      )}
      <BoardDetail cards={board?.parties ?? []} />
    </>
  )
}

/** 모집 일행 상세(바텀시트). 주소 ?sheet=board:12 와 맞물려 뒤로 가기로 닫힌다. */
function BoardDetail({ cards }: { cards: BoardCard[] }) {
  const sheet = useOverlayParam()
  const id = sheet.value?.startsWith('board:') ? Number(sheet.value.slice(6)) : null
  const card = cards.find((c) => c.id === id)
  return (
    <BottomSheet
      open={card != null}
      onOpenChange={(open) => !open && sheet.close()}
      title={card ? `${timeOf(card.departureAt)} ${card.meetingPoint ?? card.anchorName}` : ''}
      description={card?.anchorName}
      footer={<Button size="lg" onClick={() => toast('합류는 다음 단계에서 연결해요')}>이 일행에 합류하기</Button>}
    >
      {card && (
        <dl className="grid grid-cols-2 gap-4">
          <div>
            <dt className="text-xs text-muted-foreground">모인 인원</dt>
            <dd className="num mt-1 text-xl font-bold">{card.riders}<span className="text-base text-muted-foreground">/{capacity(card)}명</span></dd>
          </div>
          <div>
            <dt className="flex items-center gap-1 text-xs text-muted-foreground">
              합류 마감
              <Toggletip label="합류 조건">혼자 탈 때보다 10% 이상 아끼고, 늦어지는 시간이 15분 이하일 때만 합류돼요.</Toggletip>
            </dt>
            <dd className="num mt-1 text-xl font-bold">{timeOf(card.joinUntil)}</dd>
          </div>
        </dl>
      )}
    </BottomSheet>
  )
}

function BoardRow({ card }: { card: BoardCard }) {
  const sheet = useOverlayParam()
  return (
    <li>
      <button type="button" onClick={() => sheet.open(`board:${card.id}`)} className="flex w-full items-center gap-3 py-3.5 text-left">
        <span className="num w-14 shrink-0 text-lg font-bold">{timeOf(card.departureAt)}</span>
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 truncate text-sm font-semibold"><MapPin className="size-3.5 text-primary" aria-hidden />{card.meetingPoint ?? card.anchorName}</span>
          <span className="block truncate text-xs text-muted-foreground">{card.anchorName}{card.instant ? ' · 바로 출발' : ''}</span>
        </span>
        <span className="num shrink-0 rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-accent-foreground">{card.seats}자리 남음</span>
      </button>
    </li>
  )
}

function ListSkeleton() {
  return (
    <div className="grid gap-3 py-2" aria-busy="true" aria-label="불러오는 중">
      {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-md bg-muted" />)}
    </div>
  )
}
