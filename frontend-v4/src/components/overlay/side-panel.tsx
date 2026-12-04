import type { ReactNode } from 'react'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'

/**
 * 드로어(슬라이드오버). 채팅·알림함·심사 상세처럼 지금 화면과 함께 보는 긴 패널.
 * 넓은 화면은 오른쪽 400px, 휴대폰은 전체 화면이다.
 */
export function SidePanel({
  open, onOpenChange, title, description, children, footer,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full gap-0 data-[side=right]:w-full sm:max-w-none lg:data-[side=right]:w-100">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle className="text-lg font-bold">{title}</SheetTitle>
          {description && <SheetDescription>{description}</SheetDescription>}
        </SheetHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </SheetContent>
    </Sheet>
  )
}
