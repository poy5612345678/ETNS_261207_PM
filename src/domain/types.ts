// 도메인 타입 — React·DOM·IndexedDB 의존 금지 (PRD 부록 A-2)

export const REQUIRED_FIELDS = ['empNo', 'name', 'basePay', 'grossPay'] as const
export const OPTIONAL_FIELDS = [
  'dept', 'grade', 'overtimePay', 'otherAllowance', 'nonTaxable',
  'pension', 'health', 'longTermCare', 'employment',
  'incomeTax', 'localIncomeTax', 'netPay', 'monthlyHours',
] as const

export type RequiredField = (typeof REQUIRED_FIELDS)[number]
export type OptionalField = (typeof OPTIONAL_FIELDS)[number]
export type FieldKey = RequiredField | OptionalField

/** 숫자 값을 갖는 필드 (사번·이름·부서·직급 제외) */
export type NumericField = Exclude<FieldKey, 'empNo' | 'name' | 'dept' | 'grade'>

export const FIELD_LABELS: Record<FieldKey, string> = {
  empNo: '사번', name: '이름', basePay: '기본급', grossPay: '총지급액',
  dept: '부서', grade: '직급', overtimePay: '연장·야간·휴일수당', otherAllowance: '기타수당',
  nonTaxable: '비과세', pension: '국민연금', health: '건강보험', longTermCare: '장기요양',
  employment: '고용보험', incomeTax: '소득세', localIncomeTax: '지방소득세',
  netPay: '실수령액', monthlyHours: '월소정근로시간',
}

/** 표준 필드 → 원본 헤더 이름 */
export type ColumnMapping = Partial<Record<FieldKey, string>>

export interface PayrollRow {
  /** 원본 엑셀 행 번호(헤더가 1행이므로 데이터는 2부터) */
  rowIndex: number
  empNo: string | null
  name: string | null
  dept: string | null
  grade: string | null
  values: Partial<Record<NumericField, number | null>>
}

export type Period = 'prev' | 'curr'

export interface PayrollSheet {
  fileName: string
  period: Period
  headers: string[]
  mapping: ColumnMapping
  rows: PayrollRow[]
}

export type RuleId = 'R1' | 'R2' | 'R3' | 'R4' | 'R5' | 'R6' | 'R7' | 'R8'
export type Severity = 'high' | 'check' | 'info'
export type ExceptionStatus = 'pending' | 'reviewing' | 'approved' | 'onHold'
export type Cause =
  | 'allowanceChange' | 'joinLeave' | 'retroactive'
  | 'inputError' | 'confirmedNormal' | 'other'

export const SEVERITY_RANK: Record<Severity, number> = { high: 3, check: 2, info: 1 }

export interface RuleHit {
  ruleId: RuleId
  /** R4: health|ltc|employment, R5: left|joined, R6: dupEmpNo|blank|negative */
  subId?: string
  severity: Severity
  summary: string
  formula: string
  fields: FieldKey[]
}

export interface ExceptionItem {
  /** 사번. 사번 중복 시 `${empNo}#${rowIndex}` */
  key: string
  empNo: string | null
  name: string | null
  dept: string | null
  prev?: PayrollRow
  curr?: PayrollRow
  hits: RuleHit[]
  severity: Severity
  changeRate?: number
}

export interface HistoryEntry {
  at: string
  action: 'opened' | 'statusChanged' | 'causeChanged' | 'memoEdited' | 'bulkHold'
  from?: string
  to?: string
}

export interface ReviewState {
  key: string
  status: ExceptionStatus
  cause?: Cause
  memo: string
  /** 누적 처리 시간(ms), 탭 비활성 시간 제외 */
  activeMs: number
  decidedAt?: string
  /** 마지막 승인·보류 방식: 상세 패널(처리 시간 측정됨) 또는 일괄 보류(측정 안 됨) */
  decidedVia?: 'panel' | 'bulk'
  history: HistoryEntry[]
}

export interface RuleRunInfo {
  ruleId: RuleId
  status: 'ran' | 'skipped' | 'disabled'
  skipReason?: string
  /** 점검은 했지만 알려야 할 사항 (예: 기본 209시간 적용, 일부 하위 항목 미점검) */
  notes?: string[]
  hitCount: number
}
