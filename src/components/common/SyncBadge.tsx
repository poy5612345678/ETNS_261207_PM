import { Cloud, CloudOff, Loader2 } from 'lucide-react'
import { useReviewStore } from '@/store/reviewStore'
import { useSettingsStore } from '@/store/settingsStore'

/** 공유 저장소(Supabase) 동기화 상태. 오류면 눌러서 다시 시도 */
export function SyncBadge() {
  const sync = useReviewStore((s) => s.sync)
  const syncedAt = useReviewStore((s) => s.syncedAt)
  const fp = useReviewStore((s) => s.sessionFp)
  const syncRemote = useReviewStore((s) => s.syncRemote)

  if (sync === 'off') return null
  if (sync === 'error') {
    return (
      <button type="button" onClick={() => { void syncRemote(fp); void useSettingsStore.getState().pullRemote() }}
        className="flex items-center gap-1.5 rounded-sm font-semibold text-sev-high hover:underline focus-visible:outline-2 focus-visible:outline-ring"
        title="이 브라우저에는 저장되어 있습니다. 누르면 다시 연결합니다.">
        <CloudOff className="size-5" aria-hidden /> 공유 저장 연결 오류 · 다시 시도
      </button>
    )
  }
  const time = syncedAt ? new Date(syncedAt).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' }) : null
  return (
    <span className="flex items-center gap-1.5 text-muted-foreground" role="status" aria-live="polite"
      title="설정과 처리 기록(승인·보류·메모)은 로그인한 관리자끼리 공유됩니다. 급여 원본은 공유하지 않습니다.">
      {sync === 'syncing'
        ? <><Loader2 className="size-4 animate-spin" aria-hidden /> 공유 저장 동기화 중</>
        : <><Cloud className="size-5 text-[#15803d]" aria-hidden /> 공유 저장 연결됨{time && ` · ${time}`}</>}
    </span>
  )
}
