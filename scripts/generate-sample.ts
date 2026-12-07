/**
 * 샘플 급여 대장 생성기 (PRD 8장)
 *
 * 실행: npm run gen:sample
 * 결과: sample/전월_급여대장.xlsx, sample/당월_급여대장.xlsx,
 *       sample/당월_급여대장_다른열이름.xlsx (열 매핑 확인용, 내용은 당월과 동일),
 *       sample/expected.json (심은 오류 정답지)
 *
 * - 가상 직원 40명(전월 기준), 이름은 가상, 식별번호 열 없음
 * - 시드 고정: 매번 같은 결과
 */
import * as fs from 'node:fs'
import * as path from 'node:path'
import { fileURLToPath } from 'node:url'
import * as XLSX from 'xlsx'
import { expectedDeductions, applyRounding } from '../src/domain/calc.ts'
import { DEFAULT_RULE_SETTINGS, DEFAULT_YEAR_2026 } from '../src/domain/config/defaults.ts'
import type { RuleId } from '../src/domain/types.ts'

XLSX.set_fs(fs)

const YEAR = DEFAULT_YEAR_2026
const ROUNDING = DEFAULT_RULE_SETTINGS.rounding
const HOURS = YEAR.defaultMonthlyHours
const OUT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../sample')

// ---------- 시드 고정 난수 ----------
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(20261207)
const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)]!
const randInt = (min: number, max: number) => min + Math.floor(rand() * (max - min + 1))
const round10k = (n: number) => Math.round(n / 10_000) * 10_000

// ---------- 가상 이름 ----------
const SURNAMES = ['김', '이', '박', '최', '정', '강', '조', '윤', '장', '임', '한', '오', '서', '신', '권', '황', '안', '송', '류', '홍']
const GIVEN_A = ['가', '나', '다', '라', '마', '바', '사', '아', '자', '하', '서', '도', '로', '소', '유', '은', '재', '태']
const GIVEN_B = ['온', '빈', '결', '솔', '율', '린', '담', '별', '슬', '찬', '휘', '겸', '란', '늘', '봄', '진']
const usedNames = new Set<string>()
function fakeName(): string {
  for (;;) {
    const n = pick(SURNAMES) + pick(GIVEN_A) + pick(GIVEN_B)
    if (!usedNames.has(n)) { usedNames.add(n); return n }
  }
}

const DEPTS = ['인사팀', '재무팀', '영업1팀', '영업2팀', '개발팀', '물류팀', '고객지원팀']
const GRADES: { grade: string; base: [number, number] }[] = [
  { grade: '사원', base: [2_400_000, 3_000_000] },
  { grade: '주임', base: [2_900_000, 3_400_000] },
  { grade: '대리', base: [3_300_000, 3_900_000] },
  { grade: '과장', base: [3_900_000, 4_600_000] },
  { grade: '차장', base: [4_500_000, 5_200_000] },
  { grade: '부장', base: [5_100_000, 5_800_000] },
]
const NON_TAXABLE = 200_000 // 식대

// ---------- 직원 행 ----------
interface Emp {
  empNo: string
  name: string
  dept: string
  grade: string
  basePay: number
  overtimePay: number
  otherAllowance: number
  nonTaxable: number
  monthlyHours: number
}

interface Row extends Emp {
  grossPay: number | null
  pension: number
  health: number
  longTermCare: number
  employment: number
  incomeTax: number
  localIncomeTax: number
  netPay: number
}

/** 정확한 공제를 계산해 행을 만든다. grossPay = 기본급 + 수당 + 비과세 */
function toRow(e: Emp): Row {
  const grossPay = e.basePay + e.overtimePay + e.otherAllowance + e.nonTaxable
  const d = expectedDeductions(grossPay, e.nonTaxable, YEAR, ROUNDING)
  const taxable = grossPay - e.nonTaxable
  // 소득세는 점검 대상이 아니므로 단순 근사치(가상 값)
  const incomeTax = applyRounding(taxable * 0.03, 'floor10')
  const localIncomeTax = applyRounding(incomeTax * 0.1, 'floor10')
  const row: Row = {
    ...e, grossPay,
    pension: d.pension, health: d.health, longTermCare: d.longTermCare, employment: d.employment,
    incomeTax, localIncomeTax, netPay: 0,
  }
  return recalcNet(row)
}

function recalcNet(r: Row): Row {
  const deductions = r.pension + r.health + r.longTermCare + r.employment + r.incomeTax + r.localIncomeTax
  return { ...r, netPay: (r.grossPay ?? 0) - deductions }
}

function newEmp(seq: number): Emp {
  const g = pick(GRADES)
  return {
    empNo: `A${1000 + seq}`,
    name: fakeName(),
    dept: pick(DEPTS),
    grade: g.grade,
    basePay: round10k(randInt(g.base[0], g.base[1])),
    overtimePay: round10k(randInt(0, 400_000)),
    otherAllowance: round10k(randInt(0, 200_000)),
    nonTaxable: NON_TAXABLE,
    monthlyHours: HOURS,
  }
}

/** 정상 직원의 당월: 연장수당만 소폭 변동, 총지급액 변동 ±5% 이내 보장 */
function normalNextMonth(e: Emp, prevGross: number): Emp {
  for (;;) {
    const overtimePay = round10k(Math.max(0, e.overtimePay + randInt(-100_000, 100_000)))
    const next = { ...e, overtimePay }
    const gross = next.basePay + next.overtimePay + next.otherAllowance + next.nonTaxable
    if (Math.abs(gross - prevGross) / prevGross <= 0.05) return next
  }
}

/** 총지급액을 정확히 (1+rate)배로 만든다. 감소 시 기본급·시간을 같은 비율로 줄여 시급 유지(일할 계산 가정) */
function scaleGross(e: Emp, prevGross: number, rate: number): Emp {
  const target = Math.round(prevGross * (1 + rate))
  if (rate > 0) {
    return { ...e, otherAllowance: e.otherAllowance + (target - prevGross) }
  }
  const k = (target - e.nonTaxable) / (prevGross - e.nonTaxable)
  const basePay = Math.floor(e.basePay * k)
  const overtimePay = Math.floor(e.overtimePay * k)
  return {
    ...e,
    basePay,
    overtimePay,
    otherAllowance: target - e.nonTaxable - basePay - overtimePay,
    monthlyHours: Math.round(HOURS * k * 10) / 10,
  }
}

// ---------- 생성 ----------
interface Planted { empNo: string; name: string; ruleId: RuleId; subId?: string; note: string }
const planted: Planted[] = []

const prevEmps: Emp[] = Array.from({ length: 40 }, (_, i) => newEmp(i + 1))
const prevRows = prevEmps.map(toRow)
const currRows: Row[] = []

// 오류를 심을 직원 인덱스 (모두 서로 다른 직원)
const R1_RATES: [number, number][] = [[0, 0.25], [1, 0.6], [2, -0.3], [3, -0.55]]
const R2_WAGES: [number, number][] = [[4, 9_800], [5, 10_100]]
const R3_DIFFS: [number, number][] = [[6, 5_000], [7, -5_000]]
const R4_CASES: [number, 'health' | 'employment', number][] = [[8, 'health', 5_000], [9, 'employment', -5_000]]
const R5_LEFT = 10
const R6_DUP = 11
const R6_BLANK = 12

prevEmps.forEach((e, i) => {
  const prev = prevRows[i]!
  const prevGross = prev.grossPay!

  const r1 = R1_RATES.find(([idx]) => idx === i)
  if (r1) {
    const row = toRow(scaleGross(e, prevGross, r1[1]))
    currRows.push(row)
    const sign = r1[1] > 0 ? '+' : '−'
    planted.push({ empNo: e.empNo, name: e.name, ruleId: 'R1', note: `총지급액 ${sign}${Math.round(Math.abs(r1[1]) * 100)}% (${prevGross} → ${row.grossPay})` })
    return
  }

  const r2 = R2_WAGES.find(([idx]) => idx === i)
  if (r2) {
    // 최저임금 미달은 전월·당월 동일하게 두어 R1이 함께 걸리지 않도록 한다
    const low: Emp = { ...e, basePay: r2[1] * HOURS }
    prevRows[i] = toRow(low)
    currRows.push(toRow(normalNextMonth(low, prevRows[i]!.grossPay!)))
    planted.push({ empNo: e.empNo, name: e.name, ruleId: 'R2', note: `시급 환산 ${r2[1]}원 (기본급 ${low.basePay} ÷ ${HOURS}h)` })
    return
  }

  const next = toRow(normalNextMonth(e, prevGross))

  const r3 = R3_DIFFS.find(([idx]) => idx === i)
  if (r3) {
    const expected = next.pension
    currRows.push(recalcNet({ ...next, pension: expected + r3[1] }))
    planted.push({ empNo: e.empNo, name: e.name, ruleId: 'R3', note: `국민연금 실제 ${expected + r3[1]} vs 계산 ${expected} (${r3[1] > 0 ? '+' : ''}${r3[1]})` })
    return
  }

  const r4 = R4_CASES.find(([idx]) => idx === i)
  if (r4) {
    const [, field, diff] = r4
    const expected = next[field]
    currRows.push(recalcNet({ ...next, [field]: expected + diff }))
    planted.push({ empNo: e.empNo, name: e.name, ruleId: 'R4', subId: field, note: `${field === 'health' ? '건강보험' : '고용보험'} 실제 ${expected + diff} vs 계산 ${expected} (${diff > 0 ? '+' : ''}${diff})` })
    return
  }

  if (i === R5_LEFT) {
    planted.push({ empNo: e.empNo, name: e.name, ruleId: 'R5', subId: 'left', note: '전월에만 있음 (퇴사)' })
    return // 당월에서 사라짐
  }

  if (i === R6_DUP) {
    // 같은 직원 행이 두 번 입력됨 → 사번 중복
    currRows.push(next, { ...next })
    planted.push({ empNo: e.empNo, name: e.name, ruleId: 'R6', subId: 'dupEmpNo', note: '당월 같은 사번 2행' })
    return
  }

  if (i === R6_BLANK) {
    currRows.push({ ...next, grossPay: null })
    planted.push({ empNo: e.empNo, name: e.name, ruleId: 'R6', subId: 'blank', note: '당월 총지급액 빈칸' })
    return
  }

  currRows.push(next)
})

// 신규 입사 2명 (당월에만 있음)
for (const seq of [41, 42]) {
  const e = newEmp(seq)
  currRows.push(toRow(e))
  planted.push({ empNo: e.empNo, name: e.name, ruleId: 'R5', subId: 'joined', note: '당월에만 있음 (신규 입사)' })
}

// ---------- 엑셀 쓰기 ----------
const COLUMNS: [keyof Row, string, string][] = [
  // [필드, 표준 헤더, 다른 회사 헤더(열 매핑 확인용)]
  ['empNo', '사번', '사원번호'],
  ['name', '이름', '성명'],
  ['dept', '부서', '소속'],
  ['grade', '직급', '직위'],
  ['basePay', '기본급', '기본 급여'],
  ['overtimePay', '연장·야간·휴일수당', '시간외수당'],
  ['otherAllowance', '기타수당', '제수당'],
  ['nonTaxable', '비과세', '비과세액'],
  ['grossPay', '총지급액', '지급총액'],
  ['pension', '국민연금', '국민연금(근로자)'],
  ['health', '건강보험', '건강보험료'],
  ['longTermCare', '장기요양', '장기요양보험료'],
  ['employment', '고용보험', '고용보험료'],
  ['incomeTax', '소득세', '갑근세'],
  ['localIncomeTax', '지방소득세', '주민세'],
  ['netPay', '실수령액', '차인지급액'],
  ['monthlyHours', '월소정근로시간', '소정근로시간'],
]

function writeSheet(rows: Row[], fileName: string, headerIdx: 1 | 2) {
  const aoa: (string | number | null)[][] = [COLUMNS.map((c) => c[headerIdx])]
  for (const r of rows) aoa.push(COLUMNS.map(([k]) => r[k] ?? null))
  const ws = XLSX.utils.aoa_to_sheet(aoa)
  ws['!cols'] = COLUMNS.map(([, h]) => ({ wch: Math.max(10, h.length * 2 + 2) }))
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, '급여대장')
  XLSX.writeFile(wb, path.join(OUT_DIR, fileName))
}

fs.mkdirSync(OUT_DIR, { recursive: true })
writeSheet(prevRows, '전월_급여대장.xlsx', 1)
writeSheet(currRows, '당월_급여대장.xlsx', 1)
writeSheet(currRows, '당월_급여대장_다른열이름.xlsx', 2)

// 식별번호 차단 확인용 (Step 3). 값은 실제 번호가 아닌 가상 패턴
function writePiiSample(fileName: string, headers: string[], rows: (string | number)[][]) {
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([headers, ...rows]), '급여대장')
  XLSX.writeFile(wb, path.join(OUT_DIR, fileName))
}
writePiiSample('차단확인_열이름_주민등록번호.xlsx', ['사번', '이름', '주민등록번호', '기본급', '총지급액'], [['T001', '가상인', '(비어 있음)', 3_000_000, 3_200_000]])
writePiiSample('차단확인_값패턴_비고열.xlsx', ['사번', '이름', '기본급', '총지급액', '비고'], [['T001', '가상인', 3_000_000, 3_200_000, ''], ['T002', '가상인2', 3_000_000, 3_200_000, '000000-0000000']])

const plantedEmpNos = new Set(planted.map((p) => p.empNo))
const allEmpNos = new Set([...prevRows, ...currRows].map((r) => r.empNo))
const expected = {
  generatedFor: { year: YEAR.year, prevMonth: '2026-11', currMonth: '2026-12' },
  description: '샘플에 심은 오류 정답지. 규칙 엔진 테스트(tests/engine.sample.test.ts)가 이 파일과 결과를 대조한다.',
  counts: {
    prevEmployees: prevRows.length,
    currRows: currRows.length,
    plantedEmployees: plantedEmpNos.size,
    normalEmployees: allEmpNos.size - plantedEmpNos.size,
  },
  planted,
  normalEmpNos: [...allEmpNos].filter((n) => !plantedEmpNos.has(n)).sort(),
}
fs.writeFileSync(path.join(OUT_DIR, 'expected.json'), JSON.stringify(expected, null, 2) + '\n', 'utf8')

console.log(`샘플 생성 완료 → ${OUT_DIR}`)
console.log(`  전월 ${prevRows.length}명, 당월 ${currRows.length}행`)
console.log(`  심은 오류 ${planted.length}건 (직원 ${plantedEmpNos.size}명), 정상 직원 ${expected.counts.normalEmployees}명`)
for (const p of planted) console.log(`  [${p.ruleId}${p.subId ? `/${p.subId}` : ''}] ${p.empNo} ${p.name} — ${p.note}`)
