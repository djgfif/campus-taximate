import { useState, type FormEvent } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Eye, EyeOff } from 'lucide-react'
import { api } from '@/api/endpoints'
import { toast } from '@/components/overlay'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { DEMO_ACCOUNTS } from '@/demo/accounts'
import { resetSession, useConfig, useMe } from '@/lib/query'

export default function LoginPage() {
  const { data: me } = useMe()
  const { data: config } = useConfig()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [reveal, setReveal] = useState(false)
  const [busy, setBusy] = useState(false)
  const domain = config?.schools[0]?.emailDomain ?? 'daejin.ac.kr'

  if (me) return <Navigate to="/" replace />

  const enter = async (login: () => Promise<unknown>) => {
    setBusy(true)
    try {
      await login()
      await resetSession()
      navigate('/', { replace: true })
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void enter(() => api.signin(email.trim(), password))
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background lg:items-center lg:justify-center lg:bg-muted">
      <div className="flex w-full flex-1 flex-col px-6 pt-16 pb-8 lg:max-w-md lg:flex-none lg:rounded-xl lg:bg-background lg:p-10 lg:shadow-float">
        <img src="/icon.svg" alt="" className="size-12 rounded-lg" />
        <h1 className="mt-6 text-2xl font-bold">
          같은 방향이면<br />택시비는 나눠요
        </h1>

        <form onSubmit={submit} className="mt-10 flex flex-col gap-5">
          <div className="grid gap-2">
            <Label htmlFor="email">학교 메일</Label>
            <Input id="email" type="email" autoComplete="username" required inputMode="email"
              placeholder={`학번@${domain}`} value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 text-base" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor="password">비밀번호</Label>
            <div className="relative">
              <Input id="password" type={reveal ? 'text' : 'password'} autoComplete="current-password" required minLength={8}
                value={password} onChange={(e) => setPassword(e.target.value)} className="h-12 pr-12 text-base" />
              <Button type="button" variant="ghost" size="icon" className="absolute top-0.5 right-0.5"
                aria-label={reveal ? '비밀번호 숨기기' : '비밀번호 보기'} onClick={() => setReveal(!reveal)}>
                {reveal ? <EyeOff /> : <Eye />}
              </Button>
            </div>
          </div>
          <Button type="submit" size="lg" disabled={busy || !email || password.length < 8} className="mt-2">
            {busy ? '로그인하는 중…' : '로그인'}
          </Button>
        </form>

        {config?.demo && (
          <section aria-labelledby="demo-title" className="mt-auto pt-12">
            <h2 id="demo-title" className="text-xs font-semibold text-muted-foreground">시연 계정</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {DEMO_ACCOUNTS.map(({ id, name }) => (
                <Button key={id} variant="secondary" size="sm" disabled={busy} onClick={() => void enter(() => api.demoLogin(id))}>
                  {name}
                </Button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
