// 요율·기준값 최근 변동 이슈 (순수 데이터 + 비교·반영 함수)
// 앱은 외부로 요청을 보내지 않으므로(원칙: 외부 요청 0건) 뉴스를 실시간으로 불러오지 않는다.
// 대신 확인한 변동 내역을 출처와 함께 여기에 적어 두고, 새 발표가 나오면 이 파일에 항목을 추가한다.
import { addYear } from './edit'
import type { AppSettings, YearConfig } from './types'

/** 이 목록을 마지막으로 확인한 날 */
export const UPDATES_CHECKED_AT = '2026-12-07'

export type UpdateCategory = 'minWage' | 'pension' | 'health' | 'employment' | 'pensionBase'

export const UPDATE_CATEGORY_LABEL: Record<UpdateCategory, string> = {
  minWage: '최저임금',
  pension: '국민연금',
  health: '건강·장기요양',
  employment: '고용보험',
  pensionBase: '기준소득월액',
}

/** 설정 화면의 한 칸. 값은 설정에 저장되는 단위(요율은 소수, 금액은 원) */
export type UpdateField =
  | 'minHourlyWage' | 'defaultMonthlyHours'
  | 'pensionTotal' | 'pensionEmployee' | 'healthTotal' | 'healthEmployee' | 'longTermCareOfHealth' | 'employmentEmployee'
  | 'pensionBaseMin' | 'pensionBaseMax'

export const UPDATE_FIELD_LABEL: Record<UpdateField, string> = {
  minHourlyWage: '최저시급',
  defaultMonthlyHours: '월소정근로시간',
  pensionTotal: '국민연금 전체 요율',
  pensionEmployee: '국민연금 근로자 요율',
  healthTotal: '건강보험 전체 요율',
  healthEmployee: '건강보험 근로자 요율',
  longTermCareOfHealth: '장기요양 비율(건강보험료 대비)',
  employmentEmployee: '고용보험 근로자 요율',
  pensionBaseMin: '기준소득월액 하한',
  pensionBaseMax: '기준소득월액 상한',
}

export type FieldKind = 'won' | 'hours' | 'rate'
export const FIELD_KIND: Record<UpdateField, FieldKind> = {
  minHourlyWage: 'won', defaultMonthlyHours: 'hours',
  pensionTotal: 'rate', pensionEmployee: 'rate', healthTotal: 'rate', healthEmployee: 'rate',
  longTermCareOfHealth: 'rate', employmentEmployee: 'rate',
  pensionBaseMin: 'won', pensionBaseMax: 'won',
}

export interface RateChange { field: UpdateField; before: number | null; after: number }

export interface RateUpdate {
  id: string
  category: UpdateCategory
  /** 반영할 연도 설정 */
  year: number
  title: string
  /** confirmed: 고시·의결로 확정 / planned: 정부안 등 확정 전 */
  status: 'confirmed' | 'planned'
  /** 발표(의결·고시·법 통과)일 YYYY-MM-DD. 확인하지 못했으면 비움 */
  announcedOn?: string
  /** 시행일 YYYY-MM-DD */
  effectiveFrom: string
  summary: string
  changes: RateChange[]
  sources: { title: string; url: string }[]
}

export const RATE_UPDATES: RateUpdate[] = [
  {
    id: '2027-min-wage',
    category: 'minWage',
    year: 2027,
    title: '2027년 최저임금 시급 10,700원 고시',
    status: 'confirmed',
    announcedOn: '2026-08-05',
    effectiveFrom: '2027-01-01',
    summary: '최저임금위원회 의결(7.14) 후 고용노동부 고시. 2026년 10,320원보다 380원(3.7%) 인상, 월 209시간 기준 2,236,300원. 업종 구분 없이 동일 적용.',
    changes: [{ field: 'minHourlyWage', before: 10_320, after: 10_700 }],
    sources: [
      { title: '고용노동부 — 2027년 적용 최저임금안 고시', url: 'https://www.moel.go.kr/info/lawinfo/instruction/view.do?bbs_seq=20260700602' },
      { title: '최저임금위원회', url: 'https://www.minimumwage.go.kr/' },
    ],
  },
  {
    id: '2027-pension-rate',
    category: 'pension',
    year: 2027,
    title: '2027년 국민연금 보험료율 10% (매년 0.5%p 인상)',
    status: 'confirmed',
    announcedOn: '2025-03-20',
    effectiveFrom: '2027-01-01',
    summary: '2025년 3월 국회를 통과한 연금개혁에 따라 2026년 9.5%에서 매년 0.5%p씩 올라 2033년 13%에 이른다. 2027년은 10%, 근로자·사용자 각 5%.',
    changes: [
      { field: 'pensionTotal', before: 0.095, after: 0.1 },
      { field: 'pensionEmployee', before: 0.0475, after: 0.05 },
    ],
    sources: [
      { title: '국민연금공단', url: 'https://www.nps.or.kr/' },
      { title: '보건복지부 보도자료', url: 'https://www.mohw.go.kr/board.es?mid=a10503010100&bid=0027' },
    ],
  },
  {
    id: '2027-health-rate',
    category: 'health',
    year: 2027,
    title: '2027년 건강보험료율 7.19% 동결',
    status: 'confirmed',
    announcedOn: '2026-09-08',
    effectiveFrom: '2027-01-01',
    summary: '제15차 건강보험정책심의위원회 의결. 2026년과 같은 7.19%(근로자 3.595%)로 3년 만의 동결.',
    changes: [
      { field: 'healthTotal', before: 0.0719, after: 0.0719 },
      { field: 'healthEmployee', before: 0.03595, after: 0.03595 },
    ],
    sources: [
      { title: '보건복지부 보도자료', url: 'https://www.mohw.go.kr/board.es?mid=a10503010100&bid=0027' },
      { title: '국민건강보험공단', url: 'https://www.nhis.or.kr/' },
    ],
  },
  {
    id: '2027-ltc-rate',
    category: 'health',
    year: 2027,
    title: '2027년 장기요양보험료율 0.9994% (건강보험료의 13.90%)',
    status: 'confirmed',
    announcedOn: '2026-10-30',
    effectiveFrom: '2027-01-01',
    summary: '장기요양위원회 의결. 소득 대비 0.9448% → 0.9994%(+0.0546%p). 건강보험료 대비 비율은 13.14% → 13.90%.',
    changes: [{ field: 'longTermCareOfHealth', before: 0.1314, after: 0.139 }],
    sources: [
      { title: '보건복지부 보도자료', url: 'https://www.mohw.go.kr/board.es?mid=a10503010100&bid=0027' },
      { title: '노인장기요양보험', url: 'https://www.longtermcare.or.kr/' },
    ],
  },
  {
    id: '2027-employment-rate',
    category: 'employment',
    year: 2027,
    title: '2027년 고용보험(실업급여) 요율 1.8% → 2.0% 인상 추진',
    status: 'planned',
    announcedOn: '2026-09-01',
    effectiveFrom: '2027-01-01',
    summary: '고용보험위원회가 제도개편 방안을 심의. 근로자·사용자 각 0.9% → 1.0%. 시행령 개정·국무회의 등 절차가 남아 있어 확정 고시를 확인한 뒤 반영하세요.',
    changes: [{ field: 'employmentEmployee', before: 0.009, after: 0.01 }],
    sources: [
      { title: '고용노동부 보도자료', url: 'https://www.moel.go.kr/news/enews/report/enewsList.do' },
      { title: '정책브리핑 — 고용보험 건전화 방안', url: 'https://www.korea.kr/briefing/policyBriefingView.do?newsId=156468975' },
    ],
  },
  {
    id: '2026-07-pension-base',
    category: 'pensionBase',
    year: 2026,
    title: '국민연금 기준소득월액 상·하한 조정 (2026.7~2027.6)',
    status: 'confirmed',
    effectiveFrom: '2026-07-01',
    summary: '최근 3년 평균소득 변동률을 반영해 매년 7월 조정. 하한 40만 → 41만 원, 상한 637만 → 659만 원. 2027년 6월까지 적용. 연도 설정은 한 쌍만 담으므로 2026년 1~6월분 대장을 점검할 때는 40만·637만 원으로 바꿔서 점검하세요.',
    changes: [
      { field: 'pensionBaseMin', before: 400_000, after: 410_000 },
      { field: 'pensionBaseMax', before: 6_370_000, after: 6_590_000 },
    ],
    sources: [{ title: '국민연금공단', url: 'https://www.nps.or.kr/' }],
  },
  {
    id: '2027-pension-base',
    category: 'pensionBase',
    year: 2027,
    title: '2027년 1~6월 기준소득월액 상·하한 (41만 / 659만 원)',
    status: 'confirmed',
    effectiveFrom: '2027-01-01',
    summary: '2026년 7월 조정값이 2027년 6월까지 이어진다. 2027년 7월 조정값은 발표되면 이 목록에 추가하세요.',
    changes: [
      { field: 'pensionBaseMin', before: 410_000, after: 410_000 },
      { field: 'pensionBaseMax', before: 6_590_000, after: 6_590_000 },
    ],
    sources: [{ title: '국민연금공단', url: 'https://www.nps.or.kr/' }],
  },
]

/** 새 소식을 직접 확인할 공식 창구 */
export const OFFICIAL_SOURCES: { name: string; topic: string; url: string }[] = [
  { name: '최저임금위원회', topic: '최저임금 심의·결정', url: 'https://www.minimumwage.go.kr/' },
  { name: '고용노동부 보도자료', topic: '최저임금 고시, 고용보험', url: 'https://www.moel.go.kr/news/enews/report/enewsList.do' },
  { name: '보건복지부 보도자료', topic: '국민연금·건강보험·장기요양', url: 'https://www.mohw.go.kr/board.es?mid=a10503010100&bid=0027' },
  { name: '국민연금공단', topic: '보험료율, 기준소득월액', url: 'https://www.nps.or.kr/' },
  { name: '국민건강보험공단', topic: '건강·장기요양 보험료', url: 'https://www.nhis.or.kr/' },
  { name: '근로복지공단', topic: '고용·산재보험료', url: 'https://www.comwel.or.kr/' },
  { name: '국가법령정보센터', topic: '법령·시행령 개정 원문', url: 'https://www.law.go.kr/' },
]

// ---------- 설정과 비교·반영 ----------

export function readField(y: YearConfig, f: UpdateField): number | null {
  switch (f) {
    case 'minHourlyWage': return y.minHourlyWage
    case 'defaultMonthlyHours': return y.defaultMonthlyHours
    case 'pensionBaseMin': return y.pensionBase.min
    case 'pensionBaseMax': return y.pensionBase.max
    default: return y.rates[f]
  }
}

function writeField(y: YearConfig, f: UpdateField, v: number): YearConfig {
  switch (f) {
    case 'minHourlyWage': return { ...y, minHourlyWage: v }
    case 'defaultMonthlyHours': return { ...y, defaultMonthlyHours: v }
    case 'pensionBaseMin': return { ...y, pensionBase: { ...y.pensionBase, min: v } }
    case 'pensionBaseMax': return { ...y, pensionBase: { ...y.pensionBase, max: v } }
    default: return { ...y, rates: { ...y.rates, [f]: v } }
  }
}

const same = (a: number | null, b: number) => a != null && Math.abs(a - b) < 1e-9

/** applied: 설정에 이미 반영됨 / differs: 연도 설정은 있으나 값이 다름 / noYear: 그 연도 설정이 없음 */
export type UpdateState = 'applied' | 'differs' | 'noYear'

export function updateState(s: AppSettings, u: RateUpdate): UpdateState {
  const y = s.years[u.year]
  if (!y) return 'noYear'
  return u.changes.every((c) => same(readField(y, c.field), c.after)) ? 'applied' : 'differs'
}

/** 변동을 설정에 반영한다. 연도 설정이 없으면 가까운 연도를 복사해 만든 뒤 반영 */
export function applyUpdate(s: AppSettings, u: RateUpdate): AppSettings {
  let next = s
  if (!next.years[u.year]) {
    const r = addYear(next, u.year)
    if (!r.ok) return s
    next = r.settings
  }
  let y = next.years[u.year]!
  for (const c of u.changes) y = writeField(y, c.field, c.after)
  return { ...next, years: { ...next.years, [u.year]: y } }
}

/** 확정됐지만 설정에 아직 반영하지 않은 변동 */
export const pendingConfirmed = (s: AppSettings, list: RateUpdate[] = RATE_UPDATES) =>
  list.filter((u) => u.status === 'confirmed' && updateState(s, u) !== 'applied')
