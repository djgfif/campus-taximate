import { Link } from 'react-router'
import { ChevronRight, ReceiptText } from 'lucide-react'
import type { Party } from '@/api/types'
import { EmptyState, PageBody, PageHeader, SectionTitle } from '@/components/app/page'
import { Button } from '@/components/ui/button'
import { phaseOfParty, statusLabel } from '@/domain/trip'
import { dateOf, timeOf, won } from '@/lib/format'
import { useAppState } from '@/lib/query'
import { cn } from '@/lib/utils'

/** 이용 = 진행 중 일행 + 지난 이용 */
export default function TripsPage() {
  const { data: state, isPending } = useAppState()
  const parties = state?.parties ?? []
  const live = parties.filter((p) => !['DONE', 'CANCELED'].includes(phaseOfParty(p)))
  const past = [...parties.filter((p) => !live.includes(p)), ...(state?.settledParty ? [state.settledParty] : [])]

  return (
    <>
      <PageHeader title="이용" />
      <PageBody>
        {isPending ? null : live.length + past.length === 0 ? (
          <EmptyState icon={<ReceiptText />} title="아직 이용 기록이 없어요" action={<Button render={<Link to="/" />}>같이 탈 사람 찾기</Button>}>
            같이 타면 아낀 금액이 여기에 모여요
          </EmptyState>
        ) : (
          <>
            {live.length > 0 && <><SectionTitle>진행 중</SectionTitle><TripList parties={live} highlight /></>}
            {past.length > 0 && <><SectionTitle>지난 이용</SectionTitle><TripList parties={past} /></>}
          </>
        )}
      </PageBody>
    </>
  )
}

function TripList({ parties, highlight }: { parties: Party[]; highlight?: boolean }) {
  return (
    <ul className="divide-y">
      {parties.map((p) => (
        <li key={p.id}>
          <Link to={`/trips/${p.id}`} className="flex items-center gap-3 py-4">
            <span className="min-w-0 flex-1">
              <span className="block text-xs text-muted-foreground">{dateOf(p.departureAt)} <span className="num">{timeOf(p.departureAt)}</span></span>
              <span className="block truncate text-base font-semibold">{p.anchorName} → {p.members?.find((m) => m.requestId === p.myRequestId)?.pointName ?? '하차 지점'}</span>
              <span className={cn('mt-1 inline-block rounded-full px-2 py-0.5 text-xs font-medium', highlight ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground')}>
                {statusLabel(p.status)}
              </span>
            </span>
            <span className="num shrink-0 text-base font-bold">{won(p.myConfirmedShare ?? p.myShare)}</span>
            <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
          </Link>
        </li>
      ))}
    </ul>
  )
}
