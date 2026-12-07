import { describe, expect, it } from 'vitest'
import { ALL_FIELDS, hitsOf, run, runOf, sheet } from '../helpers'

const withGross = (prevGross: number, currGross: number) =>
  run(sheet('prev', [{ empNo: 'A', grossPay: prevGross }]), sheet('curr', [{ empNo: 'A', grossPay: currGross }]))

describe('R1 전월 대비 변동', () => {
  it.each([
    ['정확히 +20%는 걸리지 않음', 1_000_000, 1_200_000, null],
    ['+20.01%는 확인', 1_000_000, 1_200_100, 'check'],
    ['정확히 +50%는 확인', 1_000_000, 1_500_000, 'check'],
    ['+50.01%는 높음', 1_000_000, 1_500_100, 'high'],
    ['−30%는 확인', 1_000_000, 700_000, 'check'],
    ['−55%는 높음', 1_000_000, 450_000, 'high'],
    ['+5%는 걸리지 않음', 1_000_000, 1_050_000, null],
  ])('%s', (_label, p, c, severity) => {
    const hits = hitsOf(withGross(p, c), 'R1')
    if (severity == null) expect(hits).toHaveLength(0)
    else expect(hits.map((h) => h.severity)).toEqual([severity])
  })

  it('설명과 계산식에 변동률이 들어간다', () => {
    const [hit] = hitsOf(withGross(1_000_000, 1_600_000), 'R1')
    expect(hit!.summary).toBe('총지급액이 전월보다 +60.0% 증가')
    expect(hit!.formula).toBe('(1,600,000원 − 1,000,000원) ÷ 1,000,000원 = +60.0%, |변동률| > 50%')
  })

  it('임계값은 설정을 따른다', () => {
    const r = run(sheet('prev', [{ empNo: 'A', grossPay: 1_000_000 }]), sheet('curr', [{ empNo: 'A', grossPay: 1_150_000 }]), (s) => {
      s.rules.r1.threshold = 0.1
    })
    expect(hitsOf(r, 'R1')).toHaveLength(1)
  })

  it('전월 0원·빈칸, 신규 직원은 R1 대상이 아님', () => {
    const r = run(
      sheet('prev', [{ empNo: 'A', grossPay: 0 }, { empNo: 'B', grossPay: null }]),
      sheet('curr', [{ empNo: 'A', grossPay: 3_000_000 }, { empNo: 'B', grossPay: 3_000_000 }, { empNo: 'C' }]),
    )
    expect(hitsOf(r, 'R1')).toHaveLength(0)
  })

  it('변동률 목록은 비교 가능한 전 직원을 |변동률| 내림차순으로 담는다', () => {
    const r = run(
      sheet('prev', [{ empNo: 'A', grossPay: 1_000_000 }, { empNo: 'B', grossPay: 1_000_000 }]),
      sheet('curr', [{ empNo: 'A', grossPay: 1_010_000 }, { empNo: 'B', grossPay: 700_000 }]),
    )
    expect(r.changeRates.map((c) => [c.key, Number(c.rate.toFixed(2))])).toEqual([['B', -0.3], ['A', 0.01]])
  })

  it('총지급액 열이 없으면 건너뜀', () => {
    const fields = ALL_FIELDS.filter((f) => f !== 'grossPay')
    const r = run(sheet('prev', [{}], fields), sheet('curr', [{}], fields))
    expect(runOf(r, 'R1')).toMatchObject({ status: 'skipped', skipReason: '열이 없어 점검하지 않음: 총지급액' })
  })
})

describe('R2 최저임금 미달', () => {
  const curr = (basePay: number, monthlyHours?: number | null) =>
    run(sheet('prev', [{ empNo: 'A' }]), sheet('curr', [{ empNo: 'A', basePay, monthlyHours }]))

  it('정확히 최저시급(10,320 × 209)이면 걸리지 않음', () => {
    expect(hitsOf(curr(10_320 * 209), 'R2')).toHaveLength(0)
  })

  it('1원이라도 모자라면 높음', () => {
    const hits = hitsOf(curr(10_320 * 209 - 1), 'R2')
    expect(hits.map((h) => h.severity)).toEqual(['high'])
  })

  it('시급 9,800원 계산식', () => {
    const [hit] = hitsOf(curr(9_800 * 209), 'R2')
    expect(hit!.formula).toBe('2,048,200원 ÷ 209시간 = 9,800원 < 10,320원')
  })

  it('행의 월소정근로시간을 사용한다 (단시간 근로)', () => {
    expect(hitsOf(curr(1_100_000, 100), 'R2')).toHaveLength(0) // 11,000원
    expect(hitsOf(curr(1_000_000, 100), 'R2')).toHaveLength(1) // 10,000원
  })

  it('월소정근로시간 열이 없으면 209시간을 적용하고 알린다', () => {
    const fields = ALL_FIELDS.filter((f) => f !== 'monthlyHours')
    const r = run(sheet('prev', [{ empNo: 'A' }], fields), sheet('curr', [{ empNo: 'A', basePay: 2_000_000 }], fields))
    expect(runOf(r, 'R2').notes).toEqual(['월소정근로시간 열이 없어 209시간을 적용함'])
    expect(hitsOf(r, 'R2')[0]!.formula).toContain('209시간(기본값)')
  })

  it('최저시급은 연도 설정을 따른다', () => {
    const r = run(sheet('prev', [{ empNo: 'A' }]), sheet('curr', [{ empNo: 'A', basePay: 10_000 * 209 }]), (s) => {
      s.years[2026]!.minHourlyWage = 9_000
    })
    expect(hitsOf(r, 'R2')).toHaveLength(0)
  })
})
