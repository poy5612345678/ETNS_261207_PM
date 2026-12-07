import type { Rounding, YearConfig } from './config/types'

export function applyRounding(value: number, rounding: Rounding): number {
  // 부동소수 오차 제거 (예: 3,000,000 × 0.03595 = 107,849.99999999999)
  const v = Math.round(value * 1e6) / 1e6
  switch (rounding) {
    case 'floor10': return Math.floor(v / 10) * 10
    case 'round': return Math.round(v)
    case 'none': return v
  }
}

export interface ExpectedDeductions {
  /** 국민연금 기준액 = clamp(총지급액 − 비과세, 하한, 상한) */
  pensionBase: number
  pension: number
  health: number
  longTermCare: number
  employment: number
}

/** 공제 기대값 계산 (R3·R4와 샘플 생성기가 공유) */
export function expectedDeductions(
  grossPay: number,
  nonTaxable: number,
  year: YearConfig,
  rounding: Rounding,
): ExpectedDeductions {
  const taxable = Math.max(0, grossPay - nonTaxable)
  let pensionBase = taxable
  if (year.pensionBase.min != null) pensionBase = Math.max(pensionBase, year.pensionBase.min)
  if (year.pensionBase.max != null) pensionBase = Math.min(pensionBase, year.pensionBase.max)
  const health = applyRounding(taxable * year.rates.healthEmployee, rounding)
  return {
    pensionBase,
    pension: applyRounding(pensionBase * year.rates.pensionEmployee, rounding),
    health,
    longTermCare: applyRounding(health * year.rates.longTermCareOfHealth, rounding),
    employment: applyRounding(taxable * year.rates.employmentEmployee, rounding),
  }
}
