import { OPTIONAL_FIELDS, REQUIRED_FIELDS, type ColumnMapping, type FieldKey } from '../types'
import { SYNONYMS } from './synonyms'

export type Confidence = 'exact' | 'partial' | 'fuzzy'

export interface FieldGuess {
  field: FieldKey
  header: string
  score: number
  confidence: Confidence
}

export interface MappingGuess {
  mapping: ColumnMapping
  guesses: Partial<Record<FieldKey, FieldGuess>>
}

/** 비교용 정규화: 소문자, 공백·기호 제거 ("국민연금(근로자)" → "국민연금근로자") */
export function normalizeHeader(h: string): string {
  return h.toLowerCase().replace(/[\s·・.,()[\]{}<>_\-/\\:;'"`~!@#$%^&*+=|?]/g, '')
}

function bigrams(s: string): string[] {
  const out: string[] = []
  for (let i = 0; i < s.length - 1; i++) out.push(s.slice(i, i + 2))
  return out
}

/** 글자 2개 단위 유사도(Dice 계수) 0~1 */
export function similarity(a: string, b: string): number {
  if (a === b) return 1
  const A = bigrams(a)
  const B = bigrams(b)
  if (!A.length || !B.length) return 0
  const rest = [...B]
  let hit = 0
  for (const g of A) {
    const i = rest.indexOf(g)
    if (i >= 0) { hit++; rest.splice(i, 1) }
  }
  return (2 * hit) / (A.length + B.length)
}

/** 한 헤더가 한 필드에 얼마나 맞는지 (0이면 후보 아님) */
export function scoreHeader(field: FieldKey, header: string): { score: number; confidence: Confidence } {
  const h = normalizeHeader(header)
  if (!h) return { score: 0, confidence: 'fuzzy' }
  let best = { score: 0, confidence: 'fuzzy' as Confidence }
  for (const syn of SYNONYMS[field]) {
    if (h === syn) return { score: 1, confidence: 'exact' }
    // 부분 일치: 짧은 영문 약어(id, ei 등)는 오탐이 많아 제외
    const shortLatin = syn.length <= 3 && /^[a-z]+$/.test(syn)
    if (!shortLatin && syn.length >= 2 && h.includes(syn)) {
      // 헤더에서 동의어가 차지하는 비율이 클수록 높은 점수
      const s = 0.7 + 0.25 * (syn.length / h.length)
      if (s > best.score) best = { score: s, confidence: 'partial' }
    } else {
      const s = similarity(h, syn)
      if (s >= 0.6 && s * 0.7 > best.score) best = { score: s * 0.7, confidence: 'fuzzy' }
    }
  }
  return best
}

/**
 * 헤더 목록 → 표준 필드 자동 추정.
 * 모든 (필드, 헤더) 쌍의 점수를 매긴 뒤 높은 점수부터 1:1로 배정한다.
 * 점수가 같으면 필수 필드를 먼저 배정한다.
 */
export function guessMapping(headers: string[]): MappingGuess {
  const fields: FieldKey[] = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS]
  const candidates: FieldGuess[] = []
  for (const field of fields) {
    for (const header of headers) {
      const { score, confidence } = scoreHeader(field, header)
      if (score > 0) candidates.push({ field, header, score, confidence })
    }
  }
  candidates.sort((a, b) => b.score - a.score || fields.indexOf(a.field) - fields.indexOf(b.field))

  const mapping: ColumnMapping = {}
  const guesses: MappingGuess['guesses'] = {}
  const usedHeaders = new Set<string>()
  for (const c of candidates) {
    if (mapping[c.field] != null || usedHeaders.has(c.header)) continue
    mapping[c.field] = c.header
    guesses[c.field] = c
    usedHeaders.add(c.header)
  }
  return { mapping, guesses }
}

export interface MappingProblem {
  kind: 'requiredMissing' | 'duplicateHeader'
  fields: FieldKey[]
  header?: string
}

/** 점검 실행 전 매핑 검증: 필수 필드 누락, 한 열을 여러 필드에 중복 지정 */
export function validateMapping(mapping: ColumnMapping): MappingProblem[] {
  const problems: MappingProblem[] = []
  const missing = REQUIRED_FIELDS.filter((f) => mapping[f] == null)
  if (missing.length) problems.push({ kind: 'requiredMissing', fields: [...missing] })
  const byHeader = new Map<string, FieldKey[]>()
  for (const [f, h] of Object.entries(mapping) as [FieldKey, string | undefined][]) {
    if (h == null) continue
    byHeader.set(h, [...(byHeader.get(h) ?? []), f])
  }
  for (const [header, fs] of byHeader) if (fs.length > 1) problems.push({ kind: 'duplicateHeader', fields: fs, header })
  return problems
}
