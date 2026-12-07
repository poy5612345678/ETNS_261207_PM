import type { FieldKey } from '../types'

/**
 * 표준 필드별 동의어 (회사마다 다른 열 이름).
 * 비교 전에 normalizeHeader로 공백·기호를 제거하므로 여기도 기호 없이 적는다.
 */
export const SYNONYMS: Record<FieldKey, string[]> = {
  empNo: ['사번', '사원번호', '직원번호', '사원코드', '직원코드', '개인번호', 'empno', 'employeeid', 'employeeno', 'id'],
  name: ['이름', '성명', '사원명', '직원명', '성함', 'name', 'employeename'],
  dept: ['부서', '부서명', '소속', '소속부서', '팀', '팀명', 'department', 'dept'],
  grade: ['직급', '직위', '직책', '호봉', 'grade', 'position', 'title'],
  basePay: ['기본급', '기본급여', '본봉', '기본금', 'basepay', 'basesalary', 'base'],
  grossPay: ['총지급액', '지급총액', '지급합계', '총급여', '총지급', '급여총액', '지급계', 'grosspay', 'gross', 'totalpay'],
  overtimePay: ['연장야간휴일수당', '시간외수당', '연장수당', '초과근무수당', '연장근로수당', '야간수당', '휴일수당', 'overtime', 'overtimepay'],
  otherAllowance: ['기타수당', '제수당', '수당', '기타지급', 'allowance', 'otherallowance'],
  nonTaxable: ['비과세', '비과세액', '비과세소득', '비과세합계', '식대', 'nontaxable'],
  pension: ['국민연금', '국민연금료', '연금', '국민연금근로자', 'pension', 'nps'],
  health: ['건강보험', '건강보험료', '건보', '건강', 'health', 'healthinsurance', 'nhis'],
  longTermCare: ['장기요양', '장기요양보험', '장기요양보험료', '요양보험', 'longtermcare', 'ltc'],
  employment: ['고용보험', '고용보험료', '고용', 'employment', 'employmentinsurance', 'ei'],
  incomeTax: ['소득세', '근로소득세', '갑근세', 'incometax'],
  localIncomeTax: ['지방소득세', '주민세', '지방세', 'localincometax', 'localtax'],
  netPay: ['실수령액', '차인지급액', '실지급액', '실지급', '차감지급액', '수령액', 'netpay', 'net'],
  monthlyHours: ['월소정근로시간', '소정근로시간', '월근로시간', '근로시간', '소정시간', 'monthlyhours', 'hours'],
}
