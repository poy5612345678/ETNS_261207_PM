// 공식 RSS 소식 분류 (순수 함수). 제목·요약에 키워드가 있으면 해당 분야로 본다.
import type { UpdateCategory } from './config/updates'

export interface NewsItem {
  source: string
  title: string
  link: string
  /** ISO 8601 (한국 시간) */
  date: string | null
  summary: string
}

export interface NewsSource { id: string; name: string; ok: boolean; error?: string }

export interface NewsFeed { fetchedAt: string; sources: NewsSource[]; items: NewsItem[] }

/** 분야별 키워드. 하나라도 들어 있으면 그 분야 소식 */
export const NEWS_KEYWORDS: Record<UpdateCategory, string[]> = {
  minWage: ['최저임금', '최저시급'],
  pension: ['국민연금', '연금보험료', '연금개혁'],
  health: ['건강보험료', '건강보험료율', '보험료율', '장기요양보험료', '장기요양 보험료', '건강보험정책심의위원회', '건정심'],
  employment: ['고용보험', '실업급여', '구직급여'],
  pensionBase: ['기준소득월액'],
}

/** 분야와 무관하지만 급여 계산에 영향을 줄 수 있는 말 */
export const GENERAL_KEYWORDS = ['소정근로시간', '통상임금', '근로기준법', '소득세', '간이세액', '4대보험', '사회보험료']

export interface ClassifiedNews extends NewsItem { categories: UpdateCategory[]; general: boolean }

export function classifyNews(item: NewsItem): ClassifiedNews {
  const text = `${item.title} ${item.summary}`.replace(/\s+/g, ' ')
  const squashed = text.replace(/\s/g, '')
  const has = (k: string) => text.includes(k) || squashed.includes(k.replace(/\s/g, ''))
  const categories = (Object.keys(NEWS_KEYWORDS) as UpdateCategory[]).filter((c) => NEWS_KEYWORDS[c].some(has))
  return { ...item, categories, general: categories.length === 0 && GENERAL_KEYWORDS.some(has) }
}

export const isRelated = (n: ClassifiedNews) => n.categories.length > 0 || n.general

/** 마지막으로 확인한 뒤 새로 올라온 관련 소식 수 */
export function countNewSince(items: ClassifiedNews[], lastSeen: string | null): number {
  if (!lastSeen) return items.filter(isRelated).length
  const t = Date.parse(lastSeen)
  return items.filter((n) => isRelated(n) && n.date != null && Date.parse(n.date) > t).length
}

/** 서버 응답 검사: 모양이 맞지 않는 항목과 http(s)가 아닌 링크는 버린다 */
export function parseNewsFeed(raw: unknown): NewsFeed | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (typeof r.fetchedAt !== 'string' || !Array.isArray(r.items) || !Array.isArray(r.sources)) return null
  const items = r.items.filter((i): i is NewsItem => {
    const x = i as Record<string, unknown>
    return !!x && typeof x.title === 'string' && typeof x.link === 'string' && /^https:\/\//.test(x.link)
      && typeof x.source === 'string' && (x.date === null || typeof x.date === 'string')
  }).map((i) => ({ ...i, summary: typeof i.summary === 'string' ? i.summary : '' }))
  const sources = r.sources.filter((s): s is NewsSource => !!s && typeof (s as NewsSource).id === 'string' && typeof (s as NewsSource).name === 'string')
  return { fetchedAt: r.fetchedAt, items, sources }
}
