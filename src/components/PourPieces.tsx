import { motion, useReducedMotion } from 'motion/react'
import { Icon } from './icons'
import { jugMood, type JugMood } from '../lib/pour'

/**
 * Pour's pieces: the glass jug and the tap and sink buttons. Shared by the
 * Pour page and its How to play demo, so the demo always looks like the game.
 */

const WATER = 'linear-gradient(#8fe0ff, #2a9fd6)'

/**
 * A glass jug. Its height is its capacity; the water springs to its new level.
 * Its face (see `jugMood` in src/lib/pour.ts) shows what is happening to it:
 * `flow` is water leaving ('out') or arriving ('in'), `oops` a move it couldn't
 * make, `end` the solve ('won' for the jug holding the target, 'cheer' for its
 * partner), and `look` the side the other jug is on.
 */
export function Jug({ cap, amount, unit, width = 84, lifted, tilt, glow, pulse, flow = null, oops = false, end = null, look = 0 }: {
  cap: number; amount: number; unit: number; width?: number; lifted: boolean; tilt: number; glow: boolean; pulse: boolean
  flow?: 'out' | 'in' | null; oops?: boolean; end?: 'won' | 'cheer' | null; look?: -1 | 0 | 1
}) {
  const mood = jugMood({ amount, cap, lifted, flow, oops, end })
  return (
    <motion.span
      animate={pulse ? { y: [0, -8, 0], rotate: 0 } : { y: lifted ? -12 : 0, rotate: tilt }}
      transition={pulse ? { duration: 0.9, repeat: Infinity } : { type: 'spring', stiffness: 500, damping: 24 }}
      className="relative block overflow-hidden rounded-b-[26px] rounded-t-md border-4 border-t-0"
      style={{ width, height: cap * unit, borderColor: glow ? '#22c493' : lifted || pulse ? '#7b61ff' : 'var(--color-lilac-d)', background: 'color-mix(in srgb, var(--color-card) 65%, transparent)', boxShadow: glow ? '0 0 0 5px #22c49355' : lifted ? '0 0 0 4px #7b61ff40' : undefined }}>
      <motion.span className="absolute inset-x-0 bottom-0 block" initial={false} animate={{ height: amount * unit }} transition={{ type: 'spring', stiffness: 220, damping: 22 }} style={{ background: WATER }}>
        {amount > 0 && <span className="absolute -top-1.5 left-[-10%] right-[-10%] block h-3 rounded-[50%] bg-[#bdeeff]" />}
      </motion.span>
      <span className="absolute inset-y-1 left-2.5 block w-2.5 rounded-lg bg-white/40" />
      <JugFace mood={mood} look={look} size={Math.round(Math.min(66, Math.max(36, cap * unit * 0.8)))} />
    </motion.span>
  )
}

// ---------- the jug's face ----------
// Drawn over glass or water, in light or dark theme, so every line is dark ink on a white halo.
const INK = '#2a1f5c', SUN = '#ffc83d', BLUSH = '#ff6b8b'

function Line({ d, w = 2.6 }: { d: string; w?: number }) {
  return <>
    <path d={d} fill="none" stroke="#fff" strokeOpacity={0.85} strokeWidth={w + 2} strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} fill="none" stroke={INK} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
  </>
}
function Blob({ cx, cy, rx, ry }: { cx: number; cy: number; rx: number; ry: number }) {
  return <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={INK} stroke="#fff" strokeOpacity={0.85} strokeWidth={1.5} />
}
/** Two open eyes; `dx`/`dy` move the pupils, `r` the eye size. They blink every few seconds unless motion is reduced. */
function Eyes({ r = 5, dx = 0, dy = 0, shine, blink }: { r?: number; dx?: number; dy?: number; shine?: boolean; blink: boolean }) {
  return (
    <motion.g animate={blink ? { scaleY: [1, 1, 0.1, 1] } : undefined} transition={{ duration: 0.25, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 3.2 }}
      style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
      {[20, 40].map(x => <g key={x}>
        <circle cx={x} cy={14} r={r} fill="#fff" stroke={INK} strokeWidth={1.4} />
        <motion.circle initial={false} animate={{ cx: x + dx, cy: 14 + dy }} transition={{ type: 'spring', stiffness: 400, damping: 20 }} r={r * 0.48} fill={INK} />
        {shine && <circle cx={x + dx + 1} cy={12.6 + dy} r={0.9} fill="#fff" />}
      </g>)}
    </motion.g>
  )
}
const STAR = Array.from({ length: 10 }, (_, i) => {
  const a = ((-90 + i * 36) * Math.PI) / 180, r = i % 2 ? 2.6 : 6
  return `${i ? 'L' : 'M'}${(r * Math.cos(a)).toFixed(2)} ${(r * Math.sin(a)).toFixed(2)}`
}).join('') + 'z'
const cheeks = (r = 3.2) => <><ellipse cx={12} cy={22} rx={r} ry={r * 0.6} fill={BLUSH} opacity={0.55} /><ellipse cx={48} cy={22} rx={r} ry={r * 0.6} fill={BLUSH} opacity={0.55} /></>

function FaceParts({ mood, look, still }: { mood: JugMood; look: number; still: boolean }) {
  switch (mood) {
    case 'sleepy': return <>
      <Line d="M15 15q5 3 10 0M35 15q5 3 10 0" />
      <Blob cx={30} cy={25} rx={2} ry={2.2} />
      {!still && <motion.text x={46} y={8} fontSize={9} fontWeight={700} fontFamily="Fredoka,sans-serif" fill={INK} stroke="#fff" strokeWidth={2} paintOrder="stroke"
        animate={{ y: [8, 2], opacity: [0, 1, 0] }} transition={{ duration: 2, repeat: Infinity, repeatDelay: 0.6 }}>z</motion.text>}
    </>
    case 'calm': return <><Eyes dx={look * 1.6} blink={!still} /><Line d="M25 24q5 4 10 0" /></>
    case 'full': return <><Eyes r={5.6} dy={-1.6} blink={!still} />{cheeks(4.4)}<Line d="M25 26q2.5-2 5 0t5 0" w={2.2} /></>
    case 'lifted': return <>
      <Eyes r={5.8} dx={look * 2.2} shine blink={false} />
      <path d="M23 22q7 9 14 0z" fill={INK} stroke="#fff" strokeOpacity={0.85} strokeWidth={1.5} strokeLinejoin="round" />
    </>
    case 'pouring': return <><Line d="M15 16q5-6 10 0M35 16q5-6 10 0" w={3} />{cheeks()}<path d="M23 22q7 9 14 0z" fill={INK} stroke="#fff" strokeOpacity={0.85} strokeWidth={1.5} /></>
    // The mouth opens at about 0.11 s and 0.34 s; sfx.swallow in src/lib/sound.ts is timed to match.
    case 'gulping': return <>
      <Eyes r={5.4} dy={-2} blink={false} />
      <motion.ellipse cx={30} cy={25.5} rx={3.6} fill={INK} stroke="#fff" strokeOpacity={0.85} strokeWidth={1.5}
        initial={{ ry: 1.5 }} animate={still ? { ry: 3.5 } : { ry: [1.5, 4, 1.5, 4, 2.5] }} transition={{ duration: 0.45 }} />
    </>
    case 'oops': return <><Line d="M15 10l8 4-8 4M45 10l-8 4 8 4" w={2.8} /><Line d="M22 25q2-3 4 0t4 0t4 0t4 0" w={2.2} /></>
    case 'won': return <>
      {[20, 40].map(x => <g key={x} transform={`translate(${x} 14)`}>
        <motion.path d={STAR} fill={SUN} stroke={INK} strokeWidth={1.2} strokeLinejoin="round"
          animate={still ? undefined : { rotate: [0, 360] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'linear' }} />
      </g>)}
      {cheeks()}
      <path d="M21 21q9 12 18 0z" fill={INK} stroke="#fff" strokeOpacity={0.85} strokeWidth={1.5} strokeLinejoin="round" />
    </>
    case 'happy': return <><Line d="M15 16q5-6 10 0M35 16q5-6 10 0" w={3} />{cheeks()}<Line d="M24 23q6 6 12 0" /></>
  }
}

/** The face on a jug. A new mood pops in with a spring; a wince shakes. Hidden from screen readers: the jug's label already says how full it is. */
function JugFace({ mood, look, size }: { mood: JugMood; look: number; size: number }) {
  const still = !!useReducedMotion()
  return (
    <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden>
      <svg viewBox="0 0 60 34" width={size} height={size * 34 / 60} className="overflow-visible">
        <motion.g key={mood} initial={still ? false : { scale: 0.6, opacity: 0 }}
          animate={mood === 'oops' && !still ? { scale: 1, opacity: 1, x: [0, -3, 3, -2, 0] } : { scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 600, damping: 18, x: { duration: 0.35 } }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
          <FaceParts mood={mood} look={look} still={still} />
        </motion.g>
      </svg>
    </span>
  )
}

/** The tap (fill) or the sink (empty). It shakes when `nudge` changes. */
export function Station({ kind, active, nudge, onClick }: { kind: 'faucet' | 'sink'; active: boolean; nudge: number; onClick: () => void }) {
  return (
    <motion.button key={nudge} type="button" onClick={onClick} initial={nudge ? { x: 0 } : false} animate={nudge ? { x: [0, -6, 6, 0] } : { x: 0 }} transition={{ duration: 0.3 }}
      className="mx-auto flex min-h-11 items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-2 font-display font-semibold"
      style={{ background: active ? '#7b61ff22' : 'var(--color-soft)', borderColor: active ? '#7b61ff' : 'var(--color-line)', color: active ? 'var(--color-ink)' : 'var(--color-muted)' }}>
      <Icon name={kind} />{kind === 'faucet' ? 'Tap: fill' : 'Sink: empty'}
    </motion.button>
  )
}
