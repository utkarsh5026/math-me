import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { PALETTE } from './ui'
import { R as SR } from './loopArt'
import { P, S } from './loopRope'
import { crossings, edgeEnds, type Step } from '../lib/loop'

/**
 * What Loop lays under and over its canvas (LoopStage.tsx): the candy-cane
 * tray, what a hint points at, "Yum!", the crossing ray after a solve, and the
 * words for each hint. The rope, gumdrops, sweets and candies are drawn by
 * loopShow.ts.
 */

export const YUM = ['Yum!', 'Sweet!', 'Tasty!', 'Nice!', 'Sugar!']
const HINT = PALETTE.sun

/** The centre of dot (r,c). */
export const xy = (r: number, c: number) => [P + c * S, P + r * S] as const
/** The centre of square (r,c). */
export const mid = (r: number, c: number) => [P + c * S + S / 2, P + r * S + S / 2] as const
export const viewW = (w: number) => w * S + 2 * P

/** The candy-cane frame and cream tray round a board. */
export function Tray({ dark, children, className = '' }: { dark: boolean; children: ReactNode; className?: string }) {
  const frame = dark
    ? `repeating-linear-gradient(45deg, ${PALETTE.pink[1]} 0 12px, #3a2050 12px 24px)`
    : `repeating-linear-gradient(45deg, ${PALETTE.pink[0]} 0 12px, #ffffff 12px 24px)`
  return (
    <div className={`rounded-[28px] p-2.5 ${className}`} style={{ background: frame, boxShadow: `0 6px 0 ${PALETTE.pink[1]}` }}>
      <div className="rounded-[20px]" style={{ background: dark ? '#2a1838' : '#fff6fa' }}>{children}</div>
    </div>
  )
}

/** A soft pulsing sun ring, for whatever a hint points at. */
export function HintRing({ x, y, r = SR + 6 }: { x: number; y: number; r?: number }) {
  const reduce = useReducedMotion()
  return (
    <motion.circle cx={x} cy={y} r={r} fill={HINT[0]} fillOpacity={0.35} stroke={HINT[1]} strokeWidth={2.5}
      initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={reduce ? { opacity: 1 } : { scale: [1, 1.12, 1], opacity: 1 }}
      transition={reduce ? undefined : { scale: { duration: 1.1, repeat: Infinity }, opacity: { duration: 0.2 } }} style={{ transformOrigin: `${x}px ${y}px` }} />
  )
}

/** A gap a hint points at: a dashed sun line that pulses, marked with a little rope or ✕ for what goes there. */
export function HintGap({ x1, y1, x2, y2, mark }: { x1: number; y1: number; x2: number; y2: number; mark: 'line' | 'cross' | 'remove' }) {
  const reduce = useReducedMotion()
  const mx = (x1 + x2) / 2, my = (y1 + y2) / 2
  return (
    <g pointerEvents="none">
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2} stroke={HINT[0]} strokeWidth={14} strokeLinecap="round" strokeOpacity={0.5}
        animate={reduce ? undefined : { strokeOpacity: [0.25, 0.65, 0.25] }} transition={{ duration: 1.1, repeat: Infinity }} />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={HINT[1]} strokeWidth={3} strokeDasharray="4 5" strokeLinecap="round" />
      {mark !== 'line' && <path d={`M${mx - 5} ${my - 5}L${mx + 5} ${my + 5}M${mx + 5} ${my - 5}L${mx - 5} ${my + 5}`} stroke={mark === 'remove' ? PALETTE.coral[1] : HINT[2]} strokeWidth={3} strokeLinecap="round" />}
    </g>
  )
}

/** "Yum!" rising off a sweet that just got happy. */
export function YumWord({ x, y, word }: { x: number; y: number; word: string }) {
  const reduce = useReducedMotion()
  return (
    <motion.g pointerEvents="none" initial={reduce ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.6 }} animate={{ opacity: 1, y: -22, scale: 1 }} exit={{ opacity: 0, y: -34 }}
      transition={{ type: 'spring', stiffness: 400, damping: 14 }} style={{ transformOrigin: `${x}px ${y}px` }}>
      <text x={x} y={y} textAnchor="middle" dominantBaseline="central" className="font-display" fontSize={17} fontWeight={800} fill={PALETTE.mint[1]} stroke="#fff" strokeWidth={4} paintOrder="stroke">{word}</text>
    </motion.g>
  )
}

/** After a solve: a ray from square (r,c) to the right edge, numbering each rope it crosses. Odd means inside. */
export function Ray({ r, c, w, h, marks }: { r: number; c: number; w: number; h: number; marks: ArrayLike<number> }) {
  const reduce = useReducedMotion()
  const [x0, y] = mid(r, c), x1 = viewW(w) - 4
  const hits = crossings(w, h, marks, r, c)
  const inside = hits.length % 2 === 1
  const dur = 0.25 + hits.length * 0.22
  // Keep the verdict pill inside the board.
  const px = Math.min(Math.max(x0, 66), viewW(w) - 66)
  const py = r === h - 1 ? y - 48 : y + 10
  return (
    <motion.g initial={{ opacity: 1 }} exit={{ opacity: 0 }} pointerEvents="none">
      <motion.line x1={x0} y1={y} x2={x1} y2={y} stroke={PALETTE.violet[0]} strokeWidth={4} strokeDasharray="2 7" strokeLinecap="round" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: dur, ease: 'linear' }} />
      <circle cx={x0} cy={y} r={6} fill={PALETTE.violet[0]} />
      {hits.map((cc, i) => {
        const hx = P + cc * S
        return (
          <motion.g key={cc} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.25 + i * 0.22, type: 'spring', stiffness: 600, damping: 14 }} style={{ transformOrigin: `${hx}px ${y - 18}px` }}>
            <circle cx={hx} cy={y - 18} r={11} fill={PALETTE.violet[0]} />
            <text x={hx} y={y - 18} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={800} fill="#fff" className="num">{i + 1}</text>
          </motion.g>
        )
      })}
      <motion.g initial={reduce ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: dur + 0.05 }}>
        <rect x={px - 62} y={py} width={124} height={26} rx={13} fill={inside ? PALETTE.mint[0] : PALETTE.coral[0]} />
        <text x={px} y={py + 13} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={800} fill={inside ? PALETTE.mint[2] : '#fff'}>
          {hits.length} {hits.length === 1 ? 'crossing' : 'crossings'}: {inside ? 'inside' : 'outside'}
        </text>
      </motion.g>
    </motion.g>
  )
}

/** The two ends of edge e in SVG units. */
export const edgeXY = (w: number, h: number, e: number) => {
  const [[r1, c1], [r2, c2]] = edgeEnds(w, h, e)
  const [x1, y1] = xy(r1, c1), [x2, y2] = xy(r2, c2)
  return { x1, y1, x2, y2 }
}

// ---------------------------------------------------------------------------
// Hints.
// ---------------------------------------------------------------------------

/** A hint is a rule step, a wrong mark to take back, or (when the rules are stuck) one piece of the answer. */
export type HintStep =
  | { kind: 'rule'; step: Step }
  | { kind: 'wrong'; edge: number; was: 'line' | 'cross' }
  | { kind: 'reveal'; edge: number; line: boolean }
export interface Hint { step: HintStep; level: 1 | 2 | 3 }

const word = (v: number) => `${v}`

/** What a hint says. `clueAt` gives the number on a square. */
export function hintText(h: Hint, clueAt: (cell: number) => number | null): string {
  const s = h.step
  if (s.kind === 'wrong') {
    if (h.level === 1) return s.was === 'line' ? 'One piece of rope is in the wrong place.' : 'One ✕ is on a gap the loop needs.'
    if (h.level === 2) return s.was === 'line' ? 'This piece of rope isn\'t part of the loop. Take it up.' : 'The loop goes through here. Swap the ✕ for rope.'
    return 'Fixed it for you.'
  }
  if (s.kind === 'reveal') {
    if (h.level === 1) return 'This board is a tough one. Try picturing a rope on a gap and follow where it must go. Hold again for a peek.'
    if (h.level === 2) return s.line ? 'The loop runs along this gap.' : 'The loop never touches this gap.'
    return s.line ? 'Drawn it in for you.' : 'Crossed it off for you.'
  }
  const { why, mark } = s.step
  const v = 'cell' in why && why.cell !== null ? clueAt(why.cell) : null
  const what = mark === 1 ? 'rope' : '✕'
  if (h.level === 3) return mark === 1 ? 'Drawn in for you.' : 'Crossed off for you.'
  switch (why.kind) {
    case 'full':
      return h.level === 1 ? 'Look for a sweet that already has all its sides.' : `This ${word(v!)} already has ${v} ${v === 1 ? 'rope' : 'ropes'}, so its other sides get ✕.`
    case 'needs':
      return h.level === 1 ? 'Look for a sweet that needs every side it has left.' : `This ${word(v!)} needs ${v} ${v === 1 ? 'side' : 'sides'} and has only that many still open, so they all get rope.`
    case 'busy':
      return h.level === 1 ? 'Look for a gumdrop that already holds two ropes.' : 'This gumdrop already holds two ropes. A third would make a branch, so ✕ the rest.'
    case 'dead':
      return h.level === 1 ? 'Look for a gumdrop with only one open side.' : 'A rope could get into this gumdrop but never out again. ✕ its last side.'
    case 'onward':
      return h.level === 1 ? 'Look for a rope that has only one way to go on.' : 'A rope comes into this gumdrop and has only one way on, so it goes there.'
    case 'early':
      return h.level === 1 ? 'Look for a gap that would close a small loop.' : 'Rope here would close a loop while some sweets still disagree. One loop has to do it all, so ✕ it.'
    case 'try':
      return h.level === 1 ? 'Pick a gap and ask "what if?". One of them leads straight to trouble.'
        : `Picture ${mark === 1 ? 'a ✕' : 'rope'} on this gap: follow the easy steps and ${why.cell !== null ? 'this sweet' : why.dot !== null ? 'this gumdrop' : 'a loop'} goes wrong. So it gets ${what}.`
  }
}
