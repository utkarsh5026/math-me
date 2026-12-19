import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { PALETTE, type Tone } from './ui'
import { DOWNBEATS, STEPS, type Groove } from '../lib/chime'

/**
 * Chime's pieces, shared by the game (src/pages/Chime.tsx) and its How to play:
 * the beat wheel and the row of bells.
 *
 * The wheel is a music-box dial: one turn is one loop of eight steps, the bold
 * marks at 12 and 6 o'clock are the two big beats, and a gold hand sweeps round.
 * Each bell has its own ring on the dial, so a peg shows both when a note falls
 * and which bell plays it. While Pi plays, its pegs pop in faintly as each note
 * rings; in your turn only the notes you have locked stay, as solid pegs, and
 * the hand plucks them as it passes.
 */

/** One candy colour per bell. */
export const BELL_TONES: Tone[] = ['pink', 'sun', 'mint', 'sky', 'lilac']
/** Keys 1 to 5 ring the bells. */
export const BELL_KEYS = ['1', '2', '3', '4', '5']

export type RingKind = 'ring' | 'lock' | 'slip'
/** A bell's latest strike: `n` counts strikes, so the same kind can animate again. */
export type Ring = { n: number; kind: RingKind }

const R = 112, C = 130
const ang = (k: number) => (-90 + (k / STEPS) * 360) * (Math.PI / 180)
const at = (k: number, r: number) => [C + r * Math.cos(ang(k)), C + r * Math.sin(ang(k))] as const

/**
 * The wheel. `pos` is where the hand is, in steps (fractional while it sweeps;
 * null leaves it at the top). `pegs` are Pi's notes showing, `locked` yours;
 * `all` shows every note (the end screen). `centre` sits in the hub.
 */
export function ChimeWheel({ groove, pos, pegs = [], locked = [], all = false, centre, still = false, label }: {
  groove: Groove; pos: number | null; pegs?: readonly number[]; locked?: readonly number[]; all?: boolean; centre?: ReactNode; still?: boolean; label?: string
}) {
  const reduce = !!useReducedMotion() || still
  const lane = (b: number) => 50 + (b * 56) / Math.max(1, groove.bells - 1)
  const turn = pos === null ? 0 : ((pos % STEPS) + STEPS) % STEPS
  const now = pos === null ? -1 : Math.floor(turn + 0.5) % STEPS
  return (
    <svg viewBox="0 0 260 260" className="mx-auto block w-full max-w-[300px]" role="img" aria-label={label ?? `Beat wheel: ${groove.notes.length} notes on ${groove.bells} bells`}>
      <circle cx={C} cy={C} r={R + 12} fill="#2a1f5c" />
      <circle cx={C} cy={C} r={R} fill="#352a6e" />
      {Array.from({ length: groove.bells }, (_, b) => (
        <circle key={b} cx={C} cy={C} r={lane(b)} fill="none" stroke={PALETTE[BELL_TONES[b]][0]} strokeOpacity={0.25} strokeWidth={2} strokeDasharray="2 5" />
      ))}
      {Array.from({ length: STEPS }, (_, k) => {
        const big = (DOWNBEATS as readonly number[]).includes(k)
        const [x1, y1] = at(k, R - 5), [x2, y2] = at(k, R + 7)
        return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke="white" strokeOpacity={big ? 0.95 : 0.35} strokeWidth={big ? 4.5 : 2} strokeLinecap="round" />
      })}
      <AnimatePresence>
        {groove.notes.map((n, i) => {
          const mine = locked.includes(i), shown = all || mine || pegs.includes(i)
          if (!shown) return null
          const [x, y] = at(n.step, lane(n.bell))
          const [face, side] = PALETTE[BELL_TONES[n.bell]]
          const plucked = (mine || all) && n.step === now
          return (
            <motion.g key={`${i}:${mine || all ? 'mine' : 'pi'}`} initial={reduce ? false : { scale: 0, opacity: 0 }} animate={{ scale: plucked && !reduce ? 1.25 : 1, opacity: mine || all ? 1 : 0.7 }}
              exit={reduce ? { opacity: 0 } : { scale: 0.4, opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}>
              <circle cx={x} cy={y + 2} r={10} fill={side} />
              <circle cx={x} cy={y} r={10} fill={face} stroke={mine || all ? 'white' : face} strokeWidth={2} />
            </motion.g>
          )
        })}
      </AnimatePresence>
      <g transform={`rotate(${(turn / STEPS) * 360} ${C} ${C})`}>
        <line x1={C} y1={C} x2={C} y2={C - R + 3} stroke="#ffc83d" strokeWidth={5} strokeLinecap="round" />
        <circle cx={C} cy={C - R + 3} r={6} fill="#ffc83d" />
      </g>
      <circle cx={C} cy={C} r={21} fill="#ffc83d" stroke="#d99a00" strokeWidth={3} />
      <text x={C} y={C + 6} textAnchor="middle" fontSize={17} fontWeight={700} fill="#4a2c00" style={{ fontFamily: 'Fredoka, sans-serif' }}>{centre ?? '♪'}</text>
    </svg>
  )
}

/** The bells: round candy buttons, one per bell, with their key under them. A strike bounces the bell; a lock adds a pop and a ring; a slip goes coral and shakes. */
export function BellRow({ bells, rings, onTap, active = false, aim, still = false }: {
  bells: number; rings: readonly Ring[]; onTap?: (bell: number) => void; active?: boolean
  aim?: (bell: number) => ((el: HTMLElement | null) => void) | undefined; still?: boolean
}) {
  const reduce = !!useReducedMotion() || still
  return (
    <div className="mt-3 flex justify-center gap-2 sm:gap-3" role="group" aria-label="Bells">
      {Array.from({ length: bells }, (_, b) => {
        const r = rings[b] ?? { n: 0, kind: 'ring' }
        const slip = r.n > 0 && r.kind === 'slip'
        const [face, side, text] = slip ? PALETTE.coral : PALETTE[BELL_TONES[b]]
        const move = !r.n || reduce ? undefined
          : r.kind === 'slip' ? { x: [0, -5, 5, -3, 0] }
            : r.kind === 'lock' ? { y: [0, 5, 0], scale: [1, 1.15, 1] } : { y: [0, 5, 0] }
        return (
          <div key={b} ref={aim?.(b)} className="relative">
            <motion.button key={r.n} type="button" aria-label={`Bell ${b + 1}`} disabled={!onTap}
              onPointerDown={e => { if (active && onTap) { e.preventDefault(); onTap(b) } }}
              onKeyDown={e => { if ((e.key === 'Enter' || e.key === ' ') && active && onTap) { e.preventDefault(); if (!e.repeat) onTap(b) } }}
              initial={false} animate={move} transition={{ duration: r.kind === 'slip' ? 0.3 : 0.2 }}
              className="grid size-14 place-items-center rounded-full font-display text-lg font-bold sm:size-16"
              style={{ background: face, color: text, boxShadow: `0 5px 0 ${side}` }}>
              <BellGlyph colour={text} />
              <span className="sr-only">{BELL_KEYS[b]}</span>
            </motion.button>
            {r.kind === 'lock' && r.n > 0 && !reduce && (
              <motion.span key={`ring${r.n}`} aria-hidden="true" className="pointer-events-none absolute inset-0 rounded-full border-2"
                style={{ borderColor: face }} initial={{ scale: 1, opacity: 0.9 }} animate={{ scale: 1.7, opacity: 0 }} transition={{ duration: 0.45 }} />
            )}
            <div className="mt-1.5 text-center font-display text-xs font-bold text-muted">{BELL_KEYS[b]}</div>
          </div>
        )
      })}
    </div>
  )
}

function BellGlyph({ colour }: { colour: string }) {
  return (
    <svg width={26} height={26} viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke={colour} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3a5 5 0 0 0-5 5c0 4-1.5 6-2.5 7.5h15C18.5 14 17 12 17 8a5 5 0 0 0-5-5z" />
      <path d="M10 19a2 2 0 0 0 4 0" />
    </svg>
  )
}
