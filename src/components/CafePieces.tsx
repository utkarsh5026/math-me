import { AnimatePresence, motion, useReducedMotion } from 'motion/react'

/**
 * Pour Café's customers: round candy faces holding a cup with their order on
 * it. Shared by the Café board (PourCafe.tsx) and its How to play demo
 * (CafeHowTo.tsx), so the demo always looks like the game.
 */

export const GUESTS = [
  { name: 'Ana', tone: '#ff8fb8', side: '#d65a8a' },
  { name: 'Bo', tone: '#6fd3ff', side: '#2a9fd6' },
  { name: 'Cleo', tone: '#b8f28c', side: '#7cc24a' },
  { name: 'Dev', tone: '#ffa76b', side: '#d6702e' },
  { name: 'Eli', tone: '#ffc83d', side: '#d99a00' },
] as const
export const guestName = (k: number) => GUESTS[k % GUESTS.length].name

const INK = '#2a1f5c', BLUSH = '#ff6b8b', WATER = '#2a9fd6'

/**
 * How a customer feels:
 * - `wait`: in line, glancing at the counter.
 * - `next`: at the front, eager, eyes on whatever jug you pick up.
 * - `ready`: a jug holds exactly their order. Big shiny eyes, mouth open, a
 *   little hop and a "!": the board's own hint that you can serve now.
 * - `yum`: just served. Eyes squeeze shut, the cup comes up for a sip, hearts.
 * - `no`: the wrong jug. A frown, worried brows and a head shake.
 * - `cheer`: the shift is over. A big jump with the cup raised.
 */
export type GuestMood = 'wait' | 'next' | 'ready' | 'yum' | 'no' | 'cheer'

function Ink({ d, w = 3, fill = 'none' }: { d: string; w?: number; fill?: string }) {
  return <path d={d} fill={fill} stroke={INK} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
}

const box = { transformBox: 'fill-box', transformOrigin: 'center' } as const
const feet = { transformBox: 'fill-box', transformOrigin: '50% 100%' } as const

/**
 * One customer. `look` turns their eyes left or right (toward the jug you
 * picked up), `down` drops them to the counter, `full` fills their cup, `toast`
 * tilts the raised cup toward the middle, and `delay` offsets their idle loop
 * and their cheer so a row of them moves like a wave.
 */
export function Guest({ k, order, mood, size, full, look = 0, down = false, toast = 0, delay = 0 }: {
  k: number; order: number; mood: GuestMood; size: number; full: boolean
  look?: -1 | 0 | 1; down?: boolean; toast?: -1 | 0 | 1; delay?: number
}) {
  const g = GUESTS[k % GUESTS.length], still = !!useReducedMotion()
  const happy = mood === 'yum' || mood === 'cheer'
  // Each customer breathes and blinks on their own clock, so a queue never moves in lockstep.
  const beat = 2.1 + (k % 3) * 0.35
  const body = still ? {}
    : mood === 'ready' ? { animate: { y: [0, -7, 0] }, transition: { duration: 0.5, repeat: Infinity, repeatDelay: 0.45, ease: 'easeOut' as const } }
    : mood === 'no' ? { animate: { x: [0, -6, 6, -4, 3, 0], rotate: [0, -6, 6, -3, 0] }, transition: { duration: 0.45 } }
    : mood === 'yum' ? { animate: { y: [0, -12, 0, -4, 0] }, transition: { duration: 0.6 } }
    : mood === 'cheer' ? { animate: { y: [0, -16, 0, -16, 0, 0] }, transition: { duration: 1.6, times: [0, 0.15, 0.3, 0.45, 0.6, 1], repeat: Infinity, delay } }
    : { animate: { y: [0, -1.6, 0] }, transition: { duration: beat, repeat: Infinity, ease: 'easeInOut' as const, delay } }
  const eyeX = look * 1.8, eyeY = down ? 1.8 : mood === 'next' ? 0.8 : 0
  const r = mood === 'ready' ? 6.2 : mood === 'next' ? 5 : 4.2

  return (
    <motion.svg viewBox="0 0 80 96" width={size} height={size * 1.2} className="overflow-visible" aria-hidden {...body}>
      {/* A squash and stretch whenever the mood changes, from the feet. */}
      <motion.g key={mood} initial={still ? false : { scaleX: 1.12, scaleY: 0.86 }} animate={{ scaleX: 1, scaleY: 1 }}
        transition={{ type: 'spring', stiffness: 520, damping: 14 }} style={feet}>
        <circle cx={40} cy={34} r={28} fill={g.tone} stroke={g.side} strokeWidth={4} />
        <ellipse cx={30} cy={18} rx={9} ry={5} fill="#fff" opacity={0.35} />

        {/* brows */}
        {mood === 'next' && <><Ink d="M25 21q5-3 10 0" w={2.4} /><Ink d="M45 21q5-3 10 0" w={2.4} /></>}
        {mood === 'ready' && <><Ink d="M23 18q6-5 12-1" w={2.6} /><Ink d="M45 17q6-4 12 1" w={2.6} /></>}
        {mood === 'no' && <><Ink d="M24 22l10 3" w={2.6} /><Ink d="M56 22l-10 3" w={2.6} /></>}

        {/* eyes */}
        {happy
          ? <><Ink d="M24 31q5-7 10 0" /><Ink d="M46 31q5-7 10 0" /></>
          : mood === 'no'
            ? <><Ink d="M25 28l8 3.5-8 3.5" /><Ink d="M55 28l-8 3.5 8 3.5" /></>
            : <motion.g animate={still ? undefined : { scaleY: [1, 1, 0.08, 1] }}
                transition={{ duration: 0.22, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 2.6 + (k % 4) * 0.7, delay: delay + (k % 5) * 0.3 }} style={box}>
                {[30, 50].map(x => <g key={x}>
                  <circle cx={x} cy={30} r={r} fill="#fff" stroke={INK} strokeWidth={1.5} />
                  <motion.circle initial={false} animate={{ cx: x + eyeX, cy: 30 + eyeY }} transition={{ type: 'spring', stiffness: 380, damping: 20 }}
                    r={mood === 'ready' ? 3.4 : 2.3} fill={INK} />
                  {(mood === 'ready' || mood === 'next') && <motion.circle initial={false} animate={{ cx: x + eyeX + 1.2, cy: 28.6 + eyeY }} r={mood === 'ready' ? 1.4 : 0.9} fill="#fff" />}
                </g>)}
              </motion.g>}

        {/* mouth */}
        {mood === 'wait' && <Ink d="M34 42q6 3 12 0" />}
        {mood === 'next' && <Ink d="M32 41q8 7 16 0" />}
        {mood === 'ready' && <><ellipse cx={40} cy={44} rx={5} ry={6} fill={INK} /><ellipse cx={40} cy={47} rx={3} ry={2} fill={BLUSH} /></>}
        {mood === 'no' && <Ink d="M32 47q4-5 8-2t8-1" />}
        {happy && <><Ink d="M29 39q11 14 22 0z" fill={INK} w={2.6} /><path d="M35 46q5 4 10 0" fill={BLUSH} /></>}

        {/* cheeks: rosier when happy */}
        <ellipse cx={21} cy={40} rx={happy ? 5.5 : 4} ry={happy ? 3.2 : 2.4} fill={BLUSH} opacity={happy ? 0.75 : 0.45} />
        <ellipse cx={59} cy={40} rx={happy ? 5.5 : 4} ry={happy ? 3.2 : 2.4} fill={BLUSH} opacity={happy ? 0.75 : 0.45} />
      </motion.g>

      {/* the cup: up for a sip when served, raised high for a toast at the end of the shift */}
      <motion.g initial={false} style={box}
        animate={mood === 'yum' ? { y: -5, rotate: -14 } : mood === 'cheer' ? { y: -6, rotate: toast * 22 } : { y: 0, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
        <path d="M22 62h36l-4 32H26z" fill="var(--color-card)" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
        <motion.rect x={26} width={28} fill={WATER} initial={false} animate={{ y: full ? 66 : 92, height: full ? 26 : 0 }} transition={{ duration: still ? 0 : 0.35 }} />
        <text x={40} y={83} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight={700} fontSize={15} fill={full ? '#fff' : INK}>{order} L</text>
      </motion.g>

      {/* little extras: "!" when ready, hearts when served, a puff of "?" on a wrong jug */}
      <AnimatePresence>
        {mood === 'ready' && !still && (
          <motion.g key="bang" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 14 }} style={box}>
            <circle cx={68} cy={6} r={9} fill="#fff" stroke={INK} strokeWidth={2} />
            <text x={68} y={11.5} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight={700} fontSize={14} fill={INK}>!</text>
          </motion.g>
        )}
        {mood === 'no' && !still && (
          <motion.text key="huh" x={66} y={10} fontFamily="Fredoka,sans-serif" fontWeight={700} fontSize={18} fill={INK}
            initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 8 }} exit={{ opacity: 0 }}>?</motion.text>
        )}
      </AnimatePresence>
      {mood === 'yum' && !still && [0, 1].map(i => (
        <motion.path key={i} d="M0 3a3 3 0 0 1 6 0a3 3 0 0 1 6 0q0 4-6 8q-6-4-6-8z" fill={BLUSH}
          initial={{ x: i ? 58 : 10, y: 14, opacity: 0, scale: 0.4 }} animate={{ y: -14, opacity: [0, 1, 1, 0], scale: 1 }}
          transition={{ duration: 0.9, delay: 0.1 + i * 0.18, ease: 'easeOut' }} />
      ))}
    </motion.svg>
  )
}

/**
 * The queue at the counter. The front customer is big; everyone behind waits
 * small, glancing toward the front. A served customer sips and leaves to the
 * left, and the line steps up.
 */
export function Queue({ orders, served, happy, moodOf, onTap, look, down, ring, frontRef }: {
  orders: readonly number[]; served: number
  /** The customer just served, still at the counter for their sip. */
  happy: number | null
  /** The front customer's mood (served and waiting customers have their own). */
  moodOf: GuestMood
  onTap?: (k: number) => void; look: -1 | 0 | 1; down: boolean; ring: boolean
  /** A ref for the customer at the front, for the How to play hand to point at. */
  frontRef?: (el: HTMLElement | null) => void
}) {
  const shown = orders.map((o, k) => ({ o, k })).filter(({ k }) => k >= served || k === happy)
  return (
    <div className="flex min-h-[132px] items-end gap-1.5 overflow-hidden rounded-2xl bg-soft px-2 pt-2">
      <AnimatePresence initial={false}>
        {shown.map(({ o, k }) => {
          const front = k === happy || (happy === null && k === served)
          return (
            <motion.button layout key={k} type="button" onClick={() => onTap?.(k)} tabIndex={onTap ? undefined : -1} ref={front ? frontRef : undefined}
              initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -70, y: -16, rotate: -14 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              aria-label={`${guestName(k)} wants ${o} litres${front ? ', first in line' : ''}`}
              className={`flex flex-col items-center rounded-2xl pb-1 transition-shadow ${front && ring ? 'ring-4 ring-violet/40' : ''}`}>
              <Guest k={k} order={o} size={front ? 74 : 48} full={k === happy} delay={k * 0.4}
                mood={k === happy ? 'yum' : front ? moodOf : 'wait'} look={front ? look : -1} down={front && down} />
              <span className={`font-display font-bold ${front ? 'text-sm text-ink' : 'text-xs text-muted'}`}>{guestName(k)}</span>
            </motion.button>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
