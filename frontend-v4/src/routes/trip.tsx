import { Link, useParams } from 'react-router'
import { MessageCircle } from 'lucide-react'
import { EmptyState, PageBody, PageHeader, SectionTitle } from '@/components/app/page'
import { Toggletip } from '@/components/overlay'
import { Button } from '@/components/ui/button'
import { nextActionOf, stepOfParty, TRIP_STEPS } from '@/domain/trip'
import { remaining, timeOf, won } from '@/lib/format'
import { useAppState, useMe } from '@/lib/query'
import { cn } from '@/lib/utils'

/** 일행 화면: 단계 스테퍼 + 지금 할 일 하나 + 핵심 숫자(내 분담금). 행동 버튼은 다음 단계에서 붙인다. */
export default function TripPage() {
  const { id } = useParams()
  const { data: state, isPending } = useAppState()
  const { data: me } = useMe()
  const party = [...(state?.parties ?? []), ...(state?.settledParty ? [state.settledParty] : [])].find((p) => p.id === Number(id))

  if (isPending) return <PageHeader title="일행" back="/trips" />
  if (!party) {
    return (
      <>
        <PageHeader title="일행" back="/trips" />
        <EmptyState title="일행을 찾을 수 없어요" action={<Button render={<Link to="/trips" />} variant="secondary">이용 목록으로</Button>} />
      </>
    )
  }

  const step = stepOfParty(party)
  const current = TRIP_STEPS.findIndex((s) => s.id === step)
  const action = nextActionOf(party, me?.id)
  const left = remaining(action?.deadlineAt, state?.now)

  return (
    <>
      <PageHeader
        title={`${timeOf(party.departureAt)} ${party.anchorName} 출발`}
        back="/trips"
        actions={
          <Button variant="ghost" size="icon" render={<Link to={`/trips/${party.id}/chat`} />} aria-label={`채팅${party.unreadChat ? `, 새 메시지 ${party.unreadChat}개` : ''}`} className="relative">
            <MessageCircle className="size-6" />
            {party.unreadChat ? <span className="num absolute top-1.5 right-1.5 min-w-4 rounded-full bg-destructive px-1 text-xs leading-4 text-white">{party.unreadChat}</span> : null}
          </Button>
        }
      />
      <PageBody>
        <ol aria-label="진행 단계" className="flex gap-1 pt-2">
          {TRIP_STEPS.map((s, i) => (
            <li key={s.id} aria-current={i === current ? 'step' : undefined} className="flex-1">
              <span className={cn('block h-1 rounded-full', i <= current ? 'bg-primary' : 'bg-muted')} />
              <span className={cn('mt-1.5 hidden text-xs sm:block', i === current ? 'font-semibold text-primary' : 'text-muted-foreground')}>{s.label}</span>
            </li>
          ))}
        </ol>

        {action && (
          <section className="mt-6 rounded-xl bg-accent p-5">
            <p className="text-xs font-semibold text-accent-foreground">지금 할 일</p>
            <p className="mt-1 text-xl font-bold text-accent-foreground">{action.label}</p>
            {left && <p className="num mt-1 text-sm text-accent-foreground/80">{left} 남음</p>}
          </section>
        )}

        <div className="mt-6 flex items-end justify-between">
          <div>
            <p className="flex items-center gap-1 text-sm text-muted-foreground">
              내 분담금
              <Toggletip label="분담금 계산">실제 요금을 각자 혼자 탈 때 예상 요금의 비율로 나눠요. 멀리 내리는 사람이 더 내요.</Toggletip>
            </p>
            <p className="num text-2xl font-bold">{won(party.myConfirmedShare ?? party.myShare)}</p>
          </div>
          {party.mySoloFare != null && (party.myConfirmedShare ?? party.myShare) != null && (
            <p className="num rounded-full bg-success-soft px-3 py-1 text-sm font-semibold text-success">
              {won(party.mySoloFare - (party.myConfirmedShare ?? party.myShare ?? 0))} 아낌
            </p>
          )}
        </div>

        <SectionTitle>일행 {party.members?.length ?? 0}명</SectionTitle>
        <ul className="divide-y">
          {party.members?.map((m) => (
            <li key={m.memberId} className="flex items-center gap-3 py-3">
              <span className="flex size-10 items-center justify-center rounded-full bg-muted text-sm font-semibold">{m.nickname?.slice(0, 1)}</span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">
                  {m.nickname}{m.memberId === me?.id && ' (나)'}{m.memberId === party.payerId && <span className="ml-1.5 rounded bg-accent px-1.5 py-0.5 text-xs text-accent-foreground">결제자</span>}
                </span>
                <span className="block truncate text-xs text-muted-foreground">{m.pointName} 하차{m.memo ? ` · ${m.memo}` : ''}</span>
              </span>
              {m.arrived && <span className="text-xs font-semibold text-success">도착</span>}
            </li>
          ))}
        </ul>
      </PageBody>
    </>
  )
}
