import { useEffect, useRef, useState } from 'react'
import { ShieldCheck } from 'lucide-react'
import { ClearDataButton } from '@/components/common/ClearDataButton'
import { TooltipProvider } from '@/components/ui/tooltip'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ExportPage } from '@/features/export/ExportPage'
import { QueuePage } from '@/features/queue/QueuePage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { UploadPage } from '@/features/upload/UploadPage'
import { cn } from '@/lib/utils'
import { useReviewStore } from '@/store/reviewStore'
import { useSessionStore } from '@/store/sessionStore'
import { selectDirty, useSettingsStore } from '@/store/settingsStore'
import { useUiStore, type Page } from '@/store/uiStore'

const NAV: { id: Page; label: string; ready: boolean }[] = [
  { id: 'upload', label: '업로드', ready: true },
  { id: 'dashboard', label: '요약 대시보드', ready: true },
  { id: 'queue', label: '예외 큐', ready: true },
  { id: 'settings', label: '설정', ready: true },
  { id: 'export', label: '내보내기', ready: true },
]

export default function App() {
  const page = useUiStore((s) => s.page)
  const setPage = useUiStore((s) => s.setPage)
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
    <TooltipProvider delayDuration={200}>
      <div className="flex min-h-full flex-col">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:shadow-lg focus:outline-2 focus:outline-ring">
          본문으로 건너뛰기
        </a>
        <header className="border-b bg-background print:hidden">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-6 py-4">
            <h1 className="text-xl font-bold text-navy">급여 대장 예외 큐</h1>
            <div className="flex flex-wrap items-center gap-3">
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <ShieldCheck className="size-4 text-brand" aria-hidden />
                모든 데이터는 이 브라우저에만 저장됩니다
              </p>
              <ClearDataButton onDone={setNotice} />
            </div>
          </div>
          <nav aria-label="주 메뉴" className="mx-auto flex max-w-[1280px] gap-1 px-4">
            {NAV.map((n) => (
              <button
                key={n.id}
                type="button"
                disabled={!n.ready}
                aria-current={page === n.id ? 'page' : undefined}
                onClick={() => setPage(n.id)}
                className={cn(
                  '-mb-px border-b-2 px-4 py-2 text-sm font-medium focus-visible:outline-2 focus-visible:outline-ring',
                  page === n.id ? 'border-brand text-navy' : 'border-transparent text-muted-foreground hover:text-foreground',
                  !n.ready && 'cursor-not-allowed opacity-50 hover:text-muted-foreground',
                )}
              >
                {n.label}
                {n.id === 'settings' && settingsDirty && (
                  <><span className="ml-1 inline-block size-1.5 rounded-full bg-sev-check align-middle" aria-hidden /><span className="sr-only"> (저장하지 않은 변경 있음)</span></>
                )}
                {!n.ready && <span className="sr-only"> (준비 중)</span>}
              </button>
            ))}
          </nav>
        </header>
        <p className="sr-only" role="status" aria-live="polite">{notice}</p>
        <main id="main" className="mx-auto w-full max-w-[1280px] flex-1 px-6 py-8 print:max-w-none print:p-0">
          {notice && (
            <p className="mb-6 rounded-md border border-brand/30 bg-accent px-4 py-2 text-sm print:hidden">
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
    </TooltipProvider>
  )
}
