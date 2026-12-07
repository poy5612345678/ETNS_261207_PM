import { useEffect, useRef, useState } from 'react'
import { Loader2, LogOut, ShieldCheck, UserRound } from 'lucide-react'
import { ClearDataButton } from '@/components/common/ClearDataButton'
import { APP_NAME, Wordmark } from '@/components/common/Wordmark'
import { TooltipProvider } from '@/components/ui/tooltip'
import { LoginPage } from '@/features/auth/LoginPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { ExportPage } from '@/features/export/ExportPage'
import { QueuePage } from '@/features/queue/QueuePage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { UpdatesPage } from '@/features/updates/UpdatesPage'
import { UploadPage } from '@/features/upload/UploadPage'
import { pendingConfirmed } from '@/domain/config/updates'
import { countNewSince } from '@/domain/news'
import { sessionFingerprint } from '@/domain/sync'
import { SyncBadge } from '@/components/common/SyncBadge'
import { NEWS_POLL_MS, useNewsStore } from '@/store/newsStore'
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
  { id: 'updates', label: '최근 변동 이슈' },
  { id: 'settings', label: '설정' },
  { id: 'export', label: '내보내기' },
]

export default function App() {
  const user = useAuthStore((s) => s.user)
  const checking = useAuthStore((s) => s.checking)
  const init = useAuthStore((s) => s.init)
  useEffect(() => { void init() }, [init])
  if (checking) {
    return (
      <p role="status" className="flex min-h-full items-center justify-center gap-2 text-muted-foreground">
        <Loader2 className="size-5 animate-spin" aria-hidden /> 로그인 상태를 확인하는 중…
      </p>
    )
  }
  return (
    <TooltipProvider delayDuration={200}>
      {user ? <AppShell user={user} /> : <LoginPage />}
    </TooltipProvider>
  )
}

/** 저장 위치 안내 문구 */
function storageNote(shared: boolean) {
  return shared ? '급여 원본은 이 브라우저에만 · 설정·처리 기록은 공유 저장' : '모든 데이터는 이 브라우저에만 저장됩니다'
}

function AppShell({ user }: { user: string }) {
  const page = useUiStore((s) => s.page)
  const setPage = useUiStore((s) => s.setPage)
  const logout = useAuthStore((s) => s.logout)
  const shared = useAuthStore((s) => s.shared)
  const hydrate = useSessionStore((s) => s.hydrate)
  const hydrateReviews = useReviewStore((s) => s.hydrate)
  const reviews = useReviewStore((s) => s.reviews)
  const hydrateSettings = useSettingsStore((s) => s.hydrate)
  const settingsDirty = useSettingsStore(selectDirty)
  // 메뉴 배지: 확정됐지만 저장된 설정에 아직 반영하지 않은 변동 수
  const savedSettings = useSettingsStore((s) => s.settings)
  const unappliedUpdates = useSettingsStore((s) => s.hydrated) ? pendingConfirmed(savedSettings).length : 0
  // 메뉴 배지: 아직 결정하지 않은 건(대기·검토중) 수
  const remaining = useSessionStore((s) => s.saved?.exceptions)?.filter((e) => {
    const st = reviews[e.key]?.status ?? 'pending'
    return st === 'pending' || st === 'reviewing'
  }).length ?? 0
  useEffect(() => { void hydrate(); void hydrateReviews(); void hydrateSettings() }, [hydrate, hydrateReviews, hydrateSettings])

  // 공유 저장소: 지금 급여 대장 쌍의 지문으로 처리 기록을 맞춘다
  const saved = useSessionStore((s) => s.saved)
  const reviewsReady = useReviewStore((s) => s.hydrated)
  const syncRemote = useReviewStore((s) => s.syncRemote)
  useEffect(() => {
    if (!reviewsReady) return
    let alive = true
    void (async () => {
      const fp = saved ? await sessionFingerprint(saved.prev, saved.curr, saved.year) : null
      if (alive) void syncRemote(fp)
    })()
    return () => { alive = false }
  }, [saved, reviewsReady, syncRemote])
  // 다른 PC의 변경: 30초마다, 탭으로 돌아왔을 때 다시 받는다
  useEffect(() => {
    if (!shared) return
    const pull = () => {
      if (document.hidden) return
      const r = useReviewStore.getState()
      if (r.hydrated && r.sessionFp) void r.syncRemote(r.sessionFp)
      if (useSettingsStore.getState().hydrated) void useSettingsStore.getState().pullRemote()
    }
    const timer = window.setInterval(pull, 30_000)
    document.addEventListener('visibilitychange', pull)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', pull) }
  }, [shared])
  // 공식 소식: 처음 한 번, 그 뒤 10분마다, 탭으로 돌아왔을 때 오래됐으면 다시 확인
  const fetchNews = useNewsStore((s) => s.fetchNews)
  const loadSeen = useNewsStore((s) => s.loadSeen)
  useEffect(() => {
    void loadSeen()
    void fetchNews()
    const timer = window.setInterval(() => { if (!document.hidden) void fetchNews() }, NEWS_POLL_MS)
    const onVisible = () => {
      const at = useNewsStore.getState().fetchedAt
      if (!document.hidden && (!at || Date.now() - Date.parse(at) > NEWS_POLL_MS)) void fetchNews()
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', onVisible) }
  }, [fetchNews, loadSeen])
  const newsItems = useNewsStore((s) => s.items)
  const newsSeen = useNewsStore((s) => s.lastSeen)
  const newsSeenLoaded = useNewsStore((s) => s.seenLoaded)
  const newNews = newsSeenLoaded && page !== 'updates' ? countNewSince(newsItems, newsSeen) : 0
  const [notice, setNotice] = useState('')
  const goHome = () => { setPage('upload'); window.scrollTo({ top: 0 }) }

  // 화면을 바꾸면 탭 제목을 맞추고, 새 화면의 제목으로 포커스를 옮긴다(처음 열 때는 제외)
  const first = useRef(true)
  useEffect(() => {
    const label = NAV.find((n) => n.id === page)?.label
    document.title = `${label} · ${APP_NAME}`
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
            {/* 로고를 누르면 홈(첫 화면)으로: 열린 패널은 닫히고 맨 위로 */}
            <a href="/" aria-label={`${APP_NAME} 홈으로`} title="홈으로"
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return // 새 탭 열기는 브라우저에 맡김
                e.preventDefault()
                goHome()
              }}
              className="block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring">
              <Wordmark />
            </a>
          </h1>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
            <p className="hidden items-center gap-1.5 text-muted-foreground lg:flex">
              <ShieldCheck className="size-4 text-brand" aria-hidden />
              {storageNote(shared)}
            </p>
            {shared && <SyncBadge />}
            <span className="flex items-center gap-1.5"><UserRound className="size-5" aria-hidden /> 관리자 <span className="text-muted-foreground">({user})</span></span>
            <button type="button" onClick={() => void logout()}
              className="flex items-center gap-1 rounded-sm font-semibold hover:text-brand focus-visible:outline-2 focus-visible:outline-ring">
              <LogOut className="size-5" aria-hidden /> 로그아웃
            </button>
            <ClearDataButton onDone={setNotice} />
          </div>
        </div>
        {/* 좁은 화면: 가로 메뉴 */}
        <SideNav page={page} setPage={setPage} settingsDirty={settingsDirty} remaining={remaining} updates={unappliedUpdates} news={newNews} className="flex gap-1 overflow-x-auto border-t px-4 md:hidden" horizontal />
      </header>

      <div className="mx-auto flex w-full max-w-[1440px] flex-1">
        <aside className="hidden w-44 shrink-0 border-r pt-10 md:block print:hidden">
          <SideNav page={page} setPage={setPage} settingsDirty={settingsDirty} remaining={remaining} updates={unappliedUpdates} news={newNews} className="sticky top-24 flex flex-col gap-1 pl-6" />
        </aside>

        <p className="sr-only" role="status" aria-live="polite">{notice}</p>
        <main id="main" className="min-w-0 flex-1 px-6 py-8 md:px-8 print:p-0">
          <p className="mb-6 flex items-center gap-1.5 text-sm text-muted-foreground lg:hidden print:hidden">
            <ShieldCheck className="size-4 text-brand" aria-hidden /> {storageNote(shared)}
          </p>
          {notice && (
            <p className="mb-6 rounded-md border border-brand-bright/40 bg-accent px-4 py-2 text-sm print:hidden">
              {notice} <button type="button" className="ml-2 underline focus-visible:outline-2 focus-visible:outline-ring" onClick={() => setNotice('')}>닫기</button>
            </p>
          )}
          {page === 'upload' && <UploadPage />}
          {page === 'dashboard' && <DashboardPage />}
          {page === 'queue' && <QueuePage />}
          {page === 'updates' && <UpdatesPage />}
          {page === 'settings' && <SettingsPage />}
          {page === 'export' && <ExportPage />}
        </main>
      </div>
    </div>
  )
}

function SideNav({ page, setPage, settingsDirty, remaining, updates, news, className, horizontal = false }: {
  page: Page; setPage(p: Page): void; settingsDirty: boolean; remaining: number; updates: number; news: number; className?: string; horizontal?: boolean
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
            {n.id === 'queue' && remaining > 0 && (
              <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-brand px-1.5 align-[2px] text-xs font-bold text-white num">
                {remaining}<span className="sr-only">건 남음</span>
              </span>
            )}
            {n.id === 'updates' && news > 0 && (
              <span className="ml-1.5 inline-flex items-center rounded-full bg-sev-high px-1.5 align-[2px] text-[11px] font-bold text-white">
                N<span className="sr-only"> 새 소식 {news}건</span>
              </span>
            )}
            {n.id === 'updates' && updates > 0 && (
              <span className="ml-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-sev-check px-1.5 align-[2px] text-xs font-bold text-white num">
                {updates}<span className="sr-only">건 미반영</span>
              </span>
            )}
            {n.id === 'settings' && settingsDirty && (
              <><span className="ml-1.5 inline-block size-1.5 rounded-full bg-sev-check align-middle" aria-hidden /><span className="sr-only"> (저장하지 않은 변경 있음)</span></>
            )}
          </button>
        )
      })}
    </nav>
  )
}
