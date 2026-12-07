import { useState } from 'react'
import { AlertTriangle, ArrowRight, CheckCircle2, Loader2, Play } from 'lucide-react'
import { SeverityBadge, SEVERITY_ORDER } from '@/components/common/severity'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { defaultYear, useSettingsStore } from '@/store/settingsStore'
import { useSessionStore } from '@/store/sessionStore'
import type { SavedSession } from '@/store/persist'
import { useUiStore } from '@/store/uiStore'

/** 3단계: 점검 실행 (업로드한 파일이 있을 때) */
export function RunStep() {
  const uploads = useSessionStore((s) => s.uploads)
  const saved = useSessionStore((s) => s.saved)
  const running = useSessionStore((s) => s.running)
  const runError = useSessionStore((s) => s.runError)
  const storeYear = useSessionStore((s) => s.year)
  const setYear = useSessionStore((s) => s.setYear)
  const runCheck = useSessionStore((s) => s.runCheck)
  const settings = useSettingsStore((s) => s.settings)
  const settingsReady = useSettingsStore((s) => s.hydrated)
  const [confirming, setConfirming] = useState(false)
  const years = Object.keys(settings.years).map(Number).sort((a, b) => b - a)
  // 고른 연도가 설정에서 삭제됐으면 기본 연도로
  const year = storeYear != null && settings.years[storeYear] ? storeYear : defaultYear(settings)

  if (uploads.prev.status !== 'ready' || uploads.curr.status !== 'ready') return null

  const start = async () => {
    if (saved && !confirming) { setConfirming(true); return }
    setConfirming(false)
    setYear(year)
    await runCheck()
  }

  return (
    <div className="flex flex-col gap-6">
      <dl className="grid gap-4 rounded-lg border bg-card p-6 text-sm sm:grid-cols-[auto_1fr]">
        <dt className="font-medium text-muted-foreground">당월 파일</dt>
        <dd>{uploads.curr.file.raw.fileName}</dd>
        <dt className="font-medium text-muted-foreground">전월 파일</dt>
        <dd>{uploads.prev.file.raw.fileName}</dd>
        <dt className="font-medium text-muted-foreground"><label htmlFor="run-year">적용 연도</label></dt>
        <dd className="flex flex-wrap items-center gap-2">
          <select id="run-year" value={year} onChange={(e) => setYear(Number(e.target.value))}
            className="h-9 rounded-md border border-input bg-background px-2 focus-visible:outline-2 focus-visible:outline-ring">
            {years.map((y) => <option key={y} value={y}>{y}년</option>)}
          </select>
          <span className="text-muted-foreground">
            최저시급 {settings.years[year]?.minHourlyWage.toLocaleString()}원 등 이 연도의 요율·기준을 적용합니다.
          </span>
        </dd>
      </dl>

      {runError && (
        <Alert variant="destructive" role="alert">
          <AlertTriangle aria-hidden />
          <AlertTitle>점검하지 못했습니다</AlertTitle>
          <AlertDescription>{runError}</AlertDescription>
        </Alert>
      )}

      {confirming && (
        <Alert role="alertdialog" aria-labelledby="overwrite-title" className="border-sev-check bg-sev-check-bg">
          <AlertTriangle className="text-sev-check" aria-hidden />
          <AlertTitle id="overwrite-title">이전 점검 결과를 바꿀까요?</AlertTitle>
          <AlertDescription>
            <p>새로 점검하면 이전 결과와 승인·보류·메모 등 처리 상태가 모두 지워집니다.</p>
            <div className="mt-2 flex gap-2">
              <Button size="sm" onClick={() => void start()} autoFocus>새로 점검</Button>
              <Button size="sm" variant="outline" onClick={() => setConfirming(false)}>취소</Button>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {!confirming && (
        <div>
          <Button size="lg" onClick={() => void start()} disabled={running || !settingsReady}>
            {running ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />}
            {running ? '점검 중…' : '점검 실행'}
          </Button>
        </div>
      )}
    </div>
  )
}

/** 점검 결과 요약 — 자세한 내용은 요약 대시보드 */
export function RunSummary({ saved }: { saved: SavedSession }) {
  const setPage = useUiStore((st) => st.setPage)
  const skipped = saved.ruleRuns.filter((r) => r.status !== 'ran').length
  return (
    <section aria-labelledby="summary-title" className="flex flex-col gap-4 rounded-lg border bg-card p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 id="summary-title" className="flex items-center gap-2 text-lg font-semibold text-navy">
            <CheckCircle2 className="size-5 text-brand" aria-hidden /> 점검 완료 — 확인할 직원 {saved.exceptions.length}명
          </h3>
          <p className="text-sm text-muted-foreground">
            {saved.curr.fileName} ↔ {saved.prev.fileName} · {saved.year}년 기준 · {new Date(saved.ranAt).toLocaleString('ko-KR')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="심각도별 인원">
          {SEVERITY_ORDER.map((sev) => (
            <SeverityBadge key={sev} severity={sev} count={saved.exceptions.filter((e) => e.severity === sev).length} />
          ))}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        R1~R6 중 {6 - skipped}개 규칙을 점검했습니다{skipped ? `(${skipped}개는 열이 없거나 꺼져 있어 건너뜀)` : ''}. 결과는 이 브라우저에 저장되어 새로고침해도 유지됩니다.
      </p>
      <div>
        <Button onClick={() => setPage('dashboard')}>요약 대시보드 보기 <ArrowRight aria-hidden /></Button>
      </div>
    </section>
  )
}
