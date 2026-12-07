import { useMemo } from 'react'
import { ArrowRight, Clock, FileSpreadsheet, Loader2, Upload } from 'lucide-react'
import { SeverityBadge, SEVERITY_ORDER } from '@/components/common/severity'
import { Button } from '@/components/ui/button'
import { countStatuses, summarizeRules, todayStats } from '@/domain/summary'
import { duration } from '@/lib/format'
import { useReviewStore } from '@/store/reviewStore'
import { useSessionStore } from '@/store/sessionStore'
import { useSettingsStore } from '@/store/settingsStore'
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
        <div className="flex flex-wrap items-center gap-2" aria-label="심각도별 확인 대상 직원">
          <span className="text-sm text-muted-foreground">확인할 직원 <strong className="text-foreground num">{saved.exceptions.length}</strong>명</span>
          {data.bySeverity.map(({ sev, count }) => <SeverityBadge key={sev} severity={sev} count={count} />)}
          <Button size="sm" onClick={() => setPage('queue')}>예외 큐로 이동 <ArrowRight aria-hidden /></Button>
        </div>
      </div>

      <section aria-labelledby="rules-title" className="flex flex-col gap-4">
        <h3 id="rules-title" className="text-lg font-semibold text-navy">점검 항목별 건수</h3>
        <RuleCards summaries={data.rules} />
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
