import { useState } from 'react'
import { parseNumberText, percentTextToRate, rateToPercentText, type SettingsIssue } from '@/domain/config/edit'
import { cn } from '@/lib/utils'

type Kind = 'won' | 'number' | 'percent'

const format = (v: number | null, kind: Kind) => {
  if (v == null) return ''
  if (Number.isNaN(v)) return null // 입력 중인 잘못된 글자는 그대로 둔다
  if (kind === 'percent') return rateToPercentText(v)
  if (kind === 'won') return v.toLocaleString('ko-KR')
  return String(v)
}

const parse = (text: string, kind: Kind, nullable: boolean): number | null => {
  if (nullable && text.trim() === '') return null
  return kind === 'percent' ? percentTextToRate(text) : parseNumberText(text)
}

const same = (a: number | null, b: number | null) => a === b || (Number.isNaN(a) && Number.isNaN(b))

interface Props {
  id: string
  value: number | null
  onChange(v: number | null): void
  kind: Kind
  /** 비우면 null (기준소득월액 상·하한) */
  nullable?: boolean
  unit: string
  issue?: SettingsIssue
  placeholder?: string
  className?: string
  'aria-label'?: string
  'aria-describedby'?: string
}

/** 숫자 입력칸: 쉼표·퍼센트를 화면에서 다루고 저장값(비율·정수)으로 바꿔 넘긴다 */
export function NumberField({ id, value, onChange, kind, nullable = false, unit, issue, placeholder, className, ...aria }: Props) {
  const [text, setText] = useState(() => format(value, kind) ?? '')
  // 바깥에서 값이 바뀌면(기본값 복원·변경 취소) 입력칸도 맞춘다
  const [shown, setShown] = useState(value)
  if (!same(shown, value)) {
    setShown(value)
    if (!same(parse(text, kind, nullable), value)) setText(format(value, kind) ?? text)
  }

  const msgId = issue ? `${id}-msg` : undefined
  const describedBy = [aria['aria-describedby'], msgId].filter(Boolean).join(' ') || undefined

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          placeholder={placeholder}
          aria-label={aria['aria-label']}
          aria-invalid={issue?.level === 'error' || undefined}
          aria-describedby={describedBy}
          onChange={(e) => {
            setText(e.target.value)
            const v = parse(e.target.value, kind, nullable)
            setShown(v)
            onChange(v)
          }}
          onBlur={() => { const f = format(value, kind); if (f != null) setText(f) }}
          className={cn(
            'num h-9 w-full rounded-md border border-input bg-background pl-2.5 text-right text-sm focus-visible:outline-2 focus-visible:outline-ring',
            unit.length > 2 ? 'pr-12' : 'pr-8',
            issue?.level === 'error' && 'border-sev-high bg-sev-high-bg',
            issue?.level === 'warning' && 'border-sev-check',
          )}
        />
        <span className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-xs text-muted-foreground" aria-hidden>{unit}</span>
      </div>
      {issue && (
        <p id={msgId} className={cn('text-xs', issue.level === 'error' ? 'text-sev-high' : 'text-sev-check')}>
          {issue.level === 'error' ? '오류: ' : '확인: '}{issue.message}
        </p>
      )}
    </div>
  )
}
