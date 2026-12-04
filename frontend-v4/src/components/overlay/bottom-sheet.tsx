import type { ReactNode } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Drawer, DrawerContent, DrawerDescription, DrawerHeader, DrawerTitle } from '@/components/ui/drawer'
import { useWide } from '@/lib/use-media'

/**
 * 바텀시트(모달). 장소·시간·사람처럼 짧게 고르거나 보는 일에 쓴다.
 * 휴대폰은 아래에서 올라오고(끌어내려 닫기), 넓은 화면은 가운데 다이얼로그로 뜬다.
 */
export function BottomSheet({
  open, onOpenChange, title, description, children, footer,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  children: ReactNode
  /** 아래에 붙는 주 버튼 영역 */
  footer?: ReactNode
}) {
  const wide = useWide()
  if (wide) {
    return (
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[80dvh] gap-4 overflow-y-auto rounded-xl p-6 sm:max-w-md">
          <DialogHeader className="gap-1">
            <DialogTitle className="text-lg font-bold">{title}</DialogTitle>
            {description && <DialogDescription>{description}</DialogDescription>}
          </DialogHeader>
          {children}
          {footer}
        </DialogContent>
      </Dialog>
    )
  }
  return (
    <Drawer open={open} onOpenChange={onOpenChange} showSwipeHandle>
      <DrawerContent className="rounded-t-xl">
        <DrawerHeader className="gap-1 px-5 pt-2 text-left">
          <DrawerTitle className="text-lg font-bold">{title}</DrawerTitle>
          {description && <DrawerDescription className="text-left">{description}</DrawerDescription>}
        </DrawerHeader>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="px-5 pt-2 pb-[max(1rem,env(safe-area-inset-bottom))]">{footer}</div>}
      </DrawerContent>
    </Drawer>
  )
}
