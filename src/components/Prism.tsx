import { PALETTE } from './ui'

/** The Dots colours, one per wedge, clockwise from the top: candy faces and their darker sides from PALETTE. */
export const DOT_COLOURS = (['coral', 'orange', 'sun', 'mint', 'sky', 'violet'] as const).map(t => ({ face: PALETTE[t][0], side: PALETTE[t][1] }))
export const DOT_NAMES = ['red', 'orange', 'yellow', 'green', 'blue', 'purple'] as const

type Line = readonly ['M' | 'L' | 'C', ...number[]]
/**
 * A shape for every colour, so nobody has to tell the colours apart: each is
 * its name and its outline round (0, 0), one unit each way. The canvas in
 * dotsArt.ts draws the same lines.
 */
export const SHAPES: readonly { name: string; lines: readonly Line[] }[] = [
  { name: 'heart', lines: [['M', 0, 0.92], ['C', -1.5, -0.05, -0.85, -1.2, 0, -0.42], ['C', 0.85, -1.2, 1.5, -0.05, 0, 0.92]] },
  { name: 'triangle', lines: [['M', 0, -1], ['L', 1.02, 0.78], ['L', -1.02, 0.78]] },
  { name: 'star', lines: Array.from({ length: 10 }, (_, j) => { const a = -Math.PI / 2 + (j * Math.PI) / 5, q = j % 2 ? 0.52 : 1.12; return [j ? 'L' : 'M', Math.cos(a) * q, Math.sin(a) * q] as const }) },
  { name: 'square', lines: [['M', -0.82, -0.82], ['L', 0.82, -0.82], ['L', 0.82, 0.82], ['L', -0.82, 0.82]] },
  { name: 'drop', lines: [['M', 0, -1.15], ['C', 0.35, -0.5, 0.85, -0.1, 0.85, 0.3], ['C', 0.85, 0.77, 0.47, 1.15, 0, 1.15], ['C', -0.47, 1.15, -0.85, 0.77, -0.85, 0.3], ['C', -0.85, -0.1, -0.35, -0.5, 0, -1.15]] },
  { name: 'moon', lines: [['M', 0.482, -0.813], ['C', 0.067, -1.11, -0.505, -1.047, -0.845, -0.667], ['C', -1.185, -0.287, -1.185, 0.287, -0.845, 0.667], ['C', -0.505, 1.047, 0.067, 1.11, 0.482, 0.813], ['C', -0.006, 0.271, -0.006, -0.271, 0.482, -0.813]] },
]
/** A colour in words, with its shape: "red heart". */
export const dotName = (c: number) => `${DOT_NAMES[c]} ${SHAPES[c].name}`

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
const outline = (i: number, r: number) => `${SHAPES[i].lines.map(([op, ...n]) => op + n.map(x => (x * r).toFixed(2)).join(' ')).join(' ')} Z`

/** A Dots card: a k-sided tile cut into k wedges, one per colour, filled where the colour is there, with that colour's shape on it. */
export function Prism({ k, mask, size }: { k: number; mask: number; size: number }) {
  const v = corners(k, 44), far = 44 * (0.62 * Math.cos(Math.PI / k) + 0.05)
  return (
    <svg viewBox="-50 -50 100 108" width={size} height={size * 1.08} aria-hidden="true" className="overflow-visible">
      <polygon points={points(v, 7)} fill="#b9a3d6" stroke="#b9a3d6" strokeWidth={8} strokeLinejoin="round" />
      <polygon points={points(v)} fill="#fff" stroke="#fff" strokeWidth={8} strokeLinejoin="round" />
      {v.map((_, c) => {
        const on = ((mask >> c) & 1) === 1, a = -Math.PI / 2 + (2 * Math.PI * (c + 0.5)) / k
        return (
          <g key={c}>
            <path d={wedge(v, c)} fill={on ? DOT_COLOURS[c].face : '#f0eafa'} stroke="#fff" strokeWidth={4} strokeLinejoin="round" />
            {on && <path d={outline(c, 6)} transform={`translate(${(Math.cos(a) * far).toFixed(2)} ${(Math.sin(a) * far).toFixed(2)})`} fill="#fff" stroke={DOT_COLOURS[c].side} strokeOpacity={0.75} strokeWidth={3} strokeLinejoin="round" paintOrder="stroke" />}
          </g>
        )
      })}
    </svg>
  )
}
