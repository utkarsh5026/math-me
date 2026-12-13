import { motion } from 'motion/react'
import { PALETTE } from './ui'

/** The Dots colours, one per wedge, clockwise from the top: candy faces and their darker sides from PALETTE. */
export const DOT_COLOURS = (['coral', 'orange', 'sun', 'mint', 'sky', 'violet'] as const).map(t => ({ face: PALETTE[t][0], side: PALETTE[t][1] }))
export const DOT_NAMES = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] as const

/** A regular k-gon, pointy side up, radius r around (0, 0). */
const corners = (k: number, r: number) => Array.from({ length: k }, (_, i) => {
  const a = -Math.PI / 2 + (2 * Math.PI * i) / k
  return [r * Math.cos(a), r * Math.sin(a)] as const
})
type Pts = readonly (readonly [number, number])[]
const points = (v: Pts, dy = 0) => v.map(([x, y]) => `${x.toFixed(2)},${(y + dy).toFixed(2)}`).join(' ')
const wedge = (v: Pts, i: number) => {
  const a = v[i], b = v[(i + 1) % v.length]
  return `M0 0 L${a[0].toFixed(2)} ${a[1].toFixed(2)} L${b[0].toFixed(2)} ${b[1].toFixed(2)} Z`
}

/** Where wedge c's middle sits, as a fraction of the prism's width and height (for sparks over it). */
export function wedgeCentre(k: number, c: number): [number, number] {
  const v = corners(k, 44), a = v[c], b = v[(c + 1) % k]
  return [(50 + (a[0] + b[0]) / 3) / 100, (50 + (a[1] + b[1]) / 3) / 108]
}

/**
 * A Dots card or the big prism: a k-sided tile cut into k wedges, one per colour, with a
 * wedge filled when the colour is there. With `animated`, wedges spring in and out as
 * the mask changes (the big prism). `ring` outlines the tile (picked card).
 */
export function Prism({ k, mask, size, ring, animated, side = 'rgba(28, 16, 80, 0.45)' }: { k: number; mask: number; size: number; ring?: string; animated?: boolean; side?: string }) {
  const v = corners(k, 44)
  const on = (c: number) => ((mask >> c) & 1) === 1
  const ink = { stroke: 'var(--color-card)', strokeWidth: 4, strokeLinejoin: 'round' as const }
  return (
    <svg viewBox="-50 -50 100 108" width={size} height={size * 1.08} aria-hidden="true" className="overflow-visible">
      <polygon points={points(v, 7)} style={{ fill: side, stroke: side }} strokeWidth={8} strokeLinejoin="round" />
      <polygon points={points(v)} style={{ fill: 'var(--color-card)', stroke: ring ?? 'var(--color-card)' }} strokeWidth={ring ? 9 : 8} strokeLinejoin="round" />
      {v.map((_, c) => <path key={`s${c}`} d={wedge(v, c)} style={{ fill: 'var(--color-soft)', stroke: 'var(--color-card)' }} strokeWidth={4} strokeLinejoin="round" />)}
      {v.map((_, c) => animated
        ? <motion.path key={c} d={wedge(v, c)} style={{ fill: DOT_COLOURS[c].face, ...ink }} initial={false}
            animate={{ scale: on(c) ? 1 : 0, opacity: on(c) ? 1 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 20 }} />
        : on(c) && <path key={c} d={wedge(v, c)} style={{ fill: DOT_COLOURS[c].face, ...ink }} />)}
    </svg>
  )
}
