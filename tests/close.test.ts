import { describe, expect, it } from 'vitest'
import { auditFromReview, canClose, closeProgress, isAuditEntry, mergeAudit, type AuditEntry } from '../src/domain/close'
import { buildAuditRows } from '../src/domain/export'
import * as R from '../src/domain/review'
import type { ExceptionItem, ReviewState } from '../src/domain/types'

const item = (key: string, severity: ExceptionItem['severity'] = 'check'): ExceptionItem =>
  ({ key, empNo: key, name: null, dept: null, hits: [], severity })

describe('마감 진행률', () => {
  it('대기·검토중이 있으면 마감할 수 없다', () => {
    const reviews: Record<string, ReviewState> = {
      A: { ...R.emptyReview('A'), status: 'approved' },
      B: { ...R.emptyReview('B'), status: 'reviewing' },
    }
    const p = closeProgress([item('A', 'high'), item('B'), item('C')], reviews)
    expect([p.total, p.done, p.open, canClose(p)]).toEqual([3, 1, 2, false])
    expect(p.summary).toEqual({ total: 3, approved: 1, onHold: 0, high: 1 })
  })

  it('모두 승인·보류면 마감할 수 있다 (예외 0건도)', () => {
    const reviews = { A: { ...R.emptyReview('A'), status: 'onHold' as const } }
    expect(canClose(closeProgress([item('A')], reviews))).toBe(true)
    expect(canClose(closeProgress([], {}))).toBe(true)
  })
})

describe('감사 기록', () => {
  it('새 이력만, 패널 열기는 빼고 남긴다', () => {
    const opened = R.openReview(R.emptyReview('A'), '2026-12-07T01:00:00.000Z')
    expect(auditFromReview(undefined, opened, 'admin')).toEqual([
      { at: '2026-12-07T01:00:00.000Z', actor: 'admin', itemKey: 'A', action: 'statusChanged', detail: { from: 'pending', to: 'reviewing' } },
    ])
    const decided = R.decide(opened, 'approved', 1000, '2026-12-07T01:01:00.000Z')
    expect(auditFromReview(opened, decided, 'admin').map((e) => [e.action, e.detail.to])).toEqual([['statusChanged', 'approved']])
    expect(auditFromReview(decided, R.addActiveTime(decided, 500), 'admin')).toEqual([])
  })

  it('원격·로컬에 같은 기록이 있으면 하나로, 사용자 정보가 있는 쪽을 남긴다', () => {
    const local: AuditEntry = { at: '2026-12-07T01:00:00.000Z', actor: null, itemKey: 'A', action: 'memoEdited', detail: {} }
    const remote: AuditEntry = { ...local, actor: 'admin' }
    const later: AuditEntry = { ...local, at: '2026-12-07T02:00:00.000Z', action: 'closed', itemKey: null }
    expect(mergeAudit([later, local], [remote])).toEqual([remote, later])
  })

  it('형식 검사', () => {
    expect(isAuditEntry({ at: 'x', action: 'closed', detail: {} })).toBe(true)
    expect(isAuditEntry({ at: 'x', action: 'hack', detail: {} })).toBe(false)
  })

  it('엑셀 감사 기록 행: 상태·원인은 한글로', () => {
    const rows = buildAuditRows([
      { at: '2026-12-07T01:00:00.000Z', actor: 'admin', itemKey: 'A', action: 'statusChanged', detail: { from: 'reviewing', to: 'approved' } },
      { at: '2026-12-07T01:00:01.000Z', actor: 'admin', itemKey: null, action: 'reopened', detail: { reason: '소급 반영' } },
    ])
    expect(rows.map((r) => r.slice(1))).toEqual([
      ['admin', 'A', '상태 변경', '검토중', '승인', ''],
      ['admin', '(전체)', '마감 해제', '', '', '소급 반영'],
    ])
  })
})
