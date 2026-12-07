import { create } from 'zustand'
import { ADMIN_ID, verifyLogin } from '@/domain/auth'
import { supabase, toAuthPassword, toLoginEmail, toLoginId } from '@/lib/supabase'
import { useQueueStore } from './queueStore'

// 로그인 상태는 이 탭(sessionStorage)에만 둔다: 새로고침은 유지, 탭·브라우저를 닫으면 로그아웃
// - Supabase가 설정되어 있으면 Supabase Auth(실제 로그인, 서버의 접근 제한과 연결)
// - 아니면 예전처럼 로컬 확인(화면 잠금)
const KEY = 'payroll-exception-queue:auth'

const readLocalAuthed = () => {
  try { return sessionStorage.getItem(KEY) === ADMIN_ID } catch { return false }
}

interface AuthState {
  user: string | null
  /** Supabase 세션을 확인하는 중 */
  checking: boolean
  /** 공유 저장소(Supabase)에 연결된 로그인인지 */
  shared: boolean
  init(): Promise<void>
  login(id: string, password: string): Promise<string | null>
  logout(): Promise<void>
}

const errorMessage = (code: string | undefined, status: number | undefined) => {
  if (code === 'invalid_credentials') return '아이디 또는 비밀번호가 맞지 않습니다.'
  if (code === 'over_request_rate_limit' || status === 429) return '시도가 너무 많습니다. 잠시 뒤 다시 시도하세요.'
  if (!status) return '로그인 서버에 연결하지 못했습니다. 인터넷 연결을 확인하세요.'
  return '로그인하지 못했습니다. 잠시 뒤 다시 시도하세요.'
}

export const useAuthStore = create<AuthState>((set) => ({
  user: supabase ? null : readLocalAuthed() ? ADMIN_ID : null,
  checking: !!supabase,
  shared: !!supabase,

  async init() {
    if (!supabase) return
    const { data } = await supabase.auth.getSession()
    set({ user: data.session ? toLoginId(data.session.user.email) : null, checking: false })
    // 토큰이 만료되거나 다른 곳에서 로그아웃되면 화면도 맞춘다
    supabase.auth.onAuthStateChange((_event, session) => {
      set({ user: session ? toLoginId(session.user.email) : null })
    })
  },

  /** 성공하면 null, 실패하면 안내 문구 */
  async login(id, password) {
    if (!id.trim() || !password) return '아이디와 비밀번호를 모두 입력하세요.'
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({ email: toLoginEmail(id), password: toAuthPassword(password) })
      if (error) return errorMessage(error.code, error.status)
      set({ user: toLoginId(data.user.email) })
      return null
    }
    const r = await verifyLogin(id, password)
    if (!r.ok) return r.message
    try { sessionStorage.setItem(KEY, ADMIN_ID) } catch { /* 저장 불가 시 이번 화면에서만 로그인 */ }
    set({ user: ADMIN_ID })
    return null
  },

  async logout() {
    // 열린 상세 패널을 닫아 처리 시간을 먼저 저장한다
    useQueueStore.getState().openPanel(null)
    useQueueStore.getState().setSelected([])
    if (supabase) await supabase.auth.signOut({ scope: 'local' }).catch(() => undefined)
    try { sessionStorage.removeItem(KEY) } catch { /* 무시 */ }
    set({ user: null })
  },
}))
