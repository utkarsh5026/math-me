import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { Icon } from './icons'
import { Burst } from './Celebrate'
import { BOMB_FUSE as FUSE, sfx } from '../lib/sound'
import type { Step, Twist } from '../lib/mines'

/**
 * The Candy tiles look for Mines, shared by the page and its How to play:
 * the candy bomb, the flag, the wrapped candy, the tiles with an animation
 * for every state, the rule card and the words for each deduction.
 * `quiet` cells make no sound (the How to play plays none).
 */

export { FUSE }

export const TWIST: Record<Twist, { name: string; rule: string }> = {
  classic: { name: 'Plain rules', rule: 'Each number counts the mines in the 8 cells around it.' },
  touch: { name: 'All mines touch', rule: 'The mines form one group: every mine touches another, corners count.' },
  loners: { name: 'No mines touch', rule: 'No two mines sit next to each other, not even at a corner.' },
  nothree: { name: 'No three in a row', rule: 'Never three mines in a straight line: across, down or diagonal.' },
}

export const NUM_COLOR = ['', 'light-dark(#2a9fd6,#6fd3ff)', 'light-dark(#138a66,#22c493)', 'light-dark(#d64545,#ff8a8a)', 'light-dark(#4a2fc4,#b3a3ff)', 'light-dark(#d6702e,#ffa76b)', 'light-dark(#d65a8a,#ff8fb8)', 'var(--color-ink)', 'var(--color-muted)']
export const SPRINKLES = ['#ffc83d', '#22c493', '#6fd3ff', '#7b61ff', '#ffffff', '#ff8fb8']


// ---------------------------------------------------------------------------
// Pictures.
// ---------------------------------------------------------------------------
/** The candy bomb, with a face. mood: calm (closed board reveal), wide (fuse lit), dizzy (after the pop). */
export function CandyBomb({ size = 26, mood = 'calm', lit = false }: { size?: number; mood?: 'calm' | 'wide' | 'dizzy'; lit?: boolean }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ overflow: 'visible' }}>
    <circle cx={11} cy={14} r={7.5} fill="#2a1f5c" />
    <circle cx={7.8} cy={11} r={1.8} fill="#ff8fb8" opacity={0.85} />
    {mood === 'calm' && <><path d="M8 14.5q1 .8 2 0M12 14.5q1 .8 2 0" stroke="#fff" strokeWidth={1.1} fill="none" strokeLinecap="round" /></>}
    {mood === 'wide' && <><circle cx={9} cy={14} r={1.6} fill="#fff" /><circle cx={13.2} cy={14} r={1.6} fill="#fff" /><circle cx={9.2} cy={14.2} r={0.7} fill="#2a1f5c" /><circle cx={13.4} cy={14.2} r={0.7} fill="#2a1f5c" /><ellipse cx={11.1} cy={17.6} rx={1} ry={1.2} fill="#fff" /></>}
    {mood === 'dizzy' && <><path d="M8 13l2 2m0-2l-2 2M12.2 13l2 2m0-2l-2 2" stroke="#fff" strokeWidth={1.1} strokeLinecap="round" /><path d="M9 18q2-1 4 0" stroke="#fff" strokeWidth={1} fill="none" /></>}
    <rect x={13.5} y={4.5} width={4} height={4} rx={1} transform="rotate(40 15.5 6.5)" fill="#4a2fc4" />
    <path d="M17 5c1-2 2.5-2 3.5-1" stroke="#d99a00" strokeWidth={1.6} fill="none" strokeLinecap="round" />
    {lit && <motion.g animate={{ scale: [1, 1.7, 1.1, 1.8, 1] }} transition={{ repeat: Infinity, duration: 0.25 }} style={{ originX: '20.8px', originY: '3.6px' }}>
      <circle cx={20.8} cy={3.6} r={2} fill="#ffc83d" /><circle cx={20.8} cy={3.6} r={1} fill="#fff" />
    </motion.g>}
  </svg>
}
export function Pennant({ size = 22 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M7 3v18" stroke="#2a1f5c" strokeWidth={2.4} strokeLinecap="round" />
    <path d="M8 4l11 4-11 4z" fill="#ff6b6b" stroke="#d64545" strokeWidth={1.2} strokeLinejoin="round" />
    <path d="M4.5 21h6" stroke="#2a1f5c" strokeWidth={2.4} strokeLinecap="round" />
  </svg>
}
export function WrappedCandy({ size = 28 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path d="M6 12L1.5 8v8zM18 12l4.5-4v8z" fill="#ffc83d" stroke="#d99a00" strokeWidth={1} strokeLinejoin="round" />
    <circle cx={12} cy={12} r={6} fill="#7b61ff" />
    <path d="M8.5 9.5q3.5 2.5 7 0M8.5 14.5q3.5-2.5 7 0" stroke="#fff" strokeWidth={1.3} fill="none" opacity={0.8} />
  </svg>
}
export function Splat() {
  return <svg aria-hidden viewBox="0 0 40 40" className="pointer-events-none absolute inset-0 size-full">
    <path d="M20 6c3 0 4 4 7 4s6-2 7 1-3 5-2 8 5 4 3 7-5 1-7 3-1 6-5 6-3-4-6-4-6 3-8 0 2-5 1-8-5-3-4-6 5-2 7-4 4-7 7-7z" fill="#ff8fb8" opacity={0.55} />
    {[[10, 11, '#ffc83d', 30], [29, 13, '#22c493', -20], [31, 28, '#6fd3ff', 45], [12, 29, '#7b61ff', -40], [21, 33, '#ffc83d', 10]].map(([x, y, c, r], i) => (
      <rect key={i} x={x as number} y={y as number} width={5} height={1.8} rx={0.9} fill={c as string} transform={`rotate(${r} ${x} ${y})`} />
    ))}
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
      transition={i < n ? { type: 'spring', stiffness: 500, damping: 18 } : { duration: 0.6, delay: FUSE, times: [0, 0.3, 1] }}>
      <Icon name="heart" size={18} className={i < n ? 'text-coral' : 'text-muted'} fill={i < n ? 'currentColor' : 'none'} />
    </motion.span>)}
  </span>
}

// ---------------------------------------------------------------------------
// Press and keys.
// ---------------------------------------------------------------------------
export const HOLD_MS = 380
export function usePress(onTap: () => void, onLong: () => void) {
  const t = useRef<number | undefined>(undefined)
  const long = useRef(false)
  const [holding, setHolding] = useState(false)
  useEffect(() => () => clearTimeout(t.current), [])
  const stop = () => { clearTimeout(t.current); setHolding(false) }
  return {
    holding,
    handlers: {
      onPointerDown: (e: PointerEvent) => { if (e.button !== 0) return; long.current = false; clearTimeout(t.current); setHolding(true); t.current = window.setTimeout(() => { long.current = true; setHolding(false); onLong() }, HOLD_MS) },
      onPointerUp: stop, onPointerLeave: stop, onPointerCancel: stop,
      onClick: () => { if (long.current) { long.current = false; return } onTap() },
      onContextMenu: (e: MouseEvent) => { e.preventDefault(); if (!long.current) onLong() },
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
// Cells.
// ---------------------------------------------------------------------------
export interface CellView {
  i: number; x: number; y: number; w: number; h: number
  state: 'closed' | 'flag' | 'open' | 'boom' | 'mine' | 'candy'
  n: number; delay: number; deal: number; reveal: number; hop: number | null
  role: 'why' | 'safe' | 'mine' | null; proofNum: number | null
  done: boolean; canChord: boolean; bad: boolean; near: boolean; dug: boolean; lucky: boolean
  jolt: { dx: number; dy: number; key: number } | null
  /** No sounds (the How to play). */
  quiet?: boolean
  /** Drawn as pressed and held, the ring filling (the How to play's ghost hand). */
  held?: boolean
}
export interface CellActs { tap: () => void; long: () => void; flagKey: () => void; hover: (on: boolean) => void; chord: () => boolean }

/** Knocked back by a nearby bomb: a quick push away and spring home. */
export function Jolt({ jolt, children }: { jolt: CellView['jolt']; children: ReactNode }) {
  const c = useAnimationControls()
  useEffect(() => {
    if (!jolt) return
    void c.start({ x: [0, jolt.dx, 0], y: [0, jolt.dy, 0], rotate: [0, jolt.dx * 1.2, 0], transition: { delay: FUSE, duration: 0.42, times: [0, 0.25, 1] } })
  }, [jolt?.key]) // eslint-disable-line react-hooks/exhaustive-deps
  return <motion.div animate={c} className="relative">{children}</motion.div>
}

export function Cell({ v, a }: { v: CellView; a: CellActs }) {
  const reduce = useReducedMotion()
  const { holding, handlers } = usePress(a.tap, a.long)
  const base = 'relative aspect-square w-full select-none touch-manipulation'
  const onKeyDown = (e: KeyboardEvent) => keyNav(e, v.i, v.w, v.h, a.flagKey)
  let body: ReactNode
  if (v.state === 'open') body = <OpenCell v={v} a={a} onKeyDown={onKeyDown} />
  else if (v.state === 'boom') body = <BoomCell v={v} onKeyDown={onKeyDown} />
  else {
    const tilt = (v.i * 7) % 3 - 1
    body = (
      <motion.button type="button" data-mine-cell={v.i} aria-label={v.state === 'flag' ? 'flagged' : v.state === 'candy' ? 'candy' : 'hidden'} {...handlers} onKeyDown={onKeyDown}
        className={`${base} grid place-items-center rounded-xl ${v.bad ? 'bg-coral' : 'bg-pink'}`} style={{ boxShadow: `0 4px 0 ${v.bad ? '#d64545' : '#d65a8a'}, inset 0 0 0 2px ${v.bad ? '#d64545' : '#d65a8a'}` }}
        initial={reduce ? false : { y: -28, opacity: 0, scale: 0.7, rotate: tilt * 10 }}
        animate={v.bad ? { y: 0, opacity: 1, scale: 1, rotate: [0, -6, 6, -4, 0] } : { y: v.near ? -3 : 0, opacity: 1, scale: 1, rotate: 0 }}
        transition={v.bad ? { rotate: { repeat: Infinity, duration: 0.5, repeatDelay: 0.6 } } : { delay: v.deal, type: 'spring', stiffness: 520, damping: 24 }}
        whileTap={{ y: 3, scaleY: 0.88, scaleX: 1.06, boxShadow: '0 1px 0 #d65a8a, inset 0 0 0 2px #d65a8a' }} whileHover={{ y: -3, rotate: tilt * 3 }}>
        <span aria-hidden className="absolute left-1.5 top-1 h-1.5 w-3 rounded-full bg-white/55" />
        {v.near && <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ boxShadow: 'inset 0 0 0 3px rgba(255,255,255,.75)' }} />}
        {(holding || v.held) && v.state !== 'candy' && <svg aria-hidden viewBox="0 0 40 40" className="pointer-events-none absolute inset-0 size-full -rotate-90">
          <motion.circle cx={20} cy={20} r={16} fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: HOLD_MS / 1000, ease: 'linear' }} />
        </svg>}
        <AnimatePresence>
          {v.state === 'flag' && <motion.span key="f" initial={{ y: -22, rotate: -25, opacity: 0, scale: 1.3 }} animate={{ y: 0, rotate: [0, 14, -9, 5, 0], opacity: 1, scale: 1 }}
            exit={{ y: -30, x: 18, rotate: 70, opacity: 0, transition: { duration: 0.25 } }} transition={{ y: { type: 'spring', stiffness: 700, damping: 16 }, rotate: { duration: 0.5 } }}><Pennant /></motion.span>}
        </AnimatePresence>
        {v.state === 'mine' && <motion.span initial={{ scale: 0, y: 8 }} animate={{ scale: [0, 1.3, 1], y: 0 }} transition={{ delay: v.reveal, duration: 0.3 }}><CandyBomb size={22} /></motion.span>}
        {v.state === 'candy' && <>
          <motion.span className="absolute" initial={{ scale: 1 }} animate={{ scale: 0, rotate: 90 }} transition={{ delay: v.reveal, duration: 0.15 }}><Pennant /></motion.span>
          <motion.span initial={{ scale: 0, rotate: -200 }} animate={{ scale: [0, 1.35, 1], rotate: 0, y: [0, -8, 0] }} transition={{ delay: v.reveal + 0.1, duration: 0.45 }}><WrappedCandy /></motion.span>
          <span className="pointer-events-none absolute inset-0"><motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: v.reveal + 0.1 }}><Burst color="#ffc83d" r={26} n={6} /></motion.span></span>
        </>}
        <Glow role={v.role} /><ProofNum n={v.proofNum} />
      </motion.button>
    )
  }
  return <Jolt jolt={v.jolt}>{body}</Jolt>
}

export function OpenCell({ v, a, onKeyDown }: { v: CellView; a: CellActs; onKeyDown: (e: KeyboardEvent) => void }) {
  const c = useAnimationControls()
  const reduce = useReducedMotion()
  const [spark, setSpark] = useState(0)
  const quiet = !!v.quiet
  const wasDone = useRef(v.done)
  useEffect(() => {
    if (v.done && !wasDone.current) { setSpark(s => s + 1); if (!quiet) sfx.minesDone(); void c.start({ y: [0, -9, 0], rotate: [0, -12, 10, 0], scale: [1, 1.2, 1], transition: { duration: 0.45 } }) }
    wasDone.current = v.done
  }, [v.done]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (v.hop != null) void c.start({ y: [0, -10, 0], scale: [1, 1.15, 1], transition: { delay: v.hop, duration: 0.4 } }) }, [v.hop]) // eslint-disable-line react-hooks/exhaustive-deps
  const click = () => {
    if (!v.n) return
    if (v.canChord) { a.chord(); return }
    if (!quiet) sfx.bump(); void c.start({ x: [0, -4, 4, -2, 0], transition: { duration: 0.28 } })
  }
  return (
    <button type="button" data-mine-cell={v.i} aria-label={v.n ? `${v.n}${v.done ? ', done' : ''}` : 'empty'} onKeyDown={onKeyDown} onClick={click}
      onPointerEnter={() => v.n && a.hover(true)} onPointerLeave={() => a.hover(false)} onFocus={() => v.n && a.hover(true)} onBlur={() => a.hover(false)}
      className="relative grid aspect-square w-full select-none place-items-center rounded-xl bg-card shadow-[inset_0_2px_0_rgba(42,31,92,.10)] touch-manipulation">
      {v.n > 0 && <motion.span animate={c} className="relative">
        <motion.span className="block font-display text-xl font-bold" style={{ color: NUM_COLOR[v.n] }}
          initial={reduce ? false : { scale: 0.2, opacity: 0 }} animate={{ scale: [0.2, 1.3, 0.9, 1], opacity: v.done ? 0.55 : 1 }} transition={{ delay: v.delay + 0.05, duration: 0.35 }}>{v.n}</motion.span>
      </motion.span>}
      {spark > 0 && <span key={spark} className="pointer-events-none absolute inset-0"><Burst color="#ffc83d" r={22} n={6} /></span>}
      {v.done && v.canChord && <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-xl" style={{ boxShadow: 'inset 0 0 0 2px #22c493' }} animate={{ opacity: [0.3, 1, 0.3] }} transition={{ repeat: Infinity, duration: 1.2 }} />}
      {!reduce && <>
        {/* The wrapper splits in two and flies apart. */}
        <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/2 rounded-l-xl bg-pink" initial={{ x: 0, rotate: 0, opacity: 1 }} animate={{ x: -18, y: 6, rotate: -35, opacity: 0 }} transition={{ delay: v.delay, duration: 0.3, ease: 'easeOut' }} />
        <motion.span aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-1/2 rounded-r-xl bg-pink" initial={{ x: 0, rotate: 0, opacity: 1 }} animate={{ x: 18, y: 6, rotate: 35, opacity: 0 }} transition={{ delay: v.delay, duration: 0.3, ease: 'easeOut' }} />
      </>}
      {v.dug && !reduce && SPRINKLES.slice(0, 5).map((col, k) => {
        const ang = -Math.PI / 2 + (k - 2) * 0.55
        return <motion.span key={k} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-20 h-1 w-2.5 rounded-full" style={{ background: col }}
          initial={{ x: 0, y: 0, opacity: 1, rotate: 0 }} animate={{ x: Math.cos(ang) * 26, y: [0, Math.sin(ang) * 26, Math.sin(ang) * 26 + 18], opacity: [1, 1, 0], rotate: 180 + k * 40 }} transition={{ duration: 0.55, ease: 'easeOut' }} />
      })}
      <AnimatePresence>{v.lucky && <motion.span key="q" className="pointer-events-none absolute -top-2 left-1/2 z-30 grid size-7 -translate-x-1/2 place-items-center rounded-full bg-sun font-display text-base font-bold text-deep shadow-[0_3px_0_#d99a00]"
        initial={{ y: 6, scale: 0 }} animate={{ y: -22, scale: 1, rotate: [0, -12, 12, 0] }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}>?</motion.span>}</AnimatePresence>
      <Glow role={v.role} /><ProofNum n={v.proofNum} />
    </button>
  )
}

/** The bomb: fuse fizz and swell, then POP. */
export function BoomCell({ v, onKeyDown }: { v: CellView; onKeyDown: (e: KeyboardEvent) => void }) {
  const reduce = useReducedMotion()
  const [popped, setPopped] = useState(!!reduce)
  useEffect(() => { if (reduce) return; const t = window.setTimeout(() => setPopped(true), FUSE * 1000); return () => clearTimeout(t) }, [reduce])
  return (
    <div data-mine-cell={v.i} tabIndex={0} aria-label="mine" onKeyDown={onKeyDown}
      className="relative z-30 grid aspect-square w-full place-items-center overflow-visible rounded-xl bg-coral-l">
      {popped && <motion.span className="absolute inset-0" initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }}><Splat /></motion.span>}
      {!popped
        ? <motion.span initial={{ scale: 0, y: 10 }} animate={{ scale: [0, 1, 1.05, 1.15, 1.3], y: 0, x: [0, -1.5, 1.5, -2, 2, -2.5, 2.5, 0] }} transition={{ duration: FUSE }}><CandyBomb mood="wide" lit /></motion.span>
        : <motion.span initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1, rotate: [0, -10, 10, 0] }} transition={{ delay: 0.25, duration: 0.4 }}><CandyBomb size={20} mood="dizzy" /></motion.span>}
      {popped && !reduce && <>
        <motion.span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 size-10 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 border-sun" initial={{ scale: 0.4, opacity: 1 }} animate={{ scale: 3.2, opacity: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }} />
        <motion.span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 rounded-full bg-white" initial={{ scale: 0.5, opacity: 0.9 }} animate={{ scale: 1.8, opacity: 0 }} transition={{ duration: 0.2 }} />
        {Array.from({ length: 14 }, (_, k) => {
          const ang = (k / 14) * Math.PI * 2 + (k % 2) * 0.2, r = 34 + (k % 3) * 16
          return <motion.span key={k} aria-hidden className={`pointer-events-none absolute left-1/2 top-1/2 ${k % 4 === 0 ? 'size-2.5 rounded-full' : 'h-1.5 w-3.5 rounded-full'}`} style={{ background: SPRINKLES[k % SPRINKLES.length], marginLeft: -6, marginTop: -3 }}
            initial={{ x: 0, y: 0, rotate: 0, opacity: 1 }} animate={{ x: Math.cos(ang) * r, y: [0, Math.sin(ang) * r, Math.sin(ang) * r + 30], rotate: 360 + k * 50, opacity: [1, 1, 0] }} transition={{ duration: 0.85, ease: 'easeOut', times: [0, 0.45, 1] }} />
        })}
        <motion.span aria-hidden className="pointer-events-none absolute -top-9 left-1/2 z-40 -translate-x-1/2 whitespace-nowrap rounded-2xl bg-sun px-2 py-0.5 font-display text-lg font-bold text-deep shadow-[0_3px_0_#d99a00]"
          initial={{ scale: 0, rotate: -20, y: 10 }} animate={{ scale: [0, 1.35, 1, 1, 0.6], rotate: [-20, 8, -4, 0, 0], y: [10, 0, 0, -6, -14], opacity: [1, 1, 1, 1, 0] }} transition={{ duration: 1.1, times: [0, 0.2, 0.35, 0.8, 1] }}>POP!</motion.span>
      </>}
      <Glow role={v.role} /><ProofNum n={v.proofNum} />
    </div>
  )
}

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

