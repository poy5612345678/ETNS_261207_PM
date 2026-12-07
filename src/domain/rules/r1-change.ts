import type { Rule, RuleOutput } from './context'
import { ratePct, signedPct, won } from './format'
import { missingFields, skipped } from './helpers'

/** R1 전월 대비 총지급액 변동 */
export const r1Change: Rule = {
  id: 'R1',
  evaluate(ctx): RuleOutput {
    const missing = missingFields([ctx.prev, ctx.curr], ['grossPay'])
    if (missing.length) return skipped('R1', missing)
    const { threshold, highThreshold } = ctx.rules.r1
    const changeRates: { key: string; rate: number }[] = []
    const out: RuleOutput = { run: { ruleId: 'R1', status: 'ran', hitCount: 0 }, hits: [], changeRates }

    for (const [empNo, curr] of ctx.index.curr.byEmp) {
      const prev = ctx.index.prev.byEmp.get(empNo)
      const p = prev?.values.grossPay
      const c = curr.values.grossPay
      // 비교 불가(신규·빈칸·0원 이하)는 R5/R6가 담당
      if (p == null || c == null || p <= 0) continue
      const rate = (c - p) / p
      changeRates.push({ key: empNo, rate })
      const abs = Math.abs(rate)
      if (abs <= threshold) continue
      const high = abs > highThreshold
      out.hits.push({
        key: empNo, period: 'curr', row: curr,
        hit: {
          ruleId: 'R1',
          severity: high ? 'high' : 'check',
          summary: `총지급액이 전월보다 ${signedPct(rate)} ${rate > 0 ? '증가' : '감소'}`,
          formula: `(${won(c)} − ${won(p)}) ÷ ${won(p)} = ${signedPct(rate)}, |변동률| > ${ratePct(high ? highThreshold : threshold)}`,
          fields: ['grossPay'],
        },
      })
    }
    out.run.hitCount = out.hits.length
    return out
  },
}
