import { QueryClient, useQuery } from '@tanstack/react-query'
import { api } from '@/api/endpoints'
import { ApiError } from '@/api/http'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      refetchOnWindowFocus: true,
      // 401·403·429는 다시 시도해도 같다.
      retry: (count, error) => !(error instanceof ApiError && [401, 403, 429].includes(error.status)) && count < 2,
    },
  },
})

export const keys = {
  config: ['config'] as const,
  me: ['me'] as const,
  state: ['state'] as const,
  board: ['board'] as const,
  demo: ['demo'] as const,
}

export const useConfig = () => useQuery({ queryKey: keys.config, queryFn: api.config, staleTime: Infinity })

/** 로그인 안 됐으면 data가 null이다(401을 오류로 보지 않는다). */
export const useMe = () => useQuery({
  queryKey: keys.me,
  queryFn: async () => {
    try {
      return await api.me()
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return null
      throw e
    }
  },
})

export const useAppState = (enabled = true) => useQuery({ queryKey: keys.state, queryFn: api.state, enabled })

export const useBoard = () => useQuery({ queryKey: keys.board, queryFn: api.board })

/** 로그인·로그아웃·계정 전환 뒤: 사용자별 데이터를 모두 버리고 me부터 다시 읽는다. */
export async function resetSession() {
  queryClient.removeQueries({ predicate: (q) => q.queryKey[0] !== 'config' })
  await queryClient.fetchQuery({ queryKey: keys.me, queryFn: api.me }).catch(() => null)
}
