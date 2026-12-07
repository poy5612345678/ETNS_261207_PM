// 예외 큐 검색·필터·정렬 (순수 함수)
import { SEVERITY_RANK, type ExceptionItem, type ExceptionStatus, type ReviewState, type RuleId, type Severity } from './types'

export type SortKey = 'employee' | 'dept' | 'severity' | 'status' | 'rules'
export type SortDir = 'asc' | 'desc'

export interface QueueQuery {
  search: string
  rule: RuleId | 'all'
  severity: Severity | 'all'
  status: ExceptionStatus | 'all'
  sort: { key: SortKey; dir: SortDir }
}

export const DEFAULT_QUERY: QueueQuery = {
  search: '',
  rule: 'all',
  severity: 'all',
  status: 'all',
  sort: { key: 'severity', dir: 'desc' },
}

const STATUS_RANK: Record<ExceptionStatus, number> = { pending: 0, reviewing: 1, onHold: 2, approved: 3 }

export function filterAndSort(items: ExceptionItem[], reviews: Record<string, ReviewState>, q: QueueQuery): ExceptionItem[] {
  const status = (e: ExceptionItem) => reviews[e.key]?.status ?? 'pending'
  const needle = q.search.trim().toLowerCase()
  const filtered = items.filter((e) => {
    if (needle && ![e.name, e.empNo, e.dept, e.key].some((v) => v?.toLowerCase().includes(needle))) return false
    if (q.rule !== 'all' && !e.hits.some((h) => h.ruleId === q.rule)) return false
    if (q.severity !== 'all' && e.severity !== q.severity) return false
    if (q.status !== 'all' && status(e) !== q.status) return false
    return true
  })

  const byKey = (a: ExceptionItem, b: ExceptionItem) => a.key.localeCompare(b.key, 'ko', { numeric: true })
  const cmp: Record<SortKey, (a: ExceptionItem, b: ExceptionItem) => number> = {
    employee: (a, b) => (a.name ?? '').localeCompare(b.name ?? '', 'ko') || byKey(a, b),
    dept: (a, b) => (a.dept ?? '').localeCompare(b.dept ?? '', 'ko') || byKey(a, b),
    severity: (a, b) => SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] || -byKey(a, b),
    status: (a, b) => STATUS_RANK[status(a)] - STATUS_RANK[status(b)] || byKey(a, b),
    rules: (a, b) => new Set(a.hits.map((h) => h.ruleId)).size - new Set(b.hits.map((h) => h.ruleId)).size || byKey(a, b),
  }
  const sign = q.sort.dir === 'asc' ? 1 : -1
  return [...filtered].sort((a, b) => sign * cmp[q.sort.key](a, b))
}

/** 규칙 배지용: 한 직원의 규칙 ID 목록(중복 제거, R1→R6 순) */
export const ruleIdsOf = (e: ExceptionItem): RuleId[] => [...new Set(e.hits.map((h) => h.ruleId))]

/** 목록에서 한 줄로 보여 줄 대표 사유: 가장 심각한 첫 규칙의 요약 (+ 나머지 개수) */
export function primaryReason(e: ExceptionItem): { text: string; more: number } {
  if (!e.hits.length) return { text: '', more: 0 }
  const top = e.hits.reduce((a, h) => (SEVERITY_RANK[h.severity] > SEVERITY_RANK[a.severity] ? h : a))
  return { text: top.summary, more: e.hits.length - 1 }
}

/** 항목 키를 사번과 보조 표기로 나눈다. `A1012#당월12행` → { id: 'A1012', row: '당월 12행' } */
export function splitKey(key: string): { id: string; row: string | null } {
  const i = key.indexOf('#')
  if (i < 0) return { id: key, row: null }
  return { id: key.slice(0, i), row: key.slice(i + 1).replace(/^(당월|전월)(\d+)/, '$1 $2') }
}
