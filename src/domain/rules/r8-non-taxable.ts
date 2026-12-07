import { rowKey, type Rule, type RuleOutput } from './context'
import { won } from './format'
import { missingFields, skipped } from './helpers'

/** R8 비과세 한도 초과: 비과세 합계가 설정한 월 한도(기본: 식대 20만 원)를 넘는지 */
export const r8NonTaxable: Rule = {
  id: 'R8',
  evaluate(ctx): RuleOutput {
    const missing = missingFields([ctx.curr], ['nonTaxable'])
    if (missing.length) return skipped('R8', missing)
    const limit = ctx.rules.nonTaxableLimit
    const out: RuleOutput = {
      run: { ruleId: 'R8', status: 'ran', hitCount: 0, notes: [`월 비과세 한도 ${won(limit)} 기준 (설정에서 변경)`] },
      hits: [],
    }
    for (const row of ctx.curr.rows) {
      const n = row.values.nonTaxable
      if (n == null || n <= limit) continue
      out.hits.push({
        key: rowKey(row, 'curr', ctx),
        period: 'curr',
        row,
        hit: {
          ruleId: 'R8',
          severity: 'check',
          summary: `비과세 ${won(n)}, 월 한도 ${won(limit)}보다 ${won(n - limit)} 많음`,
          formula: `${won(n)} > 한도 ${won(limit)} — 초과분은 과세 대상일 수 있음 (자가운전보조금·보육수당 등 다른 비과세 항목이 있으면 설정에서 한도를 올리세요)`,
          fields: ['nonTaxable'],
        },
      })
    }
    out.run.hitCount = out.hits.length
    return out
  },
}
