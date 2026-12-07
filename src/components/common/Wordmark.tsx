import { cn } from '@/lib/utils'

/** 앱 이름 표기: 주황 포인트 + 진한 회색 (사내 포털 톤) */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-baseline gap-1 font-extrabold tracking-tight', className)}>
      <span className="text-brand-bright">급여대장</span>
      <span className="text-navy">예외큐</span>
    </span>
  )
}
