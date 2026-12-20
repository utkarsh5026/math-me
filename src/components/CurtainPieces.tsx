import { useRef, type ComponentProps, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Btn, PALETTE, type Tone } from './ui'
import Mascot from './Mascot'
import { moveLabel, type Move } from '../lib/curtain'

/**
 * Curtain's pieces, shared by the game (src/pages/Curtain.tsx) and its How to
 * play sheet: the row of cards, the ⇄ swap handles, the three whole-row move
 * buttons and the move tape.
 *
 * Cards turn face down in a wave when the row hides and face up left to right
 * on the reveal. Every move sends the cards that change place on an arc
 * (cards going right hop over, cards going left duck under, higher the
 * further they travel) and flashes a violet ring on each, so a move you
 * can't see the numbers of is still a move you can follow.
 */

/** Card width by row length, and the gap between cards (tighter on Expert's 7 cards, so the row fits a phone). */
export const W = (n: number) => (n <= 4 ? 64 : n === 5 ? 56 : n === 6 ? 48 : 40)
export const gap = (n: number) => (n >= 7 ? 6 : 10)
const rowWidth = (n: number) => n * W(n) + (n - 1) * gap(n)
const layoutSpring = { type: 'spring', stiffness: 520, damping: 34 } as const

/** How the row has come out after a reveal: null before (or while) it turns over. */
export type Verdict = null | 'ok' | 'bad'

function Face({ v, n, tone }: { v: number; n: number; tone: Tone | 'plain' }) {
  const [face, side] = tone === 'plain' ? ['var(--color-card)', 'var(--color-side)'] : PALETTE[tone]
  return (
    <div className="num grid place-items-center rounded-2xl font-display font-bold"
      style={{ width: W(n), height: W(n) * 1.15, fontSize: W(n) * 0.5, background: face, boxShadow: `0 5px 0 ${side}`, color: tone === 'plain' ? 'var(--color-ink)' : '#2a1f5c' }}>{v}</div>
  )
}

/**
 * The row. `down` turns the cards face down. `wave` sets the turn-over timing:
 * 'down' and 'reveal' run left to right, 'quick' is a fast wave (the peek and
 * the replay). `verdict` colours a revealed row: all mint and a hop when
 * sorted, coral and a shake on each card out of place. `glow` colours it mint
 * without a verdict (the end of Pi's replay). `hover` lifts the two cards a
 * swap handle would trade. `deal` slides the row in from a pile on the right.
 */
export function CardRow({ row, down, wave = 'quick', verdict = null, glow = false, hover = null, deal = false, still = false, children }: {
  row: readonly number[]; down: boolean; wave?: 'down' | 'reveal' | 'quick'; verdict?: Verdict; glow?: boolean
  hover?: number | null; deal?: boolean; still?: boolean; children?: ReactNode
}) {
  const reduce = !!useReducedMotion() || still
  const n = row.length, w = W(n), h = w * 1.15
  // Where each card was on the last render, so a move knows how far (and which way) each card travelled.
  const prev = useRef(row), hop = useRef({ id: 0, d: new Map<number, number>() })
  if (prev.current.join() !== row.join()) {
    const was = prev.current
    hop.current = { id: hop.current.id + 1, d: new Map(row.map((v, i) => [v, i - was.indexOf(v)])) }
    prev.current = row
  }
  const flipDelay = (i: number) => (reduce ? 0 : wave === 'down' ? i * 0.07 : wave === 'reveal' ? i * 0.09 : i * 0.05)
  return (
    <div className="rounded-3xl bg-card px-3 pb-1 pt-7 shadow-[0_5px_0_var(--color-side)]">
      <div className="relative mx-auto flex" style={{ gap: gap(n), width: rowWidth(n), perspective: 700 }}
        role="group" aria-label={down ? `${n} cards, face down` : `Cards, left to right: ${row.join(', ')}`}>
        {row.map((v, i) => {
          const d = hop.current.d.get(v) ?? 0, lifted = hover === i || hover === i - 1
          const arc = Math.min(46, 12 + 7 * Math.abs(d))
          const face: Tone | 'plain' = verdict === 'ok' || glow ? 'mint' : verdict === 'bad' && v !== i + 1 ? 'coral' : 'plain'
          const settle = verdict === 'ok' && !reduce ? { animate: { y: [0, -14, 0] }, transition: { delay: i * 0.06, duration: 0.36 } }
            : verdict === 'bad' && v !== i + 1 && !reduce ? { animate: { x: [0, -5, 5, -3, 0] }, transition: { delay: 0.1, duration: 0.32 } } : {}
          return (
            <motion.div key={v} layout={!still} transition={layoutSpring} className="relative" style={{ width: w, height: h + 5 }}>
              <motion.div className="h-full w-full" initial={deal && !reduce ? { x: 150 + i * 12, y: -26, rotate: 12, opacity: 0 } : false} animate={{ x: 0, y: 0, rotate: 0, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 380, damping: 26, delay: 0.05 + i * 0.07 }}>
                <motion.div className="h-full w-full" animate={{ y: lifted ? -9 : 0 }} transition={{ type: 'spring', stiffness: 600, damping: 28 }}>
                  {/* the hop restarts on every move (the key changes), in step with the layout spring */}
                  <motion.div key={d ? hop.current.id : 'still'} className="relative h-full w-full"
                    animate={d && !reduce ? { y: [0, d > 0 ? -arc : arc * 0.4, 0], rotate: [0, d > 0 ? 7 : -4, 0], scale: [1, 1.06, 1] } : undefined}
                    transition={{ duration: 0.42, times: [0, 0.45, 1], ease: 'easeOut' }}>
                    {d !== 0 && !still && <motion.span aria-hidden className="pointer-events-none absolute inset-x-0 top-0 z-10 rounded-2xl" style={{ height: h, boxShadow: '0 0 0 3px #7b61ff' }}
                      initial={{ opacity: 0.95 }} animate={{ opacity: 0 }} transition={{ duration: 0.65, ease: 'easeOut' }} />}
                    <motion.div key={verdict ?? 'none'} {...settle} className="h-full w-full">
                      <motion.div className="relative h-full w-full" style={{ transformStyle: 'preserve-3d' }}
                        initial={false} animate={{ rotateY: down ? 180 : 0 }} transition={{ duration: reduce ? 0 : 0.34, delay: flipDelay(i), ease: [0.3, 0.7, 0.4, 1] }}>
                        <div className="absolute inset-0" style={{ backfaceVisibility: 'hidden' }}><Face v={v} n={n} tone={face} /></div>
                        <div aria-hidden className="absolute inset-x-0 top-0 grid place-items-center rounded-2xl font-display font-bold text-white/80"
                          style={{ backfaceVisibility: 'hidden', transform: 'rotateY(180deg)', height: h, fontSize: w * 0.42, background: 'radial-gradient(circle,#ffffff55 2px,transparent 2.5px) 0 0/12px 12px, linear-gradient(160deg,#c9b8ff,#9a85e6)', boxShadow: '0 5px 0 #7a66c9' }}>?</div>
                      </motion.div>
                    </motion.div>
                  </motion.div>
                </motion.div>
              </motion.div>
            </motion.div>
          )
        })}
      </div>
      {/* sorted: a mint line sweeps under the row, left to right */}
      <div className="mx-auto mt-2 h-1.5" style={{ width: rowWidth(n) }}>
        {(verdict === 'ok' || glow) && <motion.div className="h-full origin-left rounded-full bg-mint" initial={{ scaleX: reduce ? 1 : 0 }} animate={{ scaleX: 1 }} transition={{ duration: 0.5, delay: 0.25, ease: 'easeOut' }} />}
      </div>
      <div className="mt-2 min-h-10">{children}</div>
    </div>
  )
}

/** Round ⇄ buttons in the gaps between places. Places stay put while cards move, so a handle always means "these two places". */
export function SwapHandles({ n, onSwap, onHover, disabled, aim }: {
  n: number; onSwap: (i: number) => void; onHover?: (i: number | null) => void; disabled?: boolean; aim?: (i: number) => (el: HTMLElement | null) => void
}) {
  const w = W(n)
  return (
    <div className="relative mx-auto h-10" style={{ width: rowWidth(n) }}>
      {Array.from({ length: n - 1 }, (_, i) => (
        <motion.button key={i} ref={aim?.(i)} type="button" aria-label={`Swap places ${i + 1} and ${i + 2}`} disabled={disabled} onClick={() => onSwap(i)}
          onPointerEnter={e => { if (e.pointerType === 'mouse') onHover?.(i) }} onPointerLeave={() => onHover?.(null)} onFocus={() => onHover?.(i)} onBlur={() => onHover?.(null)}
          whileTap={{ scale: 0.85 }} className="absolute top-0 grid size-10 place-items-center rounded-full bg-soft font-display text-base font-bold text-violet shadow-[0_3px_0_var(--color-side)] disabled:opacity-50"
          style={{ left: (i + 1) * w + i * gap(n) + gap(n) / 2 - 20 }}>⇄</motion.button>
      ))}
    </div>
  )
}

/** The three moves that take the whole row: Shift left, Reverse, Shift right. */
export function RowMoves({ onMove, disabled, aim }: { onMove: (m: Move) => void; disabled?: boolean; aim?: (k: 'left' | 'rev' | 'right') => (el: HTMLElement | null) => void }) {
  const one = (k: 'left' | 'rev' | 'right', tone: Tone) => (
    <span ref={aim?.(k)} className="grid">
      <Btn tone={tone} depth={5} className="px-2 text-base" silent disabled={disabled} onClick={() => onMove({ k })}>{moveLabel({ k })}</Btn>
    </span>
  )
  return <div className="grid grid-cols-3 gap-3">{one('left', 'sky')}{one('rev', 'lilac')}{one('right', 'sky')}</div>
}

/** A list of moves as chips. `active` lights one chip (Pi's replay) and dims the ones still to come. */
export function Tape({ title, moves, tone, active, still }: { title: string; moves: readonly Move[]; tone: Tone; active?: number; still?: boolean }) {
  const [face, side, text] = PALETTE[tone]
  return (
    <div>
      <div className="text-xs font-extrabold tracking-wider text-muted">{title.toUpperCase()} · {moves.length}</div>
      <div className="mt-1 flex min-h-8 flex-wrap gap-1.5">
        {moves.length === 0 && <span className="text-sm font-bold text-muted">No moves yet</span>}
        {moves.map((m, i) => <motion.span key={i} initial={still ? false : { scale: 0.6, opacity: 0, y: 6 }}
          animate={{ scale: active === i ? 1.12 : 1, opacity: active === undefined || i <= active ? 1 : 0.45, y: active === i ? -3 : 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 24 }}
          className="rounded-xl px-2 py-1 font-display text-sm font-semibold"
          style={{ background: face, color: text, boxShadow: `0 3px 0 ${side}`, outline: active === i ? '3px solid #7b61ff' : undefined, outlineOffset: 2 }}>{moveLabel(m)}</motion.span>)}
      </div>
    </div>
  )
}

/*
 * Pi's trick (hook curtain-1): after the row hides, Pi, in a top hat, does a
 * few moves on the face-down cards. The stage goes dark, a spotlight sits on
 * the cards Pi moves, and a banner names each move with a drum hit.
 */

/** Where card i's centre sits, in px from the middle of the row, and how far down the card is. */
const cardX = (n: number, i: number) => i * (W(n) + gap(n)) + W(n) / 2 - rowWidth(n) / 2
const CARD_TOP = 28

/** The places a move changes: two for a swap, every place for a shift or Reverse. */
const placesOf = (m: Move, n: number) => (m.k === 'swap' ? [m.i, m.i + 1] : [0, n - 1])

/** Lay over CardRow (in the same `relative` box): the stage goes dark while `on`, with a spotlight on the places `m` moves. */
export function Spotlight({ on, m, n }: { on: boolean; m: Move | null; n: number }) {
  const h = W(n) * 1.15, [a, b] = m ? placesOf(m, n) : [0, n - 1]
  const cx = (cardX(n, a) + cardX(n, b)) / 2, rx = (cardX(n, b) - cardX(n, a)) / 2 + W(n) * 0.9
  const bg = m ? `radial-gradient(ellipse ${rx}px ${h * 0.85}px at calc(50% + ${cx}px) ${CARD_TOP + h / 2}px, rgba(255,240,180,0.22) 0%, transparent 80%, rgba(14,8,40,0.68) 100%)` : 'rgba(14,8,40,0.55)'
  return <motion.div aria-hidden className="pointer-events-none absolute inset-0 rounded-3xl" initial={false} animate={{ opacity: on ? 1 : 0 }} transition={{ duration: 0.3 }} style={{ background: bg }} />
}

/** The move Pi just made, big, for a moment. Put it in an AnimatePresence keyed by the move's number. */
export function TrickBanner({ m, still = false }: { m: Move; still?: boolean }) {
  const reduce = useReducedMotion()
  return (
    <motion.div role="status" className="pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-2xl bg-sun px-4 py-1.5 font-display text-xl font-bold text-deep shadow-[0_4px_0_#d99a00]"
      initial={still ? false : reduce ? { opacity: 0 } : { opacity: 0, scale: 0.4, rotate: -6 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, y: -10 }}
      transition={{ type: 'spring', stiffness: 520, damping: 18 }}>{moveLabel(m)}</motion.div>
  )
}

/** Pi in a top hat. The wand flicks with a star each time `wave` goes up (Pi's moves); 0 keeps it still. */
export function Magician({ pi, wave = 0, size = 60 }: { pi: ComponentProps<typeof Mascot>; wave?: number; size?: number }) {
  const k = size / 60
  return (
    <div className="relative shrink-0" style={{ width: 72 * k, height: 66 * k }}>
      <Mascot {...pi} size={size} />
      <svg aria-hidden viewBox="0 0 40 30" width={34 * k} className="pointer-events-none absolute" style={{ left: 13 * k, top: -14 * k, transform: 'rotate(-8deg)' }}>
        <ellipse cx="20" cy="26" rx="18" ry="4" fill="#2a1f5c" stroke="#c9b8ff" strokeWidth="1.5" />
        <rect x="9" y="3" width="22" height="22" rx="3" fill="#2a1f5c" stroke="#c9b8ff" strokeWidth="1.5" />
        <rect x="9.75" y="17" width="20.5" height="5" fill="#7b61ff" />
      </svg>
      <motion.svg aria-hidden viewBox="0 0 30 30" width={26 * k} className="pointer-events-none absolute" style={{ right: -4 * k, top: 18 * k, originX: 0.15, originY: 0.85 }}
        key={wave} animate={wave > 0 ? { rotate: [0, -40, 12, 0] } : { rotate: 0 }} transition={{ duration: 0.4 }}>
        <line x1="4" y1="26" x2="22" y2="8" stroke="#2a1f5c" strokeWidth="4" strokeLinecap="round" />
        <line x1="19" y1="11" x2="23" y2="7" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        {wave > 0 && <motion.path d="M25 1l1.6 3.4 3.4 1.6-3.4 1.6L25 11l-1.6-3.4L20 6l3.4-1.6z" fill="#ffc83d" initial={{ scale: 0, opacity: 1 }} animate={{ scale: [0, 1.3, 0], opacity: [1, 1, 0] }} transition={{ duration: 0.5 }} />}
      </motion.svg>
    </div>
  )
}
