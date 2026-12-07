import { useEffect, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { keys } from './query'

const FALLBACK_POLL_MS = 30_000

/**
 * 서버 변경 알림(/api/events, SSE)을 받아 쿼리를 무효화한다.
 * - state: 상태 전체가 바뀜 → state·board·demo 다시 읽기 (짧게 모아서 한 번)
 * - chat: 그 일행 채팅만 바뀜 → ['chat', partyId]만 다시 읽기
 * 연결이 끊긴 동안에만 30초마다 state를 다시 읽는다. EventSource는 스스로 다시 연결한다.
 */
export function useServerEvents(enabled: boolean) {
  const client = useQueryClient()
  const [live, setLive] = useState(true)

  useEffect(() => {
    if (!enabled) return undefined
    let soon: ReturnType<typeof setTimeout> | undefined
    const source = new EventSource('/api/events')
    source.onopen = () => setLive(true)
    source.onerror = () => setLive(false)
    source.addEventListener('state', () => {
      clearTimeout(soon)
      soon = setTimeout(() => {
        client.invalidateQueries({ queryKey: keys.state })
        client.invalidateQueries({ queryKey: keys.board })
        client.invalidateQueries({ queryKey: keys.demo })
      }, 150)
    })
    source.addEventListener('chat', (event) => {
      client.invalidateQueries({ queryKey: ['chat', Number((event as MessageEvent).data)] })
    })
    return () => {
      clearTimeout(soon)
      source.close()
    }
  }, [client, enabled])

  useEffect(() => {
    if (!enabled || live) return undefined
    const timer = setInterval(() => client.invalidateQueries({ queryKey: keys.state }), FALLBACK_POLL_MS)
    return () => clearInterval(timer)
  }, [client, enabled, live])

  return { live }
}

/** 브라우저 온라인 여부 */
export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
