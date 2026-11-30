import { useState, type ReactNode } from 'react'
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'

/**
 * 얼럿 다이얼로그(모달). 돈이 움직이거나 되돌릴 수 없는 행동 앞에서만 쓴다.
 * 바깥을 눌러도 닫히지 않고, 실행 중에는 두 버튼을 모두 막는다.
 */
export function ConfirmDialog({
  open, onOpenChange, title, description, children, confirmLabel, cancelLabel = '그대로 두기', tone = 'default', onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: ReactNode
  /** 금액·카드 요약처럼 결정에 필요한 정보 */
  children?: ReactNode
  confirmLabel: string
  cancelLabel?: string
  tone?: 'default' | 'danger'
  onConfirm: () => Promise<unknown> | unknown
}) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      await onConfirm()
      onOpenChange(false)
    } finally {
      setBusy(false)
    }
  }
  return (
    <AlertDialog open={open} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <AlertDialogContent className="max-w-[calc(100%-2rem)] gap-5 rounded-xl p-6 sm:max-w-sm">
        <AlertDialogHeader className="gap-2 text-left sm:text-left">
          <AlertDialogTitle className="text-lg font-bold">{title}</AlertDialogTitle>
          {description && <AlertDialogDescription className="text-sm text-muted-foreground">{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter className="grid grid-cols-2 gap-2 sm:flex-none">
          <AlertDialogCancel disabled={busy} variant="secondary" className="h-12">{cancelLabel}</AlertDialogCancel>
          <Button
            disabled={busy}
            onClick={run}
            className={tone === 'danger' ? 'h-12 bg-destructive text-white hover:bg-destructive/90' : 'h-12'}
          >
            {busy ? '처리 중…' : confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
