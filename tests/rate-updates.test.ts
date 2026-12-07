import { describe, expect, it } from 'vitest'
import { createDefaultSettings } from '../src/domain/config/defaults'
import { validateSettings, hasErrors } from '../src/domain/config/edit'
import { RATE_UPDATES, applyUpdate, pendingConfirmed, updateState } from '../src/domain/config/updates'

const byId = (id: string) => RATE_UPDATES.find((u) => u.id === id)!

describe('최근 변동 이슈', () => {
  it('항목 id는 겹치지 않고 출처가 하나 이상 있다', () => {
    expect(new Set(RATE_UPDATES.map((u) => u.id)).size).toBe(RATE_UPDATES.length)
    for (const u of RATE_UPDATES) expect(u.sources.length).toBeGreaterThan(0)
  })

  it('연도 설정이 없으면 noYear, 반영하면 연도를 만들고 applied', () => {
    const s = createDefaultSettings()
    const u = byId('2027-min-wage')
    expect(updateState(s, u)).toBe('noYear')
    const next = applyUpdate(s, u)
    expect(next.years[2027]!.minHourlyWage).toBe(10_700)
    expect(next.years[2026]!.minHourlyWage).toBe(10_320) // 다른 연도는 그대로
    expect(updateState(next, u)).toBe('applied')
    expect(s.years[2027]).toBeUndefined() // 원본 불변
  })

  it('기준소득월액 상·하한을 반영한다', () => {
    const s = applyUpdate(createDefaultSettings(), byId('2026-07-pension-base'))
    expect(s.years[2026]!.pensionBase).toEqual({ min: 410_000, max: 6_590_000 })
  })

  it('확정 항목을 모두 반영해도 설정 검사를 통과하고, 남은 확정 건은 0', () => {
    let s = createDefaultSettings()
    for (const u of pendingConfirmed(s)) s = applyUpdate(s, u)
    expect(hasErrors(validateSettings(s))).toBe(false)
    expect(pendingConfirmed(s)).toHaveLength(0)
    // 정부안(고용보험)은 자동 반영 대상이 아니다
    expect(s.years[2027]!.rates.employmentEmployee).toBe(0.009)
    expect(s.years[2027]!.rates.pensionEmployee).toBe(0.05)
  })
})
