import type { PointerEventHandler, Ref } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Card, PALETTE, type Tone } from './ui'
import { fallAt, isDark, nbrs, waveIndex, type Board } from '../lib/dominoes'

/**
 * Dominoes' pieces, shared by the page and its How to play: the tray of
 * squares with its holes, the candy dominoes on it, the chessboard colours
 * that wash in for a reveal, and the count card for a proof.
 */

export type Piece = { a: number; b: number; id: number; tone: Tone }
export const TONES: readonly Tone[] = ['sky', 'pink', 'lime', 'orange', 'lilac', 'mint', 'sun']
/** What a proof lights up: squares of the bigger colour (coral) and every partner they touch (sun, dashed). */
export type Lit = { many: ReadonlySet<number>; few: ReadonlySet<number> }

const DARK = 'color-mix(in srgb, var(--color-violet) 42%, transparent)'
const LIGHT = 'color-mix(in srgb, var(--color-sun) 28%, transparent)'
const pct = (x: number, of: number) => `${(x / of) * 100}%`

/** The last domino is still landing when the chain starts, so its landing doesn't wait for its turn in the chain. */
const landing = { type: 'spring', stiffness: 700, damping: 18, delay: 0 } as const
const LANDING = { opacity: landing, scaleX: landing, scaleY: landing }

export function DominoBoard({ board, pieces, pending = null, pressed = null, colours = false, lit = null, marked = null, stuck, won = false, faded = false, still = false, maxCell = 58, topple = fallAt,
  pairs = [], left, square, onKey, onPointerDown, onPointerMove, onPointerUp, boardRef }: {
  board: Board; pieces: readonly Piece[]; pending?: number | null
  /** The square under a finger right now: its free neighbours glow, showing where the domino can go. */
  pressed?: number | null
  /** Proof reveal: partner squares linked to their own square of the bigger colour, and the ones left over. */
  pairs?: readonly (readonly [number, number])[]; left?: ReadonlySet<number>
  colours?: boolean; lit?: Lit | null; marked?: ReadonlySet<number> | null
  stuck?: ReadonlySet<number>; won?: boolean; faded?: boolean; still?: boolean; maxCell?: number
  /** With `won`: when each wave of the domino chain tips, in seconds (see `chain` in dominoes.ts). Null stands them all up. */
  topple?: ((wave: number) => number) | null
  /** Marks a square for the How to play hand. */
  square?: (i: number) => (el: HTMLElement | null) => void
  onKey?: (i: number) => void
  onPointerDown?: PointerEventHandler; onPointerMove?: PointerEventHandler; onPointerUp?: PointerEventHandler
  boardRef?: Ref<HTMLDivElement>
}) {
  const reduce = !!useReducedMotion() || still
  const { w, h } = board
  const wave = (i: number) => (reduce ? 0 : waveIndex(board, i) * 0.035)
  // Where a domino could go from the pressed (or picked) square: its free neighbours.
  const from = pressed ?? pending
  const covered = new Set(pieces.flatMap(p => [p.a, p.b]))
  const hints = new Set(from === null ? [] : nbrs(board, from, j => !board.hole[j] && !covered.has(j)))
  const centre = (i: number) => ({ x: (i % w) * 100 + 50, y: Math.floor(i / w) * 100 + 50 })
  return (
    <div ref={boardRef} className="relative mx-auto touch-none select-none" style={{ aspectRatio: `${w} / ${h}`, maxWidth: w * maxCell }}
      onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
      {board.hole.map((hole, i) => {
        const r = Math.floor(i / w), c = i % w
        const inMany = lit?.many.has(i), inFew = lit?.few.has(i), dim = lit && !inMany && !inFew
        return (
          <motion.div key={i} ref={square?.(i)} className="absolute p-[3px]" style={{ left: pct(c, w), top: pct(r, h), width: pct(1, w), height: pct(1, h) }}
            // A new board deals in as a wave; not in How to play, where the hand aims at the squares straight away.
            initial={reduce || square ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 500, damping: 24, delay: wave(i) * 1.4 }}>
            {hole
              ? <div className="size-full rounded-xl opacity-70" style={{ background: 'repeating-linear-gradient(45deg, var(--color-line) 0 4px, transparent 4px 9px)' }} />
              : <motion.div role="button" tabIndex={onKey ? 0 : -1} aria-label={`Row ${r + 1}, column ${c + 1}`}
                  onKeyDown={onKey && (e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onKey(i) } })}
                  className="relative size-full rounded-xl bg-soft shadow-[inset_0_3px_0_var(--color-side)] outline-offset-2"
                  initial={false} animate={{ opacity: dim ? 0.35 : 1 }}>
                  <motion.span className="absolute inset-0 rounded-xl" initial={false}
                    animate={{ opacity: colours ? 1 : 0 }} transition={{ delay: colours ? wave(i) : 0, duration: reduce ? 0 : 0.2 }}
                    style={{ background: isDark(board, i) ? DARK : LIGHT }} />
                  {won && <motion.span className="absolute inset-0 rounded-xl bg-mint/40" initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: wave(i) }} />}
                  {marked?.has(i) && <motion.span initial={reduce ? false : { scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 700, damping: 24 }}
                    className="absolute inset-1 rounded-lg border-[3px] border-dashed border-coral" />}
                  {pending === i && <motion.span initial={reduce ? false : { scale: 0.6 }} animate={{ scale: 1 }} className="absolute inset-0 rounded-xl border-4 border-violet" />}
                  {stuck?.has(i) && <motion.span initial={reduce ? false : { scale: 1.3 }} animate={reduce ? {} : { scale: 1, rotate: [0, -6, 6, 0] }} transition={{ duration: 0.4 }}
                    className="absolute inset-0 grid place-items-center rounded-xl border-4 border-coral font-display text-xl font-bold text-coral">!</motion.span>}
                  {inMany && <motion.span initial={reduce ? false : { scale: 1.25, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute inset-0 rounded-xl border-4 border-coral" />}
                  {inFew && <motion.span initial={reduce ? false : { scale: 1.25, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute inset-0 rounded-xl border-4 border-dashed border-sun-d" />}
                  {hints.has(i) && <motion.span className="absolute inset-0 rounded-xl border-[3px] border-violet/70" initial={reduce ? false : { opacity: 0, scale: 0.85 }}
                    animate={reduce ? { opacity: 1 } : { opacity: [0.5, 1, 0.5], scale: 1 }} transition={reduce ? {} : { opacity: { duration: 0.9, repeat: Infinity }, scale: { type: 'spring', stiffness: 600, damping: 20 } }}
                    style={{ background: 'color-mix(in srgb, var(--color-violet) 14%, transparent)' }} />}
                  {left?.has(i) && <motion.span className="absolute inset-0 grid place-items-center rounded-xl bg-coral/45 font-display text-lg font-bold text-white"
                    initial={reduce ? false : { scale: 0.5 }} animate={reduce ? {} : { scale: 1, x: [0, -5, 5, -4, 4, 0] }} transition={{ duration: 0.45 }}>?</motion.span>}
                </motion.div>}
          </motion.div>
        )
      })}
      {pairs.length > 0 && <svg className="pointer-events-none absolute inset-0 size-full" viewBox={`0 0 ${w * 100} ${h * 100}`} aria-hidden>
        {pairs.map(([f, m], k) => {
          const a = centre(f), b = centre(m)
          return <g key={`${f}-${m}`}>
            <motion.line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="var(--color-sun-d)" strokeWidth={16} strokeLinecap="round"
              initial={reduce ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.22, delay: reduce ? 0 : k * 0.02 }} />
            {[a, b].map((p, e) => <motion.circle key={e} cx={p.x} cy={p.y} r={13} fill="var(--color-sun)" stroke="var(--color-sun-d)" strokeWidth={4}
              initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 16, delay: reduce ? 0 : 0.12 }}
              style={{ transformBox: 'fill-box', transformOrigin: 'center' }} />)}
          </g>
        })}
      </svg>}
      <AnimatePresence initial={false}>
        {pieces.map(p => {
          const a = Math.min(p.a, p.b), across = Math.abs(p.a - p.b) === 1
          const r = Math.floor(a / w), c = a % w
          const [face, side] = PALETTE[p.tone]
          const darkFirst = isDark(board, a)
          return (
            <motion.div key={p.id} className="pointer-events-none absolute p-[3px]"
              style={{ left: pct(c, w), top: pct(r, h), width: pct(across ? 2 : 1, w), height: pct(across ? 1 : 2, h) }}
              initial={reduce ? false : { scaleX: 1.25, scaleY: 0.7, opacity: 0, y: -10 }}
              animate={won && topple && !reduce
                // The win: they knock over one after another like a domino chain, then spring back up.
                ? { scaleX: 1, scaleY: 1, opacity: 1, y: [0, 2, -6, 0], rotate: [0, across ? -16 : 16, across ? 9 : -9, 0], transition: { delay: topple(waveIndex(board, a)), duration: 0.5, ...LANDING } }
                : { scaleX: 1, scaleY: 1, opacity: faded ? 0.25 : 1, y: 0 }}
              exit={reduce ? { opacity: 0, transition: { duration: 0 } } : { rotate: across ? -25 : 25, scale: 0.75, opacity: 0, y: -18, transition: { duration: 0.22 } }}
              transition={{ type: 'spring', stiffness: 700, damping: 18 }}>
              {!reduce && <Dust across={across} />}
              <div className={`relative flex size-full overflow-hidden rounded-xl ${across ? 'flex-row' : 'flex-col'}`} style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
                {[darkFirst, !darkFirst].map((dk, k) => (
                  <motion.span key={k} className="relative grid flex-1 place-items-center" initial={false}
                    animate={{ background: colours && dk ? 'rgba(42,31,92,0.38)' : 'rgba(42,31,92,0)' }}
                    transition={{ delay: colours ? wave(a) + 0.1 : 0, duration: reduce ? 0 : 0.2 }}>
                    <span className="size-2 rounded-full bg-white/85" />
                  </motion.span>
                ))}
                <span className={`absolute bg-black/15 ${across ? 'inset-y-1.5 left-1/2 w-0.5 -translate-x-1/2' : 'inset-x-1.5 top-1/2 h-0.5 -translate-y-1/2'}`} />
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/** A puff of dust at each end of a domino as it lands. */
function Dust({ across }: { across: boolean }) {
  const ends = across ? [[8, 50, -1, 0], [92, 50, 1, 0]] : [[50, 8, 0, -1], [50, 92, 0, 1]]
  return <>{ends.flatMap(([x, y, dx, dy], e) => [-1, 1].map(side => (
    <motion.span key={`${e}${side}`} className="pointer-events-none absolute size-2 rounded-full bg-line"
      style={{ left: `${x}%`, top: `${y}%`, marginLeft: -4, marginTop: -4 }}
      initial={{ opacity: 0.9, scale: 0.6, x: 0, y: 0 }}
      animate={{ opacity: 0, scale: 1.4, x: dx * 14 + (dy ? side * 10 : 0), y: dy * 14 + (dx ? side * 10 : 0) }}
      transition={{ duration: 0.4, ease: 'easeOut' }} />
  )))}</>
}

/** The count under the board during a proof: the bigger colour against the partners it touches. */
export function Tally({ many, few, dark, whole, still = false }: { many: number; few: number; dark: boolean; whole: boolean; still?: boolean }) {
  const reduce = !!useReducedMotion() || still
  const big = dark ? 'DARK' : 'LIGHT', small = dark ? 'LIGHT' : 'DARK'
  const cell = (label: string, n: number, bg: string) => (
    <div className="rounded-2xl p-2" style={{ background: bg }}>
      <div className="text-xs font-extrabold text-muted">{label}</div>
      <motion.div key={n} initial={reduce ? false : { scale: 1.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 15 }}
        className="num font-display text-3xl font-bold">{n}</motion.div>
    </div>
  )
  return (
    <Card className="p-3">
      <div className="grid grid-cols-2 gap-3 text-center">
        {cell(whole ? `${big} SQUARES` : `${big} HERE`, many, 'color-mix(in srgb, var(--color-coral) 22%, transparent)')}
        {cell(whole ? `${small} SQUARES` : `${small} THEY TOUCH`, few, 'color-mix(in srgb, var(--color-sun) 30%, transparent)')}
      </div>
    </Card>
  )
}
