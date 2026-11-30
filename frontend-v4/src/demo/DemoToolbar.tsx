import { useEffect, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { FlaskConical, X } from 'lucide-react'
import { api, type DemoRole } from '@/api/endpoints'
import { toast } from '@/components/overlay'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { keys, queryClient, resetSession, useMe } from '@/lib/query'
import { DEMO_ACCOUNTS } from './accounts'

const SCENARIOS: [string, string][] = [
  ['PAYER_NO_SHOW', '결제자가 안 옴'],
  ['MY_SUCCESSION', '내가 결제 승계'],
  ['NO_SHOW', '한 명이 안 옴'],
  ['JOIN', '한 명 추가 합류'],
  ['FARE_OBJECTION', '요금 이의'],
  ['INSTANT', '바로 출발'],
  ['RIDE_UNCONFIRMED', '탑승 답 없음'],
]

/**
 * 시연 도구. 학생 화면과 분리된 플로팅 패널(모달리스)이다.
 * 오른쪽 아래 버튼 또는 Shift+D로 연다. 시연 서버(config.demo)에서만 불러온다.
 */
export default function DemoToolbar() {
  const [open, setOpen] = useState(false)
  const [role, setRole] = useState<DemoRole>('PAYER')
  const [busy, setBusy] = useState(false)
  const navigate = useNavigate()
  const { data: me } = useMe()
  const { data: progress } = useQuery({ queryKey: keys.demo, queryFn: api.demoStatus, enabled: open && Boolean(me) })

  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && e.target.closest('input, textarea, [contenteditable]')
      if (e.shiftKey && e.key.toLowerCase() === 'd' && !typing) setOpen((v) => !v)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [])

  const run = (action: () => Promise<unknown>, done?: () => void) => async () => {
    setBusy(true)
    try {
      const result = await action() as { message?: string } | null
      if (result?.message) toast(result.message)
      await queryClient.invalidateQueries()
      done?.()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const switchTo = (id: string) => run(async () => {
    await api.demoLogin(id)
    await resetSession()
  }, () => navigate('/'))

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} aria-label="시연 도구 열기 (Shift+D)"
        className="fixed top-1/2 right-0 z-(--z-popover) flex h-11 w-6 items-center justify-center rounded-l-lg bg-foreground/80 text-background lg:top-auto lg:right-6 lg:bottom-6 lg:size-11 lg:rounded-full lg:bg-foreground">
        <FlaskConical className="size-3.5 lg:size-5" />
      </button>
    )
  }

  return (
    <aside aria-label="시연 도구"
      className="fixed inset-x-3 bottom-[calc(var(--tabbar-h)+12px)] z-(--z-popover) max-h-[70dvh] overflow-y-auto rounded-xl bg-foreground p-4 text-background shadow-float lg:inset-x-auto lg:right-6 lg:bottom-6 lg:w-90">
      <div className="flex items-center justify-between">
        <p className="text-sm font-bold">시연 도구</p>
        <button type="button" aria-label="시연 도구 닫기" onClick={() => setOpen(false)} className="flex size-9 items-center justify-center rounded-md hover:bg-background/10">
          <X className="size-5" />
        </button>
      </div>

      {me && progress && (
        <div className="mt-3 rounded-lg bg-background/10 p-3 text-sm" aria-live="polite">
          <p className="font-semibold">{progress.stage}</p>
          {progress.next && <p className="mt-0.5 opacity-80">다음: {progress.next}</p>}
        </div>
      )}

      {me && (
        <div className="mt-4 grid gap-2">
          <ToggleGroup value={[role]} onValueChange={(v) => v[0] && setRole(v[0] as DemoRole)} className="w-full rounded-lg bg-background/10 p-1">
            <ToggleGroupItem value="PAYER" className="flex-1 text-background data-pressed:bg-background data-pressed:text-foreground">내가 결제자</ToggleGroupItem>
            <ToggleGroupItem value="PASSENGER" className="flex-1 text-background data-pressed:bg-background data-pressed:text-foreground">내가 동승자</ToggleGroupItem>
          </ToggleGroup>
          {progress?.partyId
            ? <Button disabled={busy} onClick={run(() => api.demoNext(role))} className="bg-background text-foreground hover:bg-background/90">다음 장면</Button>
            : <Button disabled={busy} onClick={run(() => api.demoMatch(role))} className="bg-background text-foreground hover:bg-background/90">일행 만들기</Button>}
          <details className="mt-1">
            <summary className="cursor-pointer py-1 text-xs font-semibold opacity-80">다른 장면</summary>
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {SCENARIOS.map(([id, label]) => (
                <Button key={id} size="sm" variant="ghost" disabled={busy} onClick={run(() => api.demoScenario(id, role))}
                  className="justify-start bg-background/10 text-background hover:bg-background/20 hover:text-background">{label}</Button>
              ))}
              <Button size="sm" variant="ghost" disabled={busy} onClick={run(api.demoBoardParty)} className="justify-start bg-background/10 text-background hover:bg-background/20 hover:text-background">모집 일행 만들기</Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={run(() => api.demoAdvance(30))} className="justify-start bg-background/10 text-background hover:bg-background/20 hover:text-background">30분 뒤로</Button>
            </div>
          </details>
        </div>
      )}

      <p className="mt-4 text-xs font-semibold opacity-80">계정 전환</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {DEMO_ACCOUNTS.map(({ id, name }) => (
          <button key={id} type="button" disabled={busy} onClick={switchTo(id)}
            aria-current={me?.email?.startsWith(id + '@') ? 'true' : undefined}
            className="h-8 rounded-full bg-background/10 px-3 text-xs font-medium hover:bg-background/20 disabled:opacity-50 aria-current:bg-background aria-current:text-foreground">
            {name}
          </button>
        ))}
      </div>
    </aside>
  )
}
