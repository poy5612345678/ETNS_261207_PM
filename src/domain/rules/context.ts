import type { AppSettings, RuleSettings, YearConfig } from '../config/types'
import type { FieldKey, PayrollRow, PayrollSheet, Period, RuleHit, RuleId, RuleRunInfo } from '../types'

export interface SheetIndex {
  /** 사번 → 행 (사번 중복·빈칸 행 제외) */
  byEmp: Map<string, PayrollRow>
  /** 이 파일에서 2행 이상 나온 사번 */
  dupEmpNos: Set<string>
  /** 이 파일의 모든 사번(빈칸 제외) */
  allEmpNos: Set<string>
}

export interface RuleContext {
  prev: PayrollSheet
  curr: PayrollSheet
  year: YearConfig
  rules: RuleSettings
  index: { prev: SheetIndex; curr: SheetIndex }
}

/** 규칙이 낸 한 건. key가 같은 결과는 엔진이 직원 1행으로 합친다 */
export interface KeyedHit {
  key: string
  period: Period
  row: PayrollRow
  hit: RuleHit
}

export interface RuleOutput {
  run: RuleRunInfo
  hits: KeyedHit[]
  /** R1 전용: 비교 가능한 모든 직원의 변동률(대시보드 상위 10명용) */
  changeRates?: { key: string; rate: number }[]
}

export interface Rule {
  id: RuleId
  evaluate(ctx: RuleContext): RuleOutput
}

export function buildIndex(sheet: PayrollSheet): SheetIndex {
  const counts = new Map<string, number>()
  for (const r of sheet.rows) if (r.empNo != null) counts.set(r.empNo, (counts.get(r.empNo) ?? 0) + 1)
  const dupEmpNos = new Set([...counts].filter(([, c]) => c > 1).map(([n]) => n))
  const byEmp = new Map<string, PayrollRow>()
  for (const r of sheet.rows) if (r.empNo != null && !dupEmpNos.has(r.empNo)) byEmp.set(r.empNo, r)
  return { byEmp, dupEmpNos, allEmpNos: new Set(counts.keys()) }
}

export function buildContext(prev: PayrollSheet, curr: PayrollSheet, settings: AppSettings, year: number): RuleContext {
  const yearConfig = settings.years[year]
  if (!yearConfig) throw new MissingYearConfigError(year)
  return {
    prev, curr, year: yearConfig, rules: settings.rules,
    index: { prev: buildIndex(prev), curr: buildIndex(curr) },
  }
}

export class MissingYearConfigError extends Error {
  readonly year: number
  constructor(year: number) {
    super(`${year}년 설정이 없습니다. 설정 화면에서 연도를 추가하세요.`)
    this.year = year
  }
}

/**
 * 예외 큐 행 key.
 * - 사번이 고유하면 사번 그대로(전월·당월이 같은 key로 합쳐짐)
 * - 사번 중복 행: `${사번}#${당월|전월}${행번호}`
 * - 사번 빈칸 행: `(사번없음)#${당월|전월}${행번호}`
 */
export function rowKey(row: PayrollRow, period: Period, ctx: RuleContext): string {
  const p = period === 'curr' ? '당월' : '전월'
  if (row.empNo == null) return `(사번없음)#${p}${row.rowIndex}행`
  if (ctx.index[period].dupEmpNos.has(row.empNo)) return `${row.empNo}#${p}${row.rowIndex}행`
  return row.empNo
}

export const hasField = (sheet: PayrollSheet, f: FieldKey) => sheet.mapping[f] != null

export const FIELD_MISSING = (labels: string[]) => `열이 없어 점검하지 않음: ${labels.join(', ')}`
