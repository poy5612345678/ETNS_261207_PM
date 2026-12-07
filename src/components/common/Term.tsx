import { CircleHelp } from 'lucide-react'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** 전문용어 설명 (첫 등장 때 툴팁) */
export const TERMS = {
  비과세: '세금과 4대보험료를 매기지 않는 지급액(예: 월 20만 원 이하 식대). 공제액 계산에서 총지급액에서 뺍니다.',
  월소정근로시간: '근로계약상 한 달에 일하기로 정한 시간. 주 40시간 근무자는 보통 209시간(주휴 포함)입니다.',
  장기요양: '장기요양보험료. 건강보험료에 일정 비율을 곱해 계산합니다.',
  기준소득월액: '국민연금 보험료를 매기는 기준 금액. 상한·하한이 있어 그 범위를 넘으면 상한·하한 금액으로 계산합니다.',
  '열 매핑': '회사마다 다른 엑셀 열 이름을 이 앱이 쓰는 표준 항목(사번, 기본급 등)에 연결하는 단계입니다.',
  식별번호: '주민등록번호처럼 개인을 직접 식별하는 번호. 이 앱은 식별번호가 있는 파일을 받지 않습니다.',
} as const

export type TermKey = keyof typeof TERMS

export function Term({ term, children }: { term: TermKey; children?: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-0.5 rounded-sm underline decoration-dotted underline-offset-4 focus-visible:outline-2 focus-visible:outline-ring"
        >
          {children ?? term}
          <CircleHelp className="size-3.5 text-muted-foreground" aria-hidden />
          <span className="sr-only"> 설명 보기</span>
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-72 text-sm leading-relaxed">{TERMS[term]}</TooltipContent>
    </Tooltip>
  )
}
