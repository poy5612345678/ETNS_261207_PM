import type { ColumnMapping, FieldKey, NumericField, PayrollRow, PayrollSheet, Period } from '../types'

const TEXT_FIELDS = ['empNo', 'name', 'dept', 'grade'] as const
type TextField = (typeof TEXT_FIELDS)[number]

export type CellValue = string | number | boolean | Date | null | undefined

/** 금액·시간 셀 → 숫자. 쉼표, 공백, "원", "시간" 허용. 빈칸·해석 불가 → null */
export function toNumber(value: CellValue): number | null {
  if (value == null) return null
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'boolean' || value instanceof Date) return null
  const cleaned = value.replace(/[\s,]/g, '').replace(/(원|시간|h)$/i, '')
  if (cleaned === '' || cleaned === '-') return null
  if (!/^[+-]?\d+(\.\d+)?$/.test(cleaned)) return null
  return Number(cleaned)
}

/** 텍스트 셀 → 공백 제거 문자열. 빈칸 → null */
export function toText(value: CellValue): string | null {
  if (value == null) return null
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  const s = String(value).trim()
  return s === '' ? null : s
}

export interface RawSheet {
  fileName: string
  headers: string[]
  /** 헤더 이름 → 셀 값 */
  records: Record<string, CellValue>[]
  /** records[0]의 엑셀 행 번호 (기본 2: 헤더가 1행) */
  firstDataRow?: number
}

/** 열 매핑을 적용해 표준 행으로 변환한다. 모든 칸이 빈 행은 건너뛴다. */
export function normalizeSheet(raw: RawSheet, period: Period, mapping: ColumnMapping): PayrollSheet {
  const rows: PayrollRow[] = []
  raw.records.forEach((rec, i) => {
    if (Object.values(rec).every((v) => toText(v as CellValue) == null)) return
    const get = (f: FieldKey) => {
      const header = mapping[f]
      return header == null ? undefined : rec[header]
    }
    const text = (f: TextField) => toText(get(f))
    const values: PayrollRow['values'] = {}
    for (const [field, header] of Object.entries(mapping) as [FieldKey, string | undefined][]) {
      if (header == null || (TEXT_FIELDS as readonly string[]).includes(field)) continue
      values[field as NumericField] = toNumber(rec[header])
    }
    rows.push({
      rowIndex: (raw.firstDataRow ?? 2) + i,
      empNo: text('empNo'),
      name: text('name'),
      dept: text('dept'),
      grade: text('grade'),
      values,
    })
  })
  return { fileName: raw.fileName, period, headers: raw.headers, mapping, rows }
}
