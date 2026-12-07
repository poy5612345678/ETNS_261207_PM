import { hasField, type Rule, type RuleOutput } from './context'
import { EMPLOYMENT_CHECK, HEALTH_CHECK, LTC_CHECK, checkDeductions, type DeductionCheck } from './deduction'
import { missingFields, skipped } from './helpers'

/** R4 건강보험·장기요양·고용보험 공제 불일치 (하위 항목별 판정) */
export const r4Insurance: Rule = {
  id: 'R4',
  evaluate(ctx): RuleOutput {
    const missingGross = missingFields([ctx.curr], ['grossPay'])
    if (missingGross.length) return skipped('R4', missingGross)
    const has = (f: 'health' | 'longTermCare' | 'employment' | 'nonTaxable') => hasField(ctx.curr, f)

    const checks: DeductionCheck[] = []
    const notes: string[] = []
    if (has('health')) checks.push(HEALTH_CHECK)
    else notes.push('건강보험 열이 없어 건강보험·장기요양을 점검하지 않음')
    if (has('health') && has('longTermCare')) checks.push(LTC_CHECK)
    else if (has('health')) notes.push('장기요양 열이 없어 장기요양을 점검하지 않음')
    if (has('employment')) checks.push(EMPLOYMENT_CHECK)
    else notes.push('고용보험 열이 없어 고용보험을 점검하지 않음')

    if (!checks.length) return skipped('R4', missingFields([ctx.curr], ['health', 'employment']))
    if (!has('nonTaxable')) notes.push('비과세 열이 없어 비과세 0원으로 계산함')
    const hits = checkDeductions(ctx, 'R4', checks)
    return { run: { ruleId: 'R4', status: 'ran', hitCount: hits.length, ...(notes.length ? { notes } : {}) }, hits }
  },
}
