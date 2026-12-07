// 내보내기용 표 만들기 (순수 함수). 엑셀 쓰기는 lib/xlsx가 맡는다.
import { AUDIT_ACTION_LABELS, type AuditEntry, type CloseRecord } from './close'
import { CAUSE_LABEL, RULE_NAMES, SEVERITY_LABEL, STATUS_LABEL } from './labels'
import { DEFAULT_QUERY, filterAndSort } from './queueFilter'
import { duration } from './rules/format'
import { countStatuses, summarizeRules, todayStats } from './summary'
import type { ExceptionItem, ReviewState, RuleRunInfo } from './types'

export type Cell = string | number | null

export interface ExportSheet {
  name: string
  header: string[]
  rows: Cell[][]
  /** 열 너비(글자 수) */
  widths: number[]
}

export interface ExportSource {
  exceptions: ExceptionItem[]
  ruleRuns: RuleRunInfo[]
  year: number
  ranAt: string
  currFileName: string
  prevFileName: string
}

/** 로컬 시각 "2026-12-07 11:53" */
export function localDateTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`
}

export const EXCEPTION_HEADER = [
  '사번', '이름', '부서', '심각도', '걸린 규칙', '걸린 이유와 계산식',
  '상태', '원인', '메모', '처리 시간(초)', '처리 시간', '처리 방식', '처리 일시', '항목 키',
] as const

/** 예외 목록 한 행 = 예외 큐 한 행. 순서는 큐 기본 정렬(심각도 높은 순) */
export function buildExceptionRows(exceptions: ExceptionItem[], reviews: Record<string, ReviewState>): Cell[][] {
  return filterAndSort(exceptions, reviews, DEFAULT_QUERY).map((e) => {
    const r = reviews[e.key]
    const status = r?.status ?? 'pending'
    const decided = status === 'approved' || status === 'onHold'
    const ruleIds = [...new Set(e.hits.map((h) => h.ruleId))]
    const reasons = e.hits
      .map((h) => `[${h.ruleId} ${RULE_NAMES[h.ruleId]}${h.subId ? ` · ${h.subId}` : ''}] ${h.summary}\n  계산: ${h.formula}`)
      .join('\n')
    // 일괄 보류는 한 건씩 검토한 시간이 아니므로 처리 시간을 비운다
    const bulk = r?.decidedVia === 'bulk'
    const ms = r && !bulk && r.activeMs > 0 ? r.activeMs : null
    return [
      e.empNo ?? '',
      e.name ?? '',
      e.dept ?? '',
      SEVERITY_LABEL[e.severity],
      ruleIds.join(', '),
      reasons,
      STATUS_LABEL[status],
      r?.cause ? CAUSE_LABEL[r.cause] : '',
      r?.memo ?? '',
      ms == null ? null : Math.round(ms / 1000),
      ms == null ? '' : duration(ms) + (decided ? '' : ' (측정 중)'),
      decided ? (bulk ? '일괄 보류' : '개별 처리') : '',
      decided && r?.decidedAt ? localDateTime(r.decidedAt) : '',
      e.key,
    ]
  })
}

const RUN_STATUS = { ran: '점검함', skipped: '열이 없어 점검하지 않음', disabled: '설정에서 꺼짐' } as const

export function buildRuleRows(exceptions: ExceptionItem[], ruleRuns: RuleRunInfo[]): Cell[][] {
  return summarizeRules(exceptions, ruleRuns).map((s) => [
    s.ruleId,
    RULE_NAMES[s.ruleId],
    RUN_STATUS[s.run.status],
    s.run.status === 'ran' ? s.rows : null,
    s.bySeverity.high, s.bySeverity.check, s.bySeverity.info,
    [s.run.skipReason, ...(s.run.notes ?? [])].filter(Boolean).join(' / '),
  ])
}

/** 마감·감사 기록 (없으면 빈 값) */
export interface AuditInfo {
  record: CloseRecord | null
  audit: AuditEntry[]
}
const NO_AUDIT: AuditInfo = { record: null, audit: [] }

export function buildSummaryRows(src: ExportSource, reviews: Record<string, ReviewState>, now: Date, info: AuditInfo = NO_AUDIT): Cell[][] {
  const statuses = countStatuses(src.exceptions, reviews)
  const today = todayStats(reviews, now)
  const bySev = (s: keyof typeof SEVERITY_LABEL) => src.exceptions.filter((e) => e.severity === s).length
  return [
    ['당월 파일', src.currFileName],
    ['전월 파일', src.prevFileName],
    ['적용 연도', `${src.year}년`],
    ['점검 일시', localDateTime(src.ranAt)],
    ['내보낸 일시', localDateTime(now)],
    ['확인할 직원', src.exceptions.length],
    ['  높음', bySev('high')],
    ['  확인', bySev('check')],
    ['  참고', bySev('info')],
    ['처리 상태: 대기', statuses.pending],
    ['처리 상태: 검토중', statuses.reviewing],
    ['처리 상태: 승인', statuses.approved],
    ['처리 상태: 보류', statuses.onHold],
    ['오늘 처리한 건수', today.count],
    ['오늘 평균 처리 시간', today.avgMs == null ? '' : duration(today.avgMs)],
    ['점검 마감', info.record ? `마감 ${localDateTime(info.record.closedAt)}${info.record.closedBy ? ` · ${info.record.closedBy}` : ''}` : '마감 전'],
    ['안내', '이 파일은 브라우저에서 만들어졌으며 서버로 보내지 않았습니다. 식별번호는 포함되지 않습니다.'],
  ]
}

const statusOrCause = (v: string | undefined) =>
  v == null ? '' : (STATUS_LABEL as Record<string, string>)[v] ?? (CAUSE_LABEL as Record<string, string>)[v] ?? v

export const AUDIT_HEADER = ['일시', '사용자', '항목 키', '동작', '변경 전', '변경 후', '내용'] as const

/** 감사 기록 한 줄 = 한 변경. 시간순 */
export function buildAuditRows(audit: AuditEntry[]): Cell[][] {
  return [...audit].sort((a, b) => a.at.localeCompare(b.at)).map((e) => {
    const s = e.detail.summary
    const note = e.detail.reason ?? (s ? `확인할 직원 ${s.total}명 · 승인 ${s.approved} · 보류 ${s.onHold}` : '')
    return [localDateTime(e.at), e.actor ?? '', e.itemKey ?? '(전체)', AUDIT_ACTION_LABELS[e.action], statusOrCause(e.detail.from), statusOrCause(e.detail.to), note]
  })
}

/** 엑셀 통합 문서 구성: 예외 목록 / 요약 / 규칙별 결과 / 감사 기록 */
export function buildExportBook(src: ExportSource, reviews: Record<string, ReviewState>, now = new Date(), info: AuditInfo = NO_AUDIT): ExportSheet[] {
  return [
    {
      name: '예외 목록',
      header: [...EXCEPTION_HEADER],
      rows: buildExceptionRows(src.exceptions, reviews),
      widths: [10, 10, 12, 8, 12, 70, 8, 12, 40, 12, 12, 10, 17, 18],
    },
    { name: '요약', header: ['항목', '값'], rows: buildSummaryRows(src, reviews, now, info), widths: [20, 60] },
    {
      name: '규칙별 결과',
      header: ['규칙', '이름', '점검 여부', '걸린 직원', '높음', '확인', '참고', '비고'],
      rows: buildRuleRows(src.exceptions, src.ruleRuns),
      widths: [6, 30, 22, 10, 6, 6, 6, 60],
    },
    { name: '감사 기록', header: [...AUDIT_HEADER], rows: buildAuditRows(info.audit), widths: [17, 12, 18, 10, 10, 10, 50] },
  ]
}

/** "급여대장_예외목록_2026-12-07.xlsx" */
export function exportFileName(now = new Date()): string {
  return `급여대장_예외목록_${localDateTime(now).slice(0, 10)}.xlsx`
}
