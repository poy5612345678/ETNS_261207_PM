import { useMemo, useState } from 'react'
import { FileSpreadsheet, Loader2, PauseCircle, RotateCcw, Search, Upload } from 'lucide-react'
import { RULE_IDS, RULE_NAMES, SEVERITY_META, SEVERITY_ORDER } from '@/components/common/severity'
import { STATUS_LABEL } from '@/components/common/status'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DEFAULT_QUERY, filterAndSort } from '@/domain/queueFilter'
import { countStatuses, STATUS_ORDER } from '@/domain/summary'
import { cn } from '@/lib/utils'
import { useCloseStore } from '@/store/closeStore'
import { useQueueStore } from '@/store/queueStore'
import { useReviewStore } from '@/store/reviewStore'
import { useSessionStore } from '@/store/sessionStore'
import { useUiStore } from '@/store/uiStore'
import { ClosePanel } from './ClosePanel'
import { DetailPanel } from './DetailPanel'
import { QueueTable } from './QueueTable'

export function QueuePage() {
  const hydrated = useSessionStore((s) => s.hydrated)
  const saved = useSessionStore((s) => s.saved)
  const reviewsHydrated = useReviewStore((s) => s.hydrated)
  const reviews = useReviewStore((s) => s.reviews)
  const saveError = useReviewStore((s) => s.saveError)
  const bulkHold = useReviewStore((s) => s.bulkHold)
  const locked = useCloseStore((s) => s.record != null)
  const query = useQueueStore((s) => s.query)
  const setQuery = useQueueStore((s) => s.setQuery)
  const resetQuery = useQueueStore((s) => s.resetQuery)
  const selected = useQueueStore((s) => s.selected)
  const setSelected = useQueueStore((s) => s.setSelected)
  const openKey = useQueueStore((s) => s.openKey)
  const setPage = useUiStore((s) => s.setPage)
  const [announce, setAnnounce] = useState('')

  const rows = useMemo(() => (saved ? filterAndSort(saved.exceptions, reviews, query) : []), [saved, reviews, query])
  const statusCounts = useMemo(() => (saved ? countStatuses(saved.exceptions, reviews) : null), [saved, reviews])

  if (!hydrated || !reviewsHydrated) {
    return <p role="status" className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden /> 예외 큐를 불러오는 중…</p>
  }
  if (!saved) {
    return (
      <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed px-6 py-16 text-center">
        <FileSpreadsheet className="size-10 text-muted-foreground" aria-hidden />
        <div>
          <h2 className="text-lg font-semibold text-navy">아직 점검 결과가 없습니다</h2>
          <p className="mt-1 text-sm text-muted-foreground">급여 대장을 올리고 점검을 실행하면 확인할 직원이 여기에 나옵니다.</p>
        </div>
        <Button onClick={() => setPage('upload')}><Upload aria-hidden /> 급여 대장 올리기</Button>
      </div>
    )
  }

  const filtered = JSON.stringify({ ...query, sort: null }) !== JSON.stringify({ ...DEFAULT_QUERY, sort: null })
  const selectedCount = selected.size

  const onBulkHold = () => {
    const n = bulkHold([...selected])
    setSelected([])
    setAnnounce(n ? `${n}건을 보류했습니다.` : '선택한 건은 이미 모두 보류 상태입니다.')
  }

  const selectCls = 'h-9 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring'

  return (
    <div className={cn('flex flex-col gap-6', openKey && 'lg:pr-[456px]')}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-navy">예외 큐</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            확인할 직원 {saved.exceptions.length}명 · 행을 누르면 상세가 열립니다
            <kbd className="ml-2 hidden rounded border bg-muted px-1 text-xs sm:inline" title="↑↓ 행 이동 · Enter 열기 · Space 선택 · Esc 닫기">키보드 ↑↓ Enter Space</kbd>
          </p>
        </div>
      </div>

      {saveError && <Alert variant="destructive"><AlertDescription>{saveError}</AlertDescription></Alert>}

      <ClosePanel exceptions={saved.exceptions} />

      <div role="group" aria-label="상태별 보기" className="-mb-2 flex flex-wrap gap-1 border-b">
        {(['all', ...STATUS_ORDER] as const).map((st) => {
          const active = query.status === st
          const n = st === 'all' ? saved.exceptions.length : statusCounts![st]
          return (
            <button key={st} type="button" aria-pressed={active} onClick={() => setQuery({ status: st })}
              className={cn('relative -mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                active ? 'border-brand-bright text-brand' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {st === 'all' ? '전체' : STATUS_LABEL[st]}
              <span className={cn('rounded-full px-1.5 text-xs num', active ? 'bg-accent text-brand' : 'bg-muted text-muted-foreground')}>{n}</span>
            </button>
          )
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3" role="search" aria-label="예외 검색과 필터">
        <div className="flex flex-col gap-1">
          <label htmlFor="q-search" className="text-xs font-medium text-muted-foreground">검색</label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" aria-hidden />
            <input id="q-search" type="search" value={query.search} onChange={(e) => setQuery({ search: e.target.value })}
              placeholder="이름, 사번, 부서" className={cn(selectCls, 'w-56 pl-8')} />
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="q-rule" className="text-xs font-medium text-muted-foreground">규칙</label>
          <select id="q-rule" value={query.rule} onChange={(e) => setQuery({ rule: e.target.value as typeof query.rule })} className={selectCls}>
            <option value="all">전체 규칙</option>
            {RULE_IDS.map((r) => <option key={r} value={r}>{r} {RULE_NAMES[r]}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor="q-sev" className="text-xs font-medium text-muted-foreground">심각도</label>
          <select id="q-sev" value={query.severity} onChange={(e) => setQuery({ severity: e.target.value as typeof query.severity })} className={selectCls}>
            <option value="all">전체 심각도</option>
            {SEVERITY_ORDER.map((s) => <option key={s} value={s}>{SEVERITY_META[s].label}</option>)}
          </select>
        </div>
        {filtered && (
          <Button variant="ghost" onClick={resetQuery}><RotateCcw aria-hidden /> 조건 초기화</Button>
        )}
        <div className="ml-auto flex items-center gap-3">
          <span className="text-sm text-muted-foreground" aria-live="polite">{rows.length}건 표시{selectedCount ? ` · ${selectedCount}건 선택` : ''}</span>
          <Button variant="outline" disabled={!selectedCount || locked} title={locked ? '마감된 달은 처리 상태를 바꿀 수 없습니다' : undefined} onClick={onBulkHold}>
            <PauseCircle aria-hidden /> {selectedCount ? `선택 ${selectedCount}건 보류` : '선택한 건 보류'}
          </Button>
        </div>
      </div>
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
      {announce && <p className="-mt-3 text-sm text-brand" aria-hidden>{announce}</p>}

      {rows.length ? (
        <QueueTable rows={rows} />
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-lg border border-dashed px-6 py-12 text-center">
          <p className="font-medium">조건에 맞는 예외가 없습니다.</p>
          <Button variant="outline" onClick={resetQuery}><RotateCcw aria-hidden /> 조건 초기화</Button>
        </div>
      )}

      {openKey && <DetailPanel key={openKey} itemKey={openKey} />}
    </div>
  )
}
