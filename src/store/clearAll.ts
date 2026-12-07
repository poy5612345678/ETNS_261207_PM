import { deleteDatabase } from '@/lib/db'
import { useNewsStore } from './newsStore'
import { useQueueStore } from './queueStore'
import { useCloseStore } from './closeStore'
import { useReviewStore } from './reviewStore'
import { useSessionStore } from './sessionStore'
import { useSettingsStore } from './settingsStore'
import { useUiStore } from './uiStore'

/**
 * 데이터 전체 삭제: 열린 패널을 먼저 닫아 처리 시간 저장을 끝낸 뒤
 * IndexedDB를 통째로 지우고 화면 상태를 처음으로 돌린다.
 */
export async function clearAllData(): Promise<void> {
  useQueueStore.getState().openPanel(null)
  useQueueStore.getState().setSelected([])
  useQueueStore.getState().resetQuery()
  // 패널이 닫히며 생긴 마지막 저장이 끝나도록 한 박자 쉰다
  await new Promise((r) => setTimeout(r, 50))
  await deleteDatabase()
  useReviewStore.getState().reset()
  useCloseStore.getState().reset()
  useSessionStore.getState().clearAll()
  useSettingsStore.getState().clearAll()
  useNewsStore.setState({ lastSeen: null, seenBaseline: undefined })
  useUiStore.getState().setPage('upload')
}
