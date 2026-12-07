// 여러 PC 공유용 순수 함수: 급여 대장 쌍의 지문, 처리 기록 병합
import { sha256Hex } from './auth'
import type { PayrollSheet, ReviewState } from './types'

/**
 * 같은 급여 대장 쌍인지 알아보는 지문의 원문.
 * 파일 이름·열 이름이 달라도 내용(사번·값)과 점검 연도가 같으면 같은 쌍으로 본다.
 * 지문(SHA-256)만 서버에 보내며, 원문(급여 값)은 보내지 않는다.
 */
export function fingerprintSource(prev: PayrollSheet, curr: PayrollSheet, year: number): string {
  const rows = (s: PayrollSheet) =>
    s.rows.map((r) => [r.empNo, Object.entries(r.values).filter(([, v]) => v != null).sort(([a], [b]) => a.localeCompare(b))])
  return JSON.stringify({ v: 1, year, prev: rows(prev), curr: rows(curr) })
}

export const sessionFingerprint = (prev: PayrollSheet, curr: PayrollSheet, year: number) =>
  sha256Hex(fingerprintSource(prev, curr, year))

/** 처리 기록이 마지막으로 바뀐 시각 (이력·결정 시각 중 가장 늦은 것) */
export function lastChangedAt(r: ReviewState): string {
  let at = r.decidedAt ?? ''
  for (const h of r.history) if (h.at > at) at = h.at
  return at
}

/** 둘 중 더 최근에 바뀐 기록. 같으면 처리 시간이 긴 쪽, 그래도 같으면 원격(공유본) */
export function newerReview(local: ReviewState | undefined, remote: ReviewState | undefined): 'local' | 'remote' | 'same' {
  if (!local) return remote ? 'remote' : 'same'
  if (!remote) return 'local'
  const a = lastChangedAt(local), b = lastChangedAt(remote)
  if (a !== b) return a > b ? 'local' : 'remote'
  if (local.activeMs !== remote.activeMs) return local.activeMs > remote.activeMs ? 'local' : 'remote'
  return JSON.stringify(local) === JSON.stringify(remote) ? 'same' : 'remote'
}

/** 로컬과 원격 기록을 합친다. toPush: 원격보다 새로워서 올려야 할 로컬 기록의 키 */
export function mergeReviews(
  local: Record<string, ReviewState>,
  remote: Record<string, ReviewState>,
): { merged: Record<string, ReviewState>; toPush: string[] } {
  const merged: Record<string, ReviewState> = {}
  const toPush: string[] = []
  for (const key of new Set([...Object.keys(local), ...Object.keys(remote)])) {
    const w = newerReview(local[key], remote[key])
    if (w === 'local') { merged[key] = local[key]!; toPush.push(key) }
    else merged[key] = (w === 'remote' ? remote[key] : local[key])!
  }
  return { merged, toPush }
}

/** 원격에서 받은 값이 처리 기록 모양인지 */
export function isReviewState(v: unknown, key: string): v is ReviewState {
  const r = v as ReviewState
  return !!r && typeof r === 'object' && r.key === key && typeof r.status === 'string'
    && typeof r.memo === 'string' && typeof r.activeMs === 'number' && Array.isArray(r.history)
}
