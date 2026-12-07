import { describe, expect, it } from 'vitest'
import { classifyNews, countNewSince, isRelated, parseNewsFeed, type NewsItem } from '../src/domain/news'

const n = (title: string, date: string | null = '2026-12-07T10:00:00+09:00', summary = ''): NewsItem =>
  ({ source: 'moel-notice', title, link: 'https://www.moel.go.kr/x', date, summary })

describe('공식 소식 분류', () => {
  it('키워드로 분야를 정한다 (띄어쓰기 차이 허용)', () => {
    expect(classifyNews(n('2027년 최저임금 고시')).categories).toEqual(['minWage'])
    expect(classifyNews(n('장기요양보험료율 결정', null, '건강보험료율은 동결')).categories).toEqual(['health'])
    expect(classifyNews(n('고용 보험 제도 개편')).categories).toEqual(['employment'])
    expect(classifyNews(n('국민연금 기준소득월액 조정')).categories).toEqual(['pension', 'pensionBase'])
  })

  it('일반 급여 관련어는 general, 무관한 소식은 관련 없음', () => {
    const g = classifyNews(n('통상임금 지침 개정'))
    expect(g.categories).toEqual([])
    expect(g.general).toBe(true)
    expect(isRelated(classifyNews(n('K-의료 해외 진출 지원')))).toBe(false)
  })

  it('마지막 확인 이후의 관련 소식만 센다', () => {
    const items = [n('최저임금 A', '2026-12-07T10:00:00+09:00'), n('최저임금 B', '2026-12-01T10:00:00+09:00'), n('무관', '2026-12-07T11:00:00+09:00')].map(classifyNews)
    expect(countNewSince(items, '2026-12-05T00:00:00+09:00')).toBe(1)
    expect(countNewSince(items, null)).toBe(2)
  })

  it('응답 검사: 모양이 틀리거나 https가 아닌 링크는 버린다', () => {
    expect(parseNewsFeed(null)).toBeNull()
    expect(parseNewsFeed({ items: [] })).toBeNull()
    const f = parseNewsFeed({
      fetchedAt: '2026-12-07T10:00:00+09:00',
      sources: [{ id: 'a', name: 'A', ok: true }],
      items: [n('ok'), { ...n('bad'), link: 'javascript:alert(1)' }, { title: 1 }],
    })!
    expect(f.items.map((i) => i.title)).toEqual(['ok'])
  })
})
