import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import { useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/** 페이지 제목 줄. back이 있으면 2단계 화면이다(탭바 없음). */
export function PageHeader({ title, back, actions }: { title: string; back?: string | true; actions?: ReactNode }) {
  const navigate = useNavigate()
  return (
    <header className="sticky top-0 z-(--z-sticky) flex h-14 items-center gap-1 bg-background/95 px-2 backdrop-blur lg:static lg:mx-auto lg:h-auto lg:w-full lg:max-w-2xl lg:px-0 lg:pt-8 lg:pb-4">
      {back && (
        <Button variant="ghost" size="icon" aria-label="뒤로" onClick={() => (back === true ? navigate(-1) : navigate(back))}>
          <ChevronLeft className="size-6" />
        </Button>
      )}
      <h1 className={cn('min-w-0 flex-1 truncate text-lg font-bold lg:text-2xl', !back && 'px-3 lg:px-0')}>{title}</h1>
      {actions}
    </header>
  )
}

/** 본문 폭과 여백 */
export function PageBody({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-2xl px-5 pb-8 lg:px-0', className)}>{children}</div>
}

/**
 * 빈 상태. 화면마다 다른 행동을 하나만 둔다(모든 빈 화면에 같은 버튼을 반복하지 않는다).
 */
export function EmptyState({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      {icon && <div className="mb-4 flex size-14 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-7">{icon}</div>}
      <p className="text-base font-semibold">{title}</p>
      {children && <p className="mt-1 text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/** 목록 섹션 제목 */
export function SectionTitle({ children, aside }: { children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between pt-6 pb-2">
      <h2 className="text-sm font-semibold text-muted-foreground">{children}</h2>
      {aside}
    </div>
  )
}
