import { useMemo, useState } from 'react'
import { Download, FileSpreadsheet, Loader2, Printer, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  buildExceptionRows, buildRuleRows, buildSummaryRows, buildExportBook, EXCEPTION_HEADER, exportFileName, localDateTime, type ExportSource,
} from '@/domain/export'
import type { CloseRecord } from '@/domain/close'
import { countStatuses } from '@/domain/summary'
import { downloadWorkbook } from '@/lib/xlsx'
import { useCloseStore } from '@/store/closeStore'
import { useReviewStore } from '@/store/reviewStore'
import { useSessionStore } from '@/store/sessionStore'
import { useUiStore } from '@/store/uiStore'

const col = (name: (typeof EXCEPTION_HEADER)[number]) => EXCEPTION_HEADER.indexOf(name)

export function ExportPage() {
  const hydrated = useSessionStore((s) => s.hydrated)
  const saved = useSessionStore((s) => s.saved)
  const reviewsHydrated = useReviewStore((s) => s.hydrated)
  const reviews = useReviewStore((s) => s.reviews)
  const closeRecord = useCloseStore((s) => s.record)
  const audit = useCloseStore((s) => s.audit)
  const setPage = useUiStore((s) => s.setPage)
  const [announce, setAnnounce] = useState('')
  const [error, setError] = useState<string | null>(null)

  const src: ExportSource | null = useMemo(() => saved && ({
    exceptions: saved.exceptions, ruleRuns: saved.ruleRuns, year: saved.year, ranAt: saved.ranAt,
    currFileName: saved.curr.fileName, prevFileName: saved.prev.fileName,
  }), [saved])

  if (!hydrated || !reviewsHydrated) {
    return <p role="status" className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden /> 불러오는 중…</p>
  }
  if (!saved || !src) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed px-6 py-16 text-center">
        <FileSpreadsheet className="size-10 text-muted-foreground" aria-hidden />
        <div>
          <h2 className="text-lg font-semibold text-navy">내보낼 점검 결과가 없습니다</h2>
          <p className="mt-1 text-sm text-muted-foreground">급여 대장을 올리고 점검을 실행하면 예외 목록을 엑셀로 받거나 요약을 인쇄할 수 있습니다.</p>
        </div>
        <Button onClick={() => setPage('upload')}><Upload aria-hidden /> 급여 대장 올리기</Button>
      </div>
    )
  }

  const statuses = countStatuses(saved.exceptions, reviews)
  const undecided = statuses.pending + statuses.reviewing

  const onExcel = () => {
    setError(null)
    try {
      const name = exportFileName()
      downloadWorkbook(buildExportBook(src, reviews, new Date(), { record: closeRecord, audit }), name)
      setAnnounce(`${name} 파일을 만들었습니다. 브라우저의 다운로드 폴더를 확인하세요.`)
    } catch {
      setError('엑셀 파일을 만들지 못했습니다. 다시 시도하세요.')
    }
  }

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-6 print:hidden">
        <div>
          <h2 className="text-2xl font-bold text-navy">내보내기</h2>
          <p className="mt-1 text-sm text-muted-foreground">파일은 이 브라우저 안에서 만들어 바로 내려받습니다. 서버로 보내지 않습니다.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <section aria-labelledby="excel-title" className="flex flex-col gap-3 rounded-lg border bg-card p-6 shadow-xs">
            <h3 id="excel-title" className="flex items-center gap-2 text-lg font-semibold text-navy"><FileSpreadsheet className="size-5 text-brand" aria-hidden /> 엑셀로 내보내기</h3>
            <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li><strong className="text-foreground">예외 목록</strong>: 직원 {saved.exceptions.length}명 — 걸린 규칙·이유와 계산식, 상태, 원인, 메모, 처리 시간, 처리 일시</li>
              <li><strong className="text-foreground">요약</strong>: 파일·연도·점검 일시, 심각도·처리 상태별 건수</li>
              <li><strong className="text-foreground">규칙별 결과</strong>: 규칙마다 점검 여부와 걸린 직원 수</li>
              <li><strong className="text-foreground">감사 기록</strong>: 누가 언제 상태·원인·메모를 바꿨는지, 마감·해제 이력 ({audit.length}건)</li>
            </ul>
            <p className="text-sm">{closeRecord ? `점검 마감됨 (${localDateTime(closeRecord.closedAt)}) — 확정된 결과입니다.` : '아직 마감 전입니다. 예외 큐에서 모두 처리한 뒤 마감하면 결과가 잠깁니다.'}</p>
            {undecided > 0 && <p className="text-sm text-sev-check">아직 처리하지 않은 {undecided}건도 현재 상태(대기·검토중)로 들어갑니다.</p>}
            <div><Button onClick={onExcel}><Download aria-hidden /> 엑셀 파일 받기</Button></div>
            {error && <p role="alert" className="text-sm text-sev-high">{error}</p>}
          </section>

          <section aria-labelledby="print-title" className="flex flex-col gap-3 rounded-lg border bg-card p-6 shadow-xs">
            <h3 id="print-title" className="flex items-center gap-2 text-lg font-semibold text-navy"><Printer className="size-5 text-brand" aria-hidden /> 요약 인쇄</h3>
            <p className="text-sm text-muted-foreground">아래 요약을 A4 가로로 인쇄합니다. 인쇄 창에서 &ldquo;PDF로 저장&rdquo;을 고르면 PDF로 받을 수 있습니다.</p>
            <div><Button variant="outline" onClick={() => window.print()}><Printer aria-hidden /> 인쇄하기</Button></div>
          </section>
        </div>
        <p className="sr-only" role="status" aria-live="polite">{announce}</p>
        {announce && <p className="-mt-3 text-sm text-brand" aria-hidden>{announce}</p>}

        <h3 className="text-lg font-semibold text-navy">인쇄 미리보기</h3>
      </div>

      <PrintSummary src={src} reviews={reviews} closeRecord={closeRecord} />
    </div>
  )
}

function PrintSummary({ src, reviews, closeRecord }: { src: ExportSource; reviews: Parameters<typeof buildExceptionRows>[1]; closeRecord: CloseRecord | null }) {
  // 출력 시각: 미리보기를 연 때 한 번 정한다
  const [now] = useState(() => new Date())
  const summary = buildSummaryRows(src, reviews, now, { record: closeRecord, audit: [] }).filter(([k]) => k !== '안내')
  const rules = buildRuleRows(src.exceptions, src.ruleRuns)
  const rows = buildExceptionRows(src.exceptions, reviews)
  const th = 'border-b-2 border-foreground/70 px-2 py-1.5 text-left font-semibold'
  const td = 'border-b px-2 py-1.5 align-top'

  return (
    <article aria-label="인쇄용 요약" className="print-area flex flex-col gap-6 rounded-lg border bg-white p-8 text-[13px] text-black shadow-xs print:rounded-none print:border-0 print:p-0 print:shadow-none">
      <header className="flex flex-wrap items-end justify-between gap-2 border-b-2 border-black pb-3">
        <div>
          <p className="text-xl font-bold">급여 대장 예외 점검 요약</p>
          <p>{src.currFileName} ↔ {src.prevFileName} · {src.year}년 기준</p>
        </div>
        <p className="text-right text-xs">점검 {localDateTime(src.ranAt)}<br />출력 {localDateTime(now)}</p>
      </header>

      <div className="grid grid-cols-2 gap-6">
        <table className="w-full border-collapse">
          <caption className="mb-1 text-left font-semibold">건수</caption>
          <tbody>
            {summary.slice(5).map(([k, v]) => (
              <tr key={String(k)}><th scope="row" className={`${td} text-left font-normal`}>{String(k).trim()}</th><td className={`${td} num text-right`}>{v}</td></tr>
            ))}
          </tbody>
        </table>
        <table className="w-full border-collapse">
          <caption className="mb-1 text-left font-semibold">규칙별 결과</caption>
          <thead><tr><th scope="col" className={th}>규칙</th><th scope="col" className={th}>점검 여부</th><th scope="col" className={`${th} text-right`}>걸린 직원</th></tr></thead>
          <tbody>
            {rules.map((r) => (
              <tr key={String(r[0])}>
                <td className={td}>{r[0]} {r[1]}</td>
                <td className={td}>{r[2]}</td>
                <td className={`${td} num text-right`}>{r[3] ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <table className="w-full border-collapse">
        <caption className="mb-1 text-left font-semibold">예외 목록 ({rows.length}명, 심각도 높은 순)</caption>
        <thead>
          <tr>
            {['사번', '이름', '부서', '심각도', '규칙', '상태', '원인', '메모', '처리 시간'].map((h) => <th key={h} scope="col" className={th}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={String(r[col('항목 키')])} className="break-inside-avoid">
              <td className={`${td} num whitespace-nowrap`}>{/* 사번 중복·빈칸 행은 항목 키(예: A1012#당월12행)로 구분 */}{r[col('항목 키')]}</td>
              <td className={`${td} whitespace-nowrap`}>{r[col('이름')]}</td>
              <td className={td}>{r[col('부서')]}</td>
              <td className={`${td} whitespace-nowrap font-semibold`}>{r[col('심각도')]}</td>
              <td className={`${td} whitespace-nowrap`}>{r[col('걸린 규칙')]}</td>
              <td className={`${td} whitespace-nowrap`}>{r[col('상태')]}</td>
              <td className={td}>{r[col('원인')]}</td>
              <td className={`${td} max-w-72 whitespace-pre-wrap break-words`}>{r[col('메모')]}</td>
              <td className={`${td} whitespace-nowrap`}>{r[col('처리 방식')] === '일괄 보류' ? '일괄 보류' : r[col('처리 시간')]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="text-xs">이 문서는 브라우저에서 만들어졌으며 식별번호를 포함하지 않습니다.</p>
    </article>
  )
}
