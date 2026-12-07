import { describe, expect, it } from 'vitest'
import { primaryReason, splitKey } from '../src/domain/queueFilter'
import type { ExceptionItem, RuleHit } from '../src/domain/types'

const hit = (severity: RuleHit['severity'], summary: string) => ({ ruleId: 'R1', severity, summary, formula: '', fields: [] }) as unknown as RuleHit
const item = (hits: RuleHit[]) => ({ key: 'A1', empNo: 'A1', name: null, dept: null, hits, severity: 'info' }) as ExceptionItem

describe('목록 표시용 헬퍼', () => {
  it('대표 사유는 가장 심각한 첫 규칙, 나머지는 개수로', () => {
    expect(primaryReason(item([hit('info', '가'), hit('high', '나'), hit('high', '다')]))).toEqual({ text: '나', more: 2 })
    expect(primaryReason(item([]))).toEqual({ text: '', more: 0 })
  })

  it('중복 사번 키를 사번과 행 표기로 나눈다', () => {
    expect(splitKey('A1012')).toEqual({ id: 'A1012', row: null })
    expect(splitKey('A1012#당월12행')).toEqual({ id: 'A1012', row: '당월 12행' })
    expect(splitKey('(사번없음)#전월3행')).toEqual({ id: '(사번없음)', row: '전월 3행' })
  })
})
