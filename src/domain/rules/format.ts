// 설명 문구용 숫자 포맷 (순수 함수)

export function won(n: number): string {
  return `${Math.round(n).toLocaleString('ko-KR')}원`
}

/** 0.25 → "+25.0%", -0.3 → "-30.0%" */
export function signedPct(rate: number, digits = 1): string {
  const v = (rate * 100).toFixed(digits)
  return rate > 0 ? `+${v}%` : `${v}%`
}

/** 0.0475 → "4.75%" (불필요한 0 제거) */
export function ratePct(rate: number): string {
  return `${Number((rate * 100).toFixed(4))}%`
}

export function signedWon(n: number): string {
  return n > 0 ? `+${won(n)}` : won(n)
}

/** 밀리초 → "2분 05초" / "45초" */
export function duration(ms: number): string {
  const total = Math.round(ms / 1000)
  const m = Math.floor(total / 60)
  const s = total % 60
  return m > 0 ? `${m}분 ${String(s).padStart(2, '0')}초` : `${s}초`
}

export function hours(n: number): string {
  return `${Number(n.toFixed(2))}시간`
}
