import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { PALETTE } from './ui'
import { crossings, edgeEnds, type Step } from '../lib/loop'

/**
 * The candy shop look for Loop, shared by the page and its How to play:
 * strawberry licorice rope, gumdrop dots, round sweets for the numbers,
 * candies for the jar, sprinkles, and the words for each hint.
 */

/** Square size and padding in SVG units. */
export const S = 60
export const P = 26
/** Sweet radius: leaves 10 units of tray between a sweet and the rope on every side. */
export const SR = 14

export type Trio = readonly [string, string, string]
export const ROPE: Trio = PALETTE.pink
export const SOUR: Trio = PALETTE.lime
export const RAINBOW: Trio[] = [PALETTE.pink, PALETTE.orange, PALETTE.sun, PALETTE.mint, PALETTE.sky, PALETTE.violet]
export const YUM = ['Yum!', 'Sweet!', 'Tasty!', 'Nice!', 'Sugar!']
const SPRINKLE = [PALETTE.pink[0], PALETTE.sky[0], PALETTE.sun[0], PALETTE.mint[0], PALETTE.violet[0], PALETTE.orange[0]]
const HINT = PALETTE.sun

/** The centre of dot (r,c). */
export const xy = (r: number, c: number) => [P + c * S, P + r * S] as const
/** The centre of square (r,c). */
export const mid = (r: number, c: number) => [P + c * S + S / 2, P + r * S + S / 2] as const
export const viewW = (w: number) => w * S + 2 * P

/** A small stable "random" number from a few integers, so sprinkles stay put between renders. */
const hash = (...n: number[]) => { let x = 2166136261; for (const v of n) x = Math.imul(x ^ (v + 97), 16777619); return ((x >>> 0) % 1000) / 1000 }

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

/** Twisted licorice from (x1,y1) to (x2,y2): a darker underside, the rope, twist bands and a shine. Springs fat as it lands. */
export function Rope({ x1, y1, x2, y2, col = ROPE }: { x1: number; y1: number; x2: number; y2: number; col?: Trio }) {
  const reduce = useReducedMotion()
  const fat = { type: 'spring' as const, stiffness: 600, damping: 11 }
  const init = reduce ? false : { pathLength: 0, strokeWidth: 4 }
  return (
    <g pointerEvents="none">
      <motion.line x1={x1} y1={y1 + 3} x2={x2} y2={y2 + 3} strokeLinecap="round" initial={init} animate={{ pathLength: 1, strokeWidth: 10, stroke: col[1] }} transition={{ pathLength: { duration: 0.09 }, strokeWidth: fat }} />
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2} strokeLinecap="round" initial={init} animate={{ pathLength: 1, strokeWidth: 10, stroke: col[0] }} transition={{ pathLength: { duration: 0.09 }, strokeWidth: fat }} />
      <motion.line x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(255,255,255,.3)" strokeWidth={10} strokeDasharray="3 7" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.09 }} />
      <motion.line x1={x1} y1={y1 - 2} x2={x2} y2={y2 - 2} stroke="rgba(255,255,255,.55)" strokeWidth={2} strokeLinecap="round" strokeDasharray="5 11" initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.09 }} />
    </g>
  )
}

/** A ✕ between two dots: two crossed lilac sprinkles that spin in. */
export function Cross({ x, y, dark }: { x: number; y: number; dark: boolean }) {
  const reduce = useReducedMotion()
  const col = dark ? PALETTE.lilac[1] : PALETTE.lilac[0]
  return (
    <motion.g initial={reduce ? false : { scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }} style={{ transformOrigin: `${x}px ${y}px` }} pointerEvents="none">
      <path d={`M${x - 6} ${y - 6}L${x + 6} ${y + 6}M${x + 6} ${y - 6}L${x - 6} ${y + 6}`} stroke={col} strokeWidth={4.5} strokeLinecap="round" />
    </motion.g>
  )
}

/** A gumdrop dot: squishes whenever a rope arrives or leaves, turns strawberry with a rope through it, pulses coral with three. */
export function Gumdrop({ x, y, deg, col, dark, glow = false }: { x: number; y: number; deg: number; col: Trio | null; dark: boolean; glow?: boolean }) {
  const reduce = useReducedMotion()
  const bad = deg > 2
  const face = bad ? PALETTE.coral[0] : col ? col[0] : dark ? '#4a3a6a' : '#e6dbff'
  const side = bad ? PALETTE.coral[1] : col ? col[1] : dark ? '#1c1030' : '#c4b2f2'
  const dome = (dy: number) => `M${x - 6} ${y + 4 + dy}Q${x - 6} ${y - 6 + dy} ${x} ${y - 6 + dy}Q${x + 6} ${y - 6 + dy} ${x + 6} ${y + 4 + dy}Z`
  return (
    <g pointerEvents="none">
      {glow && <HintRing x={x} y={y} r={13} />}
      <motion.g key={deg} style={{ transformOrigin: `${x}px ${y + 5}px` }}
        initial={reduce || deg === 0 ? false : { scaleX: 1.35, scaleY: 0.65 }}
        animate={bad && !reduce ? { scaleX: [1, 1.3, 1], scaleY: [1, 1.3, 1] } : { scaleX: 1, scaleY: 1 }}
        transition={bad && !reduce ? { duration: 0.6, repeat: Infinity } : { type: 'spring', stiffness: 700, damping: 10 }}>
        <path d={dome(2.5)} fill={side} />
        <path d={dome(0)} fill={face} />
        <circle cx={x - 2} cy={y - 2.5} r={1.3} fill="#fff" opacity={0.85} />
      </motion.g>
    </g>
  )
}

/** A soft pulsing sun ring, for whatever a hint points at. */
function HintRing({ x, y, r }: { x: number; y: number; r: number }) {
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

export type SweetState = 'met' | 'over' | 'open'

/** A number on a round sweet. Happy (mint, smile, a hop) when met; grumpy (coral, frown, a wobble) when over. */
export function Sweet({ x, y, v, state, dark, hidden = false, glow = false }: { x: number; y: number; v: number; state: SweetState; dark: boolean; hidden?: boolean; glow?: boolean }) {
  const reduce = useReducedMotion()
  const [face, side, ink] = state === 'met' ? PALETTE.mint : state === 'over' ? PALETTE.coral : [dark ? '#3a2a58' : '#ffffff', dark ? '#1c1030' : '#e4d8fb', 'var(--color-ink)']
  const anim = hidden ? { scale: 0, opacity: 0 }
    : reduce ? { scale: 1, opacity: 1 }
    : state === 'met' ? { y: [0, -7, 0], rotate: [0, -8, 8, 0], scale: 1, opacity: 1 }
    : state === 'over' ? { x: [0, -4, 4, -3, 3, 0], rotate: [0, 6, -6, 0], scale: 1, opacity: 1 }
    : { scale: 1, opacity: 1 }
  const cy = y - 1.5
  const faced = state !== 'open'
  return (
    <g pointerEvents="none">
      {glow && !hidden && <HintRing x={x} y={cy} r={SR + 6} />}
      <motion.g key={state} animate={anim} transition={{ duration: hidden ? 0.2 : 0.42 }} style={{ transformOrigin: `${x}px ${y}px` }}>
        <circle cx={x} cy={cy + 3} r={SR} fill={side} />
        <circle cx={x} cy={cy} r={SR} fill={face} />
        {!faced && <circle cx={x} cy={cy} r={SR - 3.5} fill="none" stroke={dark ? 'rgba(255,255,255,.14)' : PALETTE.pink[0]} strokeOpacity={dark ? 1 : 0.35} strokeWidth={1.5} strokeDasharray="3 4" />}
        <text x={x} y={faced ? cy - 2.5 : cy} textAnchor="middle" dominantBaseline="central" className="num font-display" fontSize={faced ? 15 : 18} fontWeight={700} fill={ink}>{v}</text>
        {state === 'met' && <path d={`M${x - 4} ${cy + 6}q4 3 8 0`} stroke={ink} strokeWidth={1.8} strokeLinecap="round" fill="none" />}
        {state === 'over' && <path d={`M${x - 4} ${cy + 8}q4 -3 8 0`} stroke={ink} strokeWidth={1.8} strokeLinecap="round" fill="none" />}
        {state === 'met' && !reduce && !hidden && <SprinkleBurst x={x} y={cy} />}
      </motion.g>
    </g>
  )
}

/** One candy for the jar. Every candy is the same round size, so the jar reads as a tidy grid; only the pattern on top changes. */
export function Candy({ x, y, kind, color, delay, bump }: { x: number; y: number; kind: number; color: Trio; delay: number; bump: number }) {
  const reduce = useReducedMotion()
  const [face, side] = color
  const star = Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, rr = i % 2 ? 2.8 : 6.5; return `${x + Math.cos(a) * rr},${y + Math.sin(a) * rr}` }).join(' ')
  const top = kind === 0
    ? <path d={`M${x} ${y}m-1.5 0a1.5 1.5 0 1 1 3 0a4 4 0 1 1 -7 0a6.5 6.5 0 1 1 12 0`} stroke="#fff" strokeWidth={2} fill="none" opacity={0.8} strokeLinecap="round" />
    : kind === 1
    ? <circle cx={x} cy={y} r={6.5} fill="none" stroke="#fff" strokeWidth={2.2} opacity={0.8} />
    : kind === 2
    ? <polygon points={star} fill="#fff" opacity={0.85} strokeLinejoin="round" />
    : <>{[[-4, -3], [4, -3], [0, 4]].map(([dx, dy]) => <circle key={`${dx},${dy}`} cx={x + dx} cy={y + dy} r={2} fill="#fff" opacity={0.85} />)}</>
  return (
    <motion.g key={bump} pointerEvents="none" style={{ transformOrigin: `${x}px ${y}px` }}
      initial={reduce ? false : bump ? { scale: 1 } : { scale: 0, rotate: -50 }}
      animate={bump && !reduce ? { scale: [1, 1.2, 1], rotate: [0, -10, 10, 0] } : { scale: 1, rotate: 0 }}
      transition={bump ? { duration: 0.35 } : { type: 'spring', stiffness: 520, damping: 13, delay }}>
      <circle cx={x} cy={y + 3} r={SR} fill={side} />
      <circle cx={x} cy={y} r={SR} fill={face} />
      {top}
    </motion.g>
  )
}

/** Sprinkles that puff out of a gumdrop when a rope reaches it. */
export function SprinklePuff({ x, y, seed }: { x: number; y: number; seed: number }) {
  return (
    <g pointerEvents="none">
      {Array.from({ length: 5 }, (_, i) => {
        const a = hash(seed, i) * Math.PI * 2, dist = 14 + hash(seed, i, 1) * 10
        return (
          <motion.rect key={i} x={x - 3.5} y={y - 1.25} width={7} height={2.5} rx={1.25} fill={SPRINKLE[(seed + i) % SPRINKLE.length]}
            initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }} animate={{ x: Math.cos(a) * dist, y: Math.sin(a) * dist, opacity: 0, rotate: 200 }}
            transition={{ duration: 0.5, ease: 'easeOut' }} style={{ transformOrigin: `${x}px ${y}px` }} />
        )
      })}
    </g>
  )
}

/** A ring of sprinkles when a sweet becomes happy. */
function SprinkleBurst({ x, y }: { x: number; y: number }) {
  return (
    <g>
      {Array.from({ length: 8 }, (_, i) => {
        const a = (i * Math.PI) / 4
        return (
          <motion.rect key={i} x={x - 3.5} y={y - 1.25} width={7} height={2.5} rx={1.25} fill={SPRINKLE[i % SPRINKLE.length]}
            initial={{ x: 0, y: 0, opacity: 1, rotate: (a * 180) / Math.PI }} animate={{ x: Math.cos(a) * 30, y: Math.sin(a) * 30, opacity: 0, rotate: (a * 180) / Math.PI }}
            transition={{ duration: 0.45, ease: 'easeOut' }} style={{ transformOrigin: `${x}px ${y}px` }} />
        )
      })}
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

/** A gumball rolling once round the loop, through `path` (dots in order), in `lap` seconds. */
export function Gumball({ path, lap }: { path: [number, number][]; lap: number }) {
  const pts = [...path, path[0]].map(p => xy(p[0], p[1]))
  return (
    <motion.g pointerEvents="none" initial={{ x: pts[0][0], y: pts[0][1], opacity: 1 }}
      animate={{ x: pts.map(p => p[0]), y: pts.map(p => p[1]), opacity: [1, 1, 0] }}
      transition={{ duration: lap, ease: 'linear', opacity: { duration: lap + 0.2, times: [0, 0.9, 1] } }}>
      <motion.g animate={{ rotate: 720 }} transition={{ duration: lap, ease: 'linear' }}>
        <circle r={11} fill={PALETTE.sun[0]} />
        <path d="M-11 0a11 11 0 0 0 22 0" fill={PALETTE.coral[0]} />
        <circle cx={-4} cy={-4} r={3} fill="#fff" opacity={0.8} />
      </motion.g>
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
