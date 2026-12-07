const KST = 'Asia/Seoul'

export const won = (value: number | null | undefined) => (value == null ? '-' : `${Math.round(value).toLocaleString('ko-KR')}원`)

export function timeOf(iso: string | null | undefined) {
  if (!iso) return ''
  return new Intl.DateTimeFormat('ko-KR', { timeZone: KST, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso))
}

export function dateOf(iso: string | null | undefined) {
  if (!iso) return ''
  return new Intl.DateTimeFormat('ko-KR', { timeZone: KST, month: 'numeric', day: 'numeric', weekday: 'short' }).format(new Date(iso))
}

/** 남은 시간 "12분", "1시간 5분". 지났으면 null */
export function remaining(iso: string | null | undefined, now: string | number | Date = Date.now()) {
  if (!iso) return null
  const ms = new Date(iso).getTime() - new Date(now).getTime()
  if (ms <= 0) return null
  const minutes = Math.ceil(ms / 60_000)
  if (minutes < 60) return `${minutes}분`
  return `${Math.floor(minutes / 60)}시간${minutes % 60 ? ` ${minutes % 60}분` : ''}`
}
