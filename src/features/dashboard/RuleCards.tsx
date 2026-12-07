import { CheckCircle2, MinusCircle, PowerOff } from 'lucide-react'
import { RULE_NAMES, SEVERITY_META, SEVERITY_ORDER } from '@/components/common/severity'
import type { RuleSummary } from '@/domain/summary'
import type { Severity } from '@/domain/types'
import { cn } from '@/lib/utils'

/** 점검 항목별 건수 카드 — 심각도는 색 + 아이콘 + 텍스트 */
export function RuleCards({ summaries }: { summaries: RuleSummary[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="점검 항목별 건수">
      {summaries.map((s) => <RuleCard key={s.ruleId} s={s} />)}
    </ul>
  )
}

function RuleCard({ s }: { s: RuleSummary }) {
  const top: Severity | null = SEVERITY_ORDER.find((sev) => s.bySeverity[sev] > 0) ?? null
  const meta = top ? SEVERITY_META[top] : null
  const notes = [s.run.skipReason, ...(s.run.notes ?? [])].filter(Boolean)

  return (
    <li
      className={cn(
        'flex flex-col gap-3 rounded-lg border border-l-4 bg-card p-4 shadow-xs',
        meta ? meta.accent : 'border-l-border',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <h3 className="text-sm font-medium">
          <span className="mr-1 font-semibold text-navy">{s.ruleId}</span>
          {RULE_NAMES[s.ruleId]}
        </h3>
        {meta && top && (
          <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-xs font-medium', meta.bg, meta.text)}>
            <meta.icon className="size-3.5" aria-hidden /> {meta.label}
          </span>
        )}
      </div>

      {s.run.status === 'ran' ? (
        <p className="flex items-baseline gap-1">
          <span className="text-3xl font-bold text-navy num">{s.rows}</span>
          <span className="text-sm text-muted-foreground">건</span>
        </p>
      ) : (
        <p className="flex items-center gap-1.5 py-1 text-sm font-medium text-muted-foreground">
          {s.run.status === 'disabled'
            ? <><PowerOff className="size-4" aria-hidden /> 설정에서 꺼짐</>
            : <><MinusCircle className="size-4" aria-hidden /> 열이 없어 점검하지 않음</>}
        </p>
      )}

      {s.run.status === 'ran' && s.rows === 0 && (
        <p className="flex items-center gap-1.5 text-sm text-brand"><CheckCircle2 className="size-4" aria-hidden /> 이상 없음</p>
      )}

      {s.rows > 0 && SEVERITY_ORDER.filter((sev) => s.bySeverity[sev] > 0).length > 1 && (
        <ul className="flex flex-wrap gap-2 text-xs" aria-label="심각도별">
          {SEVERITY_ORDER.filter((sev) => s.bySeverity[sev] > 0).map((sev) => {
            const m = SEVERITY_META[sev]
            return (
              <li key={sev} className={cn('inline-flex items-center gap-1 font-medium', m.text)}>
                <m.icon className="size-3.5" aria-hidden /> {m.label} <span className="num">{s.bySeverity[sev]}</span>
              </li>
            )
          })}
        </ul>
      )}

      {notes.length > 0 && <p className="text-xs text-muted-foreground">{notes.join(' · ')}</p>}
    </li>
  )
}
