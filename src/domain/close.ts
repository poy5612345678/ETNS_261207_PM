// 월 마감과 감사 기록 (순수 함수). 저장·공유는 store가 맡는다.
import type { ExceptionItem, ReviewState } from './types'

/** 마감 기록: 이 급여 대장 쌍의 점검을 끝냈다는 표시. 있으면 처리 기록을 고칠 수 없다 */
export interface CloseRecord {
  closedAt: string
  /** 마감한 사람 (로그인 아이디). 로컬 모드면 null */
  closedBy: string | null
  summary: CloseSummary
}

export interface CloseSummary {
  total: number
  approved: number
  onHold: number
  high: number
}

export type AuditAction = 'statusChanged' | 'causeChanged' | 'memoEdited' | 'bulkHold' | 'closed' | 'reopened'

/** 감사 기록 한 줄. 지우거나 고치지 않고 쌓기만 한다 */
export interface AuditEntry {
  at: string
  actor: string | null
  /** 항목(직원) 키. 마감·해제처럼 전체에 대한 기록은 null */
  itemKey: string | null
  action: AuditAction
  detail: { from?: string; to?: string; reason?: string; summary?: CloseSummary }
}

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  statusChanged: '상태 변경',
  causeChanged: '원인 변경',
  memoEdited: '메모 수정',
  bulkHold: '일괄 보류',
  closed: '점검 마감',
  reopened: '마감 해제',
}

const AUDIT_ACTIONS = Object.keys(AUDIT_ACTION_LABELS) as AuditAction[]

export interface CloseProgress {
  total: number
  done: number
  /** 아직 승인·보류하지 않은 건 (대기·검토중) */
  open: number
  summary: CloseSummary
}

export function closeProgress(exceptions: ExceptionItem[], reviews: Record<string, ReviewState>): CloseProgress {
  let approved = 0
  let onHold = 0
  let high = 0
  for (const e of exceptions) {
    const s = reviews[e.key]?.status ?? 'pending'
    if (s === 'approved') approved++
    else if (s === 'onHold') onHold++
    if (e.severity === 'high') high++
  }
  const total = exceptions.length
  const done = approved + onHold
  return { total, done, open: total - done, summary: { total, approved, onHold, high } }
}

/** 대기·검토중이 하나도 없어야 마감할 수 있다 */
export const canClose = (p: CloseProgress) => p.open === 0

/** 처리 기록이 바뀌며 새로 생긴 이력을 감사 기록으로 (패널 열기는 남기지 않음) */
export function auditFromReview(prev: ReviewState | undefined, next: ReviewState, actor: string | null): AuditEntry[] {
  const before = prev?.history.length ?? 0
  return next.history.slice(before).flatMap((h): AuditEntry[] => {
    if (h.action === 'opened') return []
    const detail: AuditEntry['detail'] = {}
    if (h.from != null) detail.from = h.from
    if (h.to != null) detail.to = h.to
    return [{ at: h.at, actor, itemKey: next.key, action: h.action, detail }]
  })
}

export const isCloseRecord = (v: unknown): v is CloseRecord => {
  if (!v || typeof v !== 'object') return false
  const r = v as Partial<CloseRecord>
  return typeof r.closedAt === 'string' && !!r.summary && typeof r.summary === 'object'
}

export const isAuditEntry = (v: unknown): v is AuditEntry => {
  if (!v || typeof v !== 'object') return false
  const a = v as Partial<AuditEntry>
  return typeof a.at === 'string' && AUDIT_ACTIONS.includes(a.action as AuditAction) && !!a.detail && typeof a.detail === 'object'
}

/** 같은 기록이 원격·로컬에 모두 있을 수 있어 (시각·항목·동작·내용)으로 합친다. 시간순 */
export function mergeAudit(a: AuditEntry[], b: AuditEntry[]): AuditEntry[] {
  const seen = new Map<string, AuditEntry>()
  for (const e of [...a, ...b]) {
    const id = `${e.at}|${e.itemKey ?? ''}|${e.action}|${JSON.stringify(e.detail)}`
    const had = seen.get(id)
    // 원격 기록에는 서버가 채운 사용자 정보가 있으니 그쪽을 남긴다
    if (!had || (!had.actor && e.actor)) seen.set(id, e)
  }
  return [...seen.values()].sort((x, y) => x.at.localeCompare(y.at))
}
