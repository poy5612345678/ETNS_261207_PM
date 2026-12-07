import { hasField, type Rule, type RuleOutput } from './context'
import { PENSION_CHECK, checkDeductions } from './deduction'
import { missingFields, skipped } from './helpers'

/** R3 국민연금 공제 불일치 */
export const r3Pension: Rule = {
  id: 'R3',
  evaluate(ctx): RuleOutput {
    const missing = missingFields([ctx.curr], ['grossPay', 'pension'])
    if (missing.length) return skipped('R3', missing)
    const notes: string[] = []
    if (!hasField(ctx.curr, 'nonTaxable')) notes.push('비과세 열이 없어 비과세 0원으로 계산함')
    const { min, max } = ctx.year.pensionBase
    if (min == null && max == null) notes.push('기준소득월액 상·하한이 비어 있어 상·하한은 점검에서 제외함')
    const hits = checkDeductions(ctx, 'R3', [PENSION_CHECK])
    return { run: { ruleId: 'R3', status: 'ran', hitCount: hits.length, ...(notes.length ? { notes } : {}) }, hits }
  },
}
