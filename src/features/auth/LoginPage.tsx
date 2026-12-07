import { useEffect, useRef, useState } from 'react'
import { Loader2, Lock, LogIn, ShieldCheck, User } from 'lucide-react'
import { APP_NAME, Wordmark } from '@/components/common/Wordmark'
import { Button } from '@/components/ui/button'
import { useAuthStore } from '@/store/authStore'

/** 관리자 로그인 화면. 앱에 들어가기 전에 보인다 */
export function LoginPage() {
  const login = useAuthStore((s) => s.login)
  const shared = useAuthStore((s) => s.shared)
  const [id, setId] = useState('')
  const [pw, setPw] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const idRef = useRef<HTMLInputElement>(null)
  const pwRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    document.title = `로그인 · ${APP_NAME}`
    idRef.current?.focus()
  }, [])

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    const message = await login(id, pw)
    setBusy(false)
    if (message) {
      setError(message)
      setPw('')
      // 아이디가 비었으면 아이디로, 아니면 비밀번호로
      ;(id.trim() ? pwRef : idRef).current?.focus()
    }
  }

  const inputCls =
    'h-11 w-full rounded-md border border-input bg-background pl-10 pr-3 text-[15px] placeholder:text-muted-foreground/70 focus-visible:border-brand-bright focus-visible:outline-2 focus-visible:outline-ring/40'

  return (
    <div className="flex min-h-full flex-col bg-[#f7f7f7]">
      <header className="border-b bg-background shadow-[0_2px_6px_rgba(0,0,0,0.04)]">
        <div className="mx-auto flex h-16 max-w-[1280px] items-center px-6">
          <Wordmark className="text-2xl" />
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <div className="w-full max-w-[400px] rounded-lg border bg-card p-8 shadow-[0_4px_16px_rgba(0,0,0,0.06)]">
          <div className="mb-6 text-center">
            <h1 className="text-xl font-bold text-navy">관리자 로그인</h1>
            <p className="mt-1 text-sm text-muted-foreground">관리자 계정으로만 이용할 수 있습니다.</p>
          </div>

          <form onSubmit={(e) => void onSubmit(e)} className="flex flex-col gap-4" noValidate>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-id" className="text-sm font-semibold">아이디</label>
              <div className="relative">
                <User className="pointer-events-none absolute left-3 top-3 size-5 text-muted-foreground" aria-hidden />
                <input ref={idRef} id="login-id" name="username" autoComplete="username" value={id}
                  onChange={(e) => { setId(e.target.value); setError(null) }}
                  aria-invalid={!!error || undefined} aria-describedby={error ? 'login-error' : undefined}
                  className={inputCls} placeholder="아이디" />
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="login-pw" className="text-sm font-semibold">비밀번호</label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-3 size-5 text-muted-foreground" aria-hidden />
                <input ref={pwRef} id="login-pw" name="password" type="password" autoComplete="current-password" value={pw}
                  onChange={(e) => { setPw(e.target.value); setError(null) }}
                  aria-invalid={!!error || undefined} aria-describedby={error ? 'login-error' : undefined}
                  className={inputCls} placeholder="비밀번호" />
              </div>
            </div>

            <p id="login-error" role="alert" className="min-h-5 text-sm font-medium text-sev-high">{error ?? ''}</p>

            <Button type="submit" size="lg" disabled={busy} className="h-11 text-base font-semibold">
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <LogIn aria-hidden />} 로그인
            </Button>
          </form>

          <p className="mt-6 flex items-start gap-2 border-t pt-4 text-xs leading-relaxed text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
            {shared
              ? '급여 원본은 이 브라우저에만 저장되고, 설정과 처리 기록(승인·보류·메모)은 로그인한 관리자끼리 공유됩니다. 로그인 상태는 이 탭을 닫으면 해제됩니다.'
              : '모든 데이터는 이 브라우저에만 저장됩니다. 로그인 상태는 이 탭을 닫으면 해제됩니다.'}
          </p>
        </div>
      </main>
    </div>
  )
}
