import { describe, expect, it } from 'vitest'
import { ALL_FIELDS, hitsOf, run, sheet } from '../helpers'

// 총지급 3,200,000 = 기본급 2,800,000 + 연장 100,000 + 기타 100,000 + 비과세 200,000
// 공제 142,500 + 107,850 + 14,170 + 27,000 + 소득세 84,850 + 지방세 8,480 = 384,850 → 실수령 2,815,150
const OK = { overtimePay: 100_000, otherAllowance: 100_000, incomeTax: 84_850, localIncomeTax: 8_480, netPay: 2_815_150 }
const prev = sheet('prev', [{ empNo: 'A', ...OK }])

describe('R7 지급·공제 계산 정합성', () => {
  it('정상 행은 걸리지 않음', () => {
    const r = run(prev, sheet('curr', [{ empNo: 'A', ...OK }]))
    expect(hitsOf(r, 'R7')).toHaveLength(0)
    expect(r.ruleRuns.find((x) => x.ruleId === 'R7')?.status).toBe('ran')
  })

  it('지방소득세가 소득세의 10%가 아니면 확인', () => {
    const r = run(prev, sheet('curr', [{ empNo: 'A', ...OK, localIncomeTax: 9_000, netPay: 2_814_630 }]))
    const hits = hitsOf(r, 'R7')
    expect(hits.map((h) => [h.subId, h.severity])).toEqual([['localTax', 'check']])
    expect(hits[0]!.summary).toContain('+520원')
  })

  it('10원 이하 차이는 통과 (절사 방식 차이)', () => {
    const r = run(prev, sheet('curr', [{ empNo: 'A', ...OK, localIncomeTax: 8_490, netPay: 2_815_140 }]))
    expect(hitsOf(r, 'R7')).toHaveLength(0)
  })

  it('총지급액이 지급 항목 합계와 다르면 확인', () => {
    const r = run(prev, sheet('curr', [{ empNo: 'A', ...OK, grossPay: 3_250_000, netPay: 2_865_150 }]))
    expect(hitsOf(r, 'R7').map((h) => [h.subId, h.severity])).toEqual([['grossSum', 'check']])
  })

  it('실수령액이 총지급 − 공제보다 많으면 높음 (과지급)', () => {
    const r = run(prev, sheet('curr', [{ empNo: 'A', ...OK, netPay: 2_900_000 }]))
    const hits = hitsOf(r, 'R7')
    expect(hits.map((h) => [h.subId, h.severity])).toEqual([['netOver', 'high']])
    expect(hits[0]!.summary).toContain('84,850원')
  })

  it('실수령액이 더 적은 것은 명세 외 공제일 수 있어 보지 않음', () => {
    const r = run(prev, sheet('curr', [{ empNo: 'A', ...OK, netPay: 2_700_000 }]))
    expect(hitsOf(r, 'R7')).toHaveLength(0)
  })

  it('필요한 열이 하나도 없으면 건너뜀', () => {
    const fields = ALL_FIELDS.filter((f) => !['incomeTax', 'localIncomeTax', 'grossPay', 'netPay'].includes(f))
    const r = run(sheet('prev', [{ empNo: 'A' }], fields), sheet('curr', [{ empNo: 'A' }], fields))
    expect(r.ruleRuns.find((x) => x.ruleId === 'R7')?.status).toBe('skipped')
  })

  it('일부 열만 있으면 가능한 점검만 하고 메모를 남김', () => {
    const fields = ALL_FIELDS.filter((f) => f !== 'overtimePay')
    const r = run(sheet('prev', [{ empNo: 'A', ...OK }], fields), sheet('curr', [{ empNo: 'A', ...OK, localIncomeTax: 0, netPay: 2_823_630 }], fields))
    expect(hitsOf(r, 'R7').map((h) => h.subId)).toEqual(['localTax'])
    expect(r.ruleRuns.find((x) => x.ruleId === 'R7')?.notes?.join(' ')).toContain('총지급액 합계 점검 안 함')
  })
})

describe('R8 비과세 한도 초과', () => {
  it('한도 이하면 통과, 넘으면 확인', () => {
    const r = run(prev, sheet('curr', [{ empNo: 'A', ...OK }, { empNo: 'B', ...OK, nonTaxable: 250_000 }]))
    const hits = hitsOf(r, 'R8')
    expect(hits.map((h) => [h.key, h.severity])).toEqual([['B', 'check']])
    expect(hits[0]!.summary).toContain('50,000원')
  })

  it('설정한 한도를 따른다', () => {
    const r = run(prev, sheet('curr', [{ empNo: 'B', ...OK, nonTaxable: 250_000 }]), (s) => { s.rules.nonTaxableLimit = 300_000 })
    expect(hitsOf(r, 'R8')).toHaveLength(0)
  })

  it('비과세 열이 없으면 건너뜀', () => {
    const fields = ALL_FIELDS.filter((f) => f !== 'nonTaxable')
    const r = run(sheet('prev', [{ empNo: 'A' }], fields), sheet('curr', [{ empNo: 'A' }], fields))
    expect(r.ruleRuns.find((x) => x.ruleId === 'R8')?.status).toBe('skipped')
  })
})
