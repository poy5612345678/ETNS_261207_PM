import { describe, expect, it } from 'vitest'
import { normalizeSheet, toNumber, toText } from '../src/domain/parse/normalize'

describe('toNumber', () => {
  it.each([
    [3_000_000, 3_000_000],
    ['3,000,000', 3_000_000],
    [' 3,000,000원 ', 3_000_000],
    ['-1,000', -1_000],
    ['209시간', 209],
    ['', null],
    ['  ', null],
    ['-', null],
    ['없음', null],
    [null, null],
    [undefined, null],
    [Number.NaN, null],
  ])('%j → %j', (input, expected) => {
    expect(toNumber(input)).toBe(expected)
  })
})

describe('toText', () => {
  it('숫자 사번은 문자열로, 공백은 제거, 빈칸은 null', () => {
    expect([toText(1001), toText(' 홍길동 '), toText(''), toText(null)]).toEqual(['1001', '홍길동', null, null])
  })
})

describe('normalizeSheet', () => {
  it('매핑을 적용하고 엑셀 행 번호를 기록, 빈 행은 건너뜀', () => {
    const s = normalizeSheet(
      {
        fileName: 'x.xlsx',
        headers: ['사원번호', '성명', '지급총액', '메모'],
        records: [
          { 사원번호: 'A1', 성명: '가', 지급총액: '1,000', 메모: 'x' },
          { 사원번호: null, 성명: '', 지급총액: null, 메모: null },
          { 사원번호: 'A2', 성명: '나', 지급총액: null, 메모: null },
        ],
      },
      'curr',
      { empNo: '사원번호', name: '성명', grossPay: '지급총액' },
    )
    expect(s.rows.map((r) => [r.rowIndex, r.empNo, r.name, r.values])).toEqual([
      [2, 'A1', '가', { grossPay: 1_000 }],
      [4, 'A2', '나', { grossPay: null }],
    ])
  })
})
