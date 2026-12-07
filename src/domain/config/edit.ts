import type { RuleId } from '../types'
import { createDefaultSettings, DEFAULT_RULE_SETTINGS, DEFAULT_YEAR_2026 } from './defaults'
import type { AppSettings, Rounding, RuleSettings, YearConfig } from './types'

// 설정 편집용 순수 함수: 검증, 연도 추가·삭제, 저장본 복원, 퍼센트 변환

export const YEAR_MIN = 2000
export const YEAR_MAX = 2100
export const ROUNDINGS: Rounding[] = ['floor10', 'round', 'none']
const RULE_IDS: RuleId[] = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8']

export interface SettingsIssue {
  /** 입력칸 위치. 예: 'years.2026.minHourlyWage', 'rules.r1.threshold' */
  path: string
  level: 'error' | 'warning'
  message: string
}

export type YearRateKey = keyof YearConfig['rates']

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)

// ---------- 퍼센트 변환 (화면은 %, 저장은 비율) ----------

/** 0.03595 → "3.595" (부동소수 오차 제거) */
export function rateToPercentText(rate: number): string {
  if (!isNum(rate)) return ''
  return String(Number((rate * 100).toFixed(6)))
}

/** "3.595" → 0.03595. 숫자가 아니면 NaN */
export function percentTextToRate(text: string): number {
  const v = parseNumberText(text)
  return isNum(v) ? Number((v / 100).toFixed(8)) : NaN
}

/** "10,320" → 10320. 빈칸·숫자 아님은 NaN */
export function parseNumberText(text: string): number {
  const t = text.replace(/[,\s원%]/g, '')
  if (t === '' || !/^-?\d*\.?\d+$|^-?\d+\.$/.test(t)) return NaN
  return Number(t)
}

// ---------- 검증 ----------

export function validateYear(y: YearConfig): SettingsIssue[] {
  const out: SettingsIssue[] = []
  const p = (k: string) => `years.${y.year}.${k}`
  const err = (path: string, message: string) => out.push({ path, level: 'error', message })
  const warn = (path: string, message: string) => out.push({ path, level: 'warning', message })
  const label = `${y.year}년`

  if (!isNum(y.minHourlyWage) || y.minHourlyWage <= 0 || !Number.isInteger(y.minHourlyWage)) {
    err(p('minHourlyWage'), `${label} 최저시급은 1원 이상의 정수로 입력하세요.`)
  }
  if (!isNum(y.defaultMonthlyHours) || y.defaultMonthlyHours <= 0 || y.defaultMonthlyHours > 744) {
    err(p('defaultMonthlyHours'), `${label} 월소정근로시간은 0보다 크고 744시간 이하로 입력하세요.`)
  }
  const rateLabels: Record<YearRateKey, string> = {
    pensionTotal: '국민연금 전체 요율',
    pensionEmployee: '국민연금 근로자 요율',
    healthTotal: '건강보험 전체 요율',
    healthEmployee: '건강보험 근로자 요율',
    longTermCareOfHealth: '장기요양 비율',
    employmentEmployee: '고용보험 근로자 요율',
  }
  for (const k of Object.keys(rateLabels) as YearRateKey[]) {
    const v = y.rates[k]
    if (!isNum(v) || v < 0 || v >= 1) err(p(`rates.${k}`), `${label} ${rateLabels[k]}은 0% 이상 100% 미만으로 입력하세요.`)
  }
  const pairs: [YearRateKey, YearRateKey, string][] = [
    ['pensionEmployee', 'pensionTotal', '국민연금'],
    ['healthEmployee', 'healthTotal', '건강보험'],
  ]
  for (const [emp, total, name] of pairs) {
    const e = y.rates[emp]
    const t = y.rates[total]
    const valid = (v: number) => isNum(v) && v >= 0 && v < 1
    if (valid(e) && valid(t) && e > t) warn(p(`rates.${emp}`), `${label} ${name} 근로자 요율이 전체 요율보다 큽니다. 값을 확인하세요.`)
  }
  const { min, max } = y.pensionBase
  for (const [k, v] of [['min', min], ['max', max]] as const) {
    if (v != null && (!isNum(v) || v < 0 || !Number.isInteger(v))) {
      err(p(`pensionBase.${k}`), `${label} 기준소득월액 ${k === 'min' ? '하한' : '상한'}은 0원 이상의 정수로 입력하거나 비워 두세요.`)
    }
  }
  if (isNum(min) && isNum(max) && min > max) err(p('pensionBase.max'), `${label} 기준소득월액 상한이 하한보다 작습니다.`)
  return out
}

export function validateRules(r: RuleSettings): SettingsIssue[] {
  const out: SettingsIssue[] = []
  const { threshold, highThreshold } = r.r1
  if (!isNum(threshold) || threshold <= 0) {
    out.push({ path: 'rules.r1.threshold', level: 'error', message: 'R1 점검 기준은 0%보다 크게 입력하세요.' })
  }
  if (!isNum(highThreshold) || highThreshold <= 0) {
    out.push({ path: 'rules.r1.highThreshold', level: 'error', message: 'R1 높음 기준은 0%보다 크게 입력하세요.' })
  } else if (isNum(threshold) && highThreshold <= threshold) {
    out.push({ path: 'rules.r1.highThreshold', level: 'error', message: 'R1 높음 기준은 점검 기준보다 커야 합니다.' })
  }
  if (!isNum(r.deductionTolerance) || r.deductionTolerance < 0 || !Number.isInteger(r.deductionTolerance)) {
    out.push({ path: 'rules.deductionTolerance', level: 'error', message: '공제 허용오차는 0원 이상의 정수로 입력하세요.' })
  }
  if (!isNum(r.nonTaxableLimit) || r.nonTaxableLimit < 0 || !Number.isInteger(r.nonTaxableLimit)) {
    out.push({ path: 'rules.nonTaxableLimit', level: 'error', message: '비과세 한도는 0원 이상의 정수로 입력하세요.' })
  }
  if (!ROUNDINGS.includes(r.rounding)) {
    out.push({ path: 'rules.rounding', level: 'error', message: '계산값 반올림 방식을 고르세요.' })
  }
  if (RULE_IDS.every((id) => !r.enabled[id])) {
    out.push({ path: 'rules.enabled', level: 'warning', message: '모든 규칙이 꺼져 있어 점검해도 확인할 직원이 나오지 않습니다.' })
  }
  return out
}

export function validateSettings(s: AppSettings): SettingsIssue[] {
  const years = Object.values(s.years)
  const out: SettingsIssue[] = []
  if (!years.length) out.push({ path: 'years', level: 'error', message: '연도 설정이 하나 이상 있어야 합니다.' })
  out.push(...validateRules(s.rules))
  for (const y of years.sort((a, b) => a.year - b.year)) out.push(...validateYear(y))
  return out
}

export const hasErrors = (issues: SettingsIssue[]) => issues.some((i) => i.level === 'error')

// ---------- 연도 추가·삭제 ----------

export type AddYearResult = { ok: true; settings: AppSettings; copiedFrom: number | null } | { ok: false; message: string }

/** 연도 추가. 직전 연도(없으면 가장 가까운 이후 연도) 값을 복사해 시작한다 */
export function addYear(s: AppSettings, year: number): AddYearResult {
  if (!Number.isInteger(year) || year < YEAR_MIN || year > YEAR_MAX) {
    return { ok: false, message: `${YEAR_MIN}~${YEAR_MAX} 사이의 연도를 입력하세요.` }
  }
  if (s.years[year]) return { ok: false, message: `${year}년 설정은 이미 있습니다.` }
  const existing = Object.keys(s.years).map(Number)
  const before = existing.filter((y) => y < year).sort((a, b) => b - a)[0]
  const after = existing.filter((y) => y > year).sort((a, b) => a - b)[0]
  const from = before ?? after ?? null
  const base = from != null ? s.years[from]! : DEFAULT_YEAR_2026
  const copy: YearConfig = { ...structuredClone(base), year }
  return { ok: true, settings: { ...s, years: { ...s.years, [year]: copy } }, copiedFrom: from }
}

export type RemoveYearResult = { ok: true; settings: AppSettings } | { ok: false; message: string }

export function removeYear(s: AppSettings, year: number): RemoveYearResult {
  if (!s.years[year]) return { ok: false, message: `${year}년 설정이 없습니다.` }
  if (Object.keys(s.years).length <= 1) return { ok: false, message: '연도 설정이 하나뿐이라 삭제할 수 없습니다.' }
  const years = { ...s.years }
  delete years[year]
  return { ok: true, settings: { ...s, years } }
}

// ---------- 저장본 복원 ----------

const numOr = (v: unknown, d: number) => (isNum(v) ? v : d)
const nullableNum = (v: unknown) => (isNum(v) ? v : null)
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' ? (v as Record<string, unknown>) : {})

function restoreYear(raw: unknown, year: number): YearConfig {
  const y = obj(raw)
  const rates = obj(y.rates)
  const base = obj(y.pensionBase)
  const d = DEFAULT_YEAR_2026
  return {
    year,
    minHourlyWage: numOr(y.minHourlyWage, d.minHourlyWage),
    defaultMonthlyHours: numOr(y.defaultMonthlyHours, d.defaultMonthlyHours),
    rates: {
      pensionTotal: numOr(rates.pensionTotal, d.rates.pensionTotal),
      pensionEmployee: numOr(rates.pensionEmployee, d.rates.pensionEmployee),
      healthTotal: numOr(rates.healthTotal, d.rates.healthTotal),
      healthEmployee: numOr(rates.healthEmployee, d.rates.healthEmployee),
      longTermCareOfHealth: numOr(rates.longTermCareOfHealth, d.rates.longTermCareOfHealth),
      employmentEmployee: numOr(rates.employmentEmployee, d.rates.employmentEmployee),
    },
    pensionBase: { min: nullableNum(base.min), max: nullableNum(base.max) },
  }
}

export type RestoreResult = { settings: AppSettings; warning: string | null }

/**
 * IndexedDB에서 읽은 설정을 현재 구조에 맞춘다.
 * 빠진 항목은 기본값으로 채우고, 검증 오류가 남으면 기본값으로 되돌린다.
 */
export function restoreSettings(raw: unknown): RestoreResult {
  if (raw == null) return { settings: createDefaultSettings(), warning: null }
  const fail = { settings: createDefaultSettings(), warning: '저장된 설정을 읽지 못해 기본값을 사용합니다. 설정 화면에서 다시 확인하세요.' }
  const r = obj(raw)
  const rawYears = obj(r.years)
  const years: Record<number, YearConfig> = {}
  for (const [k, v] of Object.entries(rawYears)) {
    const year = Number(k)
    if (Number.isInteger(year) && year >= YEAR_MIN && year <= YEAR_MAX) years[year] = restoreYear(v, year)
  }
  const rules = obj(r.rules)
  const enabledRaw = obj(rules.enabled)
  const r1 = obj(rules.r1)
  const d = DEFAULT_RULE_SETTINGS
  const settings: AppSettings = {
    years,
    rules: {
      enabled: Object.fromEntries(RULE_IDS.map((id) => [id, typeof enabledRaw[id] === 'boolean' ? enabledRaw[id] : d.enabled[id]])) as Record<RuleId, boolean>,
      r1: { threshold: numOr(r1.threshold, d.r1.threshold), highThreshold: numOr(r1.highThreshold, d.r1.highThreshold) },
      deductionTolerance: numOr(rules.deductionTolerance, d.deductionTolerance),
      nonTaxableLimit: numOr(rules.nonTaxableLimit, d.nonTaxableLimit),
      rounding: ROUNDINGS.includes(rules.rounding as Rounding) ? (rules.rounding as Rounding) : d.rounding,
    },
  }
  return hasErrors(validateSettings(settings)) ? fail : { settings, warning: null }
}

/** 두 설정이 같은지 (연도 키 순서 무관) */
export function settingsEqual(a: AppSettings, b: AppSettings): boolean {
  const canon = (s: AppSettings) =>
    JSON.stringify({ rules: s.rules, years: Object.keys(s.years).map(Number).sort((x, y) => x - y).map((y) => s.years[y]) }, (_k, v) =>
      typeof v === 'number' && Number.isNaN(v) ? 'NaN' : v,
    )
  return canon(a) === canon(b)
}
