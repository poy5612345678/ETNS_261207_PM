/**
 * 샘플 데이터 무결성 테스트 (Step 1)
 * 생성된 엑셀을 다시 읽어, 심은 오류가 의도한 값으로 들어갔는지와
 * 정상 직원이 어떤 조건에도 걸리지 않는지를 규칙 엔진과 독립된 계산으로 확인한다.
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'

XLSX.set_fs(fs)
const DIR = path.resolve(__dirname, '../sample')

type Rec = Record<string, string | number | null>
const read = (f: string): Rec[] =>
  XLSX.utils.sheet_to_json<Rec>(XLSX.readFile(path.join(DIR, f)).Sheets['급여대장']!, { defval: null })

interface Expected {
  planted: { empNo: string; ruleId: string; subId?: string }[]
  normalEmpNos: string[]
}

let prev: Rec[], curr: Rec[], alt: Rec[], expected: Expected
const floor10 = (n: number) => Math.floor(n / 10) * 10

beforeAll(() => {
  if (!fs.existsSync(path.join(DIR, 'expected.json'))) {
    throw new Error('샘플이 없습니다. 먼저 npm run gen:sample 을 실행하세요.')
  }
  prev = read('전월_급여대장.xlsx')
  curr = read('당월_급여대장.xlsx')
  alt = read('당월_급여대장_다른열이름.xlsx')
  expected = JSON.parse(fs.readFileSync(path.join(DIR, 'expected.json'), 'utf8'))
})

const byNo = (rows: Rec[], no: string) => rows.filter((r) => r['사번'] === no)
const plantedOf = (ruleId: string) => expected.planted.filter((p) => p.ruleId === ruleId)

function rate(no: string) {
  const p = byNo(prev, no)[0]!['총지급액'] as number
  const c = byNo(curr, no)[0]!['총지급액'] as number
  return (c - p) / p
}

function deductionDiffs(r: Rec) {
  const taxable = (r['총지급액'] as number) - ((r['비과세'] as number) ?? 0)
  const health = floor10(taxable * 0.03595)
  return {
    pension: (r['국민연금'] as number) - floor10(taxable * 0.0475),
    health: (r['건강보험'] as number) - health,
    ltc: (r['장기요양'] as number) - floor10(health * 0.1314),
    employment: (r['고용보험'] as number) - floor10(taxable * 0.009),
  }
}

describe('샘플 구조', () => {
  it('전월 40명, 식별번호 열 없음', () => {
    expect(prev).toHaveLength(40)
    const headers = Object.keys(curr[0]!)
    expect(headers.some((h) => /주민|resident|rrn/i.test(h))).toBe(false)
    const allValues = [...prev, ...curr].flatMap((r) => Object.values(r)).map(String)
    expect(allValues.some((v) => /^\d{6}-?\d{7}$/.test(v))).toBe(false)
  })

  it('규칙별 심은 인원 수', () => {
    const count = (id: string) => plantedOf(id).length
    expect([count('R1'), count('R2'), count('R3'), count('R4'), count('R5'), count('R6')]).toEqual([4, 2, 2, 2, 3, 2])
    expect(expected.planted).toHaveLength(15)
  })

  it('다른 열 이름 파일은 헤더만 다르고 값은 같다', () => {
    expect(alt).toHaveLength(curr.length)
    expect(Object.keys(alt[0]!)).not.toEqual(Object.keys(curr[0]!))
    expect(alt.map((r) => Object.values(r))).toEqual(curr.map((r) => Object.values(r)))
  })
})

describe('심은 오류 값', () => {
  it('R1: +25%, +60%, −30%, −55%', () => {
    const rates = plantedOf('R1').map((p) => Math.round(rate(p.empNo) * 1000) / 1000)
    expect(rates).toEqual([0.25, 0.6, -0.3, -0.55])
  })

  it('R2: 시급 환산 9,800원, 10,100원', () => {
    const wages = plantedOf('R2').map((p) => {
      const r = byNo(curr, p.empNo)[0]!
      return (r['기본급'] as number) / (r['월소정근로시간'] as number)
    })
    expect(wages).toEqual([9_800, 10_100])
  })

  it('R3: 국민연금 +5,000 / −5,000', () => {
    expect(plantedOf('R3').map((p) => deductionDiffs(byNo(curr, p.empNo)[0]!).pension)).toEqual([5_000, -5_000])
  })

  it('R4: 건강보험 1명, 고용보험 1명 ±5,000', () => {
    const [h, e] = plantedOf('R4')
    expect(deductionDiffs(byNo(curr, h!.empNo)[0]!).health).toBe(5_000)
    expect(deductionDiffs(byNo(curr, e!.empNo)[0]!).employment).toBe(-5_000)
  })

  it('R5: 퇴사 1명, 신규 2명', () => {
    const prevNos = new Set(prev.map((r) => r['사번']))
    const currNos = new Set(curr.map((r) => r['사번']))
    expect([...prevNos].filter((n) => !currNos.has(n))).toEqual(plantedOf('R5').filter((p) => p.subId === 'left').map((p) => p.empNo))
    expect([...currNos].filter((n) => !prevNos.has(n))).toEqual(plantedOf('R5').filter((p) => p.subId === 'joined').map((p) => p.empNo))
  })

  it('R6: 사번 중복 1건, 총지급액 빈칸 1건', () => {
    const dup = plantedOf('R6').find((p) => p.subId === 'dupEmpNo')!
    const blank = plantedOf('R6').find((p) => p.subId === 'blank')!
    expect(byNo(curr, dup.empNo)).toHaveLength(2)
    expect(byNo(curr, blank.empNo)[0]!['총지급액']).toBeNull()
  })
})

describe('정상 직원', () => {
  it('정상 직원 27명은 어떤 점검 조건에도 걸리지 않는다', () => {
    expect(expected.normalEmpNos).toHaveLength(27)
    for (const no of expected.normalEmpNos) {
      const rows = byNo(curr, no)
      expect(rows, no).toHaveLength(1)
      const r = rows[0]!
      expect(Math.abs(rate(no)), `${no} 변동률`).toBeLessThanOrEqual(0.2)
      expect((r['기본급'] as number) / (r['월소정근로시간'] as number), `${no} 시급`).toBeGreaterThanOrEqual(10_320)
      for (const [k, v] of Object.entries(deductionDiffs(r))) expect(Math.abs(v), `${no} ${k}`).toBeLessThanOrEqual(1_000)
      for (const v of Object.values(r)) if (typeof v === 'number') expect(v, no).toBeGreaterThanOrEqual(0)
    }
  })
})

describe('심은 오류 간 간섭 없음', () => {
  it('R1~R4 대상 직원은 자기 규칙 외 다른 조건에 걸리지 않는다', () => {
    for (const p of expected.planted.filter((x) => ['R1', 'R2', 'R3', 'R4'].includes(x.ruleId))) {
      const r = byNo(curr, p.empNo)[0]!
      const d = deductionDiffs(r)
      if (p.ruleId !== 'R1') expect(Math.abs(rate(p.empNo)), `${p.empNo} 변동률`).toBeLessThanOrEqual(0.2)
      if (p.ruleId !== 'R2') expect((r['기본급'] as number) / (r['월소정근로시간'] as number), `${p.empNo} 시급`).toBeGreaterThanOrEqual(10_320)
      if (p.ruleId !== 'R3') expect(Math.abs(d.pension), `${p.empNo} 국민연금`).toBeLessThanOrEqual(1_000)
      if (p.ruleId !== 'R4') for (const k of ['health', 'ltc', 'employment'] as const) expect(Math.abs(d[k]), `${p.empNo} ${k}`).toBeLessThanOrEqual(1_000)
    }
  })
})
