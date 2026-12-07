import { FIELD_LABELS, type FieldKey, type PayrollSheet, type RuleId } from '../types'
import { FIELD_MISSING, type RuleOutput } from './context'

/** 필요한 열 중 매핑되지 않은 것의 한글 이름 */
export function missingFields(sheets: PayrollSheet[], fields: FieldKey[]): string[] {
  const missing = new Set<string>()
  for (const s of sheets) for (const f of fields) if (s.mapping[f] == null) missing.add(FIELD_LABELS[f])
  return [...missing]
}

export function skipped(ruleId: RuleId, missing: string[]): RuleOutput {
  return { run: { ruleId, status: 'skipped', skipReason: FIELD_MISSING(missing), hitCount: 0 }, hits: [] }
}
