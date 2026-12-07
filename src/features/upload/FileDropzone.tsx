import { useRef, useState } from 'react'
import { AlertTriangle, FileSpreadsheet, Loader2, ShieldAlert, Upload, X } from 'lucide-react'
import { Term } from '@/components/common/Term'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { piiMessage } from '@/domain/parse/detectPii'
import { REQUIRED_FIELDS, type Period } from '@/domain/types'
import { ACCEPT_ATTR } from '@/lib/xlsx'
import { cn } from '@/lib/utils'
import { useSessionStore } from '@/store/sessionStore'

const LABEL: Record<Period, { title: string; hint: string }> = {
  curr: { title: '당월 급여 대장', hint: '이번 달 점검할 파일' },
  prev: { title: '전월 급여 대장', hint: '비교 기준이 되는 지난달 파일' },
}

const fmtSize = (n: number) => (n < 1024 * 1024 ? `${Math.ceil(n / 1024)}KB` : `${(n / 1024 / 1024).toFixed(1)}MB`)

export function FileDropzone({ period }: { period: Period }) {
  const state = useSessionStore((s) => s.uploads[period])
  const loadFile = useSessionStore((s) => s.loadFile)
  const clearFile = useSessionStore((s) => s.clearFile)
  const inputRef = useRef<HTMLInputElement>(null)
  const [dragOver, setDragOver] = useState(false)
  const { title, hint } = LABEL[period]
  const titleId = `drop-${period}-title`

  const pick = () => inputRef.current?.click()
  const onFiles = (files: FileList | null) => {
    const f = files?.[0]
    if (f) void loadFile(period, f)
  }

  const zone = (
    <div
      role="button"
      tabIndex={0}
      aria-labelledby={titleId}
      aria-describedby={`${titleId}-desc`}
      onClick={pick}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick() }
      }}
      onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => { e.preventDefault(); setDragOver(false); onFiles(e.dataTransfer.files) }}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed px-6 py-10 text-center transition-colors',
        'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring',
        dragOver ? 'border-brand bg-accent' : 'border-input hover:border-brand hover:bg-accent/50',
      )}
    >
      <Upload className="size-6 text-brand" aria-hidden />
      <p className="font-medium">파일을 끌어다 놓거나 눌러서 선택</p>
      <p id={`${titleId}-desc`} className="text-sm text-muted-foreground">엑셀(.xlsx, .xls), 첫 시트의 첫 행이 열 이름</p>
    </div>
  )

  return (
    <section aria-labelledby={titleId} className="flex flex-col gap-3 rounded-lg border bg-card p-6 shadow-xs">
      <div>
        <h3 id={titleId} className="font-semibold text-navy">{title}</h3>
        <p className="text-sm text-muted-foreground">{hint}</p>
      </div>
      <input ref={inputRef} type="file" accept={ACCEPT_ATTR} className="sr-only" tabIndex={-1} aria-hidden
        onChange={(e) => { onFiles(e.target.files); e.target.value = '' }} />

      {state.status === 'empty' && zone}

      {state.status === 'reading' && (
        <div className="flex items-center gap-2 rounded-lg border px-4 py-10 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-4 animate-spin" aria-hidden /> {state.fileName} 읽는 중…
        </div>
      )}

      {state.status === 'error' && (
        <>
          <Alert variant="destructive">
            <AlertTriangle aria-hidden />
            <AlertTitle>파일을 쓸 수 없습니다 — {state.fileName}</AlertTitle>
            <AlertDescription>{state.message}</AlertDescription>
          </Alert>
          {zone}
        </>
      )}

      {state.status === 'blocked' && (
        <>
          <Alert variant="destructive" role="alert">
            <ShieldAlert aria-hidden />
            <AlertTitle>업로드를 막았습니다: <Term term="식별번호">식별번호</Term> 열 감지</AlertTitle>
            <AlertDescription>
              <p className="font-medium text-foreground">{state.fileName}</p>
              <ul className="list-disc pl-4">
                {state.findings.map((f) => <li key={f.header}>{piiMessage(f)}</li>)}
              </ul>
              <p>해당 열을 삭제한 뒤 다시 올려 주세요. 이 파일의 내용은 저장하지 않고 바로 버렸습니다.</p>
            </AlertDescription>
          </Alert>
          {zone}
        </>
      )}

      {state.status === 'ready' && (
        <div className="flex flex-col gap-3 rounded-lg border bg-accent/40 p-4">
          <div className="flex items-start justify-between gap-2">
            <p className="flex min-w-0 items-center gap-2 font-medium">
              <FileSpreadsheet className="size-5 shrink-0 text-brand" aria-hidden />
              <span className="truncate">{state.file.raw.fileName}</span>
            </p>
            <Button variant="ghost" size="sm" onClick={() => clearFile(period)} aria-label={`${title} 파일 빼기`}>
              <X aria-hidden /> 빼기
            </Button>
          </div>
          <FileChecks period={period} />
        </div>
      )}
    </section>
  )
}

function FileChecks({ period }: { period: Period }) {
  const state = useSessionStore((s) => s.uploads[period])
  if (state.status !== 'ready') return null
  const { raw, sheetNames, usedSheet, size, guess } = state.file
  const dataRows = raw.records.filter((r) => Object.values(r).some((v) => v != null && String(v).trim() !== '')).length
  const requiredFound = REQUIRED_FIELDS.filter((f) => guess.mapping[f] != null).length

  const items: { ok: boolean; text: string }[] = [
    { ok: true, text: `시트 "${usedSheet}" · 데이터 ${dataRows.toLocaleString()}행 · 열 ${raw.headers.length}개 · ${fmtSize(size)}` },
    { ok: true, text: '식별번호 열 없음' },
    {
      ok: requiredFound === REQUIRED_FIELDS.length,
      text: requiredFound === REQUIRED_FIELDS.length
        ? `필수 열 ${requiredFound}/${REQUIRED_FIELDS.length}개 자동 인식`
        : `필수 열 ${requiredFound}/${REQUIRED_FIELDS.length}개만 인식 — 다음 단계에서 지정하세요`,
    },
  ]
  if (sheetNames.length > 1) items.push({ ok: false, text: `시트가 ${sheetNames.length}개입니다. 첫 번째 시트 "${usedSheet}"만 사용합니다.` })

  return (
    <ul className="flex flex-col gap-1 text-sm" aria-label="파일 검증 결과">
      {items.map((it) => (
        <li key={it.text} className={cn('flex items-start gap-2', it.ok ? 'text-foreground' : 'text-sev-check')}>
          {it.ok
            ? <span aria-hidden className="mt-0.5 text-brand">✓</span>
            : <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />}
          <span><span className="sr-only">{it.ok ? '통과: ' : '주의: '}</span>{it.text}</span>
        </li>
      ))}
    </ul>
  )
}
