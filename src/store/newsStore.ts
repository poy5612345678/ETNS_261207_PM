import { create } from 'zustand'
import { classifyNews, parseNewsFeed, type ClassifiedNews, type NewsSource } from '@/domain/news'
import { idbGet, idbPut } from '@/lib/db'

// 공식 RSS 소식. app.py의 /api/news(같은 주소)에서만 가져온다. 브라우저는 외부 사이트에 직접 연결하지 않는다.
export const NEWS_POLL_MS = 10 * 60 * 1000
const SEEN_KEY = 'newsLastSeen'

interface NewsState {
  items: ClassifiedNews[]
  sources: NewsSource[]
  fetchedAt: string | null
  loading: boolean
  /** off: 서버에서 꺼져 있거나(개발 서버·--no-news) 응답이 없음 */
  error: 'off' | 'network' | null
  lastSeen: string | null
  /** 소식 화면을 열 때의 lastSeen. 이보다 새 소식에 NEW 표시 (undefined: 아직 화면을 열지 않음) */
  seenBaseline: string | null | undefined
  seenLoaded: boolean
  fetchNews(force?: boolean): Promise<void>
  loadSeen(): Promise<void>
  markSeen(): void
  /** 소식 화면을 열었을 때: 기준점을 남기고 지금까지 본 것으로 처리 */
  openSeen(): void
}

export const useNewsStore = create<NewsState>((set, get) => ({
  items: [],
  sources: [],
  fetchedAt: null,
  loading: false,
  error: null,
  lastSeen: null,
  seenBaseline: undefined,
  seenLoaded: false,
  fetchNews: async (force = false) => {
    if (get().loading) return
    set({ loading: true })
    try {
      const res = await fetch(`/api/news${force ? '?refresh=1' : ''}`, { cache: 'no-store' })
      const feed = res.ok && (res.headers.get('content-type') ?? '').includes('json') ? parseNewsFeed(await res.json()) : null
      if (!feed) { set({ loading: false, error: 'off' }); return }
      set({ items: feed.items.map(classifyNews), sources: feed.sources, fetchedAt: feed.fetchedAt, loading: false, error: null })
    } catch {
      set({ loading: false, error: 'network' })
    }
  },
  loadSeen: async () => {
    const v = await idbGet<string>('meta', SEEN_KEY).catch(() => undefined)
    set({ lastSeen: v ?? null, seenLoaded: true })
  },
  markSeen: () => {
    const now = new Date().toISOString()
    set({ lastSeen: now })
    void idbPut('meta', SEEN_KEY, now).catch(() => undefined)
  },
  openSeen: () => {
    set({ seenBaseline: get().lastSeen })
    get().markSeen()
  },
}))
