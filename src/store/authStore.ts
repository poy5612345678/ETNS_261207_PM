import { create } from 'zustand'
import { ADMIN_ID, verifyLogin } from '@/domain/auth'
import { useQueueStore } from './queueStore'

// 로그인 상태는 이 탭(sessionStorage)에만 둔다: 새로고침은 유지, 탭·브라우저를 닫으면 로그아웃
const KEY = 'payroll-exception-queue:auth'

const readAuthed = () => {
  try { return sessionStorage.getItem(KEY) === ADMIN_ID } catch { return false }
}

interface AuthState {
  user: string | null
  login(id: string, password: string): Promise<string | null>
  logout(): void
}

export const useAuthStore = create<AuthState>((set) => ({
  user: readAuthed() ? ADMIN_ID : null,

  /** 성공하면 null, 실패하면 안내 문구 */
  async login(id, password) {
    const r = await verifyLogin(id, password)
    if (!r.ok) return r.message
    try { sessionStorage.setItem(KEY, ADMIN_ID) } catch { /* 저장 불가 시 이번 화면에서만 로그인 */ }
    set({ user: ADMIN_ID })
    return null
  },

  logout() {
    // 열린 상세 패널을 닫아 처리 시간을 먼저 저장한다
    useQueueStore.getState().openPanel(null)
    useQueueStore.getState().setSelected([])
    try { sessionStorage.removeItem(KEY) } catch { /* 무시 */ }
    set({ user: null })
  },
}))
