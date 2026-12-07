import { useRef, useState } from 'react'
import { Loader2, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase'
import { clearAllData } from '@/store/clearAll'
import { useReviewStore } from '@/store/reviewStore'
import { useSessionStore } from '@/store/sessionStore'

/** 헤더의 "데이터 전체 삭제" + 확인 대화상자 (네이티브 dialog: 포커스 가두기·Esc 닫기 기본 제공) */
export function ClearDataButton({ onDone }: { onDone(message: string): void }) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const saved = useSessionStore((s) => s.saved)
  const reviewCount = useReviewStore((s) => Object.keys(s.reviews).length)

  const open = () => { setError(null); dialogRef.current?.showModal() }
  const close = () => { dialogRef.current?.close() }

  const confirm = async () => {
    setBusy(true)
    try {
      await clearAllData()
      dialogRef.current?.close()
      onDone('모든 데이터를 삭제했습니다. 처음 화면으로 돌아갑니다.')
    } catch {
      setError('삭제하지 못했습니다. 이 앱을 연 다른 탭을 닫고 다시 시도하세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button ref={triggerRef} variant="outline" size="sm" onClick={open}
        className="border-sev-high/40 text-sev-high hover:bg-sev-high-bg hover:text-sev-high print:hidden">
        <Trash2 aria-hidden /> 데이터 전체 삭제
      </Button>
      <dialog
        ref={dialogRef}
        aria-labelledby="clear-title"
        aria-describedby="clear-desc"
        onClose={() => triggerRef.current?.focus()}
        onCancel={(e) => { if (busy) e.preventDefault() }}
        className="m-auto w-[min(92vw,460px)] rounded-lg border bg-background p-0 text-foreground shadow-xl backdrop:bg-black/40"
      >
        <div className="flex flex-col gap-4 p-6">
          <h2 id="clear-title" className="flex items-center gap-2 text-lg font-semibold text-sev-high">
            <Trash2 className="size-5" aria-hidden /> 이 브라우저의 데이터를 모두 지울까요?
          </h2>
          <div id="clear-desc" className="flex flex-col gap-2 text-sm">
            <p>다음 항목이 영구히 삭제되며 <strong>되돌릴 수 없습니다.</strong></p>
            <ul className="list-disc pl-5 text-muted-foreground">
              <li>점검 결과{saved ? ` (확인할 직원 ${saved.exceptions.length}명, ${saved.curr.fileName})` : ''}</li>
              <li>승인·보류·원인·메모·처리 시간 기록{reviewCount ? ` ${reviewCount}건` : ''}</li>
              <li>저장한 설정 (기본값으로 돌아감)</li>
            </ul>
            <p className="text-muted-foreground">필요하면 먼저 내보내기 화면에서 엑셀로 받아 두세요. 원본 엑셀 파일은 이 앱에 저장되지 않으므로 영향이 없습니다.</p>
            {supabase && (
              <p className="text-muted-foreground">공유 저장소(다른 관리자와 함께 쓰는 설정·처리 기록)는 지우지 않습니다. 같은 급여 대장을 다시 올리고 로그인하면 공유 기록을 다시 받아 옵니다.</p>
            )}
          </div>
          {error && <p role="alert" className="text-sm text-sev-high">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={close} disabled={busy} autoFocus>취소</Button>
            <Button variant="destructive" onClick={() => void confirm()} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" aria-hidden /> : <Trash2 aria-hidden />} 전체 삭제
            </Button>
          </div>
        </div>
      </dialog>
    </>
  )
}
