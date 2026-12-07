import { describe, expect, it } from 'vitest'
import { guessMapping, normalizeHeader, validateMapping } from '../src/domain/mapping/guessMapping'
import { FIELD_LABELS } from '../src/domain/types'

describe('열 매핑 자동 추정', () => {
  it('표준 열 이름은 모두 정확히 매핑', () => {
    const headers = Object.values(FIELD_LABELS)
    const { mapping, guesses } = guessMapping(headers)
    expect(mapping).toEqual(FIELD_LABELS)
    expect(Object.values(guesses).every((g) => g.confidence === 'exact')).toBe(true)
  })

  it('다른 회사 열 이름 (샘플 다른열이름 파일)', () => {
    const { mapping } = guessMapping([
      '사원번호', '성명', '소속', '직위', '기본 급여', '시간외수당', '제수당', '비과세액', '지급총액',
      '국민연금(근로자)', '건강보험료', '장기요양보험료', '고용보험료', '갑근세', '주민세', '차인지급액', '소정근로시간',
    ])
    expect(mapping).toEqual({
      empNo: '사원번호', name: '성명', dept: '소속', grade: '직위', basePay: '기본 급여',
      overtimePay: '시간외수당', otherAllowance: '제수당', nonTaxable: '비과세액', grossPay: '지급총액',
      pension: '국민연금(근로자)', health: '건강보험료', longTermCare: '장기요양보험료', employment: '고용보험료',
      incomeTax: '갑근세', localIncomeTax: '주민세', netPay: '차인지급액', monthlyHours: '소정근로시간',
    })
  })

  it('건강보험과 장기요양보험료를 헷갈리지 않음', () => {
    const { mapping } = guessMapping(['장기요양보험료', '건강보험료'])
    expect([mapping.health, mapping.longTermCare]).toEqual(['건강보험료', '장기요양보험료'])
  })

  it('소득세와 지방소득세를 헷갈리지 않음', () => {
    const { mapping } = guessMapping(['지방소득세', '소득세'])
    expect([mapping.incomeTax, mapping.localIncomeTax]).toEqual(['소득세', '지방소득세'])
  })

  it('영문 헤더', () => {
    const { mapping } = guessMapping(['Employee ID', 'Name', 'Base Pay', 'Gross Pay', 'Pension'])
    expect(mapping).toMatchObject({ empNo: 'Employee ID', name: 'Name', basePay: 'Base Pay', grossPay: 'Gross Pay', pension: 'Pension' })
  })

  it('관련 없는 열은 매핑하지 않음', () => {
    const { mapping } = guessMapping(['사번', '비고', '입사일', '메모'])
    expect(mapping).toEqual({ empNo: '사번' })
  })

  it('한 열은 한 필드에만', () => {
    const { mapping } = guessMapping(['보험료'])
    expect(Object.values(mapping).length).toBeLessThanOrEqual(1)
  })

  it('정규화: 공백·괄호·가운뎃점 제거', () => {
    expect(normalizeHeader(' 연장·야간·휴일 수당 (원) ')).toBe('연장야간휴일수당원')
  })
})

describe('매핑 검증', () => {
  it('필수 필드 누락', () => {
    expect(validateMapping({ empNo: '사번', name: '이름' })).toEqual([{ kind: 'requiredMissing', fields: ['basePay', 'grossPay'] }])
  })
  it('같은 열을 두 필드에 지정', () => {
    expect(validateMapping({ empNo: '사번', name: '이름', basePay: '급여', grossPay: '급여' })).toEqual([
      { kind: 'duplicateHeader', fields: ['basePay', 'grossPay'], header: '급여' },
    ])
  })
  it('정상', () => {
    expect(validateMapping({ empNo: 'a', name: 'b', basePay: 'c', grossPay: 'd' })).toEqual([])
  })
})
