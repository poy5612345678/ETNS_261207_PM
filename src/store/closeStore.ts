import { create } from 'zustand'
import { mergeAudit, type AuditEntry, type CloseRecord, type CloseSummary } from '@/domain/close'
import { idbGet, idbPut } from '@/lib/db'
import {
  deleteRemoteClose, fetchRemoteAudit, fetchRemoteClose, pushRemoteAudit, pushRemoteClose, remoteEnabled,
} from '@/lib/remote'
import { useAuthStore } from './authStore'

// 월 마감(잠금)과 감사 기록. 급여 대장 쌍(sessionFp)마다 따로 둔다.
// 이 브라우저(IndexedDB meta)에 저장하고, 공유 저장소가 있으면 서버와 맞춘다.
interface CloseStoreState {
  fp: string | null
  record: CloseRecord | null
  audit: AuditEntry[]
  busy: boolean
  error: string | null
  /** 이 쌍의 마감·감사 기록을 읽고 서버와 맞춘다 */
  load(fp: string | null): Promise<void>
  /** 처리 기록이 바뀔 때 reviewStore가 부른다 */
  log(entries: AuditEntry[]): void
  close(summary: CloseSummary): Promise<boolean>
  reopen(reason: string): Promise<boolean>
  reset(): void
}

const closeKey = (fp: string) => `close:${fp}`
const auditKey = (fp: string) => `audit:${fp}`
const nowIso = () => new Date().toISOString()
const actor = () => useAuthStore.getState().user

export const useCloseStore = create<CloseStoreState>((set, get) => {
  // 서버에 아직 올리지 못한 감사 기록
  let pending: AuditEntry[] = []
  let pushing = false

  const saveLocal = (fp: string) => {
    const { record, audit } = get()
    void idbPut('meta', closeKey(fp), record).catch(() => undefined)
    void idbPut('meta', auditKey(fp), audit).catch(() => undefined)
  }

  const flushAudit = async () => {
    const fp = get().fp
    if (!fp || !remoteEnabled() || pushing || !pending.length) return
    pushing = true
    const batch = pending
    pending = []
    try {
      await pushRemoteAudit(fp, batch)
    } catch {
      pending = [...batch, ...pending]
    } finally {
      pushing = false
    }
  }

  return {
    fp: null,
    record: null,
    audit: [],
    busy: false,
    error: null,

    async load(fp) {
      if (fp !== get().fp) {
        pending = []
        set({ fp, record: null, audit: [], error: null })
        if (!fp) return
        const [rec, aud] = await Promise.all([
          idbGet<CloseRecord | null>('meta', closeKey(fp)).catch(() => null),
          idbGet<AuditEntry[]>('meta', auditKey(fp)).catch(() => undefined),
        ])
        if (get().fp !== fp) return
        set({ record: rec ?? null, audit: aud ?? [] })
      }
      if (!fp || !remoteEnabled()) return
      await flushAudit()
      try {
        const [rec, aud] = await Promise.all([fetchRemoteClose(fp), fetchRemoteAudit(fp)])
        if (get().fp !== fp) return
        set({ record: rec, audit: mergeAudit(aud, pending) })
        saveLocal(fp)
      } catch {
        /* 연결 실패: 이 브라우저의 기록으로 계속 */
      }
    },

    log(entries) {
      const fp = get().fp
      if (!fp || !entries.length) return
      set((s) => ({ audit: [...s.audit, ...entries] }))
      saveLocal(fp)
      pending.push(...entries)
      void flushAudit()
    },

    async close(summary) {
      const fp = get().fp
      if (!fp || get().record) return false
      set({ busy: true, error: null })
      const record: CloseRecord = { closedAt: nowIso(), closedBy: actor(), summary }
      try {
        await pushRemoteClose(fp, record)
      } catch {
        set({ busy: false, error: '공유 저장소에 마감을 올리지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도하세요.' })
        return false
      }
      set({ record, busy: false })
      get().log([{ at: record.closedAt, actor: record.closedBy, itemKey: null, action: 'closed', detail: { summary } }])
      return true
    },

    async reopen(reason) {
      const fp = get().fp
      const trimmed = reason.trim()
      if (!fp || !get().record || !trimmed) return false
      set({ busy: true, error: null })
      try {
        await deleteRemoteClose(fp)
      } catch {
        set({ busy: false, error: '공유 저장소에서 마감을 풀지 못했습니다. 인터넷 연결을 확인한 뒤 다시 시도하세요.' })
        return false
      }
      set({ record: null, busy: false })
      get().log([{ at: nowIso(), actor: actor(), itemKey: null, action: 'reopened', detail: { reason: trimmed.slice(0, 500) } }])
      return true
    },

    reset: () => { pending = []; set({ fp: null, record: null, audit: [], busy: false, error: null }) },
  }
})

export const selectLocked = (s: CloseStoreState) => s.record != null
