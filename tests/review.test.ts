import { describe, expect, it } from 'vitest'
import { bulkHold, commitMemo, decide, emptyReview, openReview, setCause } from '../src/domain/review'
import { todayStats } from '../src/domain/summary'

const T = '2026-12-07T01:00:00.000Z'

describe('처리 상태 전이', () => {
  it('처음 열면 대기 → 검토중, 이력 기록. 두 번째 열기는 변화 없음', () => {
    const r = openReview(emptyReview('A'), T)
    expect(r.status).toBe('reviewing')
    expect(r.history.map((h) => h.action)).toEqual(['opened', 'statusChanged'])
    expect(openReview(r, T)).toBe(r)
  })

  it('승인: 처리 시간 누적, 처리 시각·방식 기록', () => {
    let r = openReview(emptyReview('A'), T)
    r = { ...r, activeMs: 10_000 } // 이전에 닫으면서 누적된 시간
    r = decide(r, 'approved', 5_000, T)
    expect(r).toMatchObject({ status: 'approved', activeMs: 15_000, decidedAt: T, decidedVia: 'panel' })
    expect(r.history.at(-1)).toEqual({ at: T, action: 'statusChanged', from: 'reviewing', to: 'approved' })
  })

  it('승인 후 다시 보류로 바꿀 수 있고 이력에 남음', () => {
    const r = decide(decide(emptyReview('A'), 'approved', 0, T), 'onHold', 0, T)
    expect(r.status).toBe('onHold')
    expect(r.history.filter((h) => h.action === 'statusChanged').map((h) => h.to)).toEqual(['approved', 'onHold'])
  })

  it('원인 변경·메모 확정은 바뀔 때만 이력', () => {
    let r = setCause(emptyReview('A'), 'retroactive', T)
    expect(setCause(r, 'retroactive', T)).toBe(r)
    r = commitMemo(r, '  10월분 소급  ', T)
    expect(r.memo).toBe('10월분 소급')
    expect(commitMemo(r, '10월분 소급', T)).toBe(r)
    expect(r.history.map((h) => h.action)).toEqual(['causeChanged', 'memoEdited'])
  })

  it('일괄 보류: 처리 시간 없이 보류, 이미 보류면 그대로', () => {
    const r = bulkHold(emptyReview('A'), T)
    expect(r).toMatchObject({ status: 'onHold', decidedVia: 'bulk', activeMs: 0 })
    expect(bulkHold(r, T)).toBe(r)
  })

  it('오늘 처리 평균에서 일괄 보류는 제외, 건수에는 포함', () => {
    const now = new Date(T)
    const reviews = {
      A: decide(emptyReview('A'), 'approved', 60_000, T),
      B: bulkHold(emptyReview('B'), T),
    }
    expect(todayStats(reviews, now)).toEqual({ count: 2, avgMs: 60_000 })
  })
})
