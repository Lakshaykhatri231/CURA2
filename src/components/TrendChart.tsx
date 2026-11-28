import { useState } from 'react'
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { LineChart as LineIcon, Table2 } from 'lucide-react'
import type { ChartSpec } from '@/services/historyAssistant'
import { formatDate } from '@/utils/dates'
import { cn } from '@/utils/cn'

function ChartTooltip({ active, payload, spec }: { active?: boolean; payload?: readonly { payload?: unknown }[]; spec: ChartSpec }) {
  if (!active || !payload?.length) return null
  const row = payload[0]!.payload as Record<string, string | number>
  return (
    <div className="rounded-md border border-line bg-surface px-3 py-2 text-[12.5px] shadow-soft">
      <div className="mb-1 font-medium text-ink">{formatDate(String(row.date))}</div>
      {spec.series.map((s) => (
        <div key={s.key} className="flex items-center gap-2 text-ink-2">
          <span className="inline-block h-0.5 w-3 rounded-full" style={{ background: s.color }} />
          <span>{s.label}</span>
          <span className="tabular ml-auto pl-4 font-medium text-ink">
            {row[s.key]} {spec.unit}
          </span>
        </div>
      ))}
    </div>
  )
}

export function TrendChart({ spec, height = 200, className }: { spec: ChartSpec; height?: number; className?: string }) {
  const [view, setView] = useState<'chart' | 'table'>('chart')
  const values = spec.data.flatMap((d) => spec.series.map((s) => Number(d[s.key])))
  if (spec.reference) values.push(spec.reference.value)
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = Math.max(max - min, 1)
  const steps = [0.2, 0.5, 1, 2, 5, 10, 20, 25, 50, 100]
  let domain: [number, number] = [min, max]
  let ticks: number[] = []
  for (const step of steps) {
    domain = [Math.floor((min - span * 0.12) / step) * step, Math.ceil((max + span * 0.12) / step) * step]
    ticks = []
    for (let t = domain[0]; t <= domain[1] + 1e-9; t += step) ticks.push(Math.round(t * 10) / 10)
    if (ticks.length <= 6) break
  }
  const lastIndex = spec.data.length - 1

  return (
    <figure className={cn('rounded-lg border border-line bg-surface', className)}>
      <figcaption className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-[13px] font-medium text-ink">
            {spec.title} <span className="font-normal text-muted">({spec.unit})</span>
          </span>
          {spec.series.length > 1 && (
            <ul className="flex items-center gap-3 text-[12px] text-ink-2" aria-label="Legend">
              {spec.series.map((s) => (
                <li key={s.key} className="flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-3.5 rounded-full" style={{ background: s.color }} aria-hidden="true" />
                  {s.label}
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex rounded-md border border-line p-0.5" role="tablist" aria-label="Chart view">
          {(['chart', 'table'] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={cn('rounded-[5px] p-1 text-muted transition-colors', view === v ? 'bg-sunken text-ink' : 'hover:text-ink')}
              aria-label={v === 'chart' ? 'Show chart' : 'Show table'}
            >
              {v === 'chart' ? <LineIcon className="size-3.5" /> : <Table2 className="size-3.5" />}
            </button>
          ))}
        </div>
      </figcaption>

      {view === 'chart' ? (
        <div className="px-1 pb-2 pt-3" style={{ height }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={spec.data} margin={{ top: 8, right: 40, bottom: 0, left: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--color-line)" strokeDasharray="2 4" />
              <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--color-line-strong)' }} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} tickMargin={8} minTickGap={16} />
              <YAxis domain={domain} ticks={ticks} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: 'var(--color-muted)' }} width={40} />
              {spec.reference && (
                <ReferenceLine
                  y={spec.reference.value}
                  stroke="var(--color-faint)"
                  strokeDasharray="4 4"
                  label={{ value: spec.reference.label, position: 'insideTopLeft', fontSize: 10.5, fill: 'var(--color-muted)' }}
                />
              )}
              <Tooltip
                cursor={{ stroke: 'var(--color-line-strong)', strokeWidth: 1 }}
                content={(p) => <ChartTooltip active={p.active} payload={p.payload as readonly { payload?: unknown }[]} spec={spec} />}
                isAnimationActive={false}
              />
              {spec.series.map((s) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.label}
                  stroke={s.color}
                  strokeWidth={2}
                  dot={{ r: 4, fill: s.color, stroke: 'var(--color-surface)', strokeWidth: 2 }}
                  activeDot={{ r: 5.5, fill: s.color, stroke: 'var(--color-surface)', strokeWidth: 2 }}
                  isAnimationActive
                  animationDuration={700}
                  label={(props: { x?: unknown; y?: unknown; index?: number; value?: unknown }) =>
                    props.index === lastIndex ? (
                      <text x={Number(props.x) + 10} y={Number(props.y) + 4} fontSize={11.5} fill="var(--color-ink-2)" fontWeight={500}>
                        {String(props.value)}
                      </text>
                    ) : (
                      <g />
                    )
                  }
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <div className="max-h-[260px] overflow-auto scrollbar-thin">
          <table className="w-full text-[12.5px]">
            <thead className="sticky top-0 bg-paper text-left text-muted">
              <tr>
                <th className="px-4 py-2 font-medium">Date</th>
                {spec.series.map((s) => (
                  <th key={s.key} className="px-4 py-2 text-right font-medium">
                    {s.label} ({spec.unit})
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {spec.data.map((d) => (
                <tr key={String(d.date)} className="border-t border-line">
                  <td className="px-4 py-1.5 text-ink-2">{formatDate(String(d.date))}</td>
                  {spec.series.map((s) => (
                    <td key={s.key} className="tabular px-4 py-1.5 text-right text-ink">
                      {d[s.key]}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </figure>
  )
}
