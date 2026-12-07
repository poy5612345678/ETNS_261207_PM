import { describe, expect, it } from 'vitest'
import { detectPii, isPiiHeader, isPiiValue } from '../src/domain/parse/detectPii'

describe('식별번호 열 이름', () => {
  it.each(['주민등록번호', '주민번호', 'Resident No', 'RRN', 'rrn_no', '주민 등록 번호'])('%s → 차단', (h) => {
    expect(isPiiHeader(h)).toBe(true)
  })
  it.each(['사번', '이름', '주민세', '지방소득세(주민세)', '건강보험'])('%s → 통과', (h) => {
    expect(isPiiHeader(h)).toBe(false)
  })
})

describe('식별번호 값 패턴', () => {
  it.each(['900101-1234567', ' 900101 - 1234567 ', '9001011234567', 9001011234567])('%j → 감지', (v) => {
    expect(isPiiValue(v)).toBe(true)
  })
  it.each(['A1001', '3,000,000', '90010-1234567', '900101-123456', 3_000_000, null, '010-1234-5678'])('%j → 통과', (v) => {
    expect(isPiiValue(v)).toBe(false)
  })
})

describe('detectPii', () => {
  it('열 이름 또는 값으로 감지, 값은 기록하지 않고 행 번호만', () => {
    const findings = detectPii({
      headers: ['사번', '주민번호', '비고', '주민세'],
      records: [
        { 사번: 'A1', 주민번호: null, 비고: '', 주민세: 3000 },
        { 사번: 'A2', 주민번호: null, 비고: '900101-1234567', 주민세: 3000 },
      ],
    })
    expect(findings).toEqual([
      { header: '주민번호', reason: 'name' },
      { header: '비고', reason: 'value', rowIndex: 3 },
    ])
  })

  it('"주민세" 열이라도 값이 주민번호 형식이면 차단', () => {
    expect(detectPii({ headers: ['주민세'], records: [{ 주민세: '900101-1234567' }] })).toEqual([
      { header: '주민세', reason: 'value', rowIndex: 2 },
    ])
  })

  it('샘플처럼 식별번호가 없으면 빈 결과', () => {
    expect(detectPii({ headers: ['사번', '총지급액'], records: [{ 사번: 'A1', 총지급액: 3_000_000 }] })).toEqual([])
  })
})
