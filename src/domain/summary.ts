// 대시보드 집계 (순수 함수)
import type { ExceptionItem, ExceptionStatus, ReviewState, RuleId, RuleRunInfo, Severity } from './types'

export interface RuleSummary {
  ruleId: RuleId
  run: RuleRunInfo
  /** 이 규칙에 걸린 예외 큐 행 수 (직원 기준) */
  rows: number
  bySeverity: Record<Severity, number>
}

/** 규칙별 건수: 한 직원에게 같은 규칙이 여러 번(예: R4 하위 항목) 걸려도 1건, 심각도는 그 규칙에서의 최고값 */
export function summarizeRules(exceptions: ExceptionItem[], ruleRuns: RuleRunInfo[]): RuleSummary[] {
  const rank: Record<Severity, number> = { high: 3, check: 2, info: 1 }
  return ruleRuns.map((run) => {
    const bySeverity: Record<Severity, number> = { high: 0, check: 0, info: 0 }
    let rows = 0
    for (const e of exceptions) {
      const hits = e.hits.filter((h) => h.ruleId === run.ruleId)
      if (!hits.length) continue
      rows++
      const top = hits.reduce<Severity>((a, h) => (rank[h.severity] > rank[a] ? h.severity : a), 'info')
      bySeverity[top]++
    }
    return { ruleId: run.ruleId, run, rows, bySeverity }
  })
}

export const STATUS_ORDER: ExceptionStatus[] = ['pending', 'reviewing', 'approved', 'onHold']

export function countStatuses(exceptions: ExceptionItem[], reviews: Record<string, ReviewState>): Record<ExceptionStatus, number> {
  const out: Record<ExceptionStatus, number> = { pending: 0, reviewing: 0, approved: 0, onHold: 0 }
  for (const e of exceptions) out[reviews[e.key]?.status ?? 'pending']++
  return out
}

/** 오늘(로컬 날짜) 승인·보류한 건수와 평균 처리 시간. 일괄 보류는 건수에만 넣고 평균에서는 뺀다(측정 시간 없음) */
export function todayStats(reviews: Record<string, ReviewState>, now = new Date()): { count: number; avgMs: number | null } {
  const sameDay = (iso: string) => {
    const d = new Date(iso)
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && d.getDate() === now.getDate()
  }
  const done = Object.values(reviews).filter(
    (r) => (r.status === 'approved' || r.status === 'onHold') && r.decidedAt != null && sameDay(r.decidedAt),
  )
  const timed = done.filter((r) => r.decidedVia !== 'bulk')
  return {
    count: done.length,
    avgMs: timed.length ? timed.reduce((s, r) => s + r.activeMs, 0) / timed.length : null,
  }
}
