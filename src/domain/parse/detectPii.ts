import type { CellValue, RawSheet } from './normalize'

/**
 * 식별번호(주민등록번호 등) 열 감지 — 감지되면 업로드를 막는다.
 * - 열 이름에 "주민", "resident", "RRN"(대소문자 무시)이 들어 있거나
 * - 값이 6자리-7자리 숫자 패턴인 셀이 있는 열
 *
 * 예외: "주민세"는 지방소득세의 옛 이름(급여 대장에 흔한 열)이라 열 이름 검사에서 제외한다.
 *       단, 그 열의 값 패턴 검사는 그대로 한다.
 */
const NAME_PATTERN = /주민|resident|rrn/i
const NAME_ALLOWED = /^\s*(지방소득세\s*[(（]?\s*)?주민세\s*[)）]?\s*$/
const VALUE_PATTERN = /^\s*\d{6}\s*-?\s*\d{7}\s*$/

export interface PiiFinding {
  header: string
  reason: 'name' | 'value'
  /** 값 패턴으로 감지된 첫 엑셀 행 번호 (값 자체는 기록하지 않음) */
  rowIndex?: number
}

export function isPiiHeader(header: string): boolean {
  return NAME_PATTERN.test(header) && !NAME_ALLOWED.test(header)
}

export function isPiiValue(value: CellValue): boolean {
  if (value == null || typeof value === 'boolean' || value instanceof Date) return false
  const s = typeof value === 'number' ? (Number.isInteger(value) ? String(value) : '') : value
  return VALUE_PATTERN.test(s)
}

/** 열 단위로 한 번씩만 보고한다 (이름 감지가 우선) */
export function detectPii(sheet: Pick<RawSheet, 'headers' | 'records' | 'firstDataRow'>): PiiFinding[] {
  const findings: PiiFinding[] = []
  for (const header of sheet.headers) {
    if (isPiiHeader(header)) {
      findings.push({ header, reason: 'name' })
      continue
    }
    const i = sheet.records.findIndex((r) => isPiiValue(r[header]))
    if (i >= 0) findings.push({ header, reason: 'value', rowIndex: (sheet.firstDataRow ?? 2) + i })
  }
  return findings
}

export function piiMessage(f: PiiFinding): string {
  return f.reason === 'name'
    ? `"${f.header}" 열은 이름상 식별번호(주민등록번호 등) 열로 보입니다.`
    : `"${f.header}" 열 ${f.rowIndex}행에 주민등록번호 형식(6자리-7자리)의 값이 있습니다.`
}
