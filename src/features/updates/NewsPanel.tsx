import { useEffect, useMemo, useRef, useState } from 'react'
import { ExternalLink, Loader2, Radio, RefreshCw, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { UPDATE_CATEGORY_LABEL, type UpdateCategory } from '@/domain/config/updates'
import { isRelated } from '@/domain/news'
import { cn } from '@/lib/utils'
import { NEWS_POLL_MS, useNewsStore } from '@/store/newsStore'

const PAGE = 8

const timeText = (iso: string) => new Date(iso).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })
const dateText = (iso: string | null) => {
  if (!iso) return '날짜 없음'
  const d = new Date(iso)
  return `${d.getMonth() + 1}. ${d.getDate()}. ${d.toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false })}`
}

/** 공식 RSS 실시간 소식. 분야 탭(cat)을 고르면 그 분야 소식만 */
export function NewsPanel({ cat }: { cat: UpdateCategory | 'all' }) {
  const { items, sources, fetchedAt, loading, error, seenLoaded, seenBaseline, fetchNews, markSeen, openSeen } = useNewsStore()
  const [onlyRelated, setOnlyRelated] = useState(true)
  const [shown, setShown] = useState(PAGE)
  // 이 화면을 연 시점의 '마지막 확인'을 기준으로 NEW를 표시하고, 저장값은 지금으로 바꾼다
  const opened = useRef(false)
  useEffect(() => {
    if (!seenLoaded || opened.current) return
    opened.current = true
    openSeen()
  }, [seenLoaded, openSeen])
  // 화면에 머무는 동안 새로 받아 온 소식도 본 것으로 처리
  useEffect(() => { if (opened.current && fetchedAt) markSeen() }, [fetchedAt, markSeen])

  const list = useMemo(() => items.filter((n) => {
    if (cat !== 'all') return n.categories.includes(cat)
    return onlyRelated ? isRelated(n) : true
  }), [items, cat, onlyRelated])

  const isNew = (d: string | null) => !!d && seenBaseline != null && Date.parse(d) > Date.parse(seenBaseline)
  const failed = sources.filter((s) => !s.ok)

  return (
    <section aria-labelledby="news-title" className="flex flex-col gap-3 rounded-lg border bg-card p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 id="news-title" className="flex items-center gap-2 text-lg font-semibold text-navy">
          <Radio className={cn('size-5', error ? 'text-muted-foreground' : 'text-sev-high')} aria-hidden />
          실시간 공식 소식
        </h3>
        <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
          <span aria-live="polite">
            {loading ? '확인 중…' : fetchedAt ? `${timeText(fetchedAt)} 확인 · ${NEWS_POLL_MS / 60000}분마다 자동 확인` : ''}
          </span>
          {cat === 'all' && (
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input type="checkbox" checked={onlyRelated} onChange={(e) => { setOnlyRelated(e.target.checked); setShown(PAGE) }} className="size-4 accent-brand" />
              요율·급여 관련만
            </label>
          )}
          <Button size="sm" variant="outline" disabled={loading || error === 'off'} onClick={() => void fetchNews(true)}>
            {loading ? <Loader2 className="animate-spin" aria-hidden /> : <RefreshCw aria-hidden />} 지금 확인
          </Button>
        </div>
      </div>

      <p className="text-xs text-muted-foreground">
        고용노동부(알려드립니다·정책자료·입법·행정예고)와 보건복지부 보도자료 RSS를 이 앱의 서버(app.py 또는 웹사이트의 /api/news)가 대신 읽어 옵니다.
        제목에 최저임금·국민연금·건강보험·장기요양·고용보험·기준소득월액 등이 들어간 소식을 분야별로 묶습니다.
        요율은 자동으로 바뀌지 않으니, 확정 발표를 확인한 뒤 아래 목록이나 설정에서 반영하세요.
      </p>

      {error === 'off' ? (
        <p className="flex items-start gap-2 rounded-md bg-muted px-3 py-2.5 text-sm">
          <WifiOff className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          실시간 소식을 쓸 수 없습니다. <code className="rounded bg-background px-1">python app.py</code>나 배포된 웹사이트에서만 동작합니다
          (개발 서버나 <code className="rounded bg-background px-1">--no-news</code>로 실행하면 꺼짐).
        </p>
      ) : error === 'network' ? (
        <p className="flex items-center gap-2 rounded-md bg-muted px-3 py-2.5 text-sm">
          <WifiOff className="size-4 text-muted-foreground" aria-hidden /> 소식을 불러오지 못했습니다. 잠시 뒤 '지금 확인'을 눌러 주세요.
        </p>
      ) : (
        <>
          {failed.length > 0 && (
            <p className="text-xs text-sev-check">일부 출처에 연결하지 못했습니다: {failed.map((s) => s.name).join(', ')}</p>
          )}
          {list.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">
              {loading && !fetchedAt ? '소식을 불러오는 중…' : cat === 'all' ? '최근 올라온 관련 소식이 없습니다.' : `최근 올라온 ${UPDATE_CATEGORY_LABEL[cat]} 소식이 없습니다.`}
            </p>
          ) : (
            <ul className="flex flex-col divide-y" aria-label="공식 소식 목록">
              {list.slice(0, shown).map((n) => (
                <li key={n.link + n.title}>
                  <a href={n.link} target="_blank" rel="noopener noreferrer"
                    className="group flex flex-col gap-1 py-2.5 focus-visible:outline-2 focus-visible:outline-ring sm:flex-row sm:items-baseline sm:gap-3">
                    <span className="w-28 shrink-0 text-xs text-muted-foreground num">{dateText(n.date)}</span>
                    <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-1.5">
                      {isNew(n.date) && <span className="rounded-sm bg-sev-high px-1 text-[11px] font-bold text-white">NEW</span>}
                      {n.categories.map((c) => (
                        <span key={c} className="rounded-sm bg-accent px-1.5 text-xs font-semibold text-brand">{UPDATE_CATEGORY_LABEL[c]}</span>
                      ))}
                      <span className="font-medium group-hover:text-brand group-hover:underline">{n.title}</span>
                      <ExternalLink className="size-3.5 shrink-0 self-center text-muted-foreground" aria-hidden />
                      <span className="sr-only">(새 탭)</span>
                    </span>
                    <span className="shrink-0 text-xs text-muted-foreground">{sources.find((s) => s.id === n.source)?.name ?? n.source}</span>
                  </a>
                </li>
              ))}
            </ul>
          )}
          {list.length > shown && (
            <Button variant="ghost" size="sm" className="self-center" onClick={() => setShown((v) => v + PAGE)}>
              더 보기 ({list.length - shown}건)
            </Button>
          )}
        </>
      )}
    </section>
  )
}
