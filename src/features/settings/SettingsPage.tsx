import { useMemo, useState } from 'react'
import { AlertTriangle, Info, Loader2, Plus, RotateCcw, Save, Trash2, Undo2 } from 'lucide-react'
import { RULE_IDS, RULE_NAMES } from '@/components/common/severity'
import { Term } from '@/components/common/Term'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  addYear, hasErrors, removeYear, settingsEqual, validateSettings, YEAR_MAX, YEAR_MIN, type SettingsIssue,
} from '@/domain/config/edit'
import type { AppSettings, Rounding, YearConfig } from '@/domain/config/types'
import type { RuleId } from '@/domain/types'
import { cn } from '@/lib/utils'
import { useSessionStore } from '@/store/sessionStore'
import { selectDirty, useSettingsStore } from '@/store/settingsStore'
import { useUiStore } from '@/store/uiStore'
import { NumberField } from './NumberField'

const RULE_DESC: Record<RuleId, string> = {
  R1: '총지급액이 전월보다 기준 이상 늘거나 줄었는지',
  R2: '기본급 ÷ 월소정근로시간이 최저시급보다 낮은지',
  R3: '국민연금 공제액이 요율로 계산한 값과 다른지',
  R4: '건강보험·장기요양·고용보험 공제액이 계산값과 다른지',
  R5: '전월에만 있거나 당월에만 있는 직원(퇴사·입사)',
  R6: '사번 중복, 필수 값 빈칸, 음수 금액',
  R7: '지방소득세 = 소득세 × 10%, 총지급액 = 지급 항목 합계, 실수령액이 총지급액 − 공제보다 많지 않은지',
  R8: '비과세 합계가 월 한도(식대 등)를 넘는지',
}

const ROUNDING_OPTIONS: { value: Rounding; label: string }[] = [
  { value: 'floor10', label: '10원 미만 절사 (기본)' },
  { value: 'round', label: '원 단위 반올림' },
  { value: 'none', label: '반올림 없음' },
]

interface YearRow {
  key: string
  label: React.ReactNode
  plain: string
  kind: 'won' | 'number' | 'percent'
  unit: string
  nullable?: boolean
  note?: string
  get(y: YearConfig): number | null
  set(y: YearConfig, v: number | null): void
}

const YEAR_ROWS: YearRow[] = [
  { key: 'minHourlyWage', label: '최저시급', plain: '최저시급', kind: 'won', unit: '원', get: (y) => y.minHourlyWage, set: (y, v) => { y.minHourlyWage = v ?? NaN } },
  {
    key: 'defaultMonthlyHours', label: <><Term term="월소정근로시간">월소정근로시간</Term> 기본값</>, plain: '월소정근로시간 기본값',
    kind: 'number', unit: '시간', note: '대장에 이 열이 없을 때 적용', get: (y) => y.defaultMonthlyHours, set: (y, v) => { y.defaultMonthlyHours = v ?? NaN },
  },
  { key: 'rates.pensionTotal', label: '국민연금 전체 요율', plain: '국민연금 전체 요율', kind: 'percent', unit: '%', note: '참고용 (점검에는 근로자 요율만 사용)', get: (y) => y.rates.pensionTotal, set: (y, v) => { y.rates.pensionTotal = v ?? NaN } },
  { key: 'rates.pensionEmployee', label: '국민연금 근로자 요율', plain: '국민연금 근로자 요율', kind: 'percent', unit: '%', get: (y) => y.rates.pensionEmployee, set: (y, v) => { y.rates.pensionEmployee = v ?? NaN } },
  { key: 'rates.healthTotal', label: '건강보험 전체 요율', plain: '건강보험 전체 요율', kind: 'percent', unit: '%', note: '참고용 (점검에는 근로자 요율만 사용)', get: (y) => y.rates.healthTotal, set: (y, v) => { y.rates.healthTotal = v ?? NaN } },
  { key: 'rates.healthEmployee', label: '건강보험 근로자 요율', plain: '건강보험 근로자 요율', kind: 'percent', unit: '%', get: (y) => y.rates.healthEmployee, set: (y, v) => { y.rates.healthEmployee = v ?? NaN } },
  {
    key: 'rates.longTermCareOfHealth', label: <><Term term="장기요양">장기요양</Term> 비율</>, plain: '장기요양 비율',
    kind: 'percent', unit: '%', note: '계산한 건강보험료에 곱하는 비율', get: (y) => y.rates.longTermCareOfHealth, set: (y, v) => { y.rates.longTermCareOfHealth = v ?? NaN },
  },
  { key: 'rates.employmentEmployee', label: '고용보험 근로자 요율', plain: '고용보험 근로자 요율', kind: 'percent', unit: '%', get: (y) => y.rates.employmentEmployee, set: (y, v) => { y.rates.employmentEmployee = v ?? NaN } },
  {
    key: 'pensionBase.min', label: <><Term term="기준소득월액">기준소득월액</Term> 하한</>, plain: '기준소득월액 하한',
    kind: 'won', unit: '원', nullable: true, note: '비우면 상·하한은 점검에서 제외', get: (y) => y.pensionBase.min, set: (y, v) => { y.pensionBase.min = v },
  },
  { key: 'pensionBase.max', label: '기준소득월액 상한', plain: '기준소득월액 상한', kind: 'won', unit: '원', nullable: true, get: (y) => y.pensionBase.max, set: (y, v) => { y.pensionBase.max = v } },
]

const fieldId = (path: string) => `set-${path.replace(/\./g, '-')}`

export function SettingsPage() {
  const hydrated = useSettingsStore((s) => s.hydrated)
  const saved = useSettingsStore((s) => s.settings)
  const draft = useSettingsStore((s) => s.draft)
  const dirty = useSettingsStore(selectDirty)
  const saving = useSettingsStore((s) => s.saving)
  const saveError = useSettingsStore((s) => s.saveError)
  const loadWarning = useSettingsStore((s) => s.loadWarning)
  const editDraft = useSettingsStore((s) => s.editDraft)
  const discardDraft = useSettingsStore((s) => s.discardDraft)
  const draftDefaults = useSettingsStore((s) => s.draftDefaults)
  const save = useSettingsStore((s) => s.save)
  const session = useSessionStore((s) => s.saved)
  const setPage = useUiStore((s) => s.setPage)
  const [announce, setAnnounce] = useState('')

  const issues = useMemo(() => validateSettings(draft), [draft])
  const issueAt = useMemo(() => {
    const m = new Map<string, SettingsIssue>()
    for (const i of issues) if (!m.has(i.path) || i.level === 'error') m.set(i.path, i)
    return m
  }, [issues])
  const errors = issues.filter((i) => i.level === 'error')

  if (!hydrated) {
    return <p role="status" className="flex items-center gap-2 text-muted-foreground"><Loader2 className="size-4 animate-spin" aria-hidden /> 설정을 불러오는 중…</p>
  }

  // 현재 점검 결과가 지금 저장된 설정과 다른 설정으로 계산됐는지
  const used = session?.settingsUsed
  const resultOutdated = !!session && !!used && (() => {
    const now = saved.years[session.year]
    if (!now) return true
    const asSettings = (rules: AppSettings['rules'], y: YearConfig): AppSettings => ({ rules, years: { [y.year]: y } })
    return !settingsEqual(asSettings(used.rules, used.year), asSettings(saved.rules, now))
  })()

  const onSave = async () => {
    if (hasErrors(issues)) {
      setAnnounce(`오류 ${errors.length}건을 고친 뒤 저장하세요.`)
      document.getElementById(fieldId(errors[0]!.path))?.focus()
      return
    }
    if (await save()) setAnnounce('설정을 저장했습니다. 다음 점검부터 적용됩니다.')
  }

  return (
    <div className="flex flex-col gap-8 pb-24">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-navy">설정</h2>
          <p className="mt-1 text-sm text-muted-foreground">점검 규칙과 연도별 요율·최저시급을 정합니다. 저장한 설정은 다음 점검부터 적용됩니다.</p>
        </div>
        <Button variant="outline" onClick={() => { draftDefaults(); setAnnounce('기본값을 채웠습니다. 저장해야 적용됩니다.') }}>
          <RotateCcw aria-hidden /> 기본값으로 되돌리기
        </Button>
      </div>

      <Alert>
        <Info aria-hidden />
        <AlertTitle>요율·최저시급은 공단·고용노동부 공시 기준으로 확인하세요</AlertTitle>
        <AlertDescription>기본값은 2026년 기준 예시입니다. 실제 적용 요율과 다르면 이 화면에서 고쳐 저장하세요.</AlertDescription>
      </Alert>

      {loadWarning && <Alert variant="destructive"><AlertTriangle aria-hidden /><AlertDescription>{loadWarning}</AlertDescription></Alert>}

      {resultOutdated && !dirty && (
        <Alert className="border-sev-check bg-sev-check-bg">
          <AlertTriangle className="text-sev-check" aria-hidden />
          <AlertTitle>현재 점검 결과는 이전 설정으로 계산되었습니다</AlertTitle>
          <AlertDescription>
            <p>바꾼 설정을 결과에 반영하려면 급여 대장을 다시 올려 점검하세요. 다시 점검하면 처리 상태가 초기화됩니다.</p>
            <Button size="sm" variant="outline" className="mt-2" onClick={() => setPage('upload')}>업로드 화면으로</Button>
          </AlertDescription>
        </Alert>
      )}

      {errors.length > 0 && (
        <Alert variant="destructive" aria-labelledby="err-title">
          <AlertTriangle aria-hidden />
          <AlertTitle id="err-title">저장하려면 오류 {errors.length}건을 고치세요</AlertTitle>
          <AlertDescription>
            <ul className="list-disc pl-4">
              {errors.map((e) => (
                <li key={e.path}>
                  <a href={`#${fieldId(e.path)}`} className="underline underline-offset-2"
                    onClick={(ev) => { ev.preventDefault(); document.getElementById(fieldId(e.path))?.focus() }}>{e.message}</a>
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}

      <RulesSection draft={draft} editDraft={editDraft} issueAt={issueAt} />
      <YearsSection draft={draft} editDraft={editDraft} issueAt={issueAt} onAnnounce={setAnnounce} />

      <p className="sr-only" role="status" aria-live="polite">{announce}</p>

      {/* 저장 막대: 화면 아래에 고정 */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-end gap-3 px-6 py-3">
          <p className={cn('mr-auto text-sm', dirty ? 'font-medium text-sev-check' : 'text-muted-foreground')} aria-hidden>
            {saveError ?? (dirty ? '저장하지 않은 변경이 있습니다' : announce || '저장된 설정과 같습니다')}
          </p>
          <Button variant="outline" disabled={!dirty || saving} onClick={() => { discardDraft(); setAnnounce('변경을 취소했습니다.') }}>
            <Undo2 aria-hidden /> 변경 취소
          </Button>
          <Button disabled={!dirty || saving} onClick={() => void onSave()}>
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Save aria-hidden />} 저장
          </Button>
        </div>
      </div>
    </div>
  )
}

type EditFn = (fn: (d: AppSettings) => AppSettings) => void

function RulesSection({ draft, editDraft, issueAt }: { draft: AppSettings; editDraft: EditFn; issueAt: Map<string, SettingsIssue> }) {
  const r = draft.rules
  const allOff = issueAt.get('rules.enabled')
  return (
    <section aria-labelledby="rules-set-title" className="flex flex-col gap-4">
      <div>
        <h3 id="rules-set-title" className="text-lg font-semibold text-navy">점검 규칙</h3>
        <p className="text-sm text-muted-foreground">끈 규칙은 점검하지 않고, 대시보드에 &ldquo;설정에서 꺼짐&rdquo;으로 표시됩니다.</p>
      </div>
      {allOff && <p className="flex items-center gap-1.5 text-sm text-sev-check"><AlertTriangle className="size-4" aria-hidden /> {allOff.message}</p>}

      <ul className="grid gap-3 md:grid-cols-2">
        {RULE_IDS.map((id) => (
          <li key={id} className={cn('flex flex-col gap-3 rounded-lg border bg-card p-4', !r.enabled[id] && 'bg-muted/40')}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p id={`rule-${id}-name`} className="font-medium">
                  <span className="mr-1.5 rounded bg-muted px-1.5 py-0.5 text-xs font-semibold">{id}</span>{RULE_NAMES[id]}
                </p>
                <p id={`rule-${id}-desc`} className="mt-1 text-sm text-muted-foreground">{RULE_DESC[id]}</p>
              </div>
              <Switch
                checked={r.enabled[id]}
                labelledBy={`rule-${id}-name`}
                describedBy={`rule-${id}-desc`}
                onChange={(on) => editDraft((d) => { d.rules.enabled[id] = on; return d })}
              />
            </div>

            {id === 'R8' && (
              <Labeled htmlFor={fieldId('rules.nonTaxableLimit')} label="월 비과세 한도 (식대 20만 원 + 다른 비과세 항목)">
                <NumberField id={fieldId('rules.nonTaxableLimit')} kind="won" unit="원" value={r.nonTaxableLimit} issue={issueAt.get('rules.nonTaxableLimit')}
                  onChange={(v) => editDraft((d) => { d.rules.nonTaxableLimit = v ?? NaN; return d })} />
              </Labeled>
            )}
            {id === 'R1' && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Labeled htmlFor={fieldId('rules.r1.threshold')} label="점검 기준 (변동률 초과 시 확인)">
                  <NumberField id={fieldId('rules.r1.threshold')} kind="percent" unit="%" value={r.r1.threshold} issue={issueAt.get('rules.r1.threshold')}
                    onChange={(v) => editDraft((d) => { d.rules.r1.threshold = v ?? NaN; return d })} />
                </Labeled>
                <Labeled htmlFor={fieldId('rules.r1.highThreshold')} label="높음 기준 (초과 시 높음)">
                  <NumberField id={fieldId('rules.r1.highThreshold')} kind="percent" unit="%" value={r.r1.highThreshold} issue={issueAt.get('rules.r1.highThreshold')}
                    onChange={(v) => editDraft((d) => { d.rules.r1.highThreshold = v ?? NaN; return d })} />
                </Labeled>
              </div>
            )}
          </li>
        ))}
      </ul>

      <div className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2">
        <p className="text-sm font-medium sm:col-span-2">공제 점검 공통 (R3·R4·R7)</p>
        <Labeled htmlFor={fieldId('rules.deductionTolerance')} label="허용오차 (차이가 이 금액 이하면 통과)">
          <NumberField id={fieldId('rules.deductionTolerance')} kind="won" unit="원" value={r.deductionTolerance} issue={issueAt.get('rules.deductionTolerance')}
            onChange={(v) => editDraft((d) => { d.rules.deductionTolerance = v ?? NaN; return d })} />
        </Labeled>
        <Labeled htmlFor={fieldId('rules.rounding')} label="계산값 반올림">
          <select id={fieldId('rules.rounding')} value={r.rounding}
            onChange={(e) => editDraft((d) => { d.rules.rounding = e.target.value as Rounding; return d })}
            className="h-9 rounded-md border border-input bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring">
            {ROUNDING_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </Labeled>
      </div>
    </section>
  )
}

function YearsSection({ draft, editDraft, issueAt, onAnnounce }: {
  draft: AppSettings; editDraft: EditFn; issueAt: Map<string, SettingsIssue>; onAnnounce(msg: string): void
}) {
  const years = Object.keys(draft.years).map(Number).sort((a, b) => a - b)
  const [newYear, setNewYear] = useState(() => String(Math.max(...years, new Date().getFullYear() - 1) + 1))
  const [addError, setAddError] = useState<string | null>(null)

  const onAdd = (e: React.FormEvent) => {
    e.preventDefault()
    const year = Number(newYear.trim())
    const r = addYear(draft, year)
    if (!r.ok) { setAddError(r.message); return }
    setAddError(null)
    editDraft(() => r.settings)
    setNewYear(String(year + 1))
    onAnnounce(`${year}년을 추가했습니다${r.copiedFrom != null ? ` (${r.copiedFrom}년 값 복사)` : ''}. 값을 확인하고 저장하세요.`)
    // 새 열의 첫 칸으로 이동
    requestAnimationFrame(() => document.getElementById(fieldId(`years.${year}.minHourlyWage`))?.focus())
  }

  const onRemove = (year: number) => {
    const r = removeYear(draft, year)
    if (!r.ok) { onAnnounce(r.message); return }
    editDraft(() => r.settings)
    onAnnounce(`${year}년 설정을 삭제했습니다. 저장해야 적용됩니다.`)
    requestAnimationFrame(() => document.getElementById('new-year')?.focus())
  }

  return (
    <section aria-labelledby="years-title" className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h3 id="years-title" className="text-lg font-semibold text-navy">연도별 요율·기준</h3>
          <p className="text-sm text-muted-foreground">점검할 때 고른 연도의 값을 씁니다. 연도를 추가하면 직전 연도 값을 복사해 시작합니다.</p>
        </div>
        <form onSubmit={onAdd} className="flex flex-col gap-1" noValidate>
          <label htmlFor="new-year" className="text-xs font-medium text-muted-foreground">추가할 연도</label>
          <div className="flex gap-2">
            <input id="new-year" type="text" inputMode="numeric" value={newYear} onChange={(e) => { setNewYear(e.target.value); setAddError(null) }}
              aria-invalid={!!addError || undefined} aria-describedby={addError ? 'new-year-msg' : undefined}
              className="num h-9 w-24 rounded-md border border-input bg-background px-2.5 text-sm focus-visible:outline-2 focus-visible:outline-ring" />
            <Button type="submit" variant="outline"><Plus aria-hidden /> 연도 추가</Button>
          </div>
          {addError && <p id="new-year-msg" className="text-xs text-sev-high">{addError}</p>}
          <p className="sr-only">{YEAR_MIN}~{YEAR_MAX}년</p>
        </form>
      </div>

      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <caption className="sr-only">연도별 요율과 최저시급. 행은 항목, 열은 연도입니다.</caption>
          <thead>
            <tr className="border-b bg-muted/50">
              <th scope="col" className="w-72 px-4 py-2 text-left font-medium">항목</th>
              {years.map((y) => (
                <th key={y} scope="col" className="min-w-44 px-3 py-2 text-left font-medium">
                  <div className="flex items-center justify-between gap-2">
                    <span className="num">{y}년</span>
                    <Button variant="ghost" size="icon" className="size-7 text-muted-foreground hover:text-sev-high" disabled={years.length <= 1}
                      onClick={() => onRemove(y)} aria-label={`${y}년 설정 삭제`} title={years.length <= 1 ? '연도가 하나뿐이라 삭제할 수 없습니다' : `${y}년 설정 삭제`}>
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {YEAR_ROWS.map((row) => (
              <tr key={row.key} className="border-b last:border-0 align-top">
                <th scope="row" className="px-4 py-2.5 text-left font-normal">
                  <span className="font-medium">{row.label}</span>
                  {row.note && <span id={`note-${row.key.replace(/\./g, '-')}`} className="block text-xs text-muted-foreground">{row.note}</span>}
                </th>
                {years.map((y) => {
                  const path = `years.${y}.${row.key}`
                  return (
                    <td key={y} className="px-3 py-1.5">
                      <NumberField id={fieldId(path)} kind={row.kind} unit={row.unit} nullable={row.nullable}
                        placeholder={row.nullable ? '미적용' : undefined}
                        aria-label={`${y}년 ${row.plain}`}
                        aria-describedby={row.note ? `note-${row.key.replace(/\./g, '-')}` : undefined}
                        value={row.get(draft.years[y]!)} issue={issueAt.get(path)}
                        onChange={(v) => editDraft((d) => { row.set(d.years[y]!, v); return d })} />
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}

function Labeled({ htmlFor, label, children }: { htmlFor: string; label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">{label}</label>
      {children}
    </div>
  )
}

function Switch({ checked, onChange, labelledBy, describedBy }: { checked: boolean; onChange(on: boolean): void; labelledBy: string; describedBy: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onClick={() => onChange(!checked)}
      className="flex shrink-0 items-center gap-2 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      <span className={cn('text-xs font-medium', checked ? 'text-brand' : 'text-muted-foreground')} aria-hidden>{checked ? '켜짐' : '꺼짐'}</span>
      <span className={cn('relative inline-flex h-6 w-11 items-center rounded-full transition-colors', checked ? 'bg-brand' : 'bg-input')} aria-hidden>
        <span className={cn('inline-block size-5 rounded-full bg-white shadow transition-transform', checked ? 'translate-x-5.5' : 'translate-x-0.5')} />
      </span>
    </button>
  )
}
