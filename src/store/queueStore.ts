import { create } from 'zustand'
import { DEFAULT_QUERY, type QueueQuery, type SortKey } from '@/domain/queueFilter'

// 예외 큐 화면 상태 (검색·필터·정렬·선택·열린 패널). 저장하지 않음.
interface QueueState {
  query: QueueQuery
  selected: Set<string>
  openKey: string | null
  setQuery(patch: Partial<Omit<QueueQuery, 'sort'>>): void
  toggleSort(key: SortKey): void
  resetQuery(): void
  toggleSelected(key: string): void
  setSelected(keys: string[]): void
  openPanel(key: string | null): void
}

export const useQueueStore = create<QueueState>((set) => ({
  query: DEFAULT_QUERY,
  selected: new Set(),
  openKey: null,
  setQuery: (patch) => set((s) => ({ query: { ...s.query, ...patch } })),
  toggleSort: (key) =>
    set((s) => ({
      query: {
        ...s.query,
        sort: s.query.sort.key === key
          ? { key, dir: s.query.sort.dir === 'asc' ? 'desc' : 'asc' }
          : { key, dir: key === 'severity' ? 'desc' : 'asc' },
      },
    })),
  resetQuery: () => set({ query: DEFAULT_QUERY }),
  toggleSelected: (key) =>
    set((s) => {
      const next = new Set(s.selected)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return { selected: next }
    }),
  setSelected: (keys) => set({ selected: new Set(keys) }),
  openPanel: (key) => set({ openKey: key }),
}))
