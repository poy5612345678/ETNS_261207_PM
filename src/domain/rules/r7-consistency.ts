import { applyRounding } from '../calc'
import { FIELD_LABELS, type NumericField, type Severity } from '../types'
import { hasField, rowKey, type KeyedHit, type Rule, type RuleOutput } from './context'
import { signedWon, won } from './format'
import { skipped } from './helpers'

const GROSS_PARTS: NumericField[] = ['basePay', 'overtimePay', 'otherAllowance', 'nonTaxable']
const DEDUCTIONS: NumericField[] = ['pension', 'health', 'longTermCare', 'employment', 'incomeTax', 'localIncomeTax']
/** 지방소득세는 10원 미만 절사라 이 정도 차이는 계산 방식 차이로 본다 */
export const LOCAL_TAX_TOLERANCE = 10

/**
 * R7 지급·공제 계산 정합성 (당월)
 * - 지방소득세 = 소득세 × 10% (10원 미만 절사)
 * - 총지급액 = 기본급 + 연장·야간·휴일수당 + 기타수당 + 비과세 (네 열이 모두 있을 때)
 * - 실수령액 ≤ 총지급액 − 공제 합계 (더 받으면 과지급 의심. 덜 받는 건 명세 외 공제일 수 있어 보지 않음)
 */
export const r7Consistency: Rule = {
  id: 'R7',
  evaluate(ctx): RuleOutput {
    const c = ctx.curr
    const has = (f: NumericField) => hasField(c, f)
    const doLocal = has('incomeTax') && has('localIncomeTax')
    const doGross = has('grossPay') && GROSS_PARTS.every(has)
    const usedDeductions = DEDUCTIONS.filter(has)
    const doNet = has('grossPay') && has('netPay') && usedDeductions.length > 0
    if (!doLocal && !doGross && !doNet) {
      return skipped('R7', ['소득세·지방소득세 또는 총지급액·실수령액'])
    }

    const tol = ctx.rules.deductionTolerance
    const notes: string[] = []
    if (!doLocal) notes.push('소득세·지방소득세 열이 없어 지방소득세 점검 안 함')
    if (!doGross) notes.push('지급 항목 열이 모두 있지 않아 총지급액 합계 점검 안 함')
    if (!doNet) notes.push('실수령액·공제 열이 없어 실수령액 점검 안 함')
    else if (usedDeductions.length < DEDUCTIONS.length) {
      notes.push(`실수령액 점검에 쓴 공제: ${usedDeductions.map((f) => FIELD_LABELS[f]).join(', ')}`)
    }

    const hits: KeyedHit[] = []
    for (const row of c.rows) {
      const v = row.values
      const key = rowKey(row, 'curr', ctx)
      const push = (subId: string, severity: Severity, summary: string, formula: string, fields: NumericField[]) =>
        hits.push({ key, period: 'curr', row, hit: { ruleId: 'R7', subId, severity, summary, formula, fields } })

      const tax = v.incomeTax
      const local = v.localIncomeTax
      if (doLocal && tax != null && local != null && tax >= 0 && local >= 0) {
        const expected = applyRounding(tax * 0.1, 'floor10')
        const diff = local - expected
        if (Math.abs(diff) > LOCAL_TAX_TOLERANCE) {
          push('localTax', 'check', `지방소득세가 소득세의 10%와 ${signedWon(diff)} 다름`,
            `소득세 ${won(tax)} × 10% = ${won(expected)} (10원 미만 절사), 실제 ${won(local)}`,
            ['localIncomeTax', 'incomeTax'])
        }
      }

      const gross = v.grossPay
      if (doGross && gross != null && GROSS_PARTS.every((f) => v[f] != null)) {
        const sum = GROSS_PARTS.reduce((s, f) => s + (v[f] ?? 0), 0)
        const diff = gross - sum
        if (Math.abs(diff) > tol) {
          push('grossSum', 'check', `총지급액이 지급 항목 합계와 ${signedWon(diff)} 다름`,
            `${GROSS_PARTS.map((f) => `${FIELD_LABELS[f]} ${won(v[f] ?? 0)}`).join(' + ')} = ${won(sum)}, 총지급액 ${won(gross)} (매핑하지 않은 지급 항목이 있으면 차이 날 수 있음)`,
            ['grossPay', ...GROSS_PARTS])
        }
      }

      const net = v.netPay
      if (doNet && gross != null && net != null && usedDeductions.every((f) => v[f] != null)) {
        const ded = usedDeductions.reduce((s, f) => s + (v[f] ?? 0), 0)
        const expected = gross - ded
        const diff = net - expected
        if (diff > tol) {
          push('netOver', 'high', `실수령액이 총지급액 − 공제보다 ${won(diff)} 많음 (과지급 의심)`,
            `${won(gross)} − 공제 ${won(ded)} = ${won(expected)}, 실수령액 ${won(net)}`,
            ['netPay', 'grossPay', ...usedDeductions])
        }
      }
    }
    return { run: { ruleId: 'R7', status: 'ran', hitCount: hits.length, ...(notes.length ? { notes } : {}) }, hits }
  },
}
