import type { ReactNode } from 'react'
import { Info } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { cn } from '@/lib/utils'

/**
 * 토글팁. 터치 화면용 툴팁으로, ⓘ를 눌러 열고 다시 누르거나 바깥을 눌러 닫는다.
 * 규칙·계산식 설명은 본문 대신 여기에 둔다.
 */
export function Toggletip({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <Popover>
      <PopoverTrigger
        aria-label={`${label} 설명`}
        className={cn('inline-flex size-6 items-center justify-center rounded-full text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring', className)}
      >
        <Info className="size-4" aria-hidden />
      </PopoverTrigger>
      <PopoverContent side="top" className="w-64 rounded-lg p-3 text-sm leading-relaxed">
        <p className="mb-1 font-semibold">{label}</p>
        <div className="text-muted-foreground">{children}</div>
      </PopoverContent>
    </Popover>
  )
}
