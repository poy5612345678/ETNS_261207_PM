// Vercel 서버리스 함수: /api/news
// app.py의 /api/news와 같은 일을 한다. 정부 공식 RSS(고정 주소)를 읽어 JSON으로 돌려준다.
// 급여·사용자 정보는 받지도 보내지도 않는다. 결과는 Vercel CDN에 10분 캐시된다.

const FEEDS = [
  { id: 'moel-notice', name: '고용노동부 알려드립니다', url: 'https://www.moel.go.kr/rss/notice.do' },
  { id: 'moel-policy', name: '고용노동부 정책자료', url: 'https://www.moel.go.kr/rss/policy.do' },
  { id: 'moel-law', name: '고용노동부 입법·행정예고', url: 'https://www.moel.go.kr/rss/lawinfo.do' },
  { id: 'mohw-press', name: '보건복지부 보도자료', url: 'https://www.mohw.go.kr/rss/board.es?mid=a10503010100&bid=0027' },
]
const ALLOWED_LINK = /^https:\/\/www\.(moel|mohw)\.go\.kr\//
const MAX_BYTES = 2_000_000

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', hellip: '…' }
function unescape(s) {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
    if (e[0] === '#') {
      const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ''
    }
    return ENTITIES[e.toLowerCase()] ?? m
  })
}
function text(raw) {
  if (!raw) return ''
  let v = raw.replace(/^<!\[CDATA\[([\s\S]*)\]\]>$/, '$1')
  v = unescape(unescape(v).replace(/<[^>]+>/g, ' '))
  return v.replace(/\s+/g, ' ').trim()
}
function tag(item, name) {
  const m = item.match(new RegExp(String.raw`<${name}(?:\s[^>]*)?>([\s\S]*?)</${name}>`))
  return m ? m[1].trim() : ''
}
function toIso(raw) {
  if (!raw) return null
  const kst = raw.match(/^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/) // 고용노동부: 한국 시간
  const d = kst ? new Date(`${kst[1]}-${kst[2]}-${kst[3]}T${kst[4]}:${kst[5]}:${kst[6]}+09:00`) : new Date(raw)
  if (Number.isNaN(d.getTime())) return null
  // 한국 시간 ISO 문자열 (app.py와 같은 모양)
  const k = new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 19)
  return `${k}+09:00`
}

async function fetchFeed(feed) {
  try {
    const res = await fetch(feed.url, {
      headers: { 'User-Agent': 'payroll-exception-queue/1.0 (rss reader)' },
      signal: AbortSignal.timeout(8000),
    })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const buf = await res.arrayBuffer()
    if (buf.byteLength > MAX_BYTES) throw new Error('too large')
    const xml = new TextDecoder('utf-8').decode(buf)
    const items = []
    for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/g)) {
      const it = m[1]
      const title = text(tag(it, 'title'))
      const link = text(tag(it, 'link'))
      if (!title || !ALLOWED_LINK.test(link)) continue
      const summary = text(tag(it, 'description'))
      items.push({
        source: feed.id,
        title: title.slice(0, 300),
        link,
        date: toIso(text(tag(it, 'pubDate')) || text(tag(it, 'dc:date'))),
        summary: summary === title ? '' : summary.slice(0, 400),
      })
    }
    return { id: feed.id, name: feed.name, ok: true, items }
  } catch (e) {
    return { id: feed.id, name: feed.name, ok: false, error: e?.name ?? 'Error', items: [] }
  }
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    res.status(405).end()
    return
  }
  const results = await Promise.all(FEEDS.map(fetchFeed))
  const items = results.flatMap((r) => r.items).sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
  const sources = results.map(({ items: _items, ...s }) => s)
  const now = toIso(new Date().toISOString())
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  // CDN에서 10분 보관, 그 뒤 10분은 낡은 값을 주면서 뒤에서 새로 받는다 (공식 사이트 부담 줄이기)
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=600, stale-while-revalidate=600')
  res.status(200).send(JSON.stringify({ fetchedAt: now, sources, items }))
}
