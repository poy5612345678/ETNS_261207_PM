import { useMemo, useState } from 'react'
import { Loader2, Lock, LockOpen } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { canClose, closeProgress } from '@/domain/close'
import type { ExceptionItem } from '@/domain/types'
import { cn } from '@/lib/utils'
import { useCloseStore } from '@/store/closeStore'
import { useReviewStore } from '@/store/reviewStore'

const fmt = (iso: string) =>
  new Date(iso).toLocaleString('ko-KR', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit' })

/** 이번 달 점검 마감: 대기·검토중이 0건이면 마감할 수 있고, 마감하면 처리 기록을 고칠 수 없다 */
export function ClosePanel({ exceptions }: { exceptions: ExceptionItem[] }) {
  const reviews = useReviewStore((s) => s.reviews)
  const flushNow = useReviewStore((s) => s.flushNow)
  const record = useCloseStore((s) => s.record)
  const busy = useCloseStore((s) => s.busy)
  const error = useCloseStore((s) => s.error)
  const close = useCloseStore((s) => s.close)
  const reopen = useCloseStore((s) => s.reopen)
  const [step, setStep] = useState<'idle' | 'confirmClose' | 'confirmReopen'>('idle')
  const [reason, setReason] = useState('')

  const progress = useMemo(() => closeProgress(exceptions, reviews), [exceptions, reviews])
  const ready = canClose(progress)
  const pct = progress.total ? Math.round((progress.done / progress.total) * 100) : 100

  if (record) {
    return (
      <section aria-labelledby="close-title" className="flex flex-col gap-3 rounded-lg border border-[#15803d]/40 bg-[#15803d]/5 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <Lock className="mt-0.5 size-5 text-[#15803d]" aria-hidden />
            <div>
              <p id="close-title" className="font-semibold">이번 달 점검이 마감되었습니다</p>
              <p className="text-sm text-muted-foreground">
                {fmt(record.closedAt)}{record.closedBy ? ` · ${record.closedBy}` : ''} · 승인 {record.summary.approved}건 · 보류 {record.summary.onHold}건.
                처리 기록은 고칠 수 없고 보기만 됩니다.
              </p>
            </div>
          </div>
          {step !== 'confirmReopen' && (
            <Button variant="outline" onClick={() => { setStep('confirmReopen'); setReason('') }}>
              <LockOpen aria-hidden /> 마감 해제
            </Button>
          )}
        </div>
        {step === 'confirmReopen' && (
          <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => {
            e.preventDefault()
            void reopen(reason).then((ok) => { if (ok) setStep('idle') })
          }}>
            <div className="flex min-w-64 flex-1 flex-col gap-1">
              <label htmlFor="reopen-reason" className="text-sm font-medium">해제 사유 (감사 기록에 남습니다)</label>
              <input id="reopen-reason" value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} required autoFocus
                placeholder="예: 소급분 반영으로 재검토"
                className="h-9 rounded-md border border-input bg-background px-3 text-sm focus-visible:outline-2 focus-visible:outline-ring" />
            </div>
            <Button type="submit" disabled={busy || !reason.trim()}>{busy && <Loader2 className="animate-spin" aria-hidden />} 해제</Button>
            <Button type="button" variant="ghost" onClick={() => setStep('idle')}>취소</Button>
          </form>
        )}
        {error && <p role="alert" className="text-sm text-sev-high">{error}</p>}
      </section>
    )
  }

  return (
    <section aria-labelledby="close-title" className="flex flex-col gap-3 rounded-lg border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-56 flex-1">
          <p id="close-title" className="font-semibold">이번 달 점검 마감</p>
          <p className="text-sm text-muted-foreground">
            처리 완료 <span className="num">{progress.done}</span>/<span className="num">{progress.total}</span>건
            {ready ? ' · 모두 처리했습니다. 마감하면 처리 기록이 잠깁니다.' : ` · 대기·검토중 ${progress.open}건을 승인 또는 보류해야 마감할 수 있습니다.`}
          </p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="처리 진행률"
            aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className={cn('h-full rounded-full', ready ? 'bg-[#15803d]' : 'bg-brand-bright')} style={{ width: `${pct}%` }} />
          </div>
        </div>
        {step === 'confirmClose' ? (
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">마감할까요?</span>
            <Button disabled={busy} onClick={() => {
              void (async () => {
                await flushNow()
                if (await close(progress.summary)) setStep('idle')
              })()
            }}>{busy ? <Loader2 className="animate-spin" aria-hidden /> : <Lock aria-hidden />} 마감</Button>
            <Button variant="ghost" onClick={() => setStep('idle')}>취소</Button>
          </div>
        ) : (
          <Button disabled={!ready} onClick={() => setStep('confirmClose')}><Lock aria-hidden /> 이번 달 점검 마감</Button>
        )}
      </div>
      {error && <p role="alert" className="text-sm text-sev-high">{error}</p>}
    </section>
  )
}
