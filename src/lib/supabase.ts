import { createClient, type SupabaseClient } from '@supabase/supabase-js'

// 여러 PC가 함께 쓰는 설정·처리 기록을 Supabase에 둔다. 급여 원본·점검 결과는 보내지 않는다.
// 환경 변수가 없으면(null) 예전처럼 이 브라우저에만 저장하고, 로그인도 로컬 확인으로 돌아간다.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase: SupabaseClient | null =
  url && key
    ? createClient(url, key, {
        auth: {
          // 로그인 상태는 이 탭에만 (탭을 닫으면 로그아웃) — 기존 동작과 같게
          storage: typeof window !== 'undefined' ? window.sessionStorage : undefined,
          storageKey: 'payroll-exception-queue:sb-auth',
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      })
    : null

/** 화면에서는 "admin" 같은 아이디만 입력받고, Supabase에는 이 도메인의 이메일로 로그인한다 */
export const LOGIN_EMAIL_DOMAIN = 'etners-payroll.local'
export const toLoginEmail = (id: string) => (id.includes('@') ? id.trim() : `${id.trim()}@${LOGIN_EMAIL_DOMAIN}`)
export const toLoginId = (email: string | undefined) =>
  email?.endsWith(`@${LOGIN_EMAIL_DOMAIN}`) ? email.slice(0, -LOGIN_EMAIL_DOMAIN.length - 1) : (email ?? '')

/**
 * 화면에서 입력한 비밀번호 → Supabase에 보내는 비밀번호.
 * Supabase는 6자 이상만 받으므로 짧은 비밀번호(예: 1234)를 쓰려고 고정 접미사를 붙인다.
 * 이 접미사는 공개 코드에 있어 보안을 더해 주지 않는다. 실제 강도는 입력한 비밀번호 그대로다.
 */
export const AUTH_PASSWORD_SUFFIX = '#etners-payroll'
export const toAuthPassword = (password: string) => `${password}${AUTH_PASSWORD_SUFFIX}`
