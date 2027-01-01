import { motion } from 'motion/react'
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Icon } from './icons'
import type { Step, Twist } from '../lib/mines'
import { POP_AT } from '../lib/minesDig'

/**
 * What Mines has round its garden (MinesStage.tsx), shared by the page and its
 * How to play: the hearts, the rule card, the rings for hints and the proof,
 * how a cell is pressed, and the words for each deduction.
 */

export const TWIST: Record<Twist, { name: string; rule: string }> = {
  classic: { name: 'Plain rules', rule: 'Each number counts the mines in the 8 cells around it.' },
  touch: { name: 'All mines touch', rule: 'The mines form one group: every mine touches another, corners count.' },
  loners: { name: 'No mines touch', rule: 'No two mines sit next to each other, not even at a corner.' },
  nothree: { name: 'No three in a row', rule: 'Never three mines in a straight line: across, down or diagonal.' },
}

// ---------------------------------------------------------------------------
// Pictures.
// ---------------------------------------------------------------------------
export function Pennant({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 3v18" stroke="#2a1f5c" strokeWidth={2.4} strokeLinecap="round" />
    <path d="M8 4l11 4-11 4z" fill="#ff6b6b" stroke="#d64545" strokeWidth={1.2} strokeLinejoin="round" />
    <path d="M4.5 21h6" stroke="#2a1f5c" strokeWidth={2.4} strokeLinecap="round" />
  </svg>
}

/** A ring over a cell for hints and the proof replay. */
export function Glow({ role }: { role: 'why' | 'safe' | 'mine' | null }) {
  if (!role) return null
  const c = role === 'why' ? '#ffc83d' : role === 'safe' ? '#22c493' : '#ff6b6b'
  return <motion.span aria-hidden className="pointer-events-none absolute -inset-0.5 z-10 rounded-xl" style={{ boxShadow: `0 0 0 3px ${c}` }}
    initial={{ opacity: 0, scale: 1.15 }} animate={{ opacity: [1, 0.55, 1], scale: 1 }} transition={{ opacity: { repeat: Infinity, duration: 1.1 }, scale: { type: 'spring', stiffness: 500, damping: 22 } }} />
}
export function ProofNum({ n }: { n: number | null }) {
  if (n == null) return null
  return <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="num absolute -right-1 -top-1 z-20 grid size-4 place-items-center rounded-full bg-sun text-[10px] font-bold text-deep">{n}</motion.span>
}


export function MiniRule({ twist, size = 40 }: { twist: Twist; size?: number }) {
  const c = (x: number, y: number) => [6 + x * 11, 6 + y * 11] as const
  const dot = (x: number, y: number, k: string) => { const [cx, cy] = c(x, y); return <circle key={k} cx={cx} cy={cy} r={3.6} fill="currentColor" /> }
  const cells = [0, 1, 2].flatMap(y => [0, 1, 2].map(x => <rect key={`${x}${y}`} x={1 + x * 11} y={1 + y * 11} width={10} height={10} rx={2.5} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeWidth={1.2} />))
  let marks: ReactNode = null
  if (twist === 'classic') marks = <><text x={17} y={20.5} textAnchor="middle" fontSize={9} fontWeight={800} fill="currentColor">2</text>{dot(0, 0, 'a')}{dot(2, 2, 'b')}</>
  if (twist === 'touch') marks = <><path d={`M${c(0, 0)} L${c(1, 1)} L${c(2, 1)}`} stroke="currentColor" strokeWidth={2} strokeLinecap="round" />{dot(0, 0, 'a')}{dot(1, 1, 'b')}{dot(2, 1, 'c')}</>
  if (twist === 'loners') marks = <>{dot(0, 0, 'a')}{dot(2, 0, 'b')}{dot(1, 2, 'c')}</>
  if (twist === 'nothree') marks = <>{dot(0, 1, 'a')}{dot(1, 1, 'b')}<path d={`M${c(2, 1)[0] - 3.5} ${c(2, 1)[1] - 3.5}l7 7m0-7l-7 7`} stroke="#ff6b6b" strokeWidth={2.2} strokeLinecap="round" /></>
  return <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">{cells}{marks}</svg>
}


/** Hearts: a lost heart cracks, jumps and falls. */
export function Hearts({ n }: { n: number }) {
  return <span className="flex gap-0.5" aria-label={`${n} hearts left`}>
    {[0, 1, 2].map(i => <motion.span key={i} initial={false} className="relative inline-block"
      animate={i < n ? { y: 0, rotate: 0, opacity: 1, scale: 1 } : { y: [0, -10, 16], rotate: [0, -10, 35], opacity: [1, 1, 0.25], scale: [1, 1.3, 0.8] }}
      transition={i < n ? { type: 'spring', stiffness: 500, damping: 18 } : { duration: 0.6, delay: POP_AT, times: [0, 0.3, 1] }}>
      <Icon name="heart" size={18} className={i < n ? 'text-coral' : 'text-muted'} fill={i < n ? 'currentColor' : 'none'} />
    </motion.span>)}
  </span>
}

// ---------------------------------------------------------------------------
// Press and keys.
// ---------------------------------------------------------------------------
export const HOLD_MS = 380
/** A tap, or a press that is held. `hold` is false where holding means nothing (an open number), so a slow tap there is still a tap. */
export function usePress(onTap: () => void, onLong: () => void, hold = true) {
  const t = useRef<number | undefined>(undefined)
  const long = useRef(false)
  const [holding, setHolding] = useState(false)
  useEffect(() => () => clearTimeout(t.current), [])
  const stop = () => { clearTimeout(t.current); setHolding(false) }
  return {
    holding,
    handlers: {
      onPointerDown: (e: PointerEvent) => { if (e.button !== 0) return; long.current = false; clearTimeout(t.current); if (!hold) return; setHolding(true); t.current = window.setTimeout(() => { long.current = true; setHolding(false); onLong() }, HOLD_MS) },
      onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
      onClick: () => { if (long.current) { long.current = false; return } onTap() },
      onContextMenu: (e: MouseEvent) => { e.preventDefault(); if (hold && !long.current) onLong() },
    },
  }
}
export function keyNav(e: KeyboardEvent, i: number, w: number, h: number, onFlag: () => void) {
  const x = i % w, y = (i / w) | 0
  const go = (X: number, Y: number) => { if (X >= 0 && X < w && Y >= 0 && Y < h) { e.preventDefault(); document.querySelector<HTMLElement>(`[data-mine-cell="${Y * w + X}"]`)?.focus() } }
  if (e.key === 'ArrowLeft') go(x - 1, y)
  else if (e.key === 'ArrowRight') go(x + 1, y)
  else if (e.key === 'ArrowUp') go(x, y - 1)
  else if (e.key === 'ArrowDown') go(x, y + 1)
  else if (e.key === 'f' || e.key === 'F') { e.preventDefault(); onFlag() }
}


// ---------------------------------------------------------------------------
// The rule card.
// ---------------------------------------------------------------------------
export function TwistCard({ twist, bad }: { twist: Twist; bad: boolean }) {
  return <motion.div animate={bad ? { rotate: [0, -1.5, 1.5, -1, 0], x: [0, -4, 4, 0] } : { rotate: 0, x: 0 }} transition={{ duration: 0.35 }}
    className={`flex items-center gap-3 rounded-3xl p-3 text-deep ${bad ? 'bg-coral shadow-[0_5px_0_#d64545]' : 'bg-pink shadow-[0_5px_0_#d65a8a]'}`}>
    <motion.span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/50" animate={{ rotate: bad ? [0, -8, 8, 0] : 0 }} transition={{ repeat: bad ? Infinity : 0, duration: 0.6, repeatDelay: 0.8 }}><MiniRule twist={twist} /></motion.span>
    <div><p className="font-display text-lg font-bold leading-tight">{bad ? 'Your flags break this rule' : TWIST[twist].name}</p><p className="text-sm font-semibold opacity-80">{TWIST[twist].rule}</p></div>
  </motion.div>
}


// ---------------------------------------------------------------------------
// Words.
// ---------------------------------------------------------------------------
/** A hint in three steps: a nudge, then where to look, then the answer (which caps the stars). */
export interface Hint { step: Step; level: 1 | 2 | 3 }
export function stepText(s: Step, twist: Twist): string {
  const many = s.cells.length > 1
  if (s.rule === 'count') return s.mine ? `This number needs every hidden cell around it, so ${many ? 'they are all mines' : "it's a mine"}.` : 'This number already has all its mines, so the rest around it are safe.'
  if (s.rule === 'pair') return `Compare these two numbers: what they share decides ${many ? 'these cells' : 'this cell'}.`
  if (s.rule === 'total') return s.mine ? 'Every mine left must be in these last cells.' : 'All the mines are found, so the rest is safe.'
  if (s.rule === 'twist' && s.level === 1) return twist === 'loners' ? 'No two mines touch, so the cells around a mine are safe.' : 'Two mines are already in a line, so the third cell is safe.'
  if (s.rule === 'twist') return `If this were ${s.mine ? 'safe' : 'a mine'}, the numbers and "${TWIST[twist].name}" couldn't both be true.`
  return `If this were ${s.mine ? 'safe' : 'a mine'}, the numbers around it couldn't all be right.`
}
export function hintText(h: Hint, twist: Twist): string {
  if (h.level === 3) return `${h.step.cells.length > 1 ? 'These are' : 'This one is'} ${h.step.mine ? (h.step.cells.length > 1 ? 'mines' : 'a mine') : 'safe'}. ${stepText(h.step, twist)}`
  if (h.level === 2) return h.step.why.length ? 'Look at the glowing cells.' : 'Compare the mines left with the hidden cells left.'
  const r = h.step.rule
  if (r === 'count') return 'One number already tells you everything around it.'
  if (r === 'pair') return 'Two numbers side by side share some cells. Compare what each still needs.'
  if (r === 'total') return 'Count the mines that are left.'
  if (r === 'twist') return `Use the twist: ${TWIST[twist].name.toLowerCase()}.`
  return 'Pick a cell and imagine it is a mine. Follow where that leads.'
}

