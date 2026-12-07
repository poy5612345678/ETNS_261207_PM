// 화면·내보내기에서 함께 쓰는 한국어 이름 (순수 데이터)
import type { Cause, ExceptionStatus, RuleId, Severity } from './types'

export const SEVERITY_LABEL: Record<Severity, string> = { high: '높음', check: '확인', info: '참고' }

export const STATUS_LABEL: Record<ExceptionStatus, string> = {
  pending: '대기',
  reviewing: '검토중',
  approved: '승인',
  onHold: '보류',
}

export const CAUSE_LABEL: Record<Cause, string> = {
  allowanceChange: '수당 변경',
  joinLeave: '입·퇴사',
  retroactive: '소급 정산',
  inputError: '입력 오류',
  confirmedNormal: '정상 확인',
  other: '기타',
}

export const RULE_NAMES: Record<RuleId, string> = {
  R1: '전월 대비 변동',
  R2: '최저임금 미달',
  R3: '국민연금 공제 불일치',
  R4: '건강·장기요양·고용보험 공제 불일치',
  R5: '인원 변동',
  R6: '데이터 품질',
  R7: '지급·공제 계산 정합성',
  R8: '비과세 한도 초과',
}

export const RULE_IDS: RuleId[] = ['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8']
