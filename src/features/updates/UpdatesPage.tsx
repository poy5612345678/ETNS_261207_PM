import { useMemo, useState } from 'react'
import { ArrowRight, CheckCircle2, Clock3, ExternalLink, Info, Loader2, Newspaper, Settings2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { rateToPercentText } from '@/domain/config/edit'
import {
  FIELD_KIND, OFFICIAL_SOURCES, RATE_UPDATES, UPDATES_CHECKED_AT, UPDATE_CATEGORY_LABEL, UPDATE_FIELD_LABEL,
  applyUpdate, pendingConfirmed, readField, updateState, type RateUpdate, type UpdateCategory, type UpdateField,
} from '@/domain/config/updates'
import { cn } from '@/lib/utils'
import { useSettingsStore } from '@/store/settingsStore'
import { NewsPanel } from './NewsPanel'
import { useUiStore } from '@/store/uiStore'

const CATEGORIES = Object.keys(UPDATE_CATEGORY_LABEL) as UpdateCategory[]

const fmt = (f: UpdateField, v: number | null) => {
  if (v == null) return '없음'
  switch (FIELD_KIND[f]) {
    case 'rate': return `${rateToPercentText(v)}%`
    case 'hours': return `${v.toLocaleString('ko-KR')}시간`
    default: return `${v.toLocaleString('ko-KR')}원`
  }
}
const dateText = (d: string) => d.replaceAll('-', '. ').concat('.')

/** 요율·기준값 최근 변동 이슈 — 확인한 변동 내역과 설정 반영 여부 */
export function UpdatesPage() {
  const hydrated = useSettingsStore((s) => s.hydrated)
  const settings = useSettingsStore((s) => s.settings)
  const draft = useSettingsStore((s) => s.draft)
  const editDraft = useSettingsStore((s) => s.editDraft)
  const setPage = useUiStore((s) => s.setPage)
  const [cat, setCat] = useState<UpdateCategory | 'all'>('all')
  const [announce, setAnnounce] = useState('')

  // 시행일이 늦은 것(앞으로 바뀔 것)부터
  const list = useMemo(
    () => RATE_UPDATES.filter((u) => cat === 'all' || u.category === cat).sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom)),
    [cat],
  )
  const pending = pendingConfirmed(settings)
  const pendingInDraft = pendingConfirmed(draft)

  if (!hydrated) {
    return <p role="status" className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden /> 설정을 불러오는 중…</p>
  }

  const apply = (items: RateUpdate[]) => {
    editDraft((d) => items.reduce(applyUpdate, d))
    setAnnounce(`${items.length}건을 설정 초안에 반영했습니다. 설정 화면에서 확인한 뒤 저장해야 점검에 쓰입니다.`)
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-navy">최근 변동 이슈</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            최저임금·4대보험 요율·기준소득월액 관련 공식 소식과 확인된 변동 내역입니다.
          </p>
        </div>
        <Button variant="outline" onClick={() => setPage('settings')}><Settings2 aria-hidden /> 설정 화면으로</Button>
      </div>

      {/* 반영 상태 요약 */}
      {pending.length > 0 ? (
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-brand-bright/50 bg-accent px-4 py-3">
          <Info className="size-5 shrink-0 text-brand" aria-hidden />
          <p className="flex-1 text-sm">
            확정된 변동 중 <strong className="text-brand num">{pending.length}건</strong>이 저장된 설정과 다릅니다.
            {pendingInDraft.length < pending.length && ' (일부는 초안에 반영됨 · 저장 필요)'}
          </p>
          {pendingInDraft.length > 0 && (
            <Button size="sm" onClick={() => apply(pendingInDraft)}>확정 {pendingInDraft.length}건 모두 설정에 반영</Button>
          )}
          {pendingInDraft.length < pending.length && (
            <Button size="sm" variant="outline" onClick={() => setPage('settings')}>저장하러 가기 <ArrowRight aria-hidden /></Button>
          )}
        </div>
      ) : (
        <p className="flex items-center gap-2 rounded-lg border bg-card px-4 py-3 text-sm">
          <CheckCircle2 className="size-5 text-[#15803d]" aria-hidden /> 확정된 변동이 모두 설정에 반영되어 있습니다.
        </p>
      )}
      <p className="sr-only" role="status" aria-live="polite">{announce}</p>
      {announce && (
        <p className="-mt-3 flex flex-wrap items-center gap-2 text-sm text-brand" aria-hidden>
          {announce}
          <button type="button" className="font-semibold underline" onClick={() => setPage('settings')}>설정 확인하기</button>
        </p>
      )}

      <div role="group" aria-label="분야별 보기" className="flex flex-wrap gap-1 border-b">
        {(['all', ...CATEGORIES] as const).map((c) => {
          const active = cat === c
          const n = c === 'all' ? RATE_UPDATES.length : RATE_UPDATES.filter((u) => u.category === c).length
          return (
            <button key={c} type="button" aria-pressed={active} onClick={() => setCat(c)}
              className={cn('-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                active ? 'border-brand-bright text-brand' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {c === 'all' ? '전체' : UPDATE_CATEGORY_LABEL[c]}
              <span className={cn('rounded-full px-1.5 text-xs num', active ? 'bg-accent text-brand' : 'bg-muted text-muted-foreground')}>{n}</span>
            </button>
          )
        })}
      </div>

      <NewsPanel cat={cat} />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-lg font-semibold text-navy">확인된 변동 내역</h3>
          <p className="text-xs text-muted-foreground">목록 확인일 {dateText(UPDATES_CHECKED_AT)} · 설정과 비교해 반영할 수 있습니다</p>
        </div>
        <ul className="flex flex-col gap-4" aria-label="변동 이슈 목록">
          {list.map((u) => <UpdateCard key={u.id} u={u} onApply={() => apply([u])} />)}
        </ul>
        </div>

        <aside aria-labelledby="sources-title" className="flex h-fit flex-col gap-3 rounded-lg border bg-card p-5 shadow-xs">
          <h3 id="sources-title" className="flex items-center gap-2 font-semibold text-navy"><Newspaper className="size-5 text-brand" aria-hidden /> 공식 발표 바로가기</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">
            새 소식은 아래 공식 창구에서 확인하세요. 링크는 새 탭으로 열리며, 이 앱은 외부 사이트에 데이터를 보내지 않습니다.
          </p>
          <ul className="flex flex-col divide-y">
            {OFFICIAL_SOURCES.map((s) => (
              <li key={s.url}>
                <a href={s.url} target="_blank" rel="noopener noreferrer"
                  className="group flex items-center justify-between gap-2 py-2.5 focus-visible:outline-2 focus-visible:outline-ring">
                  <span>
                    <span className="block text-sm font-semibold group-hover:text-brand">{s.name}</span>
                    <span className="block text-xs text-muted-foreground">{s.topic}</span>
                  </span>
                  <ExternalLink className="size-4 shrink-0 text-muted-foreground group-hover:text-brand" aria-hidden />
                  <span className="sr-only">(새 탭)</span>
                </a>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  )
}

function UpdateCard({ u, onApply }: { u: RateUpdate; onApply(): void }) {
  const settings = useSettingsStore((s) => s.settings)
  const draft = useSettingsStore((s) => s.draft)
  const saved = updateState(settings, u)
  const inDraft = updateState(draft, u)
  const [today] = useState(() => new Date().toISOString().slice(0, 10))
  const upcoming = u.effectiveFrom > today

  return (
    <li className={cn('flex flex-col gap-3 rounded-lg border border-l-4 bg-card p-5 shadow-xs', u.status === 'planned' ? 'border-l-sev-check' : 'border-l-brand-bright')}>
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-sm bg-muted px-2 py-0.5 font-semibold text-foreground">{UPDATE_CATEGORY_LABEL[u.category]}</span>
        {u.status === 'confirmed'
          ? <span className="rounded-sm bg-accent px-2 py-0.5 font-semibold text-brand">확정</span>
          : <span className="inline-flex items-center gap-1 rounded-sm bg-sev-check-bg px-2 py-0.5 font-semibold text-sev-check"><Clock3 className="size-3.5" aria-hidden />정부안 · 확정 전</span>}
        <span className="text-muted-foreground">
          시행 {dateText(u.effectiveFrom)}{upcoming && ' (예정)'}
          {u.announcedOn && ` · 발표 ${dateText(u.announcedOn)}`}
        </span>
      </div>

      <h3 className="text-base font-bold text-navy">{u.title}</h3>
      <p className="text-sm leading-relaxed text-muted-foreground">{u.summary}</p>

      <table className="w-full max-w-xl text-sm">
        <caption className="sr-only">{u.title} 변경 전후 값</caption>
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            <th scope="col" className="py-1.5 text-left font-medium">항목</th>
            <th scope="col" className="py-1.5 text-right font-medium">이전</th>
            <th scope="col" className="py-1.5 text-right font-medium">변경</th>
            <th scope="col" className="py-1.5 text-right font-medium">내 설정({u.year}년)</th>
          </tr>
        </thead>
        <tbody>
          {u.changes.map((c) => {
            const mine = settings.years[u.year]
            const v = mine ? readField(mine, c.field) : undefined
            const match = v != null && Math.abs(v - c.after) < 1e-9
            return (
              <tr key={c.field} className="border-b last:border-0">
                <th scope="row" className="py-1.5 text-left font-normal">{UPDATE_FIELD_LABEL[c.field]}</th>
                <td className="py-1.5 text-right text-muted-foreground num">{fmt(c.field, c.before)}</td>
                <td className="py-1.5 text-right font-semibold num">{fmt(c.field, c.after)}</td>
                <td className={cn('py-1.5 text-right num', match ? 'text-muted-foreground' : 'font-semibold text-brand')}>
                  {v === undefined ? '연도 설정 없음' : fmt(c.field, v)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="출처">
          {u.sources.map((s) => (
            <li key={s.url}>
              <a href={s.url} target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-muted-foreground underline-offset-2 hover:text-brand hover:underline focus-visible:outline-2 focus-visible:outline-ring">
                {s.title} <ExternalLink className="size-3.5" aria-hidden /><span className="sr-only">(새 탭)</span>
              </a>
            </li>
          ))}
        </ul>
        {saved === 'applied' ? (
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-[#15803d]"><CheckCircle2 className="size-4" aria-hidden /> 설정에 반영됨</span>
        ) : inDraft === 'applied' ? (
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-sev-check"><Clock3 className="size-4" aria-hidden /> 초안에 반영됨 · 저장 필요</span>
        ) : (
          <Button size="sm" variant={u.status === 'planned' ? 'outline' : 'default'} onClick={onApply}>
            {saved === 'noYear' ? `${u.year}년 설정 만들고 반영` : '설정에 반영'}
            {u.status === 'planned' && <span className="sr-only"> (정부안)</span>}
          </Button>
        )}
      </div>
    </li>
  )
}
