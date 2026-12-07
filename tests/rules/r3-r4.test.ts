import { describe, expect, it } from 'vitest'
import { ALL_FIELDS, NORMAL, hitsOf, run, runOf, sheet, type RowInput } from '../helpers'

const withCurr = (row: RowInput, tweak?: Parameters<typeof run>[2], fields = ALL_FIELDS) =>
  run(sheet('prev', [{ empNo: 'A' }], fields), sheet('curr', [{ empNo: 'A', ...row }], fields), tweak)

describe('R3 국민연금 공제 불일치', () => {
  it('정상 공제는 걸리지 않음', () => {
    expect(hitsOf(withCurr({}), 'R3')).toHaveLength(0)
  })

  it('허용오차(1,000원) 경계: 1,000원은 통과, 1,001원은 확인', () => {
    expect(hitsOf(withCurr({ pension: NORMAL.pension + 1_000 }), 'R3')).toHaveLength(0)
    expect(hitsOf(withCurr({ pension: NORMAL.pension - 1_001 }), 'R3').map((h) => h.severity)).toEqual(['check'])
  })

  it('+5,000원 설명과 계산식', () => {
    const [hit] = hitsOf(withCurr({ pension: NORMAL.pension + 5_000 }), 'R3')
    expect(hit!.summary).toBe('국민연금 공제가 계산값보다 +5,000원 많음')
    expect(hit!.formula).toBe(
      '(3,200,000원 − 비과세 200,000원) × 4.75% = 142,500원(10원 미만 절사), 실제 147,500원, 차이 +5,000원 > 허용오차 1,000원',
    )
  })

  it('상·하한이 비어 있으면 미적용 안내, 입력하면 기준소득월액으로 계산', () => {
    expect(runOf(withCurr({}), 'R3').notes).toContain('기준소득월액 상·하한이 비어 있어 상·하한은 점검에서 제외함')
    // 상한 2,000,000원 → 95,000원이 맞는 값
    const capped = (pension: number) => withCurr({ pension }, (s) => { s.years[2026]!.pensionBase.max = 2_000_000 })
    expect(hitsOf(capped(95_000), 'R3')).toHaveLength(0)
    const [hit] = hitsOf(capped(NORMAL.pension), 'R3')
    expect(hit!.formula).toContain('기준소득월액 2,000,000원')
  })

  it('비과세 열이 없으면 0원으로 계산하고 알린다', () => {
    const fields = ALL_FIELDS.filter((f) => f !== 'nonTaxable')
    const r = withCurr({ grossPay: 3_000_000 }, undefined, fields)
    expect(hitsOf(r, 'R3')).toHaveLength(0)
    expect(runOf(r, 'R3').notes).toContain('비과세 열이 없어 비과세 0원으로 계산함')
  })

  it('국민연금 열이 없으면 건너뜀', () => {
    const r = withCurr({}, undefined, ALL_FIELDS.filter((f) => f !== 'pension'))
    expect(runOf(r, 'R3')).toMatchObject({ status: 'skipped', skipReason: '열이 없어 점검하지 않음: 국민연금' })
  })
})

describe('R4 건강보험·장기요양·고용보험', () => {
  it('정상 공제는 걸리지 않음', () => {
    expect(hitsOf(withCurr({}), 'R4')).toHaveLength(0)
  })

  it.each([
    ['health', { health: NORMAL.health + 5_000 }],
    ['ltc', { longTermCare: NORMAL.longTermCare - 2_000 }],
    ['employment', { employment: NORMAL.employment - 5_000 }],
  ] as const)('%s 불일치를 하위 항목으로 표시', (subId, row) => {
    const hits = hitsOf(withCurr(row), 'R4')
    expect(hits.map((h) => [h.subId, h.severity])).toEqual([[subId, 'check']])
  })

  it('장기요양은 실제 건강보험이 아니라 계산된 건강보험료 기준', () => {
    // 건강보험만 틀리고 장기요양은 계산값 기준으로 맞으면 장기요양은 걸리지 않는다
    const hits = hitsOf(withCurr({ health: NORMAL.health + 5_000 }), 'R4')
    expect(hits.map((h) => h.subId)).toEqual(['health'])
    const [ltc] = hitsOf(withCurr({ longTermCare: 20_000 }), 'R4')
    expect(ltc!.formula).toContain('계산 건강보험료 107,850원 × 13.14% = 14,170원')
  })

  it('여러 항목이 틀리면 직원 1행에 모두 담긴다', () => {
    const r = withCurr({ health: 1, employment: 1, pension: 1 })
    expect(r.exceptions).toHaveLength(1)
    expect(r.exceptions[0]!.hits.map((h) => `${h.ruleId}/${h.subId}`)).toEqual(['R3/pension', 'R4/health', 'R4/employment'])
  })

  it('장기요양 열만 없으면 나머지만 점검하고 알린다', () => {
    const r = withCurr({}, undefined, ALL_FIELDS.filter((f) => f !== 'longTermCare'))
    expect(runOf(r, 'R4')).toMatchObject({ status: 'ran', notes: ['장기요양 열이 없어 장기요양을 점검하지 않음'] })
  })

  it('건강보험·고용보험 열이 모두 없으면 건너뜀', () => {
    const fields = ALL_FIELDS.filter((f) => !['health', 'longTermCare', 'employment'].includes(f))
    expect(runOf(withCurr({}, undefined, fields), 'R4')).toMatchObject({
      status: 'skipped', skipReason: '열이 없어 점검하지 않음: 건강보험, 고용보험',
    })
  })

  it('허용오차는 설정을 따른다', () => {
    const r = withCurr({ employment: NORMAL.employment + 3_000 }, (s) => { s.rules.deductionTolerance = 5_000 })
    expect(hitsOf(r, 'R4')).toHaveLength(0)
  })
})
