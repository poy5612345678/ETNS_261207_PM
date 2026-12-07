import { describe, expect, it } from 'vitest'
import { countStatuses, summarizeRules, todayStats } from '../src/domain/summary'
import type { ReviewState } from '../src/domain/types'
import { NORMAL, run, sheet } from './helpers'

const review = (key: string, status: ReviewState['status'], decidedAt?: string, activeMs = 0): ReviewState =>
  ({ key, status, memo: '', activeMs, history: [], ...(decidedAt ? { decidedAt } : {}) })

describe('summarizeRules', () => {
  it('규칙별 직원 수와 심각도 분포 (R4 하위 항목 여러 개도 1명)', () => {
    const r = run(
      sheet('prev', [{ empNo: 'A', grossPay: 1_000_000 }, { empNo: 'B', grossPay: 2_000_000 }, { empNo: 'C' }]),
      sheet('curr', [
        { empNo: 'A', grossPay: 1_250_000 }, // R1 확인 (+ 공제 불일치)
        { empNo: 'B' }, // 2,000,000 → 3,200,000: R1 높음
        { empNo: 'C', health: 1, employment: 1 }, // R4 두 항목
      ]),
    )
    const s = Object.fromEntries(summarizeRules(r.exceptions, r.ruleRuns).map((x) => [x.ruleId, x]))
    expect(s.R1).toMatchObject({ rows: 2, bySeverity: { high: 1, check: 1, info: 0 } })
    expect(s.R4!.rows).toBe(2) // A(공제가 옛 금액 기준) + C
    expect(s.R2).toMatchObject({ rows: 0, run: { status: 'ran' } })
  })

  it('건너뛴 규칙도 실행 정보와 함께 나온다', () => {
    const r = run(sheet('prev', [{ empNo: 'A' }]), sheet('curr', [{ empNo: 'A', pension: NORMAL.pension }]), (s) => { s.rules.enabled.R5 = false })
    expect(summarizeRules(r.exceptions, r.ruleRuns).find((x) => x.ruleId === 'R5')!.run.status).toBe('disabled')
  })
})

describe('countStatuses', () => {
  it('처리 기록이 없으면 대기', () => {
    const items = ['A', 'B', 'C'].map((key) => ({ key }) as never)
    expect(countStatuses(items, { B: review('B', 'approved'), C: review('C', 'onHold') })).toEqual({
      pending: 1, reviewing: 0, approved: 1, onHold: 1,
    })
  })
})

describe('todayStats', () => {
  const now = new Date(2026, 11, 7, 15, 0)
  it('오늘 승인·보류한 건만, 평균 처리 시간', () => {
    const reviews = {
      A: review('A', 'approved', new Date(2026, 11, 7, 9).toISOString(), 60_000),
      B: review('B', 'onHold', new Date(2026, 11, 7, 10).toISOString(), 120_000),
      C: review('C', 'approved', new Date(2026, 11, 6, 10).toISOString(), 999_000), // 어제
      D: review('D', 'reviewing', undefined, 30_000),
    }
    expect(todayStats(reviews, now)).toEqual({ count: 2, avgMs: 90_000 })
  })
  it('없으면 0건', () => {
    expect(todayStats({}, now)).toEqual({ count: 0, avgMs: null })
  })
})
