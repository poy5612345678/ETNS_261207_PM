import { cn } from '@/lib/utils'

export const APP_NAME = 'etners 급여대장 예외큐'

/**
 * 앱 이름 표기: 주황 소문자 "etners" 로고 + 진한 회색 "급여대장 예외큐" (사내 포털 로고 톤)
 * 받은 로고 이미지는 작고(105×27) 끝 글자가 잘려 있어 같은 색·굵기의 글자로 다시 그렸다.
 * 정식 로고 파일(SVG/PNG)이 생기면 아래 첫 span만 <img>로 바꾸면 된다.
 */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-baseline gap-2 whitespace-nowrap', className)}>
      <span lang="en" className="text-[1.15em] font-extrabold leading-none tracking-[-0.04em] text-brand-bright">etners</span>
      <span className="font-bold tracking-tight text-navy">급여대장 예외큐</span>
    </span>
  )
}
