import { FIELD_LABELS, REQUIRED_FIELDS, type FieldKey, type NumericField, type Period } from '../types'
import { rowKey, type KeyedHit, type Rule, type RuleOutput } from './context'
import { won } from './format'

/** R6 데이터 품질: 사번 중복, 필수 값 빈칸, 음수 금액 (전월·당월 모두 점검) */
export const r6Quality: Rule = {
  id: 'R6',
  evaluate(ctx): RuleOutput {
    const hits: KeyedHit[] = []
    for (const period of ['curr', 'prev'] as Period[]) {
      const sheet = ctx[period]
      const label = period === 'curr' ? '당월' : '전월'
      const dups = ctx.index[period].dupEmpNos

      for (const row of sheet.rows) {
        const key = rowKey(row, period, ctx)
        const push = (subId: string, summary: string, formula: string, fields: FieldKey[]) =>
          hits.push({ key, period, row, hit: { ruleId: 'R6', subId, severity: 'high', summary, formula, fields } })

        if (row.empNo != null && dups.has(row.empNo)) {
          const lines = sheet.rows.filter((r) => r.empNo === row.empNo).map((r) => `${r.rowIndex}행`)
          push('dupEmpNo', `${label} 파일에 같은 사번이 ${lines.length}번 나옴`, `사번 ${row.empNo}: ${lines.join(', ')}`, ['empNo'])
        }

        const blanks = REQUIRED_FIELDS.filter((f) => {
          if (sheet.mapping[f] == null) return false
          if (f === 'empNo' || f === 'name') return row[f] == null
          return row.values[f] == null
        })
        if (blanks.length) {
          const names = blanks.map((f) => FIELD_LABELS[f]).join(', ')
          push('blank', `${label} 필수 값 빈칸: ${names}`, `${label} ${row.rowIndex}행의 ${names} 칸이 비어 있음`, [...blanks])
        }

        const negatives = (Object.entries(row.values) as [NumericField, number | null][]).filter(
          (e): e is [NumericField, number] => e[1] != null && e[1] < 0,
        )
        if (negatives.length) {
          push(
            'negative',
            `${label} 음수 금액: ${negatives.map(([f]) => FIELD_LABELS[f]).join(', ')}`,
            negatives.map(([f, v]) => `${FIELD_LABELS[f]} ${won(v)} < 0`).join(', '),
            negatives.map(([f]) => f),
          )
        }
      }
    }
    return { run: { ruleId: 'R6', status: 'ran', hitCount: hits.length }, hits }
  },
}
