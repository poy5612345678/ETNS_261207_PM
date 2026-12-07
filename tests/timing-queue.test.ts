import { describe, expect, it } from 'vitest'
import { DEFAULT_QUERY, filterAndSort, ruleIdsOf } from '../src/domain/queueFilter'
import { elapsed, flushTimer, pauseTimer, resumeTimer, startTimer } from '../src/domain/timing'
import type { ReviewState } from '../src/domain/types'
import { NORMAL, run, sheet } from './helpers'

describe('처리 시간 타이머', () => {
  it('탭이 비활성인 시간은 빼고 누적', () => {
    let s = startTimer(0, true) // 0초에 패널 열림
    s = pauseTimer(s, 10_000) // 10초 후 탭 숨김
    s = resumeTimer(s, 70_000) // 60초 뒤 복귀
    expect(elapsed(s, 75_000)).toBe(15_000)
  })

  it('숨긴 상태에서 열리면 복귀할 때부터 측정', () => {
    let s = startTimer(0, false)
    expect(elapsed(s, 5_000)).toBe(0)
    s = resumeTimer(s, 5_000)
    expect(elapsed(s, 8_000)).toBe(3_000)
  })

  it('pause·resume을 두 번 불러도 안전', () => {
    let s = startTimer(0, true)
    s = pauseTimer(pauseTimer(s, 1_000), 2_000)
    s = resumeTimer(resumeTimer(s, 3_000), 4_000)
    expect(elapsed(s, 5_000)).toBe(3_000)
  })

  it('flush는 지금까지 시간을 돌려주고 새로 시작', () => {
    const { ms, next } = flushTimer(startTimer(0, true), 4_000, true)
    expect(ms).toBe(4_000)
    expect(elapsed(next, 6_000)).toBe(2_000)
  })
})

describe('예외 큐 필터·정렬', () => {
  const r = run(
    sheet('prev', [{ empNo: 'A', grossPay: 2_000_000 }, { empNo: 'B' }, { empNo: 'C', name: '가나다', dept: '영업팀' }]),
    sheet('curr', [
      { empNo: 'A', name: '홍길동', dept: '인사팀' }, // R1 높음
      { empNo: 'B', name: '김철수', dept: '개발팀', pension: NORMAL.pension + 5_000 }, // R3 확인
      { empNo: 'D', name: '이영희', dept: '개발팀' }, // R5 참고 (신규)
    ]),
  )
  const items = r.exceptions // A, B, D, C(퇴사)
  const reviews: Record<string, ReviewState> = { B: { key: 'B', status: 'approved', memo: '', activeMs: 0, history: [] } }

  it('기본: 심각도 높은 순', () => {
    expect(filterAndSort(items, reviews, DEFAULT_QUERY).map((e) => e.key)).toEqual(['A', 'B', 'C', 'D'])
  })
  it('검색: 이름·사번·부서', () => {
    expect(filterAndSort(items, reviews, { ...DEFAULT_QUERY, search: '개발' }).map((e) => e.key)).toEqual(['B', 'D'])
    expect(filterAndSort(items, reviews, { ...DEFAULT_QUERY, search: '홍길' }).map((e) => e.key)).toEqual(['A'])
  })
  it('규칙·심각도·상태 필터', () => {
    expect(filterAndSort(items, reviews, { ...DEFAULT_QUERY, rule: 'R5' }).map((e) => e.key)).toEqual(['C', 'D'])
    expect(filterAndSort(items, reviews, { ...DEFAULT_QUERY, severity: 'check' }).map((e) => e.key)).toEqual(['B'])
    expect(filterAndSort(items, reviews, { ...DEFAULT_QUERY, status: 'pending' }).map((e) => e.key)).toEqual(['A', 'C', 'D'])
  })
  it('정렬: 직원 이름 오름차순, 상태', () => {
    expect(filterAndSort(items, reviews, { ...DEFAULT_QUERY, sort: { key: 'employee', dir: 'asc' } }).map((e) => e.name))
      .toEqual(['가나다', '김철수', '이영희', '홍길동'])
    expect(filterAndSort(items, reviews, { ...DEFAULT_QUERY, sort: { key: 'status', dir: 'desc' } })[0]!.key).toBe('B')
  })
  it('규칙 배지는 중복 없이', () => {
    const multi = run(sheet('prev', [{ empNo: 'A' }]), sheet('curr', [{ empNo: 'A', health: 1, employment: 1 }]))
    expect(ruleIdsOf(multi.exceptions[0]!)).toEqual(['R4'])
  })
})
