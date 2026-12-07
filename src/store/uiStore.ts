import { create } from 'zustand'
import { useQueueStore } from './queueStore'

export type Page = 'upload' | 'dashboard' | 'queue' | 'updates' | 'settings' | 'export'

interface UiState {
  page: Page
  setPage(page: Page): void
}

export const useUiStore = create<UiState>((set) => ({
  page: 'upload',
  setPage: (page) => {
    // 다른 화면으로 가면 상세 패널을 닫는다 (처리 시간 측정도 멈춤)
    if (page !== 'queue') useQueueStore.getState().openPanel(null)
    set({ page })
  },
}))
