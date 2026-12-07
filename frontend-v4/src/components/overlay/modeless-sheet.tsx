import { useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export type SnapLevel = 'peek' | 'half' | 'full'
const ORDER: SnapLevel[] = ['peek', 'half', 'full']

/**
 * 모달리스 바텀시트. 지도 위에 늘 떠 있고, 뒤의 지도를 계속 만질 수 있다.
 * 손잡이를 끌거나 눌러 접힘(peek) · 중간(half) · 펼침(full) 세 단계로 맞춘다.
 * 부모(position: relative)의 아래쪽에 붙으므로 탭바·라이브 바를 가리지 않는다.
 */
export function ModelessSheet({
  label, peek = 132, children, header, defaultLevel = 'half', className,
}: {
  /** 스크린리더용 이름 */
  label: string
  /** 접혔을 때 높이(px) */
  peek?: number
  header?: ReactNode
  children: ReactNode
  defaultLevel?: SnapLevel
  className?: string
}) {
  const [level, setLevel] = useState<SnapLevel>(defaultLevel)
  const [drag, setDrag] = useState<number | null>(null)
  const box = useRef<HTMLElement>(null)
  const start = useRef<{ y: number; height: number; moved: boolean } | null>(null)

  const heightOf = (l: SnapLevel) => {
    const parent = box.current?.parentElement?.clientHeight ?? window.innerHeight
    if (l === 'peek') return peek
    if (l === 'half') return Math.max(peek, parent * 0.45)
    return parent * 0.92
  }

  const onDown = (e: PointerEvent) => {
    start.current = { y: e.clientY, height: box.current?.getBoundingClientRect().height ?? heightOf(level), moved: false }
    ;(e.target as Element).setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent) => {
    if (!start.current) return
    const dy = start.current.y - e.clientY
    if (Math.abs(dy) > 4) start.current.moved = true
    if (start.current.moved) setDrag(Math.max(peek, Math.min(heightOf('full'), start.current.height + dy)))
  }
  const onUp = () => {
    const s = start.current
    start.current = null
    if (!s) return
    if (!s.moved) {
      // 누르기만 하면 한 단계씩: 접힘 → 중간 → 펼침 → 접힘
      setLevel(ORDER[(ORDER.indexOf(level) + 1) % ORDER.length])
      return
    }
    const current = drag ?? s.height
    const nearest = ORDER.reduce((best, l) => (Math.abs(heightOf(l) - current) < Math.abs(heightOf(best) - current) ? l : best), level)
    setLevel(nearest)
    setDrag(null)
  }

  const height = drag ?? (level === 'peek' ? peek : undefined)
  return (
    <section
      ref={box}
      aria-label={label}
      data-level={level}
      style={height != null ? { height } : undefined}
      className={cn(
        'absolute inset-x-0 bottom-0 z-(--z-sheet-modeless) flex flex-col rounded-t-xl border-t bg-background shadow-sheet',
        drag == null && 'transition-[height] duration-200 ease-out',
        level === 'half' && drag == null && 'h-[45%]',
        level === 'full' && drag == null && 'h-[92%]',
        className,
      )}
    >
      <button
        type="button"
        aria-label={level === 'full' ? `${label} 접기` : `${label} 펼치기`}
        aria-expanded={level !== 'peek'}
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onKeyDown={(e) => {
          if (e.key === 'ArrowUp') setLevel(ORDER[Math.min(2, ORDER.indexOf(level) + 1)])
          if (e.key === 'ArrowDown') setLevel(ORDER[Math.max(0, ORDER.indexOf(level) - 1)])
        }}
        className="flex h-6 w-full shrink-0 cursor-grab touch-none items-center justify-center active:cursor-grabbing"
      >
        <span className="h-1 w-10 rounded-full bg-input" aria-hidden />
      </button>
      {header && <div className="shrink-0 px-5 pb-2">{header}</div>}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">{children}</div>
    </section>
  )
}
