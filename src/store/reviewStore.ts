import { create } from 'zustand'
import * as R from '@/domain/review'
import type { Cause, ExceptionStatus, ReviewState } from '@/domain/types'
import { idbGetAll, idbPut } from '@/lib/db'

// 처리 상태(승인·보류·원인·메모·처리 시간·이력). 바뀔 때마다 IndexedDB에 저장한다.
interface ReviewStoreState {
  hydrated: boolean
  reviews: Record<string, ReviewState>
  saveError: string | null
  hydrate(): Promise<void>
  reset(): void
  open(key: string): void
  addTime(key: string, ms: number): void
  setCause(key: string, cause: Cause | undefined): void
  commitMemo(key: string, memo: string): void
  decide(key: string, status: 'approved' | 'onHold', ms: number): void
  bulkHold(keys: string[]): number
}

const nowIso = () => new Date().toISOString()

export const useReviewStore = create<ReviewStoreState>((set, get) => {
  /** 한 건 갱신 + 저장. 바뀐 게 없으면 저장하지 않는다 */
  const update = (key: string, fn: (r: ReviewState) => ReviewState) => {
    const prev = get().reviews[key] ?? R.emptyReview(key)
    const next = fn(prev)
    if (next === prev) return
    set((s) => ({ reviews: { ...s.reviews, [key]: next } }))
    idbPut('reviews', key, next).catch(() => set({ saveError: '처리 상태를 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.' }))
  }

  return {
    hydrated: false,
    reviews: {},
    saveError: null,
    async hydrate() {
      try {
        const all = await idbGetAll<ReviewState>('reviews')
        set({ reviews: Object.fromEntries(all.map((r) => [r.key, r])), hydrated: true })
      } catch {
        set({ hydrated: true })
      }
    },
    reset: () => set({ reviews: {} }),
    open: (key) => update(key, (r) => R.openReview(r, nowIso())),
    addTime: (key, ms) => update(key, (r) => R.addActiveTime(r, ms)),
    setCause: (key, cause) => update(key, (r) => R.setCause(r, cause, nowIso())),
    commitMemo: (key, memo) => update(key, (r) => R.commitMemo(r, memo, nowIso())),
    decide: (key, status, ms) => update(key, (r) => R.decide(r, status, ms, nowIso())),
    bulkHold(keys) {
      const at = nowIso()
      let changed = 0
      for (const key of keys) {
        const before = get().reviews[key]
        update(key, (r) => R.bulkHold(r, at))
        if (get().reviews[key] !== before) changed++
      }
      return changed
    },
  }
})

export const statusOf = (reviews: Record<string, ReviewState>, key: string): ExceptionStatus =>
  reviews[key]?.status ?? 'pending'
