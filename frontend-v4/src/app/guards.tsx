import { Navigate, Outlet, useParams } from 'react-router'
import { useMe } from '@/lib/query'

export function RequireAuth() {
  const { data: me, isPending, isError } = useMe()
  if (isPending) return <div className="min-h-dvh" aria-busy="true" />
  if (isError) return <ServerDown />
  if (!me) return <Navigate to="/login" replace />
  return <Outlet />
}

export function ServerDown() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-2 p-6 text-center">
      <p className="text-lg font-bold">서버에 연결하지 못했어요</p>
      <p className="text-sm text-muted-foreground">잠시 후 새로 고쳐 주세요</p>
    </div>
  )
}

/** 구 주소의 :id를 새 주소로 옮긴다 */
export function RedirectWithId({ to }: { to: (id: string) => string }) {
  const { id = '' } = useParams()
  return <Navigate to={to(id)} replace />
}
