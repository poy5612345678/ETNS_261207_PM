// Supabase 공유 저장소 읽기·쓰기 (설정·처리 기록만). supabase가 없으면 아무것도 하지 않는다.
import type { AppSettings } from '@/domain/config/types'
import { isReviewState } from '@/domain/sync'
import type { ReviewState } from '@/domain/types'
import { supabase } from './supabase'

export const remoteEnabled = () => supabase != null

async function signedIn(): Promise<boolean> {
  if (!supabase) return false
  const { data } = await supabase.auth.getSession()
  return !!data.session
}

/** 공유 설정. 없으면 null, 실패하면 throw */
export async function fetchRemoteSettings(): Promise<unknown> {
  if (!supabase || !(await signedIn())) return null
  const { data, error } = await supabase.from('app_settings').select('data').eq('id', 'app').maybeSingle()
  if (error) throw error
  return (data?.data as unknown) ?? null
}

export async function pushRemoteSettings(settings: AppSettings): Promise<void> {
  if (!supabase || !(await signedIn())) return
  const { error } = await supabase.from('app_settings').upsert({ id: 'app', data: settings })
  if (error) throw error
}

/** 한 급여 대장 쌍의 공유 처리 기록 */
export async function fetchRemoteReviews(fp: string): Promise<Record<string, ReviewState>> {
  if (!supabase || !(await signedIn())) return {}
  const out: Record<string, ReviewState> = {}
  // 한 번에 1000줄씩
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('reviews')
      .select('item_key, data')
      .eq('session_fp', fp)
      .range(from, from + 999)
    if (error) throw error
    for (const row of (data ?? []) as { item_key: string; data: unknown }[]) {
      if (isReviewState(row.data, row.item_key)) out[row.item_key] = row.data
    }
    if (!data || data.length < 1000) break
  }
  return out
}

export async function pushRemoteReviews(fp: string, reviews: ReviewState[]): Promise<void> {
  if (!reviews.length || !supabase || !(await signedIn())) return
  const { error } = await supabase
    .from('reviews')
    .upsert(reviews.map((r) => ({ session_fp: fp, item_key: r.key, data: r })))
  if (error) throw error
}
