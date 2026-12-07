import { create } from 'zustand'
import * as R from '@/domain/review'
import type { Cause, ExceptionStatus, ReviewState } from '@/domain/types'
import { auditFromReview } from '@/domain/close'
import { mergeReviews } from '@/domain/sync'
import { idbGetAll, idbPut } from '@/lib/db'
import { fetchRemoteReviews, pushRemoteReviews, remoteEnabled } from '@/lib/remote'
import { useAuthStore } from './authStore'
import { useCloseStore } from './closeStore'

// 처리 상태(승인·보류·원인·메모·처리 시간·이력). 바뀔 때마다 IndexedDB에 저장한다.
// 공유 저장소(Supabase)가 있으면 같은 급여 대장 쌍(sessionFp)끼리 기록을 주고받는다.
export type SyncStatus = 'off' | 'syncing' | 'ok' | 'error'

interface ReviewStoreState {
  hydrated: boolean
  reviews: Record<string, ReviewState>
  saveError: string | null
  /** 현재 급여 대장 쌍의 지문 */
  sessionFp: string | null
  sync: SyncStatus
  syncedAt: string | null
  hydrate(): Promise<void>
  /** 공유 기록을 받아 합치고, 이 PC에만 있는 새 기록은 올린다 */
  syncRemote(fp: string | null): Promise<void>
  /** 아직 올리지 못한 기록을 지금 올린다 (마감 전에) */
  flushNow(): Promise<void>
  reset(): void
  open(key: string): void
  addTime(key: string, ms: number): void
  setCause(key: string, cause: Cause | undefined): void
  commitMemo(key: string, memo: string): void
  decide(key: string, status: 'approved' | 'onHold', ms: number): void
  bulkHold(keys: string[]): number
}

const nowIso = () => new Date().toISOString()

const isLocked = () => useCloseStore.getState().record != null

export const useReviewStore = create<ReviewStoreState>((set, get) => {
  // 공유 저장소에 아직 올리지 못한 키 (실패하면 다음 동기화 때 다시)
  const dirty = new Set<string>()
  let pushing = false
  const flush = async () => {
    const fp = get().sessionFp
    if (!fp || !remoteEnabled() || pushing || !dirty.size) return
    pushing = true
    const keys = [...dirty]
    dirty.clear()
    try {
      await pushRemoteReviews(fp, keys.map((k) => get().reviews[k]).filter((r): r is ReviewState => !!r))
      set({ sync: 'ok', syncedAt: new Date().toISOString() })
    } catch {
      // 다른 PC에서 마감했으면 서버가 거절한다: 마감 상태를 받아 오고, 못 올린 변경은 버린다
      await useCloseStore.getState().load(fp).catch(() => undefined)
      if (isLocked()) set({ sync: 'ok' })
      else { keys.forEach((k) => dirty.add(k)); set({ sync: 'error' }) }
    } finally {
      pushing = false
    }
    // 올리는 동안 새로 바뀐 것이 있으면 이어서
    if (dirty.size && get().sync !== 'error') void flush()
  }

  /** 한 건 갱신 + 저장. 바뀐 게 없으면 저장하지 않는다 */
  const update = (key: string, fn: (r: ReviewState) => ReviewState) => {
    if (isLocked()) return // 마감된 달은 고칠 수 없다
    const before = get().reviews[key]
    const prev = before ?? R.emptyReview(key)
    const next = fn(prev)
    if (next === prev) return
    set((s) => ({ reviews: { ...s.reviews, [key]: next } }))
    useCloseStore.getState().log(auditFromReview(before, next, useAuthStore.getState().user))
    idbPut('reviews', key, next).catch(() => set({ saveError: '처리 상태를 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.' }))
    dirty.add(key)
    void flush()
  }

  return {
    hydrated: false,
    reviews: {},
    saveError: null,
    sessionFp: null,
    sync: remoteEnabled() ? 'syncing' : 'off',
    syncedAt: null,
    async syncRemote(fp) {
      if (fp !== get().sessionFp) { dirty.clear(); set({ sessionFp: fp }) }
      if (!fp || !remoteEnabled()) {
        await useCloseStore.getState().load(fp)
        set({ sync: remoteEnabled() ? 'ok' : 'off' })
        return
      }
      set({ sync: 'syncing' })
      try {
        await useCloseStore.getState().load(fp)
        const remote = await fetchRemoteReviews(fp)
        if (get().sessionFp !== fp) return // 그 사이 다른 대장으로 바뀜
        if (isLocked()) {
          // 마감된 달: 서버 기록이 기준. 이 PC에서 못 올린 변경은 버린다
          dirty.clear()
          set((s) => ({ reviews: { ...s.reviews, ...remote }, sync: 'ok', syncedAt: new Date().toISOString() }))
          await Promise.all(Object.keys(remote).map((k) => idbPut('reviews', k, remote[k]))).catch(() => undefined)
          return
        }
        const { merged, toPush } = mergeReviews(get().reviews, remote)
        set({ reviews: merged })
        // 원격에서 받은 기록은 이 브라우저에도 저장
        const pulled = Object.keys(remote).filter((k) => !toPush.includes(k) && merged[k] === remote[k])
        await Promise.all(pulled.map((k) => idbPut('reviews', k, remote[k]))).catch(() => undefined)
        toPush.forEach((k) => dirty.add(k))
        set({ sync: 'ok', syncedAt: new Date().toISOString() })
        await flush()
      } catch {
        set({ sync: 'error' })
      }
    },
    flushNow: () => flush(),
    async hydrate() {
      try {
        const all = await idbGetAll<ReviewState>('reviews')
        set({ reviews: Object.fromEntries(all.map((r) => [r.key, r])), hydrated: true })
      } catch {
        set({ hydrated: true })
      }
    },
    reset: () => { dirty.clear(); set({ reviews: {} }) },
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
