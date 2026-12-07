import { Bar, BarChart, CartesianGrid, Cell, LabelList, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ChangeRateEntry } from '@/domain/rules/engine'
import type { PayrollSheet } from '@/domain/types'
import { signedPct, won } from '@/lib/format'

// 증가·감소(극성) 두 색. validate_palette.js 통과 (CVD ΔE 26.6). 막대 끝에 부호 있는 %를 항상 표시
const UP = '#257de0'
const DOWN = '#f47230'
const INK = '#475569'
const GRID = '#e2e8f0'

interface Row {
  key: string
  label: string
  name: string
  dept: string | null
  rate: number
  prev: number | null
  curr: number | null
}

export function buildTopChanges(changeRates: ChangeRateEntry[], prev: PayrollSheet, curr: PayrollSheet, n = 10): Row[] {
  const gross = (s: PayrollSheet, key: string) => s.rows.find((r) => r.empNo === key)?.values.grossPay ?? null
  return changeRates.slice(0, n).map((c) => ({
    key: c.key,
    label: `${c.name ?? '(이름 없음)'} ${c.key}`,
    name: c.name ?? '(이름 없음)',
    dept: c.dept,
    rate: c.rate,
    prev: gross(prev, c.key),
    curr: gross(curr, c.key),
  }))
}

export function TopChangeChart({ rows, threshold }: { rows: Row[]; threshold: number }) {
  if (!rows.length) {
    return <p className="py-8 text-center text-sm text-muted-foreground">전월과 비교할 수 있는 직원이 없습니다.</p>
  }
  const maxAbs = Math.max(threshold, ...rows.map((r) => Math.abs(r.rate)))
  const domainMax = Math.ceil((maxAbs * 1.25) / 0.1) * 0.1 // 라벨 자리 확보

  return (
    <div className="flex flex-col gap-3">
      <ul className="flex gap-4 text-xs text-muted-foreground" aria-label="범례">
        <li className="flex items-center gap-1.5"><span className="inline-block size-3 rounded-sm" style={{ background: UP }} aria-hidden />증가</li>
        <li className="flex items-center gap-1.5"><span className="inline-block size-3 rounded-sm" style={{ background: DOWN }} aria-hidden />감소</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-0 w-4 border-t-2 border-dashed" style={{ borderColor: INK }} aria-hidden />점검 임계값 ±{Math.round(threshold * 100)}%</li>
      </ul>
      <div role="img" aria-label={`총지급액 변동률 상위 ${rows.length}명 가로 막대 차트. 자세한 값은 아래 표로 보기에서 확인할 수 있습니다.`}
        style={{ height: rows.length * 32 + 40 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 8, bottom: 4, left: 8 }} barCategoryGap={8}>
            <CartesianGrid horizontal={false} stroke={GRID} />
            <XAxis type="number" domain={[-domainMax, domainMax]} tickFormatter={(v: number) => signedPct(v, 0)}
              tick={{ fill: INK, fontSize: 12 }} axisLine={false} tickLine={false} />
            <YAxis type="category" dataKey="label" width={128} tick={{ fill: '#1e293b', fontSize: 12 }} axisLine={false} tickLine={false} />
            <ReferenceLine x={0} stroke="#94a3b8" />
            <ReferenceLine x={threshold} stroke={INK} strokeDasharray="4 4" />
            <ReferenceLine x={-threshold} stroke={INK} strokeDasharray="4 4" />
            <Tooltip cursor={{ fill: '#eef2f8' }} content={<ChangeTooltip />} />
            <Bar dataKey="rate" barSize={16} shape={<RoundedEndBar />} isAnimationActive={false}>
              {rows.map((r) => <Cell key={r.key} fill={r.rate >= 0 ? UP : DOWN} />)}
              <LabelList dataKey="rate" content={<RateLabel />} />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer text-brand underline-offset-4 hover:underline">표로 보기</summary>
        <table className="mt-2 w-full">
          <caption className="sr-only">총지급액 변동률 상위 {rows.length}명</caption>
          <thead className="text-left text-muted-foreground">
            <tr className="border-b">
              <th scope="col" className="py-1.5 font-medium">직원</th>
              <th scope="col" className="py-1.5 font-medium">부서</th>
              <th scope="col" className="py-1.5 text-right font-medium">전월 총지급액</th>
              <th scope="col" className="py-1.5 text-right font-medium">당월 총지급액</th>
              <th scope="col" className="py-1.5 text-right font-medium">변동률</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b last:border-0">
                <th scope="row" className="py-1.5 text-left font-normal">{r.name} <span className="text-muted-foreground">{r.key}</span></th>
                <td className="py-1.5">{r.dept ?? '—'}</td>
                <td className="py-1.5 text-right num">{won(r.prev)}</td>
                <td className="py-1.5 text-right num">{won(r.curr)}</td>
                <td className="py-1.5 text-right font-medium num">{signedPct(r.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  )
}

/** 0 기준선에 붙은 쪽은 각지게, 바깥쪽 끝만 4px 둥글게 */
function RoundedEndBar(props: { x?: number; y?: number; width?: number; height?: number; fill?: string; payload?: Row }) {
  const { y = 0, height = 0, fill, payload } = props
  const x0 = Math.min(props.x ?? 0, (props.x ?? 0) + (props.width ?? 0))
  const w = Math.abs(props.width ?? 0)
  if (w < 0.5) return null
  const r = Math.min(4, w, height / 2)
  const up = (payload?.rate ?? 0) >= 0
  const d = up
    ? `M${x0},${y} H${x0 + w - r} Q${x0 + w},${y} ${x0 + w},${y + r} V${y + height - r} Q${x0 + w},${y + height} ${x0 + w - r},${y + height} H${x0} Z`
    : `M${x0 + w},${y} H${x0 + r} Q${x0},${y} ${x0},${y + r} V${y + height - r} Q${x0},${y + height} ${x0 + r},${y + height} H${x0 + w} Z`
  return <path d={d} fill={fill} />
}

function RateLabel(props: { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: number | string }) {
  const x = Number(props.x ?? 0), y = Number(props.y ?? 0), w = Number(props.width ?? 0), h = Number(props.height ?? 0)
  const v = Number(props.value ?? 0)
  const end = v >= 0 ? Math.max(x, x + w) + 6 : Math.min(x, x + w) - 6
  return (
    <text x={end} y={y + h / 2} dy="0.35em" textAnchor={v >= 0 ? 'start' : 'end'} fill="#1e293b" fontSize={12} fontWeight={500}
      style={{ fontVariantNumeric: 'tabular-nums' }}>
      {signedPct(v)}
    </text>
  )
}

function ChangeTooltip({ active, payload }: { active?: boolean; payload?: { payload?: Row }[] }) {
  const r = active ? payload?.[0]?.payload : undefined
  if (!r) return null
  return (
    <div className="rounded-md border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="font-medium">{r.name} <span className="text-muted-foreground">{r.key} · {r.dept ?? '부서 없음'}</span></p>
      <dl className="mt-1 grid grid-cols-[auto_auto] gap-x-4 num">
        <dt className="text-muted-foreground">전월</dt><dd className="text-right">{won(r.prev)}</dd>
        <dt className="text-muted-foreground">당월</dt><dd className="text-right">{won(r.curr)}</dd>
        <dt className="text-muted-foreground">변동률</dt><dd className="text-right font-medium">{signedPct(r.rate)}</dd>
      </dl>
    </div>
  )
}
