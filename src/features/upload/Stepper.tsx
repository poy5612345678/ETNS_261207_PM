import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { UploadStep } from '@/store/sessionStore'

const STEPS: { step: UploadStep; label: string }[] = [
  { step: 1, label: '업로드' },
  { step: 2, label: '열 매핑' },
  { step: 3, label: '점검 실행' },
]

export function Stepper({ current }: { current: UploadStep }) {
  return (
    <ol className="flex items-center gap-2" aria-label="진행 단계">
      {STEPS.map(({ step, label }, i) => {
        const done = step < current
        const active = step === current
        return (
          <li key={step} className="flex items-center gap-2" aria-current={active ? 'step' : undefined}>
            {i > 0 && <span className={cn('h-px w-10 sm:w-16', done || active ? 'bg-brand' : 'bg-border')} aria-hidden />}
            <span
              className={cn(
                'flex size-7 items-center justify-center rounded-full border text-sm font-semibold num',
                done && 'border-brand bg-brand text-white',
                active && 'border-brand bg-white text-brand ring-2 ring-brand/20',
                !done && !active && 'border-input text-muted-foreground',
              )}
            >
              {done ? <Check className="size-4" aria-hidden /> : step}
            </span>
            <span className={cn('text-sm', active ? 'font-semibold text-navy' : 'text-muted-foreground')}>
              {label}
              {done && <span className="sr-only"> (완료)</span>}
            </span>
          </li>
        )
      })}
    </ol>
  )
}
