import type { AppSettings, RuleSettings, YearConfig } from './types'

// 2026년 기본값 — 설정 화면에서 수정 가능. 공단 공시 기준으로 확인할 것.
export const DEFAULT_YEAR_2026: YearConfig = {
  year: 2026,
  minHourlyWage: 10_320,
  defaultMonthlyHours: 209,
  rates: {
    pensionTotal: 0.095,
    pensionEmployee: 0.0475,
    healthTotal: 0.0719,
    healthEmployee: 0.03595,
    longTermCareOfHealth: 0.1314,
    employmentEmployee: 0.009,
  },
  pensionBase: { min: null, max: null },
}

export const DEFAULT_RULE_SETTINGS: RuleSettings = {
  enabled: { R1: true, R2: true, R3: true, R4: true, R5: true, R6: true, R7: true, R8: true },
  r1: { threshold: 0.2, highThreshold: 0.5 },
  deductionTolerance: 1_000,
  nonTaxableLimit: 200_000, // 식대 비과세 월 한도
  rounding: 'floor10',
}

export function createDefaultSettings(): AppSettings {
  return structuredClone({
    years: { 2026: DEFAULT_YEAR_2026 },
    rules: DEFAULT_RULE_SETTINGS,
  })
}
