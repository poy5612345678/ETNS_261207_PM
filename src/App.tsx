import { useEffect, useRef, useState } from 'react'
import { LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { ClearDataButton } from '@/components/common/ClearDataButton'
import { Wordmark } from '@/components/common/Wordmark'
import { TooltipProvider } from '@/components/ui/tooltip'
import { LoginPage } from '@/features/auth/LoginPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ExportPage } from '@/features/export/ExportPage'
import { QueuePage } from '@/features/queue/QueuePage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { UploadPage } from '@/features/upload/UploadPage'
import { cn } from '@/lib/utils'
import { useAuthStore } from '@/store/authStore'
import { useReviewStore } from '@/store/reviewStore'
import { useSessionStore } from '@/store/sessionStore'
import { selectDirty, useSettingsStore } from '@/store/settingsStore'
import { useUiStore, type Page } from '@/store/uiStore'

const NAV: { id: Page; label: string }[] = [
  { id: 'upload', label: '업로드' },
  { id: 'dashboard', label: '요약 대시보드' },
  { id: 'queue', label: '예외 큐' },
  { id: 'settings', label: '설정' },
  { id: 'export', label: '내보내기' },
]

export default function App() {
  const user = useAuthStore((s) => s.user)
  return (
    <TooltipProvider delayDuration={200}>
      {user ? <AppShell user={user} /> : <LoginPage />}
    </TooltipProvider>
  )
}

function AppShell({ user }: { user: string }) {
  const page = useUiStore((s) => s.page)
  const setPage = useUiStore((s) => s.setPage)
  const logout = useAuthStore((s) => s.logout)
  const hydrate = useSessionStore((s) => s.hydrate)
  const hydrateReviews = useReviewStore((s) => s.hydrate)
  const hydrateSettings = useSettingsStore((s) => s.hydrate)
  const settingsDirty = useSettingsStore(selectDirty)
  useEffect(() => { void hydrate(); void hydrateReviews(); void hydrateSettings() }, [hydrate, hydrateReviews, hydrateSettings])
  const [notice, setNotice] = useState('')

  // 화면을 바꾸면 탭 제목을 맞추고, 새 화면의 제목으로 포커스를 옮긴다(처음 열 때는 제외)
  const first = useRef(true)
  useEffect(() => {
    const label = NAV.find((n) => n.id === page)?.label
    document.title = `${label} · 급여 대장 예외 큐`
    if (first.current) { first.current = false; return }
    requestAnimationFrame(() => {
      const h = document.querySelector<HTMLElement>('main h2')
      if (h) { h.tabIndex = -1; h.focus({ preventScroll: false }) }
    })
  }, [page])

  return (
    <div className="flex min-h-full flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:shadow-lg focus:outline-2 focus:outline-ring">
        본문으로 건너뛰기
      </a>

      <header className="sticky top-0 z-30 bg-background shadow-[0_2px_8px_rgba(0,0,0,0.06)] print:hidden">
        <div className="mx-auto flex min-h-16 max-w-[1440px] flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-2">
          <h1 className="text-2xl">
            <button type="button" onClick={() => setPage('upload')} className="rounded-sm focus-visible:outline-2 focus-visible:outline-ring" aria-label="급여 대장 예외 큐 — 처음 화면으로">
              <Wordmark />
            </button>
          </h1>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <p className="hidden items-center gap-1.5 text-muted-foreground lg:flex">
              <ShieldCheck className="size-4 text-brand" aria-hidden />
              모든 데이터는 이 브라우저에만 저장됩니다
            </p>
            <span className="flex items-center gap-1.5"><UserRound className="size-5" aria-hidden /> 관리자 <span className="text-muted-foreground">({user})</span></span>
            <button type="button" onClick={logout}
              className="flex items-center gap-1 rounded-sm font-semibold hover:text-brand focus-visible:outline-2 focus-visible:outline-ring">
              <LogOut className="size-5" aria-hidden /> 로그아웃
            </button>
            <ClearDataButton onDone={setNotice} />
          </div>
        </div>
        {/* 좁은 화면: 가로 메뉴 */}
        <SideNav page={page} setPage={setPage} settingsDirty={settingsDirty} className="flex gap-1 overflow-x-auto border-t px-4 md:hidden" horizontal />
      </header>

      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        <aside className="hidden w-44 shrink-0 border-r pt-10 md:block print:hidden">
          <SideNav page={page} setPage={setPage} settingsDirty={settingsDirty} className="sticky top-24 flex flex-col gap-1 pl-6" />
        </aside>

        <p className="sr-only" role="status" aria-live="polite">{notice}</p>
        <main id="main" className="min-w-0 flex-1 px-6 py-8 md:px-8 print:p-0">
          <p className="mb-6 flex items-center gap-1.5 text-sm text-muted-foreground lg:hidden print:hidden">
            <ShieldCheck className="size-4 text-brand" aria-hidden /> 모든 데이터는 이 브라우저에만 저장됩니다
          </p>
          {notice && (
            <p className="mb-6 rounded-md border border-brand-bright/40 bg-accent px-4 py-2 text-sm print:hidden">
              {notice} <button type="button" className="ml-2 underline focus-visible:outline-2 focus-visible:outline-ring" onClick={() => setNotice('')}>닫기</button>
            </p>
          )}
          {page === 'upload' && <UploadPage />}
          {page === 'dashboard' && <DashboardPage />}
          {page === 'queue' && <QueuePage />}
          {page === 'settings' && <SettingsPage />}
          {page === 'export' && <ExportPage />}
        </main>
      </div>
    </div>
  )
}

function SideNav({ page, setPage, settingsDirty, className, horizontal = false }: {
  page: Page; setPage(p: Page): void; settingsDirty: boolean; className?: string; horizontal?: boolean
}) {
  return (
    <nav aria-label="주 메뉴" className={className}>
      {NAV.map((n) => {
        const active = page === n.id
        return (
          <button
            key={n.id}
            type="button"
            aria-current={active ? 'page' : undefined}
            onClick={() => setPage(n.id)}
            className={cn(
              'relative whitespace-nowrap rounded-sm text-left text-[16px] font-bold transition-colors focus-visible:outline-2 focus-visible:outline-ring',
              horizontal ? 'px-3 py-2.5' : 'py-2',
              active ? 'text-brand' : 'text-foreground hover:text-brand',
            )}
          >
            {/* 선택 표시: 세로 메뉴는 왼쪽 막대, 가로 메뉴는 아래 막대 (색만으로 구분하지 않도록) */}
            {active && (
              <span aria-hidden className={cn('absolute bg-brand-bright', horizontal ? 'inset-x-2 bottom-0 h-0.5' : '-left-6 top-1.5 bottom-1.5 w-1 rounded-r')} />
            )}
            {n.label}
            {n.id === 'settings' && settingsDirty && (
              <><span className="ml-1.5 inline-block size-1.5 rounded-full bg-sev-check align-middle" aria-hidden /><span className="sr-only"> (저장하지 않은 변경 있음)</span></>
            )}
          </button>
        )
      })}
    </nav>
  )
}
