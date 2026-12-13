import { useState } from 'react'

/** Single-series line chart with a crosshair + tooltip. One series, so no legend. */
export function LineChart({ points, format, label }: { points: { x: string; y: number; note?: string }[]; format: (y: number) => string; label: string }) {
  const [hover, setHover] = useState<number | null>(null)
  const W = 640, H = 200, P = { l: 36, r: 12, t: 12, b: 24 }
  if (points.length < 2) return <p className="py-10 text-center text-sm text-muted">Play at least two sessions to see a trend.</p>
  const ys = points.map(p => p.y)
  const max = Math.max(...ys) * 1.1 || 1
  const x = (i: number) => P.l + (i / (points.length - 1)) * (W - P.l - P.r)
  const y = (v: number) => H - P.b - (v / max) * (H - P.t - P.b)
  const ticks = [0, max / 2, max].map(v => Math.round(v))
  const path = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join('')
  const best = ys.indexOf(Math.max(...ys))
  const last = points.length - 1
  const h = hover !== null ? points[hover] : null

  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={label}
        onMouseLeave={() => setHover(null)}
        onMouseMove={e => {
          const r = e.currentTarget.getBoundingClientRect()
          const px = ((e.clientX - r.left) / r.width) * W
          const i = Math.round(((px - P.l) / (W - P.l - P.r)) * (points.length - 1))
          setHover(Math.max(0, Math.min(last, i)))
        }}>
        {ticks.map(t => (
          <g key={t}>
            <line x1={P.l} x2={W - P.r} y1={y(t)} y2={y(t)} stroke="var(--color-line)" strokeWidth={1} />
            <text x={P.l - 6} y={y(t) + 4} textAnchor="end" className="fill-muted text-[10px]">{t}</text>
          </g>
        ))}
        <path d={path} fill="none" stroke="var(--color-chart)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {/* Label the best point and the latest point; if they are close, label only one. */}
        {(best === last || last - best < points.length * 0.15 ? [last] : [best, last]).map(i => (
          <g key={i}>
            <circle cx={x(i)} cy={y(points[i].y)} r={4} fill="var(--color-chart)" className="stroke-card" strokeWidth={2} />
            <text x={Math.min(x(i), W - P.r - 4)} y={y(points[i].y) - 9} textAnchor={i === last ? 'end' : 'middle'} className="fill-ink text-[11px]">{i === best ? `best ${format(points[i].y)}` : `latest ${format(points[i].y)}`}</text>
          </g>
        ))}
        {hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={H - P.b} stroke="var(--color-muted)" strokeWidth={1} strokeDasharray="3 3" />
            <circle cx={x(hover)} cy={y(points[hover].y)} r={5} fill="var(--color-chart)" className="stroke-card" strokeWidth={2} />
          </g>
        )}
        <rect x={P.l} y={P.t} width={W - P.l - P.r} height={H - P.t - P.b} fill="transparent" />
      </svg>
      {h && hover !== null && (
        <div className="pointer-events-none absolute top-0 rounded-lg border border-line bg-card font-bold px-3 py-2 text-xs shadow-lg"
          style={{ left: `${(x(hover) / W) * 100}%`, transform: `translateX(${hover > last / 2 ? '-105%' : '5%'})` }}>
          <div className="text-muted">{h.x}</div>
          <div className="num text-sm text-ink">{format(h.y)}</div>
          {h.note && <div className="text-muted">{h.note}</div>}
        </div>
      )}
    </div>
  )
}

/** Horizontal bars, one series. Value labels on every bar are fine here: few bars, one number each. */
export function Bars({ rows, format }: { rows: { label: string; value: number; note?: string }[]; format: (v: number) => string }) {
  const [hover, setHover] = useState<number | null>(null)
  const max = Math.max(...rows.map(r => r.value), 1)
  return (
    <div className="space-y-2.5">
      {rows.map((r, i) => (
        <div key={r.label} className="relative grid grid-cols-[7rem_1fr_4rem] items-center gap-3 text-sm" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
          <span className="font-bold text-muted">{r.label}</span>
          <div className="h-4 rounded-r-full bg-soft">
            <div className="h-full rounded-r-full" style={{ width: `${(r.value / max) * 100}%`, background: 'var(--color-chart)', opacity: hover === null || hover === i ? 1 : 0.5 }} />
          </div>
          <span className="num text-right">{format(r.value)}</span>
          {hover === i && r.note && (
            <div className="pointer-events-none absolute -top-9 left-28 z-10 rounded-lg border border-line bg-card font-bold px-3 py-1.5 text-xs shadow-lg">{r.note}</div>
          )}
        </div>
      ))}
    </div>
  )
}

/** Activity calendar: one cell per day, sequential shading by sessions played. */
export function Activity({ counts, weeks = 16 }: { counts: Record<string, number>; weeks?: number }) {
  const [hover, setHover] = useState<string | null>(null)
  const today = new Date()
  const start = new Date(today)
  start.setDate(today.getDate() - today.getDay() - (weeks - 1) * 7)
  const days: string[] = []
  for (let d = new Date(start); d <= today; d.setDate(d.getDate() + 1)) {
    days.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`)
  }
  const shade = (n: number) => (n === 0 ? 'var(--color-line)' : `color-mix(in oklab, var(--color-chart) ${[0, 40, 65, 85, 100][Math.min(n, 4)]}%, var(--color-card))`)
  return (
    <div>
      <div className="grid grid-flow-col grid-rows-7 gap-1" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(0, 1fr))` }}>
        {days.map(d => (
          <div key={d} title={`${d}: ${counts[d] ?? 0} session${counts[d] === 1 ? '' : 's'}`}
            onMouseEnter={() => setHover(d)} onMouseLeave={() => setHover(null)}
            className="aspect-square max-h-4 rounded-[3px]" style={{ background: shade(counts[d] ?? 0), outline: hover === d ? '1px solid var(--color-ink)' : undefined }} />
        ))}
      </div>
      <div className="mt-2 flex items-center justify-between text-xs text-muted">
        <span className="num">{hover ? `${hover}: ${counts[hover] ?? 0} session${counts[hover] === 1 ? '' : 's'}` : `Last ${weeks} weeks`}</span>
        <span className="flex items-center gap-1">Less {[0, 1, 2, 3, 4].map(n => <span key={n} className="inline-block size-3 rounded-[3px]" style={{ background: shade(n) }} />)} More</span>
      </div>
    </div>
  )
}
