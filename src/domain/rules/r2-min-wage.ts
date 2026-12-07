import { hasField, rowKey, type Rule, type RuleOutput } from './context'
import { hours, won } from './format'
import { missingFields, skipped } from './helpers'

/** R2 최저임금 미달: 기본급 ÷ 월소정근로시간 < 최저시급 */
export const r2MinWage: Rule = {
  id: 'R2',
  evaluate(ctx): RuleOutput {
    const missing = missingFields([ctx.curr], ['basePay'])
    if (missing.length) return skipped('R2', missing)
    const { minHourlyWage, defaultMonthlyHours } = ctx.year
    const out: RuleOutput = { run: { ruleId: 'R2', status: 'ran', hitCount: 0 }, hits: [] }
    if (!hasField(ctx.curr, 'monthlyHours')) {
      out.run.notes = [`월소정근로시간 열이 없어 ${hours(defaultMonthlyHours)}을 적용함`]
    }

    for (const row of ctx.curr.rows) {
      const base = row.values.basePay
      if (base == null || base < 0) continue // 빈칸·음수는 R6
      const rowHours = row.values.monthlyHours
      const usedDefault = rowHours == null || rowHours <= 0
      const h = usedDefault ? defaultMonthlyHours : rowHours
      const hourly = base / h
      if (hourly >= minHourlyWage) continue
      out.hits.push({
        key: rowKey(row, 'curr', ctx), period: 'curr', row,
        hit: {
          ruleId: 'R2',
          severity: 'high',
          summary: `시급 환산 ${won(Math.floor(hourly))}, ${ctx.year.year}년 최저시급 ${won(minHourlyWage)} 미달`,
          formula: `${won(base)} ÷ ${hours(h)}${usedDefault ? '(기본값)' : ''} = ${won(Math.floor(hourly))} < ${won(minHourlyWage)}`,
          fields: usedDefault ? ['basePay'] : ['basePay', 'monthlyHours'],
        },
      })
    }
    out.run.hitCount = out.hits.length
    return out
  },
}
