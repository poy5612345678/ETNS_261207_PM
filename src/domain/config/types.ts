import type { RuleId } from '../types'

export interface YearConfig {
  year: number
  /** 최저시급(원) */
  minHourlyWage: number
  /** 월소정근로시간 열이 없을 때 적용(시간) */
  defaultMonthlyHours: number
  rates: {
    /** 국민연금 전체 요율(표시용) */
    pensionTotal: number
    /** 국민연금 근로자 요율 */
    pensionEmployee: number
    /** 건강보험 전체 요율(표시용) */
    healthTotal: number
    /** 건강보험 근로자 요율 */
    healthEmployee: number
    /** 장기요양 = 건강보험료 × 이 비율 */
    longTermCareOfHealth: number
    /** 고용보험 근로자 요율 */
    employmentEmployee: number
  }
  /** 국민연금 기준소득월액 상·하한. null이면 미적용 */
  pensionBase: { min: number | null; max: number | null }
}

export type Rounding = 'floor10' | 'round' | 'none'

export interface RuleSettings {
  enabled: Record<RuleId, boolean>
  r1: { threshold: number; highThreshold: number }
  /** R3·R4 공제 허용오차(원) */
  deductionTolerance: number
  /** R8 월 비과세 한도(원) */
  nonTaxableLimit: number
  rounding: Rounding
}

export interface AppSettings {
  years: Record<number, YearConfig>
  rules: RuleSettings
}
