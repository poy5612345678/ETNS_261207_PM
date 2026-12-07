import { describe, expect, it } from 'vitest'
import { createDefaultSettings } from '../src/domain/config/defaults'
import {
  addYear, hasErrors, parseNumberText, percentTextToRate, rateToPercentText, removeYear, restoreSettings, settingsEqual, validateSettings,
} from '../src/domain/config/edit'
import { runRules } from '../src/domain/rules/engine'
import { NORMAL, sheet } from './helpers'

const paths = (s = createDefaultSettings()) => validateSettings(s).map((i) => `${i.level}:${i.path}`)

describe('퍼센트·숫자 변환', () => {
  it('비율 ↔ 퍼센트 글자 (부동소수 오차 없이)', () => {
    expect(rateToPercentText(0.03595)).toBe('3.595')
    expect(rateToPercentText(0.1314)).toBe('13.14')
    expect(rateToPercentText(0.009)).toBe('0.9')
    expect(percentTextToRate('3.595')).toBe(0.03595)
    expect(percentTextToRate('4.75')).toBe(0.0475)
    expect(percentTextToRate('13.14 %')).toBe(0.1314)
  })
  it('쉼표·원 허용, 숫자가 아니면 NaN', () => {
    expect(parseNumberText('10,320')).toBe(10320)
    expect(parseNumberText('1,000원')).toBe(1000)
    expect(parseNumberText('')).toBeNaN()
    expect(parseNumberText('abc')).toBeNaN()
    expect(parseNumberText('1.2.3')).toBeNaN()
    expect(percentTextToRate('')).toBeNaN()
  })
})

describe('validateSettings', () => {
  it('기본값은 오류·경고 없음', () => {
    expect(paths()).toEqual([])
  })

  it('최저시급·근로시간·요율 범위 오류', () => {
    const s = createDefaultSettings()
    s.years[2026]!.minHourlyWage = 0
    s.years[2026]!.defaultMonthlyHours = NaN
    s.years[2026]!.rates.healthEmployee = 1.2
    s.years[2026]!.rates.employmentEmployee = -0.01
    expect(paths(s)).toEqual([
      'error:years.2026.minHourlyWage',
      'error:years.2026.defaultMonthlyHours',
      'error:years.2026.rates.healthEmployee',
      'error:years.2026.rates.employmentEmployee',
    ])
  })

  it('근로자 요율이 전체 요율보다 크면 경고(저장은 가능)', () => {
    const s = createDefaultSettings()
    s.years[2026]!.rates.pensionEmployee = 0.1
    const issues = validateSettings(s)
    expect(issues).toEqual([expect.objectContaining({ level: 'warning', path: 'years.2026.rates.pensionEmployee' })])
    expect(hasErrors(issues)).toBe(false)
  })

  it('기준소득월액: 비우면 통과, 하한 > 상한이면 오류', () => {
    const s = createDefaultSettings()
    s.years[2026]!.pensionBase = { min: 400_000, max: null }
    expect(paths(s)).toEqual([])
    s.years[2026]!.pensionBase = { min: 6_000_000, max: 400_000 }
    expect(paths(s)).toEqual(['error:years.2026.pensionBase.max'])
    s.years[2026]!.pensionBase = { min: -1, max: null }
    expect(paths(s)).toEqual(['error:years.2026.pensionBase.min'])
  })

  it('R1 높음 기준은 점검 기준보다 커야 함', () => {
    const s = createDefaultSettings()
    s.rules.r1 = { threshold: 0.5, highThreshold: 0.5 }
    expect(paths(s)).toEqual(['error:rules.r1.highThreshold'])
    s.rules.r1 = { threshold: 0, highThreshold: 0.5 }
    expect(paths(s)).toEqual(['error:rules.r1.threshold'])
  })

  it('허용오차는 0 이상 정수, 모든 규칙 끄면 경고', () => {
    const s = createDefaultSettings()
    s.rules.deductionTolerance = 10.5
    for (const k of Object.keys(s.rules.enabled) as (keyof typeof s.rules.enabled)[]) s.rules.enabled[k] = false
    expect(paths(s)).toEqual(['error:rules.deductionTolerance', 'warning:rules.enabled'])
  })

  it('비과세 한도는 0 이상 정수', () => {
    const s = createDefaultSettings()
    s.rules.nonTaxableLimit = -1
    expect(paths(s)).toEqual(['error:rules.nonTaxableLimit'])
  })

  it('비과세 한도가 없는 예전 저장본은 기본값(20만 원)으로 읽고 R7·R8은 켠다', () => {
    const old = structuredClone(createDefaultSettings()) as unknown as { rules: Record<string, unknown> & { enabled: Record<string, boolean> } }
    delete old.rules.nonTaxableLimit
    delete old.rules.enabled.R7
    delete old.rules.enabled.R8
    const r = restoreSettings(old)
    expect(r.warning).toBeNull()
    expect([r.settings.rules.nonTaxableLimit, r.settings.rules.enabled.R7, r.settings.rules.enabled.R8]).toEqual([200_000, true, true])
  })

  it('연도가 하나도 없으면 오류', () => {
    const s = createDefaultSettings()
    s.years = {}
    expect(paths(s)).toEqual(['error:years'])
  })
})

describe('연도 추가·삭제', () => {
  it('직전 연도 값을 복사해 추가 (원본과 분리)', () => {
    const s = createDefaultSettings()
    s.years[2026]!.minHourlyWage = 11_111
    const r = addYear(s, 2027)
    if (!r.ok) throw new Error(r.message)
    expect(r.copiedFrom).toBe(2026)
    expect(r.settings.years[2027]).toMatchObject({ year: 2027, minHourlyWage: 11_111 })
    r.settings.years[2027]!.rates.pensionEmployee = 0.05
    expect(s.years[2026]!.rates.pensionEmployee).toBe(0.0475)
    expect(s.years[2027]).toBeUndefined()
  })

  it('이전 연도가 없으면 가장 가까운 이후 연도를 복사', () => {
    const s = addYear(createDefaultSettings(), 2028)
    if (!s.ok) throw new Error()
    const r = addYear(s.settings, 2025)
    expect(r.ok && r.copiedFrom).toBe(2026)
    const r2 = addYear(s.settings, 2027)
    expect(r2.ok && r2.copiedFrom).toBe(2026)
  })

  it('중복·범위 밖 연도는 거부', () => {
    expect(addYear(createDefaultSettings(), 2026)).toMatchObject({ ok: false })
    expect(addYear(createDefaultSettings(), 1999)).toMatchObject({ ok: false })
    expect(addYear(createDefaultSettings(), 2026.5)).toMatchObject({ ok: false })
  })

  it('마지막 남은 연도는 삭제 불가', () => {
    const s = createDefaultSettings()
    expect(removeYear(s, 2026)).toMatchObject({ ok: false })
    const added = addYear(s, 2027)
    if (!added.ok) throw new Error()
    const r = removeYear(added.settings, 2026)
    expect(r.ok && Object.keys(r.settings.years)).toEqual(['2027'])
  })
})

describe('restoreSettings (저장본 읽기)', () => {
  it('저장본이 없으면 기본값', () => {
    expect(restoreSettings(undefined)).toEqual({ settings: createDefaultSettings(), warning: null })
  })

  it('정상 저장본은 그대로', () => {
    const s = createDefaultSettings()
    s.rules.enabled.R5 = false
    s.years[2026]!.minHourlyWage = 11_000
    const r = restoreSettings(structuredClone(s))
    expect(r.warning).toBeNull()
    expect(settingsEqual(r.settings, s)).toBe(true)
  })

  it('빠진 항목은 기본값으로 채움', () => {
    const r = restoreSettings({ years: { 2027: { minHourlyWage: 11_000 } }, rules: { enabled: { R2: false } } })
    expect(r.warning).toBeNull()
    expect(r.settings.years[2027]).toMatchObject({ year: 2027, minHourlyWage: 11_000, defaultMonthlyHours: 209 })
    expect(r.settings.rules.enabled).toMatchObject({ R1: true, R2: false })
    expect(r.settings.rules.rounding).toBe('floor10')
  })

  it('깨진 저장본은 기본값 + 경고', () => {
    const r = restoreSettings({ years: {}, rules: {} })
    expect(r.warning).toMatch(/기본값/)
    expect(settingsEqual(r.settings, createDefaultSettings())).toBe(true)
  })
})

describe('settingsEqual', () => {
  it('연도 추가 순서와 무관, 값이 다르면 다름', () => {
    const a = addYear(createDefaultSettings(), 2027)
    if (!a.ok) throw new Error()
    const b = createDefaultSettings()
    b.years = { 2027: { ...structuredClone(b.years[2026]!), year: 2027 }, 2026: b.years[2026]! }
    expect(settingsEqual(a.settings, b)).toBe(true)
    b.rules.deductionTolerance = 500
    expect(settingsEqual(a.settings, b)).toBe(false)
  })
})

describe('설정 변경이 점검에 반영됨', () => {
  it('최저시급을 올리면 정상 직원도 R2에 걸리고, 추가한 연도 설정으로 점검된다', () => {
    const added = addYear(createDefaultSettings(), 2027)
    if (!added.ok) throw new Error()
    const s = added.settings
    s.years[2027]!.minHourlyWage = 20_000
    const prev = sheet('prev', [{ empNo: 'A' }])
    const curr = sheet('curr', [{ empNo: 'A' }])
    const r2026 = runRules({ prev, curr, settings: s, year: 2026 })
    const r2027 = runRules({ prev, curr, settings: s, year: 2027 })
    expect(r2026.exceptions).toHaveLength(0)
    expect(r2027.exceptions.map((e) => e.hits.map((h) => h.ruleId))).toEqual([['R2']])
    expect(NORMAL.basePay / 209).toBeLessThan(20_000)
  })
})
