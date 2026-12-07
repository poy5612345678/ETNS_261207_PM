// 화면 표시용 포맷 (디자인 가이드: 천 단위 쉼표 + 원, 변동률은 부호와 %)

export const won = (n: number | null | undefined) => (n == null ? '—' : `${Math.round(n).toLocaleString('ko-KR')}원`)

/** 0.25 → "+25.0%", -0.3 → "−30.0%" (U+2212 마이너스) */
export function signedPct(rate: number, digits = 1): string {
  const v = Math.abs(rate * 100).toFixed(digits)
  if (Number(v) === 0) return `${v}%`
  return rate > 0 ? `+${v}%` : `−${v}%`
}

export { duration } from '@/domain/rules/format'
