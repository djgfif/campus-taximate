import { Link, useNavigate } from 'react-router'
import { ChevronRight, CreditCard, ShieldCheck, UserRound } from 'lucide-react'
import { api } from '@/api/endpoints'
import { PageBody, PageHeader } from '@/components/app/page'
import { toast } from '@/components/overlay'
import { Button } from '@/components/ui/button'
import { resetSession, useMe } from '@/lib/query'

const MENU = [
  { to: '/account/payments', label: '결제수단', Icon: CreditCard },
  { to: '/account/profile', label: '프로필', Icon: UserRound },
  { to: '/account/cases', label: '탑승 확인 내역', Icon: ShieldCheck },
]

export default function AccountPage() {
  const { data: me } = useMe()
  const navigate = useNavigate()
  const logout = async () => {
    try {
      await api.logout()
    } catch (e) {
      toast.error((e as Error).message)
    }
    await resetSession()
    navigate('/login', { replace: true })
  }
  return (
    <>
      <PageHeader title="내 정보" />
      <PageBody>
        <div className="flex items-center gap-4 py-4">
          <span className="flex size-14 items-center justify-center rounded-full bg-accent text-xl font-bold text-accent-foreground">{me?.nickname?.slice(0, 1)}</span>
          <div className="min-w-0">
            <p className="text-lg font-bold">{me?.nickname}</p>
            <p className="truncate text-sm text-muted-foreground">{me?.email}</p>
          </div>
        </div>
        <ul className="divide-y border-y">
          {MENU.map(({ to, label, Icon }) => (
            <li key={to}>
              <Link to={to} className="flex h-14 items-center gap-3">
                <Icon className="size-5 text-muted-foreground" aria-hidden />
                <span className="flex-1 text-base">{label}</span>
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
        <Button variant="ghost" className="mt-6 text-muted-foreground" onClick={logout}>로그아웃</Button>
      </PageBody>
    </>
  )
}
