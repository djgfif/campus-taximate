import { useCallback } from 'react'
import { useSearchParams } from 'react-router'

/**
 * 오버레이 열림 상태를 주소의 검색 파라미터(?sheet=profile:12)와 맞춘다.
 * 열 때는 기록을 하나 쌓고, 닫을 때는 뒤로 가서 그 기록을 지운다.
 * 그래서 휴대폰 뒤로 가기가 화면을 떠나지 않고 가장 위의 창을 닫는다.
 */
export function useOverlayParam(name = 'sheet') {
  const [params, setParams] = useSearchParams()
  const value = params.get(name)

  const open = useCallback((next: string) => {
    setParams((prev) => {
      const copy = new URLSearchParams(prev)
      copy.set(name, next)
      return copy
    }, { state: { overlay: name } })
  }, [name, setParams])

  const close = useCallback(() => {
    // 이 앱 안에서 연 오버레이면 뒤로 가기로 닫는다. 주소로 바로 들어왔으면 파라미터만 지운다.
    if ((window.history.state?.usr as { overlay?: string } | undefined)?.overlay === name) {
      window.history.back()
      return
    }
    setParams((prev) => {
      const copy = new URLSearchParams(prev)
      copy.delete(name)
      return copy
    }, { replace: true })
  }, [name, setParams])

  return { value, isOpen: value != null, open, close }
}
