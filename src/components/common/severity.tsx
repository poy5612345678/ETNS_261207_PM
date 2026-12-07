import { AlertTriangle, Info, OctagonAlert } from 'lucide-react'
import { SEVERITY_LABEL } from '@/domain/labels'
import type { Severity } from '@/domain/types'
import { cn } from '@/lib/utils'

/** 심각도: 색 + 아이콘 + 텍스트를 항상 함께 쓴다 */
export const SEVERITY_META: Record<Severity, { label: string; icon: typeof Info; text: string; bg: string; border: string; accent: string }> = {
  high: { label: SEVERITY_LABEL.high, icon: OctagonAlert, text: 'text-sev-high', bg: 'bg-sev-high-bg', border: 'border-sev-high', accent: 'border-l-sev-high' },
  check: { label: SEVERITY_LABEL.check, icon: AlertTriangle, text: 'text-sev-check', bg: 'bg-sev-check-bg', border: 'border-sev-check', accent: 'border-l-sev-check' },
  info: { label: SEVERITY_LABEL.info, icon: Info, text: 'text-sev-info', bg: 'bg-sev-info-bg', border: 'border-sev-info', accent: 'border-l-sev-info' },
}

export const SEVERITY_ORDER: Severity[] = ['high', 'check', 'info']

export { RULE_IDS, RULE_NAMES } from '@/domain/labels'

export function SeverityBadge({ severity, count, className }: { severity: Severity; count?: number; className?: string }) {
  const m = SEVERITY_META[severity]
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-sm font-medium', m.bg, m.text, className)}>
      <m.icon className="size-3.5" aria-hidden />
      {m.label}
      {count != null && <span className="num">{count}</span>}
    </span>
  )
}
