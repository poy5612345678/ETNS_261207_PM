import { createDefaultSettings } from '../src/domain/config/defaults'
import type { AppSettings } from '../src/domain/config/types'
import { runRules } from '../src/domain/rules/engine'
import { FIELD_LABELS, type FieldKey, type NumericField, type PayrollRow, type PayrollSheet, type Period } from '../src/domain/types'

export const ALL_FIELDS = Object.keys(FIELD_LABELS) as FieldKey[]

export interface RowInput {
  empNo?: string | null
  name?: string | null
  dept?: string | null
  basePay?: number | null
  grossPay?: number | null
  nonTaxable?: number | null
  pension?: number | null
  health?: number | null
  longTermCare?: number | null
  employment?: number | null
  monthlyHours?: number | null
  overtimePay?: number | null
  otherAllowance?: number | null
  incomeTax?: number | null
  localIncomeTax?: number | null
  netPay?: number | null
}

/** 정상 공제가 들어간 기본 행 (총지급액 3,200,000, 비과세 200,000 → 과세 3,000,000) */
export const NORMAL: Record<'basePay' | 'grossPay' | 'nonTaxable' | 'pension' | 'health' | 'longTermCare' | 'employment' | 'monthlyHours', number> = {
  basePay: 2_800_000,
  grossPay: 3_200_000,
  nonTaxable: 200_000,
  pension: 142_500, // 3,000,000 × 4.75%
  health: 107_850, // 3,000,000 × 3.595%
  longTermCare: 14_170, // floor10(107,850 × 13.14%) = floor10(14,171.49)
  employment: 27_000, // 3,000,000 × 0.9%
  monthlyHours: 209,
}

/** 행 목록으로 시트를 만든다. fields로 매핑된 열을 제한할 수 있다(기본: 전체) */
export function sheet(period: Period, rows: RowInput[], fields: FieldKey[] = ALL_FIELDS): PayrollSheet {
  const mapping = Object.fromEntries(fields.map((f) => [f, FIELD_LABELS[f]]))
  return {
    fileName: `${period}.xlsx`,
    period,
    headers: fields.map((f) => FIELD_LABELS[f]),
    mapping,
    rows: rows.map((r, i): PayrollRow => {
      const values: PayrollRow['values'] = {}
      for (const f of fields) {
        if (f === 'empNo' || f === 'name' || f === 'dept' || f === 'grade') continue
        const v = (r as Record<string, number | null | undefined>)[f]
        values[f as NumericField] = v === undefined ? (NORMAL as Record<string, number>)[f] ?? null : v
      }
      return {
        rowIndex: i + 2,
        empNo: r.empNo === undefined ? `E${i + 1}` : r.empNo,
        name: r.name === undefined ? `직원${i + 1}` : r.name,
        dept: r.dept ?? '총무팀',
        grade: null,
        values,
      }
    }),
  }
}

export function run(prev: PayrollSheet, curr: PayrollSheet, tweak?: (s: AppSettings) => void) {
  const settings = createDefaultSettings()
  tweak?.(settings)
  return runRules({ prev, curr, settings, year: 2026 })
}

export const hitsOf = (result: ReturnType<typeof run>, ruleId: string) =>
  result.exceptions.flatMap((e) => e.hits.filter((h) => h.ruleId === ruleId).map((h) => ({ key: e.key, ...h })))

export const runOf = (result: ReturnType<typeof run>, ruleId: string) => result.ruleRuns.find((r) => r.ruleId === ruleId)!
