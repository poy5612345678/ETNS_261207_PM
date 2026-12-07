import { describe, expect, it } from 'vitest'
import { fingerprintSource, isReviewState, mergeReviews, newerReview, sessionFingerprint } from '../src/domain/sync'
import type { ReviewState } from '../src/domain/types'
import { sheet } from './helpers'

const rev = (key: string, at: string, extra: Partial<ReviewState> = {}): ReviewState => ({
  key, status: 'approved', memo: '', activeMs: 1000, decidedAt: at, history: [{ at, action: 'statusChanged', to: 'approved' }], ...extra,
})

describe('급여 대장 쌍 지문', () => {
  it('파일 이름이 달라도 내용이 같으면 같은 지문, 값이 다르면 다른 지문', async () => {
    const a = sheet('prev', [{ empNo: 'A1' }]), b = sheet('curr', [{ empNo: 'A1' }])
    const a2 = { ...a, fileName: '다른이름.xlsx' }
    expect(fingerprintSource(a, b, 2026)).toBe(fingerprintSource(a2, b, 2026))
    expect(fingerprintSource(a, b, 2026)).not.toBe(fingerprintSource(a, b, 2027))
    const b2 = sheet('curr', [{ empNo: 'A1', basePay: 1 }])
    expect(fingerprintSource(a, b, 2026)).not.toBe(fingerprintSource(a, b2, 2026))
    expect(await sessionFingerprint(a, b, 2026)).toMatch(/^[0-9a-f]{64}$/)
  })
})

describe('처리 기록 병합', () => {
  it('더 최근에 바뀐 쪽을 고르고, 로컬이 새로우면 올릴 목록에 넣는다', () => {
    const local = { A: rev('A', '2026-12-07T10:00:00Z'), B: rev('B', '2026-12-07T09:00:00Z') }
    const remote = { B: rev('B', '2026-12-07T11:00:00Z', { memo: '원격' }), C: rev('C', '2026-12-07T08:00:00Z') }
    const { merged, toPush } = mergeReviews(local, remote)
    expect(merged.A).toBe(local.A)
    expect(merged.B!.memo).toBe('원격')
    expect(merged.C).toBe(remote.C)
    expect(toPush).toEqual(['A'])
  })

  it('시각이 같으면 처리 시간이 긴 쪽, 완전히 같으면 same', () => {
    const t = '2026-12-07T10:00:00Z'
    expect(newerReview(rev('A', t, { activeMs: 5000 }), rev('A', t))).toBe('local')
    expect(newerReview(rev('A', t), rev('A', t))).toBe('same')
  })

  it('원격 값 모양 검사', () => {
    expect(isReviewState(rev('A', 'x'), 'A')).toBe(true)
    expect(isReviewState(rev('A', 'x'), 'B')).toBe(false)
    expect(isReviewState({ key: 'A' }, 'A')).toBe(false)
  })
})
