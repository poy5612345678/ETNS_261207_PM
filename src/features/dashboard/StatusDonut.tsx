import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts'
import { STATUS_ORDER } from '@/domain/summary'
import { STATUS_LABEL } from '@/components/common/status'
import type { ExceptionStatus } from '@/domain/types'

/**
 * 처리 상태 색. validate_palette.js 통과 순서(링 인접 쌍 포함):
 * 파랑 → 주황 → 청록 → 노랑 (주황·노랑은 서로 마주 보도록 배치)
 * 대비 3:1 미만 색이 있어 범례에 항상 이름과 건수를 함께 표시한다.
 */
export const STATUS_COLOR: Record<ExceptionStatus, string> = {
  pending: '#257de0',
  reviewing: '#f47230',
  approved: '#00b894',
  onHold: '#f2a600',
}

export function StatusDonut({ counts }: { counts: Record<ExceptionStatus, number> }) {
  const total = STATUS_ORDER.reduce((s, k) => s + counts[k], 0)
  const data = STATUS_ORDER.map((k) => ({ key: k, name: STATUS_LABEL[k], value: counts[k] })).filter((d) => d.value > 0)
  const done = counts.approved + counts.onHold

  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
      <div className="relative size-44 shrink-0" role="img" aria-label={`처리 현황: 전체 ${total}건 중 처리 완료 ${done}건`}>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="68%" outerRadius="100%" startAngle={90} endAngle={-270}
              stroke="#ffffff" strokeWidth={2} isAnimationActive={false}>
              {data.map((d) => <Cell key={d.key} fill={STATUS_COLOR[d.key]} />)}
            </Pie>
            <Tooltip content={<DonutTooltip total={total} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-navy num">{done}/{total}</span>
          <span className="text-xs text-muted-foreground">처리 완료</span>
        </div>
      </div>

      <table className="w-full max-w-64 text-sm">
        <caption className="sr-only">처리 상태별 건수</caption>
        <tbody>
          {STATUS_ORDER.map((k) => (
            <tr key={k} className="border-b last:border-0">
              <th scope="row" className="py-1.5 text-left font-normal">
                <span className="mr-2 inline-block size-3 rounded-sm align-[-1px]" style={{ background: STATUS_COLOR[k] }} aria-hidden />
                {STATUS_LABEL[k]}
              </th>
              <td className="py-1.5 text-right font-medium num">{counts[k]}건</td>
              <td className="w-14 py-1.5 text-right text-muted-foreground num">{total ? Math.round((counts[k] / total) * 100) : 0}%</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

interface TooltipPayload { payload?: { name: string; value: number } }
function DonutTooltip({ active, payload, total }: { active?: boolean; payload?: TooltipPayload[]; total: number }) {
  const p = active ? payload?.[0]?.payload : undefined
  if (!p) return null
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-md">
      <span className="font-medium">{p.name}</span> <span className="num">{p.value}건</span>
      <span className="text-muted-foreground num"> ({Math.round((p.value / total) * 100)}%)</span>
    </div>
  )
}
