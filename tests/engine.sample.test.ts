/**
 * 완료 기준 확인: 샘플에 심은 오류를 빠짐없이 찾고, 정상 직원은 걸리지 않는다.
 * 샘플이 없으면 먼저 `npm run gen:sample` 을 실행할 것.
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { createDefaultSettings } from '../src/domain/config/defaults'
import { normalizeSheet, type CellValue, type RawSheet } from '../src/domain/parse/normalize'
import { runRules, type RunResult } from '../src/domain/rules/engine'
import { FIELD_LABELS, type ColumnMapping, type FieldKey, type Period } from '../src/domain/types'

XLSX.set_fs(fs)
const DIR = path.resolve(__dirname, '../sample')

function readRaw(file: string): RawSheet {
  const ws = XLSX.readFile(path.join(DIR, file)).Sheets['급여대장']!
  const headers = (XLSX.utils.sheet_to_json<string[]>(ws, { header: 1 })[0] ?? []).map(String)
  const records = XLSX.utils.sheet_to_json<Record<string, CellValue>>(ws, { defval: null })
  return { fileName: file, headers, records }
}

const STANDARD: ColumnMapping = Object.fromEntries(Object.entries(FIELD_LABELS).map(([f, label]) => [f, label]))
const ALT: ColumnMapping = {
  empNo: '사원번호', name: '성명', dept: '소속', grade: '직위', basePay: '기본 급여',
  overtimePay: '시간외수당', otherAllowance: '제수당', nonTaxable: '비과세액', grossPay: '지급총액',
  pension: '국민연금(근로자)', health: '건강보험료', longTermCare: '장기요양보험료', employment: '고용보험료',
  incomeTax: '갑근세', localIncomeTax: '주민세', netPay: '차인지급액', monthlyHours: '소정근로시간',
}

const load = (file: string, period: Period, mapping: ColumnMapping) => normalizeSheet(readRaw(file), period, mapping)

interface Expected {
  planted: { empNo: string; ruleId: string; subId?: string; note: string }[]
  normalEmpNos: string[]
}

let expected: Expected
let result: RunResult

beforeAll(() => {
  if (!fs.existsSync(path.join(DIR, 'expected.json'))) throw new Error('샘플이 없습니다. 먼저 npm run gen:sample 을 실행하세요.')
  expected = JSON.parse(fs.readFileSync(path.join(DIR, 'expected.json'), 'utf8'))
  result = runRules({
    prev: load('전월_급여대장.xlsx', 'prev', STANDARD),
    curr: load('당월_급여대장.xlsx', 'curr', STANDARD),
    settings: createDefaultSettings(),
    year: 2026,
  })
})

describe('샘플 대조', () => {
  it('모든 규칙이 실행됨 (건너뜀 없음)', () => {
    expect(result.ruleRuns.map((r) => r.status)).toEqual(Array(6).fill('ran'))
  })

  it('심은 오류 15건을 빠짐없이 검출', () => {
    const missed = expected.planted.filter(
      (p) => !result.exceptions.some((e) => e.empNo === p.empNo && e.hits.some((h) => h.ruleId === p.ruleId && (p.subId == null || h.subId === p.subId))),
    )
    expect(missed).toEqual([])
    expect(expected.planted).toHaveLength(15)
  })

  it('정상 직원 27명은 예외 큐에 없음', () => {
    const flagged = new Set(result.exceptions.map((e) => e.empNo))
    expect(expected.normalEmpNos.filter((n) => flagged.has(n))).toEqual([])
  })

  it('심은 직원에게는 심은 규칙만 걸림 (오탐 없음)', () => {
    const plantedRules = new Map<string, Set<string>>()
    for (const p of expected.planted) plantedRules.set(p.empNo, (plantedRules.get(p.empNo) ?? new Set()).add(p.ruleId))
    const extra = result.exceptions.flatMap((e) =>
      e.hits.filter((h) => !plantedRules.get(e.empNo ?? '')?.has(h.ruleId)).map((h) => `${e.key} ${h.ruleId}: ${h.summary}`),
    )
    expect(extra).toEqual([])
  })

  it('예외 큐 16행 (사번 중복 직원은 행별 2행)', () => {
    expect(result.exceptions).toHaveLength(16)
    expect(result.exceptions.filter((e) => e.key.includes('#')).map((e) => e.key)).toHaveLength(2)
  })

  it('R1 심각도: +25%·−30%는 확인, +60%·−55%는 높음', () => {
    const r1 = expected.planted.filter((p) => p.ruleId === 'R1').map((p) => result.exceptions.find((e) => e.key === p.empNo)!.severity)
    expect(r1).toEqual(['check', 'high', 'check', 'high'])
  })
})

describe('열 이름이 다른 엑셀', () => {
  it('열 매핑만 바꾸면 같은 결과', () => {
    const alt = runRules({
      prev: load('전월_급여대장.xlsx', 'prev', STANDARD),
      curr: load('당월_급여대장_다른열이름.xlsx', 'curr', ALT),
      settings: createDefaultSettings(),
      year: 2026,
    })
    const summarize = (r: RunResult) => r.exceptions.map((e) => [e.key, e.hits.map((h) => h.formula)])
    expect(summarize(alt)).toEqual(summarize(result))
  })

  it('선택 열이 빠지면 해당 규칙만 건너뜀', () => {
    const without = (m: ColumnMapping, ...drop: FieldKey[]) => Object.fromEntries(Object.entries(m).filter(([f]) => !drop.includes(f as FieldKey)))
    const r = runRules({
      prev: load('전월_급여대장.xlsx', 'prev', STANDARD),
      curr: load('당월_급여대장.xlsx', 'curr', without(STANDARD, 'pension')),
      settings: createDefaultSettings(),
      year: 2026,
    })
    expect(r.ruleRuns.find((x) => x.ruleId === 'R3')).toMatchObject({ status: 'skipped', skipReason: '열이 없어 점검하지 않음: 국민연금' })
    expect(r.exceptions.some((e) => e.hits.some((h) => h.ruleId === 'R3'))).toBe(false)
  })
})
