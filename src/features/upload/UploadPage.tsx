import { ArrowLeft, ArrowRight, Loader2, RotateCcw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useSessionStore } from '@/store/sessionStore'
import { FileDropzone } from './FileDropzone'
import { MappingStep, mappingIsValid } from './MappingStep'
import { RunStep, RunSummary } from './RunStep'
import { Stepper } from './Stepper'

const HEADINGS = {
  1: { title: '급여 대장 올리기', desc: '당월과 전월 급여 대장 엑셀을 올리세요. 파일은 이 브라우저 안에서만 읽습니다.' },
  2: { title: '열 매핑 확인', desc: '각 표준 항목에 맞는 엑셀 열을 확인하세요.' },
  3: { title: '점검 실행', desc: 'R1~R6 규칙으로 확인이 필요한 직원을 찾습니다.' },
} as const

export function UploadPage() {
  const hydrated = useSessionStore((s) => s.hydrated)
  const step = useSessionStore((s) => s.step)
  const uploads = useSessionStore((s) => s.uploads)
  const mappings = useSessionStore((s) => s.mappings)
  const saved = useSessionStore((s) => s.saved)
  const setStep = useSessionStore((s) => s.setStep)
  const startOver = useSessionStore((s) => s.startOver)

  if (!hydrated) {
    return (
      <p role="status" className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> 저장된 작업을 불러오는 중…
      </p>
    )
  }

  const bothReady = uploads.prev.status === 'ready' && uploads.curr.status === 'ready'
  // 업로드 중인 파일 없이 3단계에 있으면 = 저장된 결과를 보는 중
  const viewingSaved = step === 3 && !bothReady && saved != null
  const heading = HEADINGS[step]

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-navy">{heading.title}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{heading.desc}</p>
        </div>
        <Stepper current={step} />
      </div>

      {step === 1 && (
        <>
          <div className="grid gap-6 md:grid-cols-2">
            <FileDropzone period="curr" />
            <FileDropzone period="prev" />
          </div>
          {uploads.prev.status === 'ready' && uploads.curr.status === 'ready' &&
            uploads.prev.file.raw.fileName === uploads.curr.file.raw.fileName && (
            <p className="text-sm text-sev-check" role="status">당월과 전월 파일 이름이 같습니다. 같은 파일을 두 번 올리지 않았는지 확인하세요.</p>
          )}
          <Nav
            back={saved ? { label: '저장된 결과 보기', onClick: () => { startOver(); setStep(3) } } : undefined}
            next={{ label: '다음: 열 매핑', disabled: !bothReady, onClick: () => setStep(2),
              hint: bothReady ? undefined : '두 파일을 모두 올리면 다음으로 넘어갈 수 있습니다.' }}
          />
        </>
      )}

      {step === 2 && bothReady && (
        <>
          <MappingStep />
          <Nav
            back={{ label: '이전: 업로드', onClick: () => setStep(1) }}
            next={{ label: '다음: 점검 실행', disabled: !mappingIsValid(mappings), onClick: () => setStep(3),
              hint: mappingIsValid(mappings) ? undefined : '필수 항목을 모두 지정하고 중복 지정을 없애야 합니다.' }}
          />
        </>
      )}

      {step === 3 && bothReady && (
        <>
          <RunStep />
          {saved && <RunSummaryOrNothing />}
          <Nav back={{ label: '이전: 열 매핑', onClick: () => setStep(2) }} />
        </>
      )}

      {viewingSaved && (
        <>
          <RunSummary saved={saved} />
          <div>
            <Button variant="outline" onClick={startOver}>
              <RotateCcw aria-hidden /> 새 파일로 다시 점검
            </Button>
          </div>
        </>
      )}

      {step !== 1 && !bothReady && !viewingSaved && (
        <div className="flex flex-col items-start gap-4 rounded-lg border p-6">
          <p>올린 파일이 없습니다. 새로고침하면 올리던 파일은 사라집니다(점검 결과만 저장).</p>
          <Button onClick={startOver}>업로드로 돌아가기</Button>
        </div>
      )}
    </div>
  )
}

/** 3단계에서 파일을 새로 올린 상태로 직전 결과가 있으면 함께 보여준다 */
function RunSummaryOrNothing() {
  const saved = useSessionStore((s) => s.saved)
  const running = useSessionStore((s) => s.running)
  if (!saved || running) return null
  return (
    <div className="flex flex-col gap-2">
      <h3 className="text-sm font-medium text-muted-foreground">직전 점검 결과</h3>
      <RunSummary saved={saved} />
    </div>
  )
}

interface NavProps {
  back?: { label: string; onClick: () => void }
  next?: { label: string; onClick: () => void; disabled?: boolean; hint?: string }
}

function Nav({ back, next }: NavProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 border-t pt-6">
      <div>{back && <Button variant="outline" onClick={back.onClick}><ArrowLeft aria-hidden /> {back.label}</Button>}</div>
      {next && (
        <div className="flex items-center gap-4">
          {next.hint && <p id="next-hint" className="text-sm text-muted-foreground">{next.hint}</p>}
          <Button onClick={next.onClick} disabled={next.disabled} aria-describedby={next.hint ? 'next-hint' : undefined}>
            {next.label} <ArrowRight aria-hidden />
          </Button>
        </div>
      )}
    </div>
  )
}
