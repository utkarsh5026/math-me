import { AnimatePresence, motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Hat } from './WrapPieces'
import { has, key, MOVES, type Cell, type Move } from '../lib/compass'

/**
 * Compass's pieces, shared by the page and its How to play: the round buddies
 * with faces, the pin, the night-sky dome that turns or flips over in 3D, and
 * the little F card that names the move.
 *
 * The dome draws every cell in the sky's own, unturned place and turns the
 * whole dome with CSS rotate3d (MOVES[move].axis, .deg). So the square under a
 * finger after the turn is exactly the cell a buddy rode along with, and each
 * cell's contents turn back the other way so faces stay upright.
 */

/** The night sky: the same in light and dark themes. */
export const NIGHT = { face: '#241c5c', glow: '#3a2f86', side: '#120d33' } as const
const PIN = PALETTE.coral

/** Each buddy's colour and hat, by its place in the sky's list, so no two in a sky look alike. */
export const BUDDY: { tone: Tone; hat: string }[] = [
  { tone: 'pink', hat: 'bobble' }, { tone: 'sky', hat: 'sprout' }, { tone: 'sun', hat: 'bow' },
  { tone: 'mint', hat: 'cap' }, { tone: 'lilac', hat: 'curl' }, { tone: 'orange', hat: 'bobble' },
]

export type BuddyMood = 'idle' | 'hello' | 'sleepy' | 'cheer' | 'worried' | 'wow'

/**
 * One buddy: a round ball in its colour with a hat and a face. Idle buddies
 * bob, blink now and then and look at the pin; sleepy ones shut their eyes;
 * found ones grin; missed ones peek out worried.
 */
export function Buddy({ i, size, mood, gaze = { x: 0, y: 0 }, still = false }: { i: number; size: number; mood: BuddyMood; gaze?: { x: number; y: number }; still?: boolean }) {
  const { tone, hat } = BUDDY[i % BUDDY.length], [face, side, ink] = PALETTE[tone]
  const len = Math.hypot(gaze.x, gaze.y) || 1, px = (gaze.x / len) * 3.5, py = (gaze.y / len) * 3.5
  const ln = { fill: 'none', stroke: ink, strokeWidth: 4.5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  const happy = mood === 'cheer' || mood === 'hello'
  const bob = !still && (mood === 'idle' || mood === 'hello')
  return (
    <motion.div className="relative" style={{ width: size, height: size, transformOrigin: '50% 90%' }}
      animate={bob ? { y: [0, -2.5, 0] } : { y: 0 }}
      transition={bob ? { duration: 1.6 + (i % 3) * 0.25, repeat: Infinity, ease: 'easeInOut', delay: i * 0.17 } : { duration: 0.2 }}>
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden="true">
        <ellipse cx="50" cy="95" rx="26" ry="5" fill="#000" opacity=".25" />
        <g transform="translate(0 4)"><Hat kind={hat} side={side} /></g>
        <circle cx="50" cy="56" r="38" fill={side} />
        <circle cx="50" cy="52" r="38" fill={face} />
        <ellipse cx="36" cy="32" rx="11" ry="7" fill="#fff" opacity=".5" transform="rotate(-25 36 32)" />
        {(happy || mood === 'wow') && <><ellipse cx="25" cy="64" rx="7" ry="4" fill="#ff6b8b" opacity=".4" /><ellipse cx="75" cy="64" rx="7" ry="4" fill="#ff6b8b" opacity=".4" /></>}
        {/* eyes */}
        {happy ? <path d="M28 52 q8 -10 16 0M56 52 q8 -10 16 0" {...ln} />
          : mood === 'sleepy' ? <path d="M28 52 q8 6 16 0M56 52 q8 6 16 0" {...ln} />
          : <motion.g style={{ transformOrigin: '50px 50px' }}
              animate={still ? undefined : { scaleY: [1, 1, 0.1, 1] }}
              transition={{ duration: 0.25, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 2.4 + (i % 4) * 0.7, delay: i * 0.5 }}>
              <circle cx="36" cy="50" r={mood === 'wow' ? 11 : 9.5} fill="#fff" /><circle cx="64" cy="50" r={mood === 'wow' ? 11 : 9.5} fill="#fff" />
              <circle cx={36 + px} cy={50 + py} r="5" fill={ink} /><circle cx={64 + px} cy={50 + py} r="5" fill={ink} />
              <circle cx={37.5 + px} cy={48 + py} r="1.6" fill="#fff" /><circle cx={65.5 + px} cy={48 + py} r="1.6" fill="#fff" />
            </motion.g>}
        {mood === 'worried' && <path d="M27 37l13 4M73 37l-13 4" {...ln} />}
        {/* mouth */}
        {mood === 'cheer' ? <path d="M38 64h24q-2 14 -12 14t-12 -14z" fill={ink} />
          : mood === 'wow' ? <ellipse cx="50" cy="70" rx="5" ry="6" fill={ink} />
          : mood === 'worried' ? <path d="M42 72q8 -6 16 0" {...ln} />
          : mood === 'sleepy' ? <ellipse cx="50" cy="70" rx="3.5" ry="3" fill={ink} />
          : mood === 'hello' ? <path d="M40 65q10 10 20 0" {...ln} />
          : <path d="M43 67q7 5 14 0" {...ln} />}
      </svg>
      <AnimatePresence>
        {mood === 'sleepy' && !still && (
          <motion.span key="z" className="pointer-events-none absolute -right-1 -top-1 font-display text-xs font-bold text-white"
            initial={{ opacity: 0, y: 4, x: 0 }} animate={{ opacity: [0, 1, 0], y: -12, x: 6 }} transition={{ duration: 0.9 }}>z</motion.span>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

/** The pin: a coral pushpin. */
export function Pin({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="your pin">
      <ellipse cx="12" cy="22.3" rx="3" ry="1" fill="#000" opacity=".3" />
      <path d="M12 22 L12 12" stroke={PIN[1]} strokeWidth={2.6} strokeLinecap="round" />
      <circle cx={12} cy={8} r={6} fill={PIN[0]} stroke={PIN[1]} strokeWidth={2} />
      <circle cx={10} cy={6.4} r={1.8} fill="#fff" opacity={0.85} />
    </svg>
  )
}

/** Little sparks flying out of a found buddy. */
function Sparks({ tone }: { tone: Tone }) {
  return (
    <span className="pointer-events-none absolute inset-0">
      {Array.from({ length: 6 }, (_, k) => {
        const a = (k / 6) * Math.PI * 2
        return <motion.span key={k} className="absolute left-1/2 top-1/2 size-1.5 rounded-full" style={{ background: k % 2 ? '#fff' : PALETTE[tone][0] }}
          initial={{ x: 0, y: 0, opacity: 1, scale: 1 }} animate={{ x: Math.cos(a) * 26, y: Math.sin(a) * 26, opacity: 0, scale: 0.4 }} transition={{ duration: 0.55, ease: 'easeOut' }} />
      })}
    </span>
  )
}

/** A tiny "F" card that does the move, so the move has a name and a picture even with reduced motion. */
export function MoveCard({ move, go, still }: { move: Move; go: boolean; still: boolean }) {
  const m = MOVES[move], [face, side, ink] = PALETTE.sun
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-2xl bg-card px-3 py-1.5 shadow-[0_3px_0_var(--color-side)]">
      <div style={{ perspective: 300 }}>
        <div className="grid size-9 place-items-center rounded-xl font-display text-xl font-bold"
          style={{ background: face, color: ink, boxShadow: `0 3px 0 ${side}`, transform: `rotate3d(${m.axis.join(',')}, ${go ? m.deg : 0}deg)`, transition: still ? 'none' : 'transform 900ms cubic-bezier(.34,1.25,.5,1)' }}>F</div>
      </div>
      <div className="min-w-0 leading-tight">
        <div className="truncate font-display text-[15px] font-bold text-ink">{go ? m.name : 'The sky will move'}</div>
        <div className="truncate text-xs font-semibold text-muted">{go ? m.tip : 'Watch the F, and your pin'}</div>
      </div>
    </div>
  )
}

/** What one round of the dome shows. Every cell is in the sky's own, unturned place. */
export type DomeView = {
  n: number
  buddies: readonly Cell[]
  move: Move
  /** Buddies on show, and how they look: awake while you study, dozing as the lights go out. */
  show: 'awake' | 'sleepy' | 'none' | 'reveal'
  pin: Cell | null
  taps: readonly Cell[]
  turned: boolean
  /** The sky is dark (lights out, the move, and while you tap). */
  dark: boolean
  /** Every buddy found: they all jump in a wave. */
  party?: boolean
}

/**
 * The night-sky dome. `snap` turns the dome without animating (a replay
 * starting over, or reduced motion). `onTap` gets the sky's own cell under the
 * finger; `aim` lets How to play's ghost hand point at a cell.
 */
export function Dome({ v, snap = false, still = false, onTap, aim, size = 340 }: {
  v: DomeView; snap?: boolean; still?: boolean; onTap?: (c: Cell) => void; aim?: (c: Cell) => (el: HTMLElement | null) => void; size?: number
}) {
  const m = MOVES[v.move], deg = v.turned ? m.deg : 0
  const spin = `rotate3d(${m.axis.join(',')}, ${deg}deg)`, undo = `rotate3d(${m.axis.join(',')}, ${-deg}deg)`
  const ease = snap || still ? 'none' : 'transform 1050ms cubic-bezier(.34,1.22,.5,1)'
  const cell = (size * 0.7) / v.n, ball = cell * 0.78
  const pinAt = v.pin
  const centre = (c: Cell) => ({ x: c[1], y: c[0] })
  const gazeTo = (c: Cell) => (pinAt ? { x: centre(pinAt).x - centre(c).x, y: centre(pinAt).y - centre(c).y } : { x: 0, y: 0 })
  const reveal = v.show === 'reveal'
  const foundOrder = v.buddies.filter(b => has(v.taps, b))
  return (
    <div className="relative mx-auto select-none" style={{ width: size, height: size, perspective: 1000 }}>
      <div className="absolute inset-0 rounded-full" style={{ background: NIGHT.side, transform: 'translateY(8px)' }} />
      <div className="absolute inset-0 rounded-full" style={{ transform: spin, transition: ease, transformStyle: 'preserve-3d' }}>
        <motion.div className="absolute inset-0 overflow-hidden rounded-full" initial={false}
          animate={{ filter: v.dark ? 'brightness(0.62) saturate(0.8)' : 'brightness(1) saturate(1)' }} transition={{ duration: still ? 0 : 0.5 }}
          style={{ background: `radial-gradient(circle at 50% 38%, ${NIGHT.glow}, ${NIGHT.face} 72%)` }}>
          {/* a few far-off specks so it reads as sky; they don't move or flash */}
          {[[18, 30], [80, 22], [12, 70], [86, 64], [30, 88], [66, 90], [50, 8]].map(([x, y], k) => (
            <span key={k} className="absolute size-1 rounded-full bg-white/40" style={{ left: `${x}%`, top: `${y}%` }} />
          ))}
        </motion.div>
        {(['N', 'E', 'S', 'W'] as const).map((l, k) => (
          <span key={l} className="absolute font-display text-sm font-bold" style={{
            left: `${50 + 44 * Math.sin((k * Math.PI) / 2)}%`, top: `${50 - 44 * Math.cos((k * Math.PI) / 2)}%`,
            transform: `translate(-50%,-50%) ${undo}`, transition: ease, color: l === 'N' ? PIN[0] : 'rgba(255,255,255,.55)',
          }}>{l}</span>
        ))}
        <div className="absolute grid" style={{ inset: '15%', gridTemplateColumns: `repeat(${v.n}, 1fr)` }}>
          {Array.from({ length: v.n * v.n }, (_, idx) => {
            const c: Cell = [Math.floor(idx / v.n), idx % v.n]
            const bi = v.buddies.findIndex(b => b[0] === c[0] && b[1] === c[1])
            const isPin = !!pinAt && key(pinAt) === key(c)
            const tapped = has(v.taps, c)
            const found = reveal && bi >= 0 && tapped
            const missed = reveal && bi >= 0 && !tapped
            const wrong = reveal && bi < 0 && tapped
            const awake = (v.show === 'awake' || v.show === 'sleepy') && bi >= 0
            const order = found ? foundOrder.findIndex(b => key(b) === key(c)) : bi
            return (
              <button key={key(c)} ref={aim?.(c)} type="button" aria-label={`square ${c[0] + 1}, ${c[1] + 1}`}
                onClick={onTap ? () => onTap(c) : undefined} tabIndex={onTap ? 0 : -1}
                className="relative grid place-items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white/70" style={{ height: cell }}>
                <span className="absolute size-1.5 rounded-full bg-white/20" />
                <span className="relative grid place-items-center" style={{ transform: undo, transition: ease, width: ball, height: ball }}>
                  <AnimatePresence>
                    {awake && (
                      <motion.span key="awake" className="absolute inset-0"
                        initial={still ? false : { scale: 0, y: 14, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }}
                        exit={still ? { opacity: 0, transition: { duration: 0 } } : { scale: 0.15, opacity: 0, y: 10, transition: { duration: 0.32, delay: bi * 0.06 } }}
                        transition={{ type: 'spring', stiffness: 460, damping: 15, delay: still ? 0 : 0.08 + bi * 0.1 }}>
                        <Buddy i={bi} size={ball} mood={v.show === 'sleepy' ? 'sleepy' : pinAt ? 'idle' : 'hello'} gaze={gazeTo(c)} still={still} />
                      </motion.span>
                    )}
                    {found && (
                      <motion.span key="found" className="absolute inset-0"
                        initial={still ? false : { scale: 0, y: 18 }} animate={v.party && !still ? { scale: 1, y: [0, -16, 0, -6, 0] } : { scale: 1, y: 0 }}
                        transition={v.party && !still
                          ? { scale: { type: 'spring', stiffness: 520, damping: 13, delay: order * 0.12 }, y: { duration: 0.8, delay: 0.5 + order * 0.09, repeat: 1, repeatDelay: 0.4 } }
                          : { type: 'spring', stiffness: 520, damping: 13, delay: order * 0.12 }}>
                        <Buddy i={bi} size={ball} mood="cheer" still={still} />
                        {!still && <motion.span className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: order * 0.12 }}><Sparks tone={BUDDY[bi % BUDDY.length].tone} /></motion.span>}
                      </motion.span>
                    )}
                    {missed && (
                      <motion.span key="missed" className="absolute inset-0"
                        initial={still ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 0.92, opacity: 0.6 }}
                        transition={{ duration: 0.4, delay: still ? 0 : 0.35 + foundOrder.length * 0.12 + bi * 0.05 }}>
                        <Buddy i={bi} size={ball} mood="worried" still={still} />
                      </motion.span>
                    )}
                    {v.show === 'none' && tapped && (
                      <motion.span key="guess" className="absolute inset-[8%] grid place-items-center rounded-full border-[3px] border-dashed border-white/80 font-display text-lg font-bold text-white"
                        initial={still ? false : { scale: 1.6, opacity: 0, rotate: -40 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 0.3, opacity: 0, transition: { duration: 0.12 } }}
                        transition={{ type: 'spring', stiffness: 600, damping: 20 }}>?</motion.span>
                    )}
                    {wrong && (
                      <motion.span key="wrong" className="absolute inset-[18%] grid place-items-center rounded-full font-display text-base font-bold"
                        style={{ background: 'rgba(255,107,107,.25)', color: PALETTE.coral[0] }}
                        initial={still ? false : { scale: 1 }} animate={still ? { opacity: 0.8 } : { x: [0, -5, 5, -3, 0], opacity: [1, 1, 1, 1, 0.8] }}
                        transition={{ duration: 0.45, delay: 0.25 }}>✕</motion.span>
                    )}
                  </AnimatePresence>
                  {isPin && (
                    <motion.span key={`pin-${key(c)}`} className="pointer-events-none absolute z-10" style={{ top: -ball * 0.42, right: -ball * 0.12 }}
                      initial={still ? false : { y: -40, opacity: 0, rotate: -20 }} animate={{ y: 0, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 14 }}>
                      {!still && <motion.span className="absolute left-1/2 top-[80%] size-9 -translate-x-1/2 -translate-y-1/2 rounded-full border-2"
                        style={{ borderColor: PIN[0] }} initial={{ scale: 0.2, opacity: 1 }} animate={{ scale: 1.8, opacity: 0 }} transition={{ duration: 0.55, delay: 0.12 }} />}
                      <Pin size={ball * 0.62} />
                    </motion.span>
                  )}
                </span>
              </button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
