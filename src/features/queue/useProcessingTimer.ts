import { useCallback, useEffect, useRef, useState } from 'react'
import { elapsed, pauseTimer, resumeTimer, startTimer, type TimerState } from '@/domain/timing'
import { useReviewStore } from '@/store/reviewStore'

const visible = () => document.visibilityState === 'visible'

/**
 * 상세 패널이 열려 있는 동안 처리 시간을 잰다 (탭이 숨겨진 시간 제외).
 * - 승인·보류 때 take()로 이번 시간을 꺼내 기록하고 측정을 멈춘다.
 * - 결정 없이 패널을 닫거나 다른 직원으로 바꾸거나 페이지를 떠나면, 잰 만큼만 누적 저장한다.
 */
export function useProcessingTimer(key: string | null) {
  const addTime = useReviewStore((s) => s.addTime)
  const timer = useRef<TimerState | null>(null)
  const [, setTick] = useState(0)

  useEffect(() => {
    if (!key) return
    timer.current = startTimer(performance.now(), visible())

    const onVisibility = () => {
      if (!timer.current) return
      const t = performance.now()
      timer.current = visible() ? resumeTimer(timer.current, t) : pauseTimer(timer.current, t)
    }
    const save = () => {
      if (!timer.current) return
      addTime(key, elapsed(timer.current, performance.now()))
      timer.current = null
    }
    // 새로고침·창 닫기 직전에도 잰 시간을 남긴다
    const onPageHide = () => save()
    const tick = window.setInterval(() => setTick((n) => n + 1), 1000)

    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('pagehide', onPageHide)
    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('pagehide', onPageHide)
      window.clearInterval(tick)
      save()
    }
  }, [key, addTime])

  /** 이번 측정 시간을 꺼내고 측정을 멈춘다 (승인·보류용) */
  const take = useCallback((): number => {
    if (!timer.current) return 0
    const ms = elapsed(timer.current, performance.now())
    timer.current = null
    return ms
  }, [])

  const running = timer.current != null
  const current = timer.current ? elapsed(timer.current, performance.now()) : 0
  return { take, running, current }
}
