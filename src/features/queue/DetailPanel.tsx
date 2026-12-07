import { useEffect, useMemo, useRef, useState } from 'react'
import { CheckCircle2, Clock, Lock, PauseCircle, X } from 'lucide-react'
import { Term } from '@/components/common/Term'
import { RULE_NAMES, SEVERITY_META, SeverityBadge } from '@/components/common/severity'
import { CAUSES, CAUSE_LABEL, STATUS_LABEL, StatusBadge } from '@/components/common/status'
import { Button } from '@/components/ui/button'
import { FIELD_LABELS, SEVERITY_RANK, type Cause, type ExceptionItem, type FieldKey, type HistoryEntry, type NumericField, type Severity } from '@/domain/types'
import { duration, signedPct, won } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useCloseStore } from '@/store/closeStore'
import { useQueueStore } from '@/store/queueStore'
import { statusOf, useReviewStore } from '@/store/reviewStore'
import { useSessionStore } from '@/store/sessionStore'
import { useProcessingTimer } from './useProcessingTimer'

const COMPARE_FIELDS: NumericField[] = [
  'basePay', 'overtimePay', 'otherAllowance', 'nonTaxable', 'grossPay',
  'pension', 'health', 'longTermCare', 'employment', 'incomeTax', 'localIncomeTax', 'netPay', 'monthlyHours',
]

export function DetailPanel({ itemKey }: { itemKey: string }) {
  const saved = useSessionStore((s) => s.saved)
  const item = saved?.exceptions.find((e) => e.key === itemKey)
  const openPanel = useQueueStore((s) => s.openPanel)
  const open = useReviewStore((s) => s.open)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => { open(itemKey) }, [itemKey, open])
  useEffect(() => { headingRef.current?.focus() }, [itemKey])
  // 포커스가 어디에 있든 Esc로 닫는다 (툴팁 등이 먼저 처리한 Esc는 제외)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !e.defaultPrevented) openPanel(null) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [openPanel])

  const close = () => openPanel(null)

  if (!item || !saved) return null

  return (
    <aside
      aria-labelledby="panel-title"
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-[440px] flex-col border-l bg-background shadow-xl"
    >
      <div className="flex items-start justify-between gap-2 border-b px-6 py-4">
        <div className="min-w-0">
          <h2 id="panel-title" ref={headingRef} tabIndex={-1} className="truncate text-lg font-bold text-navy outline-none">
            {item.name ?? '(이름 없음)'} <span className="text-sm font-normal text-muted-foreground num">{item.key}</span>
          </h2>
          <p className="text-sm text-muted-foreground">{item.dept ?? '부서 없음'}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2"><SeverityBadge severity={item.severity} /></div>
        </div>
        <Button variant="ghost" size="icon" onClick={close} aria-label="상세 패널 닫기 (Esc)"><X aria-hidden /></Button>
      </div>

      <div className="flex-1 space-y-6 overflow-y-auto px-6 py-4">
        <Reasons item={item} />
        <Comparison item={item} />
        <History itemKey={item.key} />
      </div>

      <Decision itemKey={item.key} />
    </aside>
  )
}

function Reasons({ item }: { item: ExceptionItem }) {
  return (
    <section aria-labelledby="reasons-title" className="space-y-2">
      <h3 id="reasons-title" className="text-sm font-semibold text-navy">왜 걸렸나요</h3>
      <ul className="space-y-2">
        {item.hits.map((h, i) => {
          const m = SEVERITY_META[h.severity]
          return (
            <li key={i} className={cn('rounded-md border-l-4 bg-muted/40 px-3 py-2', m.accent)}>
              <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                <span className="font-semibold text-navy">{h.ruleId}</span>
                <span className="text-muted-foreground">{RULE_NAMES[h.ruleId]}</span>
                <span className={cn('inline-flex items-center gap-1 text-xs', m.text)}><m.icon className="size-3.5" aria-hidden />{m.label}</span>
              </p>
              <p className="mt-1 text-sm">{h.summary}</p>
              <p className="mt-1 break-keep text-xs text-muted-foreground num">{h.formula}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Comparison({ item }: { item: ExceptionItem }) {
  const saved = useSessionStore((s) => s.saved)!
  // 규칙이 지목한 필드와 그 심각도
  const flagged = useMemo(() => {
    const m = new Map<FieldKey, Severity>()
    for (const h of item.hits) for (const f of h.fields) {
      const cur = m.get(f)
      if (!cur || SEVERITY_RANK[h.severity] > SEVERITY_RANK[cur]) m.set(f, h.severity)
    }
    return m
  }, [item])
  const fields = COMPARE_FIELDS.filter((f) => saved.prev.mapping[f] != null || saved.curr.mapping[f] != null)
  const fmt = (f: NumericField, v: number | null | undefined) => (v == null ? '—' : f === 'monthlyHours' ? `${v.toLocaleString('ko-KR')}시간` : won(v))

  return (
    <section aria-labelledby="compare-title" className="space-y-2">
      <h3 id="compare-title" className="text-sm font-semibold text-navy">전월·당월 비교</h3>
      {!item.prev && <p className="text-xs text-muted-foreground">전월 파일에 없는 직원입니다.</p>}
      {!item.curr && <p className="text-xs text-muted-foreground">당월 파일에 없는 직원입니다.</p>}
      <table className="w-full text-sm">
        <caption className="sr-only">항목별 전월·당월 값. 강조된 칸은 규칙이 지목했거나 값이 바뀐 항목입니다.</caption>
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            <th scope="col" className="py-1.5 text-left font-medium">항목</th>
            <th scope="col" className="py-1.5 text-right font-medium">전월</th>
            <th scope="col" className="py-1.5 text-right font-medium">당월</th>
            <th scope="col" className="py-1.5 text-right font-medium">변동</th>
          </tr>
        </thead>
        <tbody>
          {fields.map((f) => {
            const p = item.prev?.values[f]
            const c = item.curr?.values[f]
            const changed = p != null && c != null && p !== c
            const sev = flagged.get(f)
            const m = sev ? SEVERITY_META[sev] : null
            return (
              <tr key={f} className="border-b last:border-0">
                <th scope="row" className="py-1.5 text-left font-normal">
                  {f === 'nonTaxable' ? <Term term="비과세">{FIELD_LABELS[f]}</Term> : FIELD_LABELS[f]}
                </th>
                <td className="py-1.5 text-right num">{fmt(f, p)}</td>
                <td className={cn('py-1.5 text-right num', m ? cn(m.bg, m.text, 'font-semibold') : changed && 'bg-accent font-medium')}>
                  {m && <span className="sr-only">점검 대상 </span>}
                  {fmt(f, c)}
                </td>
                <td className="py-1.5 pl-2 text-right text-xs text-muted-foreground num">
                  {changed ? (f === 'monthlyHours' ? `${c! - p! > 0 ? '+' : ''}${(c! - p!).toLocaleString('ko-KR')}` : <>{c! - p! > 0 ? '+' : '−'}{Math.abs(c! - p!).toLocaleString('ko-KR')}<br />{p ? signedPct((c! - p!) / p!) : ''}</>) : ''}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="flex flex-wrap gap-3 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1"><span className="inline-block size-3 rounded-sm bg-sev-high-bg ring-1 ring-sev-high" aria-hidden />규칙이 지목한 값</span>
        <span className="inline-flex items-center gap-1"><span className="inline-block size-3 rounded-sm bg-accent ring-1 ring-input" aria-hidden />전월과 다른 값</span>
      </p>
    </section>
  )
}

const HISTORY_TEXT = (h: HistoryEntry) => {
  const s = (v?: string) => (v ? (STATUS_LABEL as Record<string, string>)[v] ?? v : '')
  const c = (v?: string) => (v ? CAUSE_LABEL[v as Cause] : '없음')
  switch (h.action) {
    case 'opened': return '상세 패널을 처음 열었습니다'
    case 'statusChanged': return `상태: ${s(h.from)} → ${s(h.to)}`
    case 'bulkHold': return `일괄 보류: ${s(h.from)} → 보류`
    case 'causeChanged': return `원인: ${c(h.from)} → ${c(h.to)}`
    case 'memoEdited': return '메모를 수정했습니다'
  }
}

const NO_HISTORY: HistoryEntry[] = []

function History({ itemKey }: { itemKey: string }) {
  const history = useReviewStore((s) => s.reviews[itemKey]?.history ?? NO_HISTORY)
  const activeMs = useReviewStore((s) => s.reviews[itemKey]?.activeMs ?? 0)
  return (
    <section aria-labelledby="history-title" className="space-y-2">
      <h3 id="history-title" className="text-sm font-semibold text-navy">변경 이력</h3>
      {history.length === 0 ? (
        <p className="text-sm text-muted-foreground">아직 이력이 없습니다.</p>
      ) : (
        <ol className="relative space-y-3 border-l border-input pl-4">
          {[...history].reverse().map((h, i) => (
            <li key={i} className="relative text-sm">
              <span className="absolute -left-[21px] top-1.5 size-2.5 rounded-full border-2 border-background bg-brand" aria-hidden />
              <p>{HISTORY_TEXT(h)}</p>
              <time dateTime={h.at} className="text-xs text-muted-foreground num">{new Date(h.at).toLocaleString('ko-KR')}</time>
            </li>
          ))}
        </ol>
      )}
      <p className="text-xs text-muted-foreground">누적 처리 시간 <span className="num">{duration(activeMs)}</span> (이번에 연 시간 제외)</p>
    </section>
  )
}

function Decision({ itemKey }: { itemKey: string }) {
  const review = useReviewStore((s) => s.reviews[itemKey])
  const status = useReviewStore((s) => statusOf(s.reviews, itemKey))
  const setCause = useReviewStore((s) => s.setCause)
  const commitMemo = useReviewStore((s) => s.commitMemo)
  const decide = useReviewStore((s) => s.decide)
  const locked = useCloseStore((s) => s.record != null)
  const { take, running, current } = useProcessingTimer(itemKey)
  const [memo, setMemo] = useState(review?.memo ?? '')
  const [done, setDone] = useState<string | null>(null)

  const onDecide = (next: 'approved' | 'onHold') => {
    commitMemo(itemKey, memo)
    const ms = take()
    decide(itemKey, next, ms)
    setDone(`${STATUS_LABEL[next]} 처리했습니다 (처리 시간 ${duration((review?.activeMs ?? 0) + ms)}).`)
  }

  if (locked) {
    return (
      <div className="space-y-2 border-t bg-muted/30 px-6 py-4 text-sm">
        <p className="flex items-center gap-2">현재 상태 <StatusBadge status={status} /></p>
        <p>원인: {review?.cause ? CAUSE_LABEL[review.cause] : '—'}</p>
        <p className="whitespace-pre-wrap">메모: {review?.memo || '—'}</p>
        <p className="flex items-center gap-1.5 text-muted-foreground"><Lock className="size-4" aria-hidden /> 마감된 달이라 고칠 수 없습니다. 예외 큐 위의 &lsquo;마감 해제&rsquo;로 풀 수 있습니다.</p>
      </div>
    )
  }

  return (
    <div className="space-y-3 border-t bg-muted/30 px-6 py-4">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="flex items-center gap-2">현재 상태 <StatusBadge status={status} /></span>
        <span className="flex items-center gap-1 text-xs text-muted-foreground num" aria-live="off">
          <Clock className="size-3.5" aria-hidden />
          {running ? `측정 중 ${duration(current)}` : '측정 멈춤'}
        </span>
      </div>
      <div className="grid gap-1">
        <label htmlFor="cause" className="text-sm font-medium">원인</label>
        <select id="cause" value={review?.cause ?? ''} onChange={(e) => setCause(itemKey, (e.target.value || undefined) as Cause | undefined)}
          className="h-9 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring">
          <option value="">— 원인을 고르세요 —</option>
          {CAUSES.map((c) => <option key={c} value={c}>{CAUSE_LABEL[c]}</option>)}
        </select>
      </div>
      <div className="grid gap-1">
        <label htmlFor="memo" className="text-sm font-medium">메모</label>
        <textarea id="memo" rows={3} value={memo} onChange={(e) => setMemo(e.target.value)} onBlur={() => commitMemo(itemKey, memo)}
          placeholder="확인한 내용, 담당자 협의 결과 등"
          className="resize-y rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-ring" />
      </div>
      <div className="flex gap-2">
        <Button className="flex-1" onClick={() => onDecide('approved')}><CheckCircle2 aria-hidden /> 승인</Button>
        <Button className="flex-1" variant="outline" onClick={() => onDecide('onHold')}><PauseCircle aria-hidden /> 보류</Button>
      </div>
      <p role="status" aria-live="polite" className="min-h-5 text-sm text-brand">{done}</p>
    </div>
  )
}
