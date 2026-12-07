import { describe, expect, it } from 'vitest'
import { createDefaultSettings } from '../src/domain/config/defaults'
import { MissingYearConfigError } from '../src/domain/rules/context'
import { runRules } from '../src/domain/rules/engine'
import { NORMAL, run, runOf, sheet } from './helpers'

describe('규칙 엔진', () => {
  const prev = sheet('prev', [{ empNo: 'A', grossPay: 2_000_000 }, { empNo: 'B' }, { empNo: 'C' }])
  const curr = sheet('curr', [
    { empNo: 'A', pension: 1 }, // 2,000,000 → 3,200,000 (+60%) R1 높음 + R3
    { empNo: 'B', pension: NORMAL.pension + 5_000 }, // R3 확인
    { empNo: 'C' }, // 정상
    { empNo: 'D' }, // R5 신규
  ])

  it('직원당 1행으로 합치고 최고 심각도로 정렬', () => {
    const r = run(prev, curr)
    expect(r.exceptions.map((e) => [e.key, e.severity, e.hits.map((h) => h.ruleId)])).toEqual([
      ['A', 'high', ['R1', 'R3']],
      ['B', 'check', ['R3']],
      ['D', 'info', ['R5']],
    ])
    expect(r.exceptions[0]!.changeRate).toBeCloseTo(0.6)
  })

  it('정상 직원은 결과에 없다', () => {
    expect(run(prev, curr).exceptions.some((e) => e.key === 'C')).toBe(false)
  })

  it('끈 규칙은 disabled로 기록하고 실행하지 않는다', () => {
    const r = run(prev, curr, (s) => { s.rules.enabled.R3 = false })
    expect(runOf(r, 'R3')).toEqual({ ruleId: 'R3', status: 'disabled', hitCount: 0 })
    expect(r.exceptions.find((e) => e.key === 'B')).toBeUndefined()
  })

  it('규칙 실행 정보는 R1~R8 순서로 모두 담긴다', () => {
    expect(run(prev, curr).ruleRuns.map((x) => [x.ruleId, x.status, x.hitCount])).toEqual([
      ['R1', 'ran', 1], ['R2', 'ran', 0], ['R3', 'ran', 2], ['R4', 'ran', 0], ['R5', 'ran', 1], ['R6', 'ran', 0], ['R7', 'ran', 0], ['R8', 'ran', 0],
    ])
  })

  it('입력을 변경하지 않는다 (순수 함수)', () => {
    const settings = createDefaultSettings()
    const snapshot = structuredClone({ prev, curr, settings })
    runRules({ prev, curr, settings, year: 2026 })
    expect({ prev, curr, settings }).toEqual(snapshot)
  })

  it('같은 입력이면 같은 결과', () => {
    expect(run(prev, curr)).toEqual(run(prev, curr))
  })

  it('연도 설정이 없으면 오류', () => {
    expect(() => runRules({ prev, curr, settings: createDefaultSettings(), year: 2030 })).toThrow(MissingYearConfigError)
  })
})
