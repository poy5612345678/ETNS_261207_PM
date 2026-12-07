// Supabase 공유 저장소 읽기·쓰기 (설정·처리 기록만). supabase가 없으면 아무것도 하지 않는다.
import { isAuditEntry, isCloseRecord, type AuditEntry, type CloseRecord } from '@/domain/close'
import type { AppSettings } from '@/domain/config/types'
import { isReviewState } from '@/domain/sync'
import type { ReviewState } from '@/domain/types'
import { supabase, toLoginId } from './supabase'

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

// ── 월 마감·감사 기록 ──

/** 마감 기록. 없으면 null, 실패하면 throw */
export async function fetchRemoteClose(fp: string): Promise<CloseRecord | null> {
  if (!supabase || !(await signedIn())) return null
  const { data, error } = await supabase
    .from('period_closes')
    .select('closed_at, closed_by_email, summary')
    .eq('session_fp', fp)
    .maybeSingle()
  if (error) throw error
  if (!data) return null
  const row = data as { closed_at: string; closed_by_email: string | null; summary: unknown }
  const record = { closedAt: row.closed_at, closedBy: row.closed_by_email ? toLoginId(row.closed_by_email) : null, summary: row.summary }
  return isCloseRecord(record) ? record : null
}

/** 이미 다른 사람이 마감했으면(중복 키) 성공으로 본다 */
export async function pushRemoteClose(fp: string, record: CloseRecord): Promise<void> {
  if (!supabase || !(await signedIn())) return
  const { error } = await supabase.from('period_closes').insert({ session_fp: fp, summary: record.summary })
  if (error && error.code !== '23505') throw error
}

export async function deleteRemoteClose(fp: string): Promise<void> {
  if (!supabase || !(await signedIn())) return
  const { error } = await supabase.from('period_closes').delete().eq('session_fp', fp)
  if (error) throw error
}

export async function fetchRemoteAudit(fp: string): Promise<AuditEntry[]> {
  if (!supabase || !(await signedIn())) return []
  const out: AuditEntry[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from('audit_log')
      .select('client_at, actor_email, item_key, action, detail')
      .eq('session_fp', fp)
      .order('id')
      .range(from, from + 999)
    if (error) throw error
    for (const row of (data ?? []) as { client_at: string; actor_email: string | null; item_key: string | null; action: string; detail: unknown }[]) {
      const e = { at: row.client_at, actor: row.actor_email ? toLoginId(row.actor_email) : null, itemKey: row.item_key, action: row.action, detail: row.detail }
      if (isAuditEntry(e)) out.push(e)
    }
    if (!data || data.length < 1000) break
  }
  return out
}

export async function pushRemoteAudit(fp: string, entries: AuditEntry[]): Promise<void> {
  if (!entries.length || !supabase || !(await signedIn())) return
  const { error } = await supabase
    .from('audit_log')
    .insert(entries.map((e) => ({ session_fp: fp, item_key: e.itemKey, action: e.action, detail: e.detail, client_at: e.at })))
  if (error) throw error
}
