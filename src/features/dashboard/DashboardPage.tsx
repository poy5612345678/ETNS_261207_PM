import { useMemo } from 'react'
import { ArrowRight, Clock, FileSpreadsheet, Loader2, Upload } from 'lucide-react'
import { SEVERITY_META, SEVERITY_ORDER } from '@/components/common/severity'
import { DEFAULT_QUERY, type QueueQuery } from '@/domain/queueFilter'
import { Button } from '@/components/ui/button'
import { countStatuses, summarizeRules, todayStats } from '@/domain/summary'
import { duration } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useReviewStore } from '@/store/reviewStore'
import { useSessionStore } from '@/store/sessionStore'
import { useSettingsStore } from '@/store/settingsStore'
import { useQueueStore } from '@/store/queueStore'
import { useUiStore } from '@/store/uiStore'
import { RuleCards } from './RuleCards'
import { StatusDonut } from './StatusDonut'
import { TopChangeChart, buildTopChanges } from './TopChangeChart'

export function DashboardPage() {
  const hydrated = useSessionStore((s) => s.hydrated)
  const saved = useSessionStore((s) => s.saved)
  const reviewsHydrated = useReviewStore((s) => s.hydrated)
  const reviews = useReviewStore((s) => s.reviews)
  const currentThreshold = useSettingsStore((s) => s.settings.rules.r1.threshold)
  const setPage = useUiStore((s) => s.setPage)
  // 대시보드에서 누른 조건으로 예외 큐를 연다 (다른 조건은 초기화)
  const openQueue = (patch: Partial<Omit<QueueQuery, 'sort'>> = {}) => {
    useQueueStore.setState({ query: { ...DEFAULT_QUERY, ...patch }, openKey: null })
    setPage('queue')
  }

  const data = useMemo(() => {
    if (!saved) return null
    return {
      rules: summarizeRules(saved.exceptions, saved.ruleRuns),
      statuses: countStatuses(saved.exceptions, reviews),
      today: todayStats(reviews),
      top: buildTopChanges(saved.changeRates, saved.prev, saved.curr),
      bySeverity: SEVERITY_ORDER.map((sev) => ({ sev, count: saved.exceptions.filter((e) => e.severity === sev).length })),
    }
  }, [saved, reviews])

  if (!hydrated || !reviewsHydrated) {
    return (
      <p role="status" className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> 점검 결과를 불러오는 중…
      </p>
    )
  }

  if (!saved || !data) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed px-6 py-16 text-center">
        <FileSpreadsheet className="size-10 text-muted-foreground" aria-hidden />
        <div>
          <h2 className="text-lg font-semibold text-navy">아직 점검 결과가 없습니다</h2>
          <p className="mt-1 text-sm text-muted-foreground">당월·전월 급여 대장을 올리고 점검을 실행하면 요약이 여기에 나옵니다.</p>
        </div>
        <Button onClick={() => setPage('upload')}><Upload aria-hidden /> 급여 대장 올리기</Button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-navy">요약 대시보드</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {saved.curr.fileName} ↔ {saved.prev.fileName} · {saved.year}년 기준 · {new Date(saved.ranAt).toLocaleString('ko-KR')} 점검
          </p>
        </div>
        <Button onClick={() => openQueue()}>예외 큐로 이동 <ArrowRight aria-hidden /></Button>
      </div>

      <KpiTiles
        total={saved.exceptions.length}
        remaining={data.statuses.pending + data.statuses.reviewing}
        done={data.statuses.approved + data.statuses.onHold}
        high={data.bySeverity.find((b) => b.sev === 'high')?.count ?? 0}
        onOpen={openQueue}
      />

      <section aria-labelledby="rules-title" className="flex flex-col gap-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="rules-title" className="text-lg font-semibold text-navy">점검 항목별 건수</h3>
          <p className="text-sm text-muted-foreground">카드를 누르면 해당 항목만 예외 큐에서 봅니다</p>
        </div>
        <RuleCards summaries={data.rules} onOpen={(rule) => openQueue({ rule })} />
      </section>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div className="flex flex-col gap-6">
          <section aria-labelledby="status-title" className="flex flex-col gap-4 rounded-lg border bg-card p-6 shadow-xs">
            <h3 id="status-title" className="text-lg font-semibold text-navy">처리 현황</h3>
            <StatusDonut counts={data.statuses} />
          </section>

          <section aria-labelledby="today-title" className="flex flex-col gap-4 rounded-lg border bg-card p-6 shadow-xs">
            <h3 id="today-title" className="flex items-center gap-2 text-lg font-semibold text-navy">
              <Clock className="size-5 text-brand" aria-hidden /> 오늘 처리
            </h3>
            <dl className="grid grid-cols-2 gap-4">
              <div>
                <dt className="text-sm text-muted-foreground">처리한 건수</dt>
                <dd className="text-3xl font-bold text-navy num">{data.today.count}<span className="ml-1 text-sm font-normal text-muted-foreground">건</span></dd>
              </div>
              <div>
                <dt className="text-sm text-muted-foreground">평균 처리 시간</dt>
                <dd className="text-3xl font-bold text-navy num">{data.today.avgMs == null ? '—' : duration(data.today.avgMs)}</dd>
              </div>
            </dl>
            {data.today.count === 0 && (
              <p className="text-sm text-muted-foreground">오늘 승인·보류한 건이 아직 없습니다. 처리 시간은 상세 패널을 연 때부터 승인·보류까지 자동 기록됩니다(탭을 벗어난 시간 제외).</p>
            )}
          </section>
        </div>

        <section aria-labelledby="top-title" className="flex flex-col gap-4 rounded-lg border bg-card p-6 shadow-xs">
          <div>
            <h3 id="top-title" className="text-lg font-semibold text-navy">총지급액 변동률 상위 10명</h3>
            <p className="text-sm text-muted-foreground">전월과 비교할 수 있는 직원 중 |변동률|이 큰 순서</p>
          </div>
          <TopChangeChart rows={data.top} threshold={saved.settingsUsed?.rules.r1.threshold ?? currentThreshold} />
        </section>
      </div>
    </div>
  )
}

/** 상단 핵심 숫자 4개. 누르면 그 조건으로 예외 큐를 연다 */
function KpiTiles({ total, remaining, done, high, onOpen }: {
  total: number; remaining: number; done: number; high: number
  onOpen(patch?: Partial<Omit<QueueQuery, 'sort'>>): void
}) {
  const pct = total ? Math.round((done / total) * 100) : 0
  const HighIcon = SEVERITY_META.high.icon
  const tiles = [
    { label: '확인할 직원', value: total, unit: '명', onClick: () => onOpen() },
    { label: '남은 건 (대기·검토중)', value: remaining, unit: '건', onClick: () => onOpen({ status: 'pending' }), emphasis: remaining > 0 },
    { label: '심각 건', value: high, unit: '건', onClick: () => onOpen({ severity: 'high' }), icon: high > 0 },
  ]
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" aria-label="핵심 지표">
      {tiles.map((t) => (
        <li key={t.label}>
          <button type="button" onClick={t.onClick}
            className="group flex h-full w-full flex-col gap-1 rounded-lg border bg-card p-4 text-left shadow-xs transition-colors hover:border-brand-bright focus-visible:outline-2 focus-visible:outline-ring">
            <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
              {t.icon && <HighIcon className="size-4 text-sev-high" aria-hidden />}{t.label}
            </span>
            <span className={cn('text-3xl font-bold num', t.emphasis ? 'text-brand' : 'text-navy')}>
              {t.value}<span className="ml-1 text-sm font-normal text-muted-foreground">{t.unit}</span>
            </span>
            <span className="text-xs text-muted-foreground group-hover:text-brand">예외 큐에서 보기 →</span>
          </button>
        </li>
      ))}
      <li className="flex flex-col gap-2 rounded-lg border bg-card p-4 shadow-xs">
        <span className="text-sm text-muted-foreground">처리 완료율 (승인·보류)</span>
        <span className="text-3xl font-bold text-navy num">{pct}<span className="ml-0.5 text-sm font-normal text-muted-foreground">%</span></span>
        <div className="h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="처리 완료율" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-brand-bright" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs text-muted-foreground num">{done} / {total}건</span>
      </li>
    </ul>
  )
}
