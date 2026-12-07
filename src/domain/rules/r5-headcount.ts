import type { Period } from '../types'
import { rowKey, type Rule, type RuleOutput } from './context'

/** R5 인원 변동: 퇴사(전월에만 있음) / 입사(당월에만 있음) */
export const r5Headcount: Rule = {
  id: 'R5',
  evaluate(ctx): RuleOutput {
    const out: RuleOutput = { run: { ruleId: 'R5', status: 'ran', hitCount: 0 }, hits: [] }

    const scan = (from: Period, other: Period) => {
      const seen = new Set<string>()
      for (const row of ctx[from].rows) {
        if (row.empNo == null || ctx.index[other].allEmpNos.has(row.empNo) || seen.has(row.empNo)) continue
        seen.add(row.empNo)
        const left = from === 'prev'
        out.hits.push({
          key: rowKey(row, from, ctx), period: from, row,
          hit: {
            ruleId: 'R5',
            subId: left ? 'left' : 'joined',
            severity: 'info',
            summary: left ? '전월에 있었는데 당월에 없음 — 퇴사 처리 확인' : '당월에 새로 생김 — 입사 반영 확인',
            formula: left
              ? `사번 ${row.empNo}: 전월 ${row.rowIndex}행, 당월 없음`
              : `사번 ${row.empNo}: 전월 없음, 당월 ${row.rowIndex}행`,
            fields: ['empNo'],
          },
        })
      }
    }
    scan('prev', 'curr')
    scan('curr', 'prev')
    out.run.hitCount = out.hits.length
    return out
  },
}
