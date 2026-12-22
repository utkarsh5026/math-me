import { motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { Card, PALETTE, type Tone } from './ui'
import Mascot, { type Mood } from './Mascot'
import { roomFor, type Ask } from '../lib/onelie'

/**
 * One Lie's pieces, in the Shields look: candies in glassy shells that crack,
 * worry, and pop into little ghosts (with two lies, a gold shell round the
 * lilac one); the snake that keeps neighbours touching for Runs only; Pi on a stage with its secret card, a
 * stamp for each answer, a nose that grows when the lie comes out, and the
 * dash it makes when it gets away. Shared by the game (src/pages/OneLie.tsx)
 * and its How to play (OneLieHowTo.tsx).
 */

const INK = '#2a1f5c'
const BOUNCE = { type: 'spring', stiffness: 520, damping: 13 } as const

export type Face = 'calm' | 'up' | 'keen' | 'worried' | 'winner'

/** A candy's face. `up`: watching Pi think; `keen`: picked; `worried`: one hit from popping. */
function CandyFace({ face, blink }: { face: Face; blink?: boolean }) {
  const dy = face === 'up' ? -2.5 : 0
  return (
    <svg viewBox="0 0 40 22" className="w-[62%]" aria-hidden="true">
      {face === 'winner' || face === 'keen'
        ? <g fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round"><path d="M8 9q4-6 8 0M24 9q4-6 8 0" /></g>
        : <g fill={INK} style={{ transform: blink ? 'scaleY(.12)' : undefined, transformOrigin: '20px 8px' }}>
            <circle cx="12" cy="8" r="4.6" fill="#fff" /><circle cx="28" cy="8" r="4.6" fill="#fff" />
            <circle cx="12" cy={8 + dy} r="2.5" /><circle cx="28" cy={8 + dy} r="2.5" />
          </g>}
      {face === 'worried' && <path d="M6 3l7-2.5M34 3l-7-2.5" stroke={INK} strokeWidth="2" strokeLinecap="round" />}
      {face === 'winner' ? <path d="M13 13q7 9 14 0z" fill={INK} />
        : face === 'keen' ? <path d="M15 14q5 5 10 0" fill="none" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />
        : face === 'worried' ? <path d="M14 17q1.5-2.5 3 0t3 0t3 0t3 0" fill="none" stroke={INK} strokeWidth="1.8" strokeLinecap="round" />
        : face === 'up' ? <circle cx="20" cy="16" r="2" fill={INK} />
        : <path d="M16.5 15.5h7" stroke={INK} strokeWidth="2.2" strokeLinecap="round" />}
    </svg>
  )
}

/** Bits flying off a candy: glassy shards when a shell cracks, crumbs when it pops. They arc up, then fall. */
function Bits({ delay, colors, r, glass }: { delay: number; colors: readonly string[]; r: number; glass?: boolean }) {
  return <>{Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + 0.3, x = Math.cos(a) * r, y = Math.sin(a) * r * 0.8
    return <motion.span key={i} aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 z-10"
      style={{ width: r / 3.4, height: r / 3.4, marginLeft: -r / 7, marginTop: -r / 7, background: colors[i % colors.length], borderRadius: glass ? 1 : 99, clipPath: glass ? 'polygon(50% 0, 100% 90%, 0 65%)' : undefined }}
      initial={{ x: 0, y: 0, opacity: 0, rotate: 0 }} animate={{ x: [0, x, x * 1.25], y: [0, y - r * 0.35, y + r * 0.9], opacity: [1, 1, 0], rotate: 200 + i * 40 }}
      transition={{ duration: 0.6, delay, times: [0, 0.4, 1], ease: 'easeOut' }} />
  })}</>
}

/** The little ghost of a popped number, drifting up with a wave of its tail. */
function Ghost({ n, delay, small }: { n: number; delay: number; small?: boolean }) {
  return (
    <motion.svg aria-hidden viewBox="0 0 40 46" className={`pointer-events-none absolute left-1/2 top-0 z-20 -translate-x-1/2 ${small ? 'w-7' : 'w-11'}`}
      initial={{ y: 6, opacity: 0, scale: 0.4 }} animate={{ y: [6, -14, -58], x: [0, 7, -5], opacity: [0, 0.95, 0], scale: [0.4, 1, 0.9] }} transition={{ duration: 1.1, delay: delay + 0.08, times: [0, 0.35, 1], ease: 'easeOut' }}>
      <path d="M4 42V20a16 16 0 0 1 32 0v22l-5.3-5-5.4 5-5.3-5-5.3 5-5.4-5z" fill="#fff" stroke="#c9b8ff" strokeWidth="2.5" strokeLinejoin="round" />
      <circle cx="14" cy="18" r="2.5" fill={INK} /><circle cx="26" cy="18" r="2.5" fill={INK} />
      <text x="20" y="34" textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight="700" fontSize="12" fill="#7b61ff">{n}</text>
    </motion.svg>
  )
}

/**
 * One number as a candy. Three lives (`max` 3, when Pi may lie twice): a gold
 * shell round the lilac one. Two lives: blue, in its shell. One: the shell is gone
 * and it leans, orange and worried. None: a faint chip where it stood. A change
 * of `lives` plays its crack or pop after `delay` seconds, so an answer ripples
 * across the board; the state itself is already right for screen readers.
 */
export function Candy({ n, lives, on, winner, face, blink, small, delay = 0, still, nudge, max = 2 }: {
  n: number; lives: number; max?: 2 | 3; on?: boolean; winner?: boolean; face: Face; blink?: boolean; small?: boolean; delay?: number; still?: boolean; nudge?: boolean
}) {
  const [fill, side, ink] = PALETTE[winner ? 'sun' : lives >= 2 ? 'sky' : 'orange']
  const t = still ? { duration: 0 } : undefined
  const ring = small ? 4 : 7, gap = small ? 1 : 3
  const radius = small ? 'rounded-xl' : 'rounded-2xl'
  return (
    <span className="pointer-events-none absolute inset-0 block">
      <motion.span initial={false}
        animate={lives ? { scale: winner ? 1.12 : 1, y: on ? (small ? -3 : -6) : 0, rotate: lives === 1 && !winner ? (n % 2 ? -5 : 5) : 0, opacity: 1 } : { scale: 0.6, y: 0, rotate: n % 2 ? 14 : -14, opacity: 0.75 }}
        transition={t ?? { ...BOUNCE, delay: on ? 0 : delay }}
        className={`absolute inset-0 grid content-center justify-items-center font-display font-bold ${radius} ${small ? 'text-base' : 'text-2xl leading-7'}`}
        style={{
          background: lives ? fill : 'var(--color-soft)', color: lives ? ink : 'var(--color-muted)',
          boxShadow: !lives ? 'none' : on ? `0 0 0 ${gap}px var(--color-card), 0 0 0 ${ring}px ${PALETTE.violet[0]}, 0 ${ring + 5}px 0 ${side}` : nudge ? `0 0 0 ${ring}px ${PALETTE.sun[0]}` : `0 ${small ? 3 : 5}px 0 ${side}`,
          // The colour flips with the crack, not before it.
          transition: still || on ? undefined : `background-color .12s ${delay}s, color .12s ${delay}s, box-shadow .12s ${delay}s`,
        }}>
        {/* Startled by a hit: a squash and a jump, keyed by the lives left so it plays once per hit. */}
        <motion.span key={lives} className="grid w-full justify-items-center" initial={false}
          animate={still || !lives || lives === max ? undefined : { y: [0, -9, 2, 0], scaleY: [1, 1.18, 0.88, 1] }} transition={{ duration: 0.42, delay }}>
          {lives > 0 && !small && <CandyFace face={face} blink={blink} />}
          <span className={lives ? '' : 'line-through'}>{n}</span>
        </motion.span>
      </motion.span>
      {/* The shell. It stays mounted, so its crack waits for this answer's ripple like everything else. */}
      <motion.span className={`absolute block ${small ? '-inset-[3px] rounded-[15px] border-[3px]' : '-inset-[6px] rounded-[22px] border-4'}`} style={{ borderColor: PALETTE.lilac[1] }}
        initial={false} animate={lives >= 2 && !winner ? { scale: 1, opacity: on ? 0 : 1 } : { scale: 1.3, opacity: 0 }} transition={t ?? { duration: 0.18, delay: on || lives >= 2 ? 0 : delay }}>
        <span className="absolute left-1.5 top-1 block h-1.5 w-3 rounded-full bg-white/80" />
      </motion.span>
      {max === 3 && <motion.span className={`absolute block ${small ? '-inset-[7px] rounded-[18px] border-[3px]' : '-inset-[11px] rounded-[26px] border-4'}`} style={{ borderColor: PALETTE.sun[0] }}
        initial={false} animate={lives === 3 && !winner ? { scale: 1, opacity: 1 } : { scale: 1.3, opacity: 0 }} transition={t ?? { duration: 0.18, delay: lives === 3 ? 0 : delay }} />}
      {!still && max === 3 && lives === 2 && !winner && <Bits key="gold" glass delay={delay} colors={[PALETTE.sun[0], PALETTE.sun[1], '#ffffff']} r={small ? 24 : 44} />}
      {!still && lives === 1 && !winner && <Bits key="crack" glass delay={delay} colors={[PALETTE.lilac[1], PALETTE.lilac[0], '#ffffff']} r={small ? 22 : 40} />}
      {!still && lives === 0 && <><Bits key="pop" delay={delay} colors={[PALETTE.orange[0], PALETTE.orange[1], PALETTE.sun[0]]} r={small ? 26 : 46} /><Ghost n={n} delay={delay} small={small} /></>}
      {winner && <motion.svg viewBox="0 0 40 26" className="absolute -top-5 left-1/2 z-10 w-9 -translate-x-1/2" initial={still ? false : { y: -40, rotate: -30, opacity: 0 }} animate={{ y: 0, rotate: 6, opacity: 1 }} transition={BOUNCE} aria-hidden="true">
        <path d="M5 23L2 6l10 7 8-11 8 11 10-7-3 17z" fill={PALETTE.sun[0]} stroke={PALETTE.sun[1]} strokeWidth="2.5" strokeLinejoin="round" /><circle cx="20" cy="17" r="2.6" fill={PALETTE.coral[0]} />
      </motion.svg>}
    </span>
  )
}

/** Pi's nose, growing out like a telescope when its lie comes out, and again for a second one, with a leaf on the tip. Drawn on Pi's face (Mascot's `wear`). */
export function Nose({ lies = 1, still }: { lies?: number; still?: boolean }) {
  return (
    <motion.g initial={still ? false : { scaleX: 0.05 }} animate={{ scaleX: lies > 1 ? 1.4 : 1 }} transition={{ type: 'spring', stiffness: 170, damping: 7 }} style={{ originX: '52px', originY: '62px' }}>
      <path d="M52 57.5h42a4 4 0 0 1 0 8H52a4 4 0 0 1 0-8z" fill="#ff8fb8" stroke="#d65a8a" strokeWidth="2.5" />
      <path d="M64 58.5v6M76 58.5v6" stroke="#d65a8a" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M95 57c-1-7 4-11 10-11 0 7-4 11-10 11z" fill="#22c493" stroke="#138a66" strokeWidth="1.8" strokeLinejoin="round" />
    </motion.g>
  )
}

/** Pi's secret card, held against its cheek. It wiggles when Pi is rattled and turns over when Pi is cornered. */
export function SecretCard({ n, open, rattled, still, size = 34 }: { n: number | null; open: boolean; rattled?: boolean; still?: boolean; size?: number }) {
  return (
    <motion.span aria-hidden className="grid place-items-center rounded-lg border-2 border-white font-display font-bold" initial={false}
      animate={open ? { rotateY: [90, 0], scale: [1.1, 1.35], rotate: -6 } : { rotateY: 0, scale: 1, rotate: rattled && !still ? [-14, -4, -14] : -10 }}
      transition={open ? { duration: still ? 0 : 0.35 } : rattled && !still ? { duration: 0.35, repeat: Infinity } : BOUNCE}
      style={{ width: size, height: size * 1.25, fontSize: size * 0.55, background: PALETTE[open ? 'sun' : 'violet'][0], color: PALETTE[open ? 'sun' : 'violet'][2], boxShadow: '0 3px 0 rgba(42,31,92,.35)' }}>
      {open ? n : '?'}
    </motion.span>
  )
}

/** How long Pi's getaway takes, in seconds. */
export const DASH_S = 1.5

/** Pi, its card and its speech bubble. `dash` sends Pi off one side with its card and back in from the other. */
export function PiStage({ pi, say, big, size = 92, card, dash, lied, rattled, still, onPoke, children }: {
  pi: { mood: Mood; rest?: Parameters<typeof Mascot>[0]['rest']; play?: number }; say: string; big?: 'yes' | 'no' | null; size?: number
  card: { n: number | null; open: boolean }; dash?: number; lied?: number; rattled?: boolean; still?: boolean; onPoke?: () => void; children?: ReactNode
}) {
  const reduce = !!useReducedMotion() || still
  return (
    <div className="flex items-center gap-3 overflow-x-clip pl-2.5 pt-1">
      <motion.div key={dash ?? 0} className="relative shrink-0" onPointerDown={onPoke}
        animate={dash && !reduce ? { x: [0, -10, -10, 460, 460, -170, 0], rotate: [0, -8, -8, 16, 0, 10, 0] } : undefined}
        transition={{ duration: DASH_S, times: [0, 0.1, 0.18, 0.45, 0.46, 0.62, 1], ease: 'easeInOut' }}>
        <Mascot {...pi} loop={!!lied} size={size} tappable={!!onPoke} wear={lied ? <Nose lies={lied} still={reduce} /> : undefined} />
        <span className="absolute bottom-0 -left-1"><SecretCard {...card} rattled={rattled} still={reduce} size={size * 0.34} /></span>
      </motion.div>
      <motion.div key={say} role="status" initial={still ? false : { scale: 0.7, x: -14 }} animate={{ scale: 1, x: 0 }} transition={{ type: 'spring', stiffness: 560, damping: 17 }} style={{ originX: 0 }}
        className={`relative min-w-0 rounded-2xl px-4 py-2.5 font-display font-bold leading-snug shadow-[0_4px_0_var(--color-side)] ${lied ? (lied > 1 ? 'ml-11' : 'ml-5') : ''} ${big === 'yes' ? 'bg-mint-l' : big === 'no' ? 'bg-coral-l' : 'bg-card'}`}>
        <span aria-hidden className={`absolute -left-1.5 top-1/2 size-3 -translate-y-1/2 rotate-45 ${big === 'yes' ? 'bg-mint-l' : big === 'no' ? 'bg-coral-l' : 'bg-card'}`} />
        <span className="relative">{say}</span>{children}
      </motion.div>
    </div>
  )
}

/** The answer slammed onto the board like a rubber stamp. It never blocks a tap and is gone in under a second. */
export function Stamp({ yes, small }: { yes: boolean; small?: boolean }) {
  const [face, side, ink] = PALETTE[yes ? 'mint' : 'coral']
  return (
    <motion.div aria-hidden className="pointer-events-none absolute inset-0 z-30 grid place-items-center" exit={{ opacity: 0, scale: 0.8 }} transition={{ duration: 0.15 }}>
      <motion.span className="absolute size-16 rounded-full border-[6px]" style={{ borderColor: face }} initial={{ scale: 0.5, opacity: 0.8 }} animate={{ scale: small ? 4 : 6.5, opacity: 0 }} transition={{ duration: 0.45, ease: 'easeOut' }} />
      <motion.span className={`rounded-3xl px-6 py-2 font-display font-bold ${small ? 'text-3xl' : 'text-5xl'}`} style={{ background: face, color: ink, boxShadow: `0 6px 0 ${side}` }}
        initial={{ scale: 2.4, rotate: yes ? 14 : -14, opacity: 0 }} animate={{ scale: 1, rotate: yes ? -7 : 7, opacity: 1 }} transition={{ type: 'spring', stiffness: 700, damping: 17 }}>{yes ? 'YES!' : 'NO!'}</motion.span>
    </motion.div>
  )
}

/** The question counter: a lamp per question, lit with Pi's answer. At the end each lie's lamp spins round and owns up. Nine or ten lamps stand in two rows. */
export function Lamps({ q, log, lies, still }: { q: number; log: readonly Ask[]; lies: readonly number[]; still?: boolean }) {
  return (
    <div className={q > 8 ? 'grid grid-cols-5 gap-1.5' : `flex justify-center ${q > 7 ? 'gap-1' : 'gap-1.5'}`} role="img" aria-label={`${log.length} of ${q} questions asked`}>
      {Array.from({ length: q }, (_, i) => {
        const x = log[i], isLie = lies.includes(i), last = i === q - 1 && i === log.length && !lies.length
        const [face, side, ink] = PALETTE[isLie ? 'coral' : x?.yes ? 'mint' : 'orange']
        return (
          <motion.div key={`${i}${x ? (isLie ? 'lie' : 'lit') : ''}`} initial={still || !x ? false : isLie ? { rotate: -360, scale: 0.4 } : { scale: 1.6, y: -8 }} animate={{ rotate: isLie ? -8 : 0, scale: isLie ? 1.25 : 1, y: 0 }} transition={BOUNCE}
            className={`grid place-items-center rounded-xl font-display font-bold ${q > 8 ? 'h-8 w-12 text-sm' : q > 7 ? 'h-9 w-[34px] text-[13px]' : 'h-9 w-9 text-sm'} ${x ? '' : last ? 'border-2 border-coral text-bad' : 'border-2 border-dashed border-line text-muted'} ${isLie ? 'z-10' : ''}`}
            style={x ? { background: face, color: ink, boxShadow: `0 3px 0 ${side}` } : undefined}>
            {isLie ? 'LIE!' : x ? (x.yes ? 'Yes' : 'No') : i + 1}
          </motion.div>
        )
      })}
    </div>
  )
}

/** Where n sits when rows alternate direction, so neighbours always touch. */
export const snakeAt = (n: number, cols: number) => {
  const r = Math.floor((n - 1) / cols), k = (n - 1) % cols
  return { r, c: r % 2 ? cols - 1 - k : k }
}
/** The path under the numbers when only runs may be asked about, with the picked run lit. `ratio` is a cell's height over its width. */
export function SnakePath({ N, cols, run, ratio = 1 }: { N: number; cols: number; run: readonly number[]; ratio?: number }) {
  const rows = Math.ceil(N / cols), h = 20 * ratio
  const line = (ns: readonly number[]) => `M${ns.map(n => { const { r, c } = snakeAt(n, cols); return `${c * 20 + 10} ${r * h + h / 2}` }).join('L')}${ns.length === 1 ? 'h.01' : ''}`
  return (
    <svg viewBox={`0 0 ${cols * 20} ${rows * h}`} className="absolute inset-0 size-full" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={line(Array.from({ length: N }, (_, i) => i + 1))} stroke="var(--color-line)" strokeWidth="4.5" />
      {run.length > 0 && <path d={line(run)} stroke={PALETTE.violet[0]} strokeWidth="7" />}
    </svg>
  )
}

const TONES: Tone[] = ['sky', 'sun', 'pink', 'mint', 'orange', 'lilac', 'lime', 'violet']
/** Squares one number needs with q questions: Pi honest, one lie, or two. */
const squares = (q: number, lies: 1 | 2) => (lies === 2 ? roomFor(0, 0, q, 1) : roomFor(1, 0, q)).used
/**
 * The squares: 2^q strings of answers, each number filling the ones it needs,
 * one number after another. On an impossible board the first number that
 * doesn't fit spills over in coral.
 */
export function RoomGrid({ N, q, lies = 1, still }: { N: number; q: number; lies?: 1 | 2; still?: boolean }) {
  const cells = 2 ** q, each = squares(q, lies), over = N * each > cells, fit = Math.floor(cells / each)
  const shown = over ? fit + 1 : N, cols = q >= 7 ? 16 : 8
  // Past 256 squares: small ones drawn as one picture, a number at a time.
  if (cells > 256) return (
    <svg viewBox={`0 0 320 ${cells / 3.2}`} className="mx-auto w-full max-w-80" aria-hidden="true">
      {Array.from({ length: Math.max(shown, Math.ceil(cells / each)) }, (_, n) => (
        <motion.g key={n} initial={still || n >= shown ? false : { opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 20, delay: still ? 0 : 0.2 + n * 0.09 }}>
          {Array.from({ length: Math.min(each, cells - n * each) }, (_, k) => { const i = n * each + k
            return <rect key={k} x={(i % 32) * 10 + 0.5} y={Math.floor(i / 32) * 10 + 0.5} width="9" height="9" rx="2.5" fill={n >= shown ? 'var(--color-soft)' : PALETTE[over && n === fit ? 'coral' : TONES[n % TONES.length]][0]} /> })}
        </motion.g>
      ))}
    </svg>
  )
  return (
    <div className="mx-auto grid w-full max-w-80 gap-1" style={{ gridTemplateColumns: `repeat(${cols}, 1fr)` }} aria-hidden="true">
      {Array.from({ length: cells }, (_, i) => {
        const n = Math.floor(i / each), filled = n < shown, spill = over && n === fit
        const t = PALETTE[TONES[n % TONES.length]]
        return (
          <div key={i} className="relative aspect-square rounded-md bg-soft">
            {filled && <motion.div className="absolute inset-0 grid place-items-center rounded-md font-display text-[10px] font-bold" style={{ background: spill ? PALETTE.coral[0] : t[0], color: spill ? '#fff' : t[2] }}
              initial={still ? false : { scale: 0, y: -14 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 16, delay: still ? 0 : 0.2 + n * Math.min(0.14, 1.5 / shown) + (i % each) * 0.012 }}>{i % each === 0 || cols === 8 ? n + 1 : ''}</motion.div>}
          </div>
        )
      })}
    </div>
  )
}

/** Why a board can't be done, or how tight it was: the count, square by square. */
export function RoomCard({ N, q, lies = 1, still }: { N: number; q: number; lies?: 1 | 2; still?: boolean }) {
  const cells = 2 ** q, each = squares(q, lies), used = N * each, over = used > cells
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">{over ? 'Not enough room' : used === cells ? 'A perfect fit' : 'Why it could be done'}</h2>
      <p className="mb-3 mt-1 font-semibold leading-relaxed text-body">{q} yes or no answers can come out {cells} different ways, one per square. Each number needs <b className="text-ink">{each}</b> squares of its own: {lies === 2 ? `1 if Pi is honest, ${q} for one lie and ${each - q - 1} for each pair of questions it could lie on.` : 'one if Pi is honest, and one for each question it could lie on.'}</p>
      <RoomGrid N={N} q={q} lies={lies} still={still} />
      <p className="num mt-3 text-center text-lg font-bold">{N} × {each} = <span className={over ? 'text-bad' : 'text-mint-d'}>{used}</span> {over ? '>' : used === cells ? '=' : '<'} {cells}</p>
      <p className="mt-1 text-center font-semibold text-body">
        {over ? `Only ${Math.floor(cells / each)} numbers fit. Two of the ${N} would have to share a square, and then you couldn’t tell them apart.`
          : used === cells ? 'Not one square to spare: every question had to split the numbers exactly.'
          : `${cells - used} ${cells - used === 1 ? 'square' : 'squares'} to spare.`}
      </p>
    </Card>
  )
}
