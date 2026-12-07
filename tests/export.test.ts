import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { buildExportBook, buildExceptionRows, EXCEPTION_HEADER, exportFileName, localDateTime, type ExportSource } from '../src/domain/export'
import type { ReviewState } from '../src/domain/types'
import { buildWorkbook } from '../src/lib/xlsx'
import { run, sheet } from './helpers'

const r = run(
  sheet('prev', [{ empNo: 'A', name: '가', grossPay: 1_000_000 }, { empNo: 'B', name: '나' }, { empNo: 'C', name: '다' }]),
  sheet('curr', [
    { empNo: 'A', name: '가', grossPay: 1_250_000 }, // R1 확인 + 공제 불일치
    { empNo: 'B', name: '나', basePay: 1_000_000 }, // R2 높음
    { empNo: 'C', name: '다' }, // 정상
  ]),
)
const src: ExportSource = { exceptions: r.exceptions, ruleRuns: r.ruleRuns, year: 2026, ranAt: '2026-12-07T02:00:00.000Z', currFileName: '당월.xlsx', prevFileName: '전월.xlsx' }
const col = (name: (typeof EXCEPTION_HEADER)[number]) => EXCEPTION_HEADER.indexOf(name)

const reviews: Record<string, ReviewState> = {
  A: { key: 'A', status: 'approved', cause: 'allowanceChange', memo: '=1+1 수당 인상', activeMs: 125_400, decidedAt: '2026-12-07T03:04:00.000Z', decidedVia: 'panel', history: [] },
  B: { key: 'B', status: 'onHold', memo: '', activeMs: 0, decidedAt: '2026-12-07T03:05:00.000Z', decidedVia: 'bulk', history: [] },
}

describe('buildExceptionRows', () => {
  it('예외 큐 한 행 = 엑셀 한 행, 심각도 높은 순, 정상 직원 없음', () => {
    const rows = buildExceptionRows(r.exceptions, reviews)
    expect(rows.map((x) => x[col('사번')])).toEqual(['B', 'A'])
  })

  it('원인·메모·처리 시간·처리 방식이 들어간다', () => {
    const a = buildExceptionRows(r.exceptions, reviews).find((x) => x[col('사번')] === 'A')!
    expect(a[col('상태')]).toBe('승인')
    expect(a[col('원인')]).toBe('수당 변경')
    expect(a[col('메모')]).toBe('=1+1 수당 인상')
    expect(a[col('처리 시간(초)')]).toBe(125)
    expect(a[col('처리 시간')]).toBe('2분 05초')
    expect(a[col('처리 방식')]).toBe('개별 처리')
    expect(a[col('처리 일시')]).toBe(localDateTime('2026-12-07T03:04:00.000Z'))
    expect(String(a[col('걸린 규칙')])).toMatch(/^R1/)
    expect(String(a[col('걸린 이유와 계산식')])).toMatch(/\[R1 전월 대비 변동\][\s\S]*계산: /)
  })

  it('일괄 보류는 처리 시간을 비우고, 처리 전 건은 상태 대기', () => {
    const b = buildExceptionRows(r.exceptions, reviews).find((x) => x[col('사번')] === 'B')!
    expect(b[col('처리 방식')]).toBe('일괄 보류')
    expect(b[col('처리 시간(초)')]).toBeNull()
    const none = buildExceptionRows(r.exceptions, {}).find((x) => x[col('사번')] === 'B')!
    expect(none[col('상태')]).toBe('대기')
    expect(none[col('처리 일시')]).toBe('')
  })

  it('검토 중(미결정)에 잰 시간은 "측정 중"으로 표시', () => {
    const rows = buildExceptionRows(r.exceptions, { A: { key: 'A', status: 'reviewing', memo: '', activeMs: 30_000, history: [] } })
    const a = rows.find((x) => x[col('사번')] === 'A')!
    expect(a[col('처리 시간')]).toBe('30초 (측정 중)')
    expect(a[col('처리 방식')]).toBe('')
  })
})

describe('엑셀 파일', () => {
  const now = new Date('2026-12-07T05:00:00.000Z')
  const wb = XLSX.read(XLSX.write(buildWorkbook(buildExportBook(src, reviews, now)), { type: 'buffer', bookType: 'xlsx' }), { type: 'buffer' })

  it('시트 3개: 예외 목록 / 요약 / 규칙별 결과', () => {
    expect(wb.SheetNames).toEqual(['예외 목록', '요약', '규칙별 결과', '감사 기록'])
  })

  it('예외 목록 머리글에 원인·메모·처리 시간이 있고, 행 수가 예외 수와 같다', () => {
    const aoa = XLSX.utils.sheet_to_json<string[]>(wb.Sheets['예외 목록']!, { header: 1 })
    expect(aoa[0]).toEqual(expect.arrayContaining(['원인', '메모', '처리 시간(초)', '처리 시간']))
    expect(aoa).toHaveLength(1 + r.exceptions.length)
  })

  it('"="로 시작하는 메모도 수식이 아닌 글자 셀', () => {
    const ws = wb.Sheets['예외 목록']!
    const rowA = XLSX.utils.sheet_to_json<string[]>(ws, { header: 1 }).findIndex((x) => x[0] === 'A')
    const cell = ws[XLSX.utils.encode_cell({ r: rowA, c: col('메모') })]!
    expect(cell.t).toBe('s')
    expect(cell.f).toBeUndefined()
  })

  it('요약·규칙별 결과', () => {
    const summary = Object.fromEntries(XLSX.utils.sheet_to_json<[string, unknown]>(wb.Sheets['요약']!, { header: 1 }).slice(1))
    expect(summary['확인할 직원']).toBe(2)
    expect(summary['처리 상태: 승인']).toBe(1)
    expect(summary['적용 연도']).toBe('2026년')
    const rules = XLSX.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['규칙별 결과']!)
    expect(rules.map((x) => x['규칙'])).toEqual(['R1', 'R2', 'R3', 'R4', 'R5', 'R6', 'R7', 'R8'])
    expect(rules.find((x) => x['규칙'] === 'R2')!['걸린 직원']).toBe(1)
  })
})

it('파일 이름에 날짜', () => {
  expect(exportFileName(new Date(2026, 11, 7, 9))).toBe('급여대장_예외목록_2026-12-07.xlsx')
})
