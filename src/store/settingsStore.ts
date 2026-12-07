import { create } from 'zustand'
import { createDefaultSettings } from '@/domain/config/defaults'
import { hasErrors, restoreSettings, settingsEqual, validateSettings } from '@/domain/config/edit'
import type { AppSettings } from '@/domain/config/types'
import { idbGet, idbPut } from '@/lib/db'
import { fetchRemoteSettings, pushRemoteSettings, remoteEnabled } from '@/lib/remote'

// 연도별 요율·규칙 설정. `settings`는 저장된 값(점검에 쓰임), `draft`는 설정 화면에서 고치는 중인 값.
interface SettingsState {
  hydrated: boolean
  settings: AppSettings
  draft: AppSettings
  loadWarning: string | null
  saveError: string | null
  saving: boolean
  hydrate(): Promise<void>
  /** 공유 설정을 받아 온다 (설정 화면에서 고치는 중이면 초안은 그대로 둔다) */
  pullRemote(): Promise<void>
  editDraft(fn: (d: AppSettings) => AppSettings): void
  discardDraft(): void
  /** 기본값을 초안에 채운다 (저장해야 적용) */
  draftDefaults(): void
  save(): Promise<boolean>
  /** 데이터 전체 삭제 후 기본값으로 */
  clearAll(): void
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  hydrated: false,
  settings: createDefaultSettings(),
  draft: createDefaultSettings(),
  loadWarning: null,
  saveError: null,
  saving: false,

  async hydrate() {
    try {
      const { settings, warning } = restoreSettings(await idbGet<unknown>('settings', 'app'))
      set({ settings, draft: structuredClone(settings), loadWarning: warning, hydrated: true })
    } catch {
      set({ hydrated: true, loadWarning: '저장된 설정을 읽지 못해 기본값을 사용합니다.' })
    }
    await get().pullRemote()
  },

  async pullRemote() {
    if (!remoteEnabled()) return
    try {
      const raw = await fetchRemoteSettings()
      if (raw == null) {
        // 공유 설정이 아직 없으면 이 브라우저의 저장본을 첫 공유 설정으로 올린다
        if (await idbGet<unknown>('settings', 'app')) await pushRemoteSettings(get().settings)
        return
      }
      const { settings, warning } = restoreSettings(raw)
      if (warning) return // 공유본이 깨졌으면 덮어쓰지 않는다
      if (settingsEqual(settings, get().settings)) return
      const editing = !settingsEqual(get().settings, get().draft)
      set({ settings, ...(editing ? {} : { draft: structuredClone(settings) }) })
      await idbPut('settings', 'app', settings).catch(() => undefined)
    } catch {
      /* 연결 실패: 이 브라우저의 설정으로 계속 */
    }
  },

  editDraft: (fn) => set((s) => ({ draft: fn(structuredClone(s.draft)), saveError: null })),
  discardDraft: () => set((s) => ({ draft: structuredClone(s.settings), saveError: null })),
  draftDefaults: () => set({ draft: createDefaultSettings(), saveError: null }),

  clearAll: () => set({ settings: createDefaultSettings(), draft: createDefaultSettings(), loadWarning: null, saveError: null, hydrated: true }),

  async save() {
    const { draft } = get()
    if (hasErrors(validateSettings(draft))) return false
    set({ saving: true, saveError: null })
    try {
      const next = structuredClone(draft)
      await idbPut('settings', 'app', next)
      set({ settings: next, saving: false, loadWarning: null })
      try {
        await pushRemoteSettings(next)
      } catch {
        set({ saveError: '이 브라우저에는 저장했지만 공유 저장소에 올리지 못했습니다. 인터넷 연결을 확인한 뒤 다시 저장하세요.' })
      }
      return true
    } catch {
      set({ saving: false, saveError: '설정을 저장하지 못했습니다. 브라우저 저장 공간을 확인하세요.' })
      return false
    }
  },
}))

export const selectDirty = (s: SettingsState) => !settingsEqual(s.settings, s.draft)

/** 점검 대상 기본 연도: 올해 설정이 있으면 올해, 없으면 가장 최근 연도 */
export function defaultYear(settings: AppSettings, now = new Date()): number {
  const years = Object.keys(settings.years).map(Number).sort((a, b) => b - a)
  return years.includes(now.getFullYear()) ? now.getFullYear() : (years[0] ?? now.getFullYear())
}
