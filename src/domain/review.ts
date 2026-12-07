// 처리 상태 전이 (순수 함수). 저장은 store가 맡는다.
import type { Cause, ExceptionStatus, ReviewState } from './types'

export const emptyReview = (key: string): ReviewState => ({ key, status: 'pending', memo: '', activeMs: 0, history: [] })

/** 상세 패널을 처음 열면 대기 → 검토중 */
export function openReview(r: ReviewState, at: string): ReviewState {
  if (r.status !== 'pending') return r
  return {
    ...r,
    status: 'reviewing',
    history: [...r.history, { at, action: 'opened' }, { at, action: 'statusChanged', from: 'pending', to: 'reviewing' }],
  }
}

export function addActiveTime(r: ReviewState, ms: number): ReviewState {
  return ms > 0 ? { ...r, activeMs: r.activeMs + Math.round(ms) } : r
}

export function setCause(r: ReviewState, cause: Cause | undefined, at: string): ReviewState {
  if (r.cause === cause) return r
  const next: ReviewState = { ...r, history: [...r.history, { at, action: 'causeChanged', from: r.cause, to: cause }] }
  if (cause) next.cause = cause
  else delete next.cause
  return next
}

/** 메모 확정(입력 칸을 벗어날 때). 바뀐 경우만 이력에 남긴다 */
export function commitMemo(r: ReviewState, memo: string, at: string): ReviewState {
  const trimmed = memo.trim()
  if (trimmed === r.memo) return r
  return { ...r, memo: trimmed, history: [...r.history, { at, action: 'memoEdited' }] }
}

/** 상세 패널에서 승인·보류. 이번 측정 시간을 더한다 */
export function decide(r: ReviewState, status: Extract<ExceptionStatus, 'approved' | 'onHold'>, ms: number, at: string): ReviewState {
  const timed = addActiveTime(r, ms)
  return {
    ...timed,
    status,
    decidedAt: at,
    decidedVia: 'panel',
    history: [...r.history, { at, action: 'statusChanged', from: r.status, to: status }],
  }
}

/** 일괄 보류. 이미 보류인 건은 그대로 */
export function bulkHold(r: ReviewState, at: string): ReviewState {
  if (r.status === 'onHold') return r
  return {
    ...r,
    status: 'onHold',
    decidedAt: at,
    decidedVia: 'bulk',
    history: [...r.history, { at, action: 'bulkHold', from: r.status, to: 'onHold' }],
  }
}
