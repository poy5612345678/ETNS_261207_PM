import { expectedDeductions, type ExpectedDeductions } from '../calc'
import type { FieldKey, RuleHit, RuleId } from '../types'
import { hasField, rowKey, type KeyedHit, type RuleContext } from './context'
import { ratePct, signedWon, won } from './format'

const ROUNDING_LABEL = { floor10: '10원 미만 절사', round: '원 단위 반올림', none: '반올림 없음' } as const

type DeductionField = 'pension' | 'health' | 'longTermCare' | 'employment'

interface CalcInput {
  gross: number
  nonTaxable: number
  exp: ExpectedDeductions
  ctx: RuleContext
}

export interface DeductionCheck {
  subId: string
  field: DeductionField
  label: string
  /** 계산식 앞부분 (예: "(3,000,000원 − 비과세 200,000원) × 4.75%") */
  explain(x: CalcInput): string
}

/** R3·R4 공통: 각 당월 행의 공제 기대값과 실제값을 비교 */
export function checkDeductions(ctx: RuleContext, ruleId: RuleId, checks: DeductionCheck[]): KeyedHit[] {
  const hits: KeyedHit[] = []
  const tol = ctx.rules.deductionTolerance
  for (const row of ctx.curr.rows) {
    const gross = row.values.grossPay
    if (gross == null) continue // 빈칸은 R6
    const nonTaxable = row.values.nonTaxable ?? 0
    const exp = expectedDeductions(gross, nonTaxable, ctx.year, ctx.rules.rounding)
    const x: CalcInput = { gross, nonTaxable, exp, ctx }
    for (const c of checks) {
      const actual = row.values[c.field]
      if (actual == null) continue
      const expected = exp[c.field]
      const diff = actual - expected
      if (Math.abs(diff) <= tol) continue
      hits.push({ key: rowKey(row, 'curr', ctx), period: 'curr', row, hit: makeHit(ruleId, c, x, actual, expected, diff) })
    }
  }
  return hits
}

function makeHit(ruleId: RuleId, c: DeductionCheck, x: CalcInput, actual: number, expected: number, diff: number): RuleHit {
  const fields: FieldKey[] = ['grossPay', c.field]
  if (hasField(x.ctx.curr, 'nonTaxable')) fields.push('nonTaxable')
  if (c.field === 'longTermCare') fields.push('health')
  return {
    ruleId,
    subId: c.subId,
    severity: 'check',
    summary: `${c.label} 공제가 계산값보다 ${signedWon(diff)} ${diff > 0 ? '많음' : '적음'}`,
    formula: `${c.explain(x)} = ${won(expected)}(${ROUNDING_LABEL[x.ctx.rules.rounding]}), 실제 ${won(actual)}, 차이 ${signedWon(diff)} > 허용오차 ${won(x.ctx.rules.deductionTolerance)}`,
    fields,
  }
}

const taxableText = ({ gross, nonTaxable }: CalcInput) =>
  nonTaxable ? `(${won(gross)} − 비과세 ${won(nonTaxable)})` : won(gross)

export const PENSION_CHECK: DeductionCheck = {
  subId: 'pension',
  field: 'pension',
  label: '국민연금',
  explain: (x) => {
    const { min, max } = x.ctx.year.pensionBase
    const clamped = x.exp.pensionBase !== Math.max(0, x.gross - x.nonTaxable)
    const base = clamped
      ? `기준소득월액 ${won(x.exp.pensionBase)}(상·하한 ${min != null ? won(min) : '없음'} ~ ${max != null ? won(max) : '없음'} 적용)`
      : taxableText(x)
    return `${base} × ${ratePct(x.ctx.year.rates.pensionEmployee)}`
  },
}

export const HEALTH_CHECK: DeductionCheck = {
  subId: 'health',
  field: 'health',
  label: '건강보험',
  explain: (x) => `${taxableText(x)} × ${ratePct(x.ctx.year.rates.healthEmployee)}`,
}

export const LTC_CHECK: DeductionCheck = {
  subId: 'ltc',
  field: 'longTermCare',
  label: '장기요양',
  explain: (x) => `계산 건강보험료 ${won(x.exp.health)} × ${ratePct(x.ctx.year.rates.longTermCareOfHealth)}`,
}

export const EMPLOYMENT_CHECK: DeductionCheck = {
  subId: 'employment',
  field: 'employment',
  label: '고용보험',
  explain: (x) => `${taxableText(x)} × ${ratePct(x.ctx.year.rates.employmentEmployee)}`,
}
