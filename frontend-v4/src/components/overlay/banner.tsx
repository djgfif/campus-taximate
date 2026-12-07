import type { ReactNode } from 'react'
import { AlertTriangle, Info, WifiOff } from 'lucide-react'
import { cn } from '@/lib/utils'

const TONES = {
  info: { box: 'bg-accent text-accent-foreground', Icon: Info },
  warning: { box: 'bg-warning-soft text-warning', Icon: AlertTriangle },
  danger: { box: 'bg-destructive-soft text-destructive', Icon: AlertTriangle },
  offline: { box: 'bg-foreground text-background', Icon: WifiOff },
} as const

/**
 * 배너(모달리스). 해결될 때까지 남아야 하는 알림: 오프라인, 결제 실패, 마감이 있는 할 일.
 * 잠깐 알리고 사라져도 되는 것은 토스트를 쓴다.
 */
export function Banner({ tone = 'info', children, action }: { tone?: keyof typeof TONES; children: ReactNode; action?: ReactNode }) {
  const { box, Icon } = TONES[tone]
  return (
    <div role={tone === 'danger' || tone === 'offline' ? 'alert' : 'status'} className={cn('flex items-center gap-2 px-4 py-2.5 text-sm font-medium', box)}>
      <Icon className="size-4 shrink-0" aria-hidden />
      <div className="min-w-0 flex-1">{children}</div>
      {action}
    </div>
  )
}
