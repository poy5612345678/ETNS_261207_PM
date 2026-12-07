import { useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, ArrowUpDown, StickyNote } from 'lucide-react'
import { SeverityBadge } from '@/components/common/severity'
import { RuleBadge, StatusBadge } from '@/components/common/status'
import { primaryReason, ruleIdsOf, splitKey, type SortKey } from '@/domain/queueFilter'
import type { ExceptionItem } from '@/domain/types'
import { cn } from '@/lib/utils'
import { useQueueStore } from '@/store/queueStore'
import { statusOf, useReviewStore } from '@/store/reviewStore'

const COLUMNS: { key: SortKey | null; label: string; className?: string }[] = [
  { key: 'employee', label: '직원' },
  { key: 'dept', label: '부서' },
  { key: 'severity', label: '심각도' },
  { key: 'rules', label: '걸린 이유' },
  { key: 'status', label: '상태' },
  { key: null, label: '메모', className: 'w-16 text-center' },
]

export function QueueTable({ rows }: { rows: ExceptionItem[] }) {
  const reviews = useReviewStore((s) => s.reviews)
  const sort = useQueueStore((s) => s.query.sort)
  const toggleSort = useQueueStore((s) => s.toggleSort)
  const selected = useQueueStore((s) => s.selected)
  const toggleSelected = useQueueStore((s) => s.toggleSelected)
  const setSelected = useQueueStore((s) => s.setSelected)
  const openKey = useQueueStore((s) => s.openKey)
  const openPanel = useQueueStore((s) => s.openPanel)
  const [focusKey, setFocusKey] = useState<string | null>(null)
  const rowRefs = useRef(new Map<string, HTMLTableRowElement>())

  // 키보드 이동용 단일 탭 정지점: 포커스 행이 목록에 없으면 첫 행
  const activeKey = rows.some((r) => r.key === focusKey) ? focusKey : rows[0]?.key ?? null

  // 패널이 닫히면 그 행으로 포커스를 돌려준다
  const lastOpen = useRef<string | null>(null)
  useEffect(() => {
    if (lastOpen.current && !openKey) rowRefs.current.get(lastOpen.current)?.focus()
    lastOpen.current = openKey
  }, [openKey])

  const focusRow = (key: string | undefined) => {
    if (!key) return
    setFocusKey(key)
    rowRefs.current.get(key)?.focus()
  }

  const onRowKey = (e: React.KeyboardEvent, i: number, key: string) => {
    if (e.target !== e.currentTarget) return // 체크박스 등 안쪽 요소는 자기 동작
    switch (e.key) {
      case 'ArrowDown': e.preventDefault(); focusRow(rows[i + 1]?.key); break
      case 'ArrowUp': e.preventDefault(); focusRow(rows[i - 1]?.key); break
      case 'Home': e.preventDefault(); focusRow(rows[0]?.key); break
      case 'End': e.preventDefault(); focusRow(rows.at(-1)?.key); break
      case 'Enter': e.preventDefault(); openPanel(key); break
      case ' ': e.preventDefault(); toggleSelected(key); break
    }
  }

  const allSelected = rows.length > 0 && rows.every((r) => selected.has(r.key))
  const someSelected = rows.some((r) => selected.has(r.key))

  return (
    <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[820px] text-sm">
        <caption className="sr-only">예외 큐. 열 제목을 누르면 정렬합니다.</caption>
        <thead className="bg-muted/60 text-left">
          <tr>
            <th scope="col" className="w-10 px-3 py-3">
              <input type="checkbox" aria-label="표시된 행 모두 선택" checked={allSelected}
                ref={(el) => { if (el) el.indeterminate = !allSelected && someSelected }}
                onChange={() => setSelected(allSelected ? [...selected].filter((k) => !rows.some((r) => r.key === k)) : [...new Set([...selected, ...rows.map((r) => r.key)])])}
                className="size-4 accent-brand" />
            </th>
            {COLUMNS.map((c) => {
              const active = c.key != null && sort.key === c.key
              return (
                <th key={c.label} scope="col" className={cn('px-3 py-3 font-semibold', c.className)}
                  aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}>
                  {c.key ? (
                    <button type="button" onClick={() => toggleSort(c.key!)}
                      className="inline-flex items-center gap-1 rounded-sm hover:text-brand focus-visible:outline-2 focus-visible:outline-ring">
                      {c.label}
                      {active ? (sort.dir === 'asc' ? <ArrowUp className="size-3.5" aria-hidden /> : <ArrowDown className="size-3.5" aria-hidden />)
                        : <ArrowUpDown className="size-3.5 text-muted-foreground" aria-hidden />}
                    </button>
                  ) : c.label}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((e, i) => {
            const review = reviews[e.key]
            const isOpen = openKey === e.key
            const isSelected = selected.has(e.key)
            return (
              <tr
                key={e.key}
                ref={(el) => { if (el) rowRefs.current.set(e.key, el); else rowRefs.current.delete(e.key) }}
                tabIndex={e.key === activeKey ? 0 : -1}
                aria-selected={isSelected}
                aria-current={isOpen ? 'true' : undefined}
                onFocus={() => setFocusKey(e.key)}
                onKeyDown={(ev) => onRowKey(ev, i, e.key)}
                onClick={() => { setFocusKey(e.key); openPanel(e.key) }}
                className={cn(
                  'cursor-pointer border-t outline-none hover:bg-accent/60 focus-visible:bg-accent focus-visible:shadow-[inset_3px_0_0_var(--color-brand-bright)]',
                  isOpen && 'bg-accent shadow-[inset_3px_0_0_var(--color-brand-bright)]',
                  isSelected && !isOpen && 'bg-accent/40',
                )}
              >
                <td className="px-3 py-2.5" onClick={(ev) => ev.stopPropagation()}>
                  <input type="checkbox" tabIndex={-1} checked={isSelected} onChange={() => toggleSelected(e.key)}
                    aria-label={`${e.name ?? e.key} 선택`} className="size-4 accent-brand" />
                </td>
                <td className="px-3 py-2.5">
                  <span className="font-medium">{e.name ?? '(이름 없음)'}</span>{' '}
                  <span className="text-muted-foreground num">{splitKey(e.key).id}</span>
                  {splitKey(e.key).row && (
                    <span className="ml-1.5 rounded-sm bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">중복 · {splitKey(e.key).row}</span>
                  )}
                </td>
                <td className="px-3 py-2.5">{e.dept ?? '—'}</td>
                <td className="px-3 py-2.5"><SeverityBadge severity={e.severity} /></td>
                <td className="max-w-[360px] px-3 py-2.5">
                  <span className="flex items-center gap-2">
                    <span className="flex shrink-0 gap-1">{ruleIdsOf(e).map((r) => <RuleBadge key={r} ruleId={r} />)}</span>
                    <span className="truncate text-muted-foreground" title={primaryReason(e).text}>{primaryReason(e).text}</span>
                    {primaryReason(e).more > 0 && <span className="shrink-0 text-xs text-muted-foreground">외 {primaryReason(e).more}건</span>}
                  </span>
                </td>
                <td className="px-3 py-2.5"><StatusBadge status={statusOf(reviews, e.key)} /></td>
                <td className="px-3 py-2.5 text-center">
                  {review?.memo
                    ? <StickyNote className="mx-auto size-4 text-brand" aria-label="메모 있음" role="img" />
                    : <span className="text-muted-foreground" aria-label="메모 없음">—</span>}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
