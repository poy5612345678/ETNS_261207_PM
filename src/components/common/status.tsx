import { CheckCircle2, Circle, Eye, PauseCircle } from 'lucide-react'
import type { Cause, ExceptionStatus, RuleId } from '@/domain/types'
import { cn } from '@/lib/utils'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { CAUSE_LABEL, RULE_NAMES, STATUS_LABEL } from '@/domain/labels'

export { CAUSE_LABEL, STATUS_LABEL }

const STATUS_ICON: Record<ExceptionStatus, typeof Circle> = {
  pending: Circle,
  reviewing: Eye,
  approved: CheckCircle2,
  onHold: PauseCircle,
}

const STATUS_CLS: Record<ExceptionStatus, string> = {
  pending: 'text-muted-foreground',
  reviewing: 'text-brand',
  approved: 'text-[#047857]', // 흰 배경 대비 5.5:1
  onHold: 'text-sev-check',
}

export function StatusBadge({ status, className }: { status: ExceptionStatus; className?: string }) {
  const Icon = STATUS_ICON[status]
  return (
    <span className={cn('inline-flex items-center gap-1 text-sm font-medium', STATUS_CLS[status], className)}>
      <Icon className="size-4" aria-hidden /> {STATUS_LABEL[status]}
    </span>
  )
}

export const CAUSES = Object.keys(CAUSE_LABEL) as Cause[]

/** 규칙 배지: ID + 마우스를 올리면 규칙 이름 (화면 낭독기는 이름까지 읽음) */
export function RuleBadge({ ruleId }: { ruleId: RuleId }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span className="inline-flex items-center rounded border border-input bg-background px-1.5 py-0.5 text-xs font-semibold text-navy">
          {ruleId}<span className="sr-only"> {RULE_NAMES[ruleId]}</span>
        </span>
      </TooltipTrigger>
      <TooltipContent>{ruleId} {RULE_NAMES[ruleId]}</TooltipContent>
    </Tooltip>
  )
}
