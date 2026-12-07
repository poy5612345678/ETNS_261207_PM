import { create } from 'zustand'
import { guessMapping, type MappingGuess } from '@/domain/mapping/guessMapping'
import { detectPii, type PiiFinding } from '@/domain/parse/detectPii'
import { normalizeSheet, type RawSheet } from '@/domain/parse/normalize'
import { runRules } from '@/domain/rules/engine'
import type { ColumnMapping, FieldKey, Period } from '@/domain/types'
import { ExcelReadError, readExcelFile } from '@/lib/xlsx'
import { loadSession, saveNewSession, type SavedSession } from './persist'
import { useQueueStore } from './queueStore'
import { useReviewStore } from './reviewStore'
import { useSettingsStore } from './settingsStore'

export interface LoadedFile {
  raw: RawSheet
  size: number
  sheetNames: string[]
  usedSheet: string
  guess: MappingGuess
}

export type UploadState =
  | { status: 'empty' }
  | { status: 'reading'; fileName: string }
  | { status: 'error'; fileName: string; message: string }
  /** 식별번호 감지: 파일 내용은 보관하지 않고 감지 위치만 남긴다 */
  | { status: 'blocked'; fileName: string; findings: PiiFinding[] }
  | { status: 'ready'; file: LoadedFile }

export type UploadStep = 1 | 2 | 3

interface SessionState {
  hydrated: boolean
  step: UploadStep
  uploads: Record<Period, UploadState>
  mappings: Record<Period, ColumnMapping>
  /** 사용자가 직접 바꾼 필드 (자동 추정 표시 대신 "직접 지정") */
  manual: Record<Period, Partial<Record<FieldKey, true>>>
  year: number | null
  running: boolean
  runError: string | null
  saved: SavedSession | null

  hydrate(): Promise<void>
  loadFile(period: Period, file: File): Promise<void>
  clearFile(period: Period): void
  setMapping(period: Period, field: FieldKey, header: string | null): void
  setStep(step: UploadStep): void
  setYear(year: number): void
  runCheck(): Promise<boolean>
  startOver(): void
  /** 데이터 전체 삭제 후 처음 상태로 */
  clearAll(): void
}

const EMPTY_UPLOADS: Record<Period, UploadState> = { prev: { status: 'empty' }, curr: { status: 'empty' } }

export const useSessionStore = create<SessionState>((set, get) => ({
  hydrated: false,
  step: 1,
  uploads: EMPTY_UPLOADS,
  mappings: { prev: {}, curr: {} },
  manual: { prev: {}, curr: {} },
  year: null,
  running: false,
  runError: null,
  saved: null,

  async hydrate() {
    try {
      const saved = await loadSession()
      set({ saved: saved ?? null, hydrated: true, step: saved ? 3 : 1 })
    } catch {
      set({ hydrated: true })
    }
  },

  async loadFile(period, file) {
    set((s) => ({ uploads: { ...s.uploads, [period]: { status: 'reading', fileName: file.name } } }))
    let next: UploadState
    try {
      const { raw, sheetNames, usedSheet } = await readExcelFile(file)
      const findings = detectPii(raw)
      if (findings.length) {
        // 원칙: 식별번호가 있는 파일은 내용 전체를 버린다
        next = { status: 'blocked', fileName: file.name, findings }
      } else {
        const guess = guessMapping(raw.headers)
        next = { status: 'ready', file: { raw, size: file.size, sheetNames, usedSheet, guess } }
        set((s) => ({ mappings: { ...s.mappings, [period]: guess.mapping }, manual: { ...s.manual, [period]: {} } }))
      }
    } catch (e) {
      const message = e instanceof ExcelReadError ? e.message : '파일을 읽는 중 알 수 없는 오류가 났습니다.'
      next = { status: 'error', fileName: file.name, message }
    }
    set((s) => ({ uploads: { ...s.uploads, [period]: next } }))
  },

  clearFile(period) {
    set((s) => ({
      uploads: { ...s.uploads, [period]: { status: 'empty' } },
      mappings: { ...s.mappings, [period]: {} },
      manual: { ...s.manual, [period]: {} },
    }))
  },

  setMapping(period, field, header) {
    set((s) => {
      const m = { ...s.mappings[period] }
      if (header == null) delete m[field]
      else m[field] = header
      return { mappings: { ...s.mappings, [period]: m }, manual: { ...s.manual, [period]: { ...s.manual[period], [field]: true } } }
    })
  },

  setStep: (step) => set({ step, runError: null }),
  setYear: (year) => set({ year }),

  async runCheck() {
    const { uploads, mappings, year } = get()
    const { settings } = useSettingsStore.getState()
    if (uploads.prev.status !== 'ready' || uploads.curr.status !== 'ready' || year == null) return false
    set({ running: true, runError: null })
    // 화면에 "점검 중" 표시가 먼저 그려지도록 한 박자 쉰다
    await new Promise((r) => setTimeout(r, 0))
    try {
      const prev = normalizeSheet(uploads.prev.file.raw, 'prev', mappings.prev)
      const curr = normalizeSheet(uploads.curr.file.raw, 'curr', mappings.curr)
      const result = runRules({ prev, curr, settings, year })
      const saved: SavedSession = {
        ...result, prev, curr, year, ranAt: new Date().toISOString(),
        settingsUsed: structuredClone({ rules: settings.rules, year: settings.years[year]! }),
      }
      await saveNewSession(saved)
      useReviewStore.getState().reset()
      useQueueStore.getState().setSelected([])
      useQueueStore.getState().openPanel(null)
      set({ saved, running: false, uploads: EMPTY_UPLOADS, mappings: { prev: {}, curr: {} }, manual: { prev: {}, curr: {} } })
      return true
    } catch (e) {
      set({ running: false, runError: e instanceof Error ? e.message : '점검 중 오류가 났습니다.' })
      return false
    }
  },

  clearAll: () =>
    set({
      step: 1, uploads: EMPTY_UPLOADS, mappings: { prev: {}, curr: {} }, manual: { prev: {}, curr: {} },
      year: null, running: false, runError: null, saved: null, hydrated: true,
    }),

  startOver: () =>
    set({ step: 1, uploads: EMPTY_UPLOADS, mappings: { prev: {}, curr: {} }, manual: { prev: {}, curr: {} }, runError: null }),
}))

