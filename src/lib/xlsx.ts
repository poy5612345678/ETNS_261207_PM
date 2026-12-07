// SheetJS 어댑터: 브라우저 안에서만 파일을 읽는다 (서버 전송 없음)
import * as XLSX from 'xlsx'
import type { ExportSheet } from '@/domain/export'
import type { CellValue, RawSheet } from '@/domain/parse/normalize'

export interface ReadResult {
  raw: RawSheet
  sheetNames: string[]
  usedSheet: string
}

export class ExcelReadError extends Error {}

const ACCEPT = /\.(xlsx|xls)$/i
export const ACCEPT_ATTR = '.xlsx,.xls'

/** 빈 헤더는 "(빈 열 N)", 같은 이름은 "이름 (2)"로 바꿔 열을 구분한다 */
export function dedupeHeaders(row: CellValue[]): string[] {
  const seen = new Map<string, number>()
  return row.map((cell, i) => {
    const base = cell == null || String(cell).trim() === '' ? `(빈 열 ${i + 1})` : String(cell).trim()
    const n = (seen.get(base) ?? 0) + 1
    seen.set(base, n)
    return n === 1 ? base : `${base} (${n})`
  })
}

export async function readExcelFile(file: File): Promise<ReadResult> {
  if (!ACCEPT.test(file.name)) throw new ExcelReadError('엑셀 파일(.xlsx, .xls)만 올릴 수 있습니다.')

  let wb: XLSX.WorkBook
  try {
    wb = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true })
  } catch {
    throw new ExcelReadError('파일을 읽을 수 없습니다. 암호가 걸려 있거나 손상된 파일인지 확인하세요.')
  }
  const usedSheet = wb.SheetNames[0]
  const ws = usedSheet ? wb.Sheets[usedSheet] : undefined
  if (!usedSheet || !ws || !ws['!ref']) throw new ExcelReadError('첫 번째 시트가 비어 있습니다.')

  const aoa = XLSX.utils.sheet_to_json<CellValue[]>(ws, { header: 1, defval: null, raw: true, blankrows: true })
  const headerRow = aoa[0] ?? []
  if (!headerRow.some((c) => c != null && String(c).trim() !== '')) {
    throw new ExcelReadError('첫 행에 열 이름(헤더)이 없습니다. 첫 행이 헤더인 파일을 올려 주세요.')
  }
  const headers = dedupeHeaders(headerRow)
  const records = aoa.slice(1).map((row) => Object.fromEntries(headers.map((h, i) => [h, row[i] ?? null])))
  if (!records.some((r) => Object.values(r).some((v) => v != null && String(v).trim() !== ''))) {
    throw new ExcelReadError('헤더 아래에 데이터 행이 없습니다.')
  }
  // 시트 범위가 1행이 아닌 곳에서 시작하면 행 번호를 맞춘다
  const firstDataRow = XLSX.utils.decode_range(ws['!ref']).s.r + 2

  return { raw: { fileName: file.name, headers, records, firstDataRow }, sheetNames: wb.SheetNames, usedSheet }
}

// ---------- 내보내기 (브라우저에서 파일을 만들어 바로 내려받음, 서버 전송 없음) ----------


/** 시트 목록 → 통합 문서. 글자는 모두 문자열 셀로 써서 "=" 로 시작하는 메모도 수식으로 실행되지 않는다 */
export function buildWorkbook(sheets: ExportSheet[]): XLSX.WorkBook {
  const wb = XLSX.utils.book_new()
  for (const s of sheets) {
    const ws = XLSX.utils.aoa_to_sheet([s.header, ...s.rows.map((r) => r.map((c) => (c == null ? '' : c)))])
    ws['!cols'] = s.widths.map((wch) => ({ wch }))
    ws['!autofilter'] = { ref: XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: s.rows.length, c: s.header.length - 1 } }) }
    XLSX.utils.book_append_sheet(wb, ws, s.name)
  }
  return wb
}

export function downloadWorkbook(sheets: ExportSheet[], fileName: string): void {
  XLSX.writeFile(buildWorkbook(sheets), fileName, { compression: true })
}
