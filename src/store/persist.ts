import type { RuleSettings, YearConfig } from '@/domain/config/types'
import type { RunResult } from '@/domain/rules/engine'
import type { PayrollSheet } from '@/domain/types'
import { idbClear, idbGet, idbPut } from '@/lib/db'

/** IndexedDB `session` 저장소의 'current' 값 — 점검 1회분 (원본 파일은 저장하지 않음) */
export interface SavedSession extends RunResult {
  prev: PayrollSheet
  curr: PayrollSheet
  year: number
  ranAt: string
  /** 이 점검에 쓴 설정 (설정을 나중에 바꿔도 결과 해석이 흔들리지 않도록) */
  settingsUsed?: { rules: RuleSettings; year: YearConfig }
}

export const loadSession = () => idbGet<SavedSession>('session', 'current')

/** 새 점검 결과 저장. 이전 처리 상태(reviews)는 비운다 */
export async function saveNewSession(s: SavedSession): Promise<void> {
  await idbClear('reviews')
  await idbPut('session', 'current', s)
}
