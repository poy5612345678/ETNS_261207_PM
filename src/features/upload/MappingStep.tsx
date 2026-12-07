import { AlertTriangle, CheckCircle2, CircleDashed, Pencil, Sparkles } from 'lucide-react'
import { Term, type TermKey } from '@/components/common/Term'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { validateMapping } from '@/domain/mapping/guessMapping'
import { toText } from '@/domain/parse/normalize'
import { FIELD_LABELS, OPTIONAL_FIELDS, REQUIRED_FIELDS, type FieldKey, type Period } from '@/domain/types'
import { cn } from '@/lib/utils'
import { useSessionStore, type LoadedFile } from '@/store/sessionStore'

const FIELDS: FieldKey[] = [...REQUIRED_FIELDS, ...OPTIONAL_FIELDS]
const PERIODS: { period: Period; label: string }[] = [
  { period: 'curr', label: '당월' },
  { period: 'prev', label: '전월' },
]

/** 첫 등장 시 툴팁을 붙일 필드 */
const FIELD_TERM: Partial<Record<FieldKey, TermKey>> = {
  nonTaxable: '비과세',
  monthlyHours: '월소정근로시간',
  longTermCare: '장기요양',
}

/** 필드가 없으면 점검하지 않는 규칙 */
const FIELD_RULE: Partial<Record<FieldKey, string>> = {
  monthlyHours: 'R2는 209시간 적용',
  nonTaxable: 'R3·R4는 비과세 0원으로 계산',
  pension: 'R3 점검 안 함',
  health: 'R4 건강보험·장기요양 점검 안 함',
  longTermCare: 'R4 장기요양 점검 안 함',
  employment: 'R4 고용보험 점검 안 함',
}

export function MappingStep() {
  const uploads = useSessionStore((s) => s.uploads)
  const mappings = useSessionStore((s) => s.mappings)
  if (uploads.prev.status !== 'ready' || uploads.curr.status !== 'ready') return null
  const files: Record<Period, LoadedFile> = { prev: uploads.prev.file, curr: uploads.curr.file }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">
        엑셀 열 이름을 표준 항목에 연결합니다(<Term term="열 매핑" />). 자동으로 추정한 값을 확인하고, 틀리면 고르세요.
        선택 항목은 없으면 &quot;열 없음&quot;으로 두면 됩니다.
      </p>

      <Problems mappings={mappings} />

      <div className="overflow-x-auto rounded-lg border">
        <table className="w-full min-w-[880px] text-sm">
          <caption className="sr-only">표준 항목별 당월·전월 열 매핑</caption>
          <thead className="bg-muted/60 text-left">
            <tr>
              <th scope="col" className="w-56 px-4 py-3 font-semibold">표준 항목</th>
              {PERIODS.map((p) => (
                <th key={p.period} scope="col" className="px-4 py-3 font-semibold">
                  {p.label} 열 <span className="font-normal text-muted-foreground">({files[p.period].raw.fileName})</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {FIELDS.map((field, i) => (
              <tr key={field} className={cn('border-t align-top', i === REQUIRED_FIELDS.length && 'border-t-2 border-t-input')}>
                <th scope="row" className="px-4 py-3 text-left font-medium">
                  <div className="flex flex-wrap items-center gap-2">
                    {FIELD_TERM[field] ? <Term term={FIELD_TERM[field]!}>{FIELD_LABELS[field]}</Term> : FIELD_LABELS[field]}
                    {(REQUIRED_FIELDS as readonly string[]).includes(field)
                      ? <Badge className="bg-navy text-white">필수</Badge>
                      : <Badge variant="outline" className="text-muted-foreground">선택</Badge>}
                  </div>
                  {FIELD_RULE[field] && <p className="mt-1 text-xs font-normal text-muted-foreground">없으면 {FIELD_RULE[field]}</p>}
                </th>
                {PERIODS.map((p) => <MappingCell key={p.period} period={p.period} field={field} file={files[p.period]} />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function MappingCell({ period, field, file }: { period: Period; field: FieldKey; file: LoadedFile }) {
  const header = useSessionStore((s) => s.mappings[period][field])
  const manual = useSessionStore((s) => s.manual[period][field])
  const setMapping = useSessionStore((s) => s.setMapping)
  const guess = file.guess.guesses[field]
  const id = `map-${period}-${field}`
  const required = (REQUIRED_FIELDS as readonly string[]).includes(field)
  const preview = header == null
    ? []
    : file.raw.records
      .map((r) => { const v = r[header]; return typeof v === 'number' ? v.toLocaleString('ko-KR') : toText(v) })
      .filter((v): v is string => v != null)
      .slice(0, 3)

  const status = header == null
    ? { icon: CircleDashed, text: required ? '지정 필요' : '열 없음', cls: required ? 'text-sev-high' : 'text-muted-foreground' }
    : manual
      ? { icon: Pencil, text: '직접 지정', cls: 'text-brand' }
      : guess?.confidence === 'exact'
        ? { icon: CheckCircle2, text: '자동 인식', cls: 'text-brand' }
        : guess?.confidence === 'partial'
          ? { icon: Sparkles, text: '자동 추정(부분 일치)', cls: 'text-brand' }
          : { icon: AlertTriangle, text: '자동 추정 — 확인 필요', cls: 'text-sev-check' }

  return (
    <td className="px-4 py-3">
      <label htmlFor={id} className="sr-only">{FIELD_LABELS[field]} — {period === 'curr' ? '당월' : '전월'} 열</label>
      <select
        id={id}
        value={header ?? ''}
        onChange={(e) => setMapping(period, field, e.target.value || null)}
        aria-invalid={required && header == null}
        className={cn(
          'h-9 w-full max-w-72 rounded-md border bg-background px-2 text-sm focus-visible:outline-2 focus-visible:outline-ring',
          required && header == null ? 'border-sev-high' : 'border-input',
        )}
      >
        <option value="">{required ? '— 열을 고르세요 —' : '열 없음'}</option>
        {file.raw.headers.map((h) => <option key={h} value={h}>{h}</option>)}
      </select>
      <p className={cn('mt-1 flex items-center gap-1 text-xs', status.cls)}>
        <status.icon className="size-3.5" aria-hidden /> {status.text}
      </p>
      {preview.length > 0 && (
        <p className="mt-1 truncate text-xs text-muted-foreground num" title={preview.join(', ')}>
          예: {preview.join(', ')}
        </p>
      )}
    </td>
  )
}

function Problems({ mappings }: { mappings: Record<Period, Partial<Record<FieldKey, string>>> }) {
  const list = PERIODS.flatMap(({ period, label }) =>
    validateMapping(mappings[period]).map((p) =>
      p.kind === 'requiredMissing'
        ? `${label}: 필수 항목 ${p.fields.map((f) => FIELD_LABELS[f]).join(', ')}의 열을 지정하세요.`
        : `${label}: "${p.header}" 열이 ${p.fields.map((f) => FIELD_LABELS[f]).join(', ')}에 중복 지정되었습니다.`,
    ),
  )
  if (!list.length) return null
  return (
    <Alert variant="destructive">
      <AlertTriangle aria-hidden />
      <AlertTitle>점검 전에 고칠 것 {list.length}건</AlertTitle>
      <AlertDescription>
        <ul className="list-disc pl-4">{list.map((t) => <li key={t}>{t}</li>)}</ul>
      </AlertDescription>
    </Alert>
  )
}

export function mappingIsValid(mappings: Record<Period, Partial<Record<FieldKey, string>>>) {
  return validateMapping(mappings.prev).length === 0 && validateMapping(mappings.curr).length === 0
}
