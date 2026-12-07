import type { AppSettings } from '../config/types'
import { SEVERITY_RANK, type ExceptionItem, type PayrollSheet, type RuleId, type RuleRunInfo } from '../types'
import { buildContext, type Rule } from './context'
import { r1Change } from './r1-change'
import { r2MinWage } from './r2-min-wage'
import { r3Pension } from './r3-pension'
import { r4Insurance } from './r4-insurance'
import { r5Headcount } from './r5-headcount'
import { r6Quality } from './r6-quality'
import { r7Consistency } from './r7-consistency'
import { r8NonTaxable } from './r8-non-taxable'

export const RULES: readonly Rule[] = [r1Change, r2MinWage, r3Pension, r4Insurance, r5Headcount, r6Quality, r7Consistency, r8NonTaxable]

export interface RunInput {
  prev: PayrollSheet
  curr: PayrollSheet
  settings: AppSettings
  year: number
}

export interface ChangeRateEntry {
  key: string
  name: string | null
  dept: string | null
  rate: number
}

export interface RunResult {
  ruleRuns: RuleRunInfo[]
  exceptions: ExceptionItem[]
  /** 전월·당월 비교 가능한 전 직원의 변동률 (|변동률| 내림차순, 대시보드 상위 10명용) */
  changeRates: ChangeRateEntry[]
}

const RULE_ORDER: Record<RuleId, number> = { R1: 1, R2: 2, R3: 3, R4: 4, R5: 5, R6: 6, R7: 7, R8: 8 }

/** 규칙 실행 + 직원별 1행 병합. 입력을 변경하지 않는 순수 함수 */
export function runRules({ prev, curr, settings, year }: RunInput): RunResult {
  const ctx = buildContext(prev, curr, settings, year)
  const ruleRuns: RuleRunInfo[] = []
  const items = new Map<string, ExceptionItem>()
  let changeRates: ChangeRateEntry[] = []

  for (const rule of RULES) {
    if (!settings.rules.enabled[rule.id]) {
      ruleRuns.push({ ruleId: rule.id, status: 'disabled', hitCount: 0 })
      continue
    }
    const out = rule.evaluate(ctx)
    ruleRuns.push(out.run)
    for (const { key, period, row, hit } of out.hits) {
      let item = items.get(key)
      if (!item) {
        item = { key, empNo: row.empNo, name: row.name, dept: row.dept, hits: [], severity: hit.severity }
        items.set(key, item)
      }
      item[period] ??= row
      item.hits.push(hit)
      if (SEVERITY_RANK[hit.severity] > SEVERITY_RANK[item.severity]) item.severity = hit.severity
    }
    if (out.changeRates) {
      changeRates = out.changeRates.map(({ key, rate }) => {
        const row = ctx.index.curr.byEmp.get(key)
        return { key, name: row?.name ?? null, dept: row?.dept ?? null, rate }
      })
    }
  }

  const rateByKey = new Map(changeRates.map((c) => [c.key, c.rate]))
  for (const item of items.values()) {
    // 비교 표용 반대편 행 채우기 (사번이 그 파일에서 고유할 때만)
    if (item.empNo != null) {
      item.prev ??= ctx.index.prev.byEmp.get(item.empNo)
      item.curr ??= ctx.index.curr.byEmp.get(item.empNo)
    }
    // 이름·부서는 당월 우선
    item.name = item.curr?.name ?? item.prev?.name ?? item.name
    item.dept = item.curr?.dept ?? item.prev?.dept ?? item.dept
    const rate = rateByKey.get(item.key)
    if (rate !== undefined) item.changeRate = rate
    item.hits.sort((a, b) => RULE_ORDER[a.ruleId] - RULE_ORDER[b.ruleId])
  }

  const exceptions = [...items.values()].sort(
    (a, b) =>
      SEVERITY_RANK[b.severity] - SEVERITY_RANK[a.severity] ||
      a.key.localeCompare(b.key, 'ko', { numeric: true }),
  )
  changeRates.sort((a, b) => Math.abs(b.rate) - Math.abs(a.rate))
  return { ruleRuns, exceptions, changeRates }
}
