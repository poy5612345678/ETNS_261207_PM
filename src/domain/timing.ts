/**
 * 처리 시간 측정 (순수 함수). 탭이 비활성(hidden)인 시간은 빼고 누적한다.
 * 화면은 visibilitychange 이벤트 때 pause/resume을, 승인·보류·패널 닫기 때 flush를 부른다.
 */
export interface TimerState {
  /** 이번 측정에서 이미 누적된 활성 시간(ms) */
  accumulated: number
  /** 현재 활성 구간 시작 시각. null이면 일시정지(탭 비활성) */
  segmentStart: number | null
}

export const startTimer = (now: number, visible: boolean): TimerState => ({
  accumulated: 0,
  segmentStart: visible ? now : null,
})

export function pauseTimer(s: TimerState, now: number): TimerState {
  if (s.segmentStart == null) return s
  return { accumulated: s.accumulated + Math.max(0, now - s.segmentStart), segmentStart: null }
}

export function resumeTimer(s: TimerState, now: number): TimerState {
  return s.segmentStart == null ? { ...s, segmentStart: now } : s
}

export function elapsed(s: TimerState, now: number): number {
  return s.accumulated + (s.segmentStart == null ? 0 : Math.max(0, now - s.segmentStart))
}

/** 지금까지의 시간을 꺼내고(기록용) 측정을 새로 시작한다 */
export function flushTimer(s: TimerState, now: number, visible: boolean): { ms: number; next: TimerState } {
  return { ms: elapsed(s, now), next: startTimer(now, visible) }
}
