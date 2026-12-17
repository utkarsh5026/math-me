import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, PALETTE, type Tone } from './ui'
import { clueText, NAMES, rowCells, truthText, type Board } from '../lib/liars'

/**
 * Liars' pieces, in the Portraits look: candy faces that get a halo and a
 * hop when proven honest, or horns, a wobble and a puff of smoke when caught
 * lying, and say a short line in a speech bubble. Shared by the game
 * (src/pages/Liars.tsx) and its How to play (LiarsHowTo.tsx).
 */

const TONES: Tone[] = ['sky', 'sun', 'pink', 'lime', 'orange', 'lilac', 'sky', 'pink', 'sun', 'lime', 'lilac', 'orange', 'pink', 'sun', 'sky', 'lime', 'orange', 'lilac', 'pink', 'sky']
const COLS = 'ABCDE'
const INK = '#2a1f5c'

/** A speech bubble over someone: their line after a mark, "Prove it!" to an unproven one, "Nope!" to a wrong one. */
export type Say = { cell: number; kind: 'honest' | 'liar' | 'unproven' | 'wrong'; text: string; n: number }

/** A face: -1 unmarked, 0 honest (halo, grin, rosy cheeks), 1 liar (horns, narrowed eyes, a smirk). */
export function Face({ i, mark, size, still }: { i: number; mark: number; size: number; still?: boolean }) {
  const [face, side] = PALETTE[TONES[i % TONES.length]]
  const hair = i % 4
  const spring = still ? { duration: 0 } : { type: 'spring' as const, stiffness: 520, damping: 11 }
  return (
    <svg width={size} height={size} viewBox="0 0 60 60" aria-hidden="true" style={{ overflow: 'visible' }}>
      <AnimatePresence>
        {mark === 0 && <motion.ellipse key="halo" cx={30} cy={7} rx={13} ry={4} fill="none" stroke="#ffc83d" strokeWidth={3.5}
          initial={still ? false : { y: -22, opacity: 0, scaleX: 0.4 }} animate={{ y: 0, opacity: 1, scaleX: [0.4, 1.25, 0.9, 1] }} transition={{ ...spring, scaleX: { duration: still ? 0 : 0.55 } }} />}
        {mark === 1 && <motion.g key="horns" initial={still ? false : { scale: 0, y: 8 }} animate={{ scale: [0, 1.35, 0.9, 1], y: 0, rotate: still ? 0 : [0, -10, 8, 0] }}
          transition={{ duration: still ? 0 : 0.5 }} style={{ originX: '30px', originY: '18px' }}>
          <path d="M16 19 L13 6 L24 14 Z" fill="#ff6b6b" stroke="#d64545" strokeWidth={2} strokeLinejoin="round" />
          <path d="M44 19 L47 6 L36 14 Z" fill="#ff6b6b" stroke="#d64545" strokeWidth={2} strokeLinejoin="round" />
        </motion.g>}
      </AnimatePresence>
      <circle cx={30} cy={34} r={20} fill={face} stroke={side} strokeWidth={3} />
      {hair === 0 && <path d="M11 31 Q12 13 30 13 Q48 13 49 31 Q40 20 30 22 Q20 20 11 31 Z" fill={side} />}
      {hair === 1 && <g fill={side}><circle cx={22} cy={15} r={5} /><circle cx={30} cy={13} r={5.5} /><circle cx={38} cy={15} r={5} /></g>}
      {hair === 2 && <g fill={side}><circle cx={30} cy={10} r={6} /><path d="M13 28 Q16 15 30 15 Q44 15 47 28 Q38 21 30 21 Q22 21 13 28 Z" /></g>}
      {hair === 3 && <ellipse cx={23} cy={22} rx={5} ry={2.5} fill="white" opacity={0.5} />}
      {mark === 0 && <g fill="#ff8fb8" opacity={0.55}><circle cx={18} cy={40} r={3.5} /><circle cx={42} cy={40} r={3.5} /></g>}
      {mark === 1
        ? <g stroke={INK} strokeWidth={2.6} strokeLinecap="round"><path d="M19 29 L26 32" /><path d="M41 29 L34 32" /><circle cx={23} cy={35} r={1.6} fill={INK} /><circle cx={37} cy={35} r={1.6} fill={INK} /></g>
        : mark === 0
          ? <g stroke={INK} strokeWidth={2.6} strokeLinecap="round" fill="none"><path d="M20 34 Q23 30 26 34" /><path d="M34 34 Q37 30 40 34" /></g>
          : <g fill={INK}><circle cx={23} cy={33} r={2.6} /><circle cx={37} cy={33} r={2.6} /></g>}
      <path d={mark === 0 ? 'M22 41 Q30 50 38 41' : mark === 1 ? 'M23 44 Q32 46 38 39' : 'M25 43 L35 43'}
        fill="none" stroke={INK} strokeWidth={2.6} strokeLinecap="round" />
    </svg>
  )
}

/** Little stars bursting out of a face just proven honest. */
function Sparkles({ n }: { n: number }) {
  return (
    <div key={n} className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      {Array.from({ length: 7 }, (_, k) => {
        const a = (k / 7) * Math.PI * 2 - Math.PI / 2, d = 34 + (k % 2) * 10
        return <motion.span key={k} className="absolute left-1/2 top-[38%] text-sm leading-none text-sun"
          initial={{ x: '-50%', y: '-50%', scale: 0, opacity: 1 }}
          animate={{ x: `calc(-50% + ${Math.cos(a) * d}px)`, y: `calc(-50% + ${Math.sin(a) * d}px)`, scale: [0, 1.3, 0.6], opacity: [1, 1, 0], rotate: 90 }}
          transition={{ duration: 0.75, ease: 'easeOut', delay: 0.05 }}>✦</motion.span>
      })}
    </div>
  )
}

/** A puff of smoke rising off a liar just caught. */
function Smoke({ n }: { n: number }) {
  return (
    <div key={n} className="pointer-events-none absolute inset-0 z-10" aria-hidden="true">
      {[-14, 0, 14].map((dx, k) => (
        <motion.span key={k} className="absolute left-1/2 top-[30%] size-4 rounded-full bg-muted/50"
          initial={{ x: '-50%', y: 0, scale: 0.3, opacity: 0.8 }}
          animate={{ x: `calc(-50% + ${dx * 1.6}px)`, y: -34 - k * 6, scale: 1.6 + k * 0.3, opacity: 0 }}
          transition={{ duration: 0.9, ease: 'easeOut', delay: 0.12 + k * 0.08 }} />
      ))}
    </div>
  )
}

/** The speech bubble over a person. Lines pop up with a spring; liars' lines lean a little. */
export function SpeechBubble({ say, still }: { say: Say | null; still?: boolean }) {
  const tone = say?.kind === 'wrong' ? 'bg-coral text-white' : say?.kind === 'liar' ? 'bg-coral-l text-ink' : say?.kind === 'honest' ? 'bg-mint-l text-ink' : 'bg-card text-muted'
  return (
    <AnimatePresence>
      {say && (
        <motion.div key={say.n} role="status"
          initial={still ? false : { y: 10, opacity: 0, scale: 0.5 }} animate={{ y: 0, opacity: 1, scale: 1, rotate: say.kind === 'liar' ? -4 : 0 }}
          exit={{ opacity: 0, y: -10, scale: 0.9 }} transition={{ type: 'spring', stiffness: 560, damping: 18 }}
          className={`pointer-events-none absolute -top-9 left-1/2 z-30 -ml-16 flex w-32 justify-center`}>
          <span className={`relative whitespace-nowrap rounded-2xl px-2.5 py-1 font-display text-sm font-bold shadow-[0_3px_0_var(--color-side)] ${tone}`}>
            {say.text}
            <span className={`absolute -bottom-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 ${tone}`} />
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/**
 * One person's card. `pop` replays the moment they were marked (a hop and
 * sparkles for honest, a wobble and smoke for a liar) or refused (a shake for
 * a wrong mark, a puzzled tilt for an unproven one).
 */
export function Person({ i, mark, size, selected, pop, say, badge, still, onTap, children }: {
  i: number; mark: number; size: number; selected?: boolean
  pop?: { kind: Say['kind']; n: number } | null; say?: Say | null; badge?: number | null; still?: boolean
  onTap?: () => void; children?: ReactNode
}) {
  const reduce = useReducedMotion() || still
  const k = pop?.kind
  const anim = reduce || !pop ? {}
    : k === 'honest' ? { y: [0, -18, 0, -5, 0], scaleY: [1, 1.06, 0.9, 1.03, 1], scaleX: [1, 0.96, 1.08, 0.98, 1] }
    : k === 'liar' ? { rotate: [0, -9, 8, -5, 3, 0], y: [0, -6, 0, 0, 0, 0] }
    : k === 'wrong' ? { x: [0, -9, 9, -6, 6, 0] }
    : { rotate: [0, -4, 4, 0] }
  const shadow = mark === 0 ? '#22c493' : mark === 1 ? '#ff6b6b' : selected ? '#7b61ff' : 'var(--color-side)'
  return (
    <div className="relative">
      <SpeechBubble say={say ?? null} still={still} />
      <ChainBadge n={badge ?? null} />
      <motion.div key={pop?.n ?? 0} animate={anim} transition={{ duration: k === 'wrong' ? 0.32 : 0.6, ease: 'easeOut' }} className="relative">
        {!reduce && pop && k === 'honest' && <Sparkles n={pop.n} />}
        {!reduce && pop && k === 'liar' && <Smoke n={pop.n} />}
        <motion.button type="button" disabled={mark !== -1 || !onTap} aria-label={`${NAMES[i]}, ${mark === 0 ? 'honest' : mark === 1 ? 'liar' : 'not marked'}`} aria-pressed={selected}
          onClick={onTap} animate={{ y: selected ? -4 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
          className={`flex w-full flex-col items-center rounded-3xl pb-2 pt-1.5 transition-colors ${mark === 0 ? 'bg-mint-l' : mark === 1 ? 'bg-coral-l' : 'bg-card'} disabled:cursor-default`}
          style={{ boxShadow: `0 4px 0 ${shadow}`, outline: selected ? '3px solid #7b61ff' : undefined }}>
          <Face i={i} mark={mark} size={size} still={still} />
          <span className={`font-display font-bold leading-none ${size >= 52 ? 'text-base' : 'text-sm'}`}>{NAMES[i]}</span>
        </motion.button>
      </motion.div>
      {children}
    </div>
  )
}

/** The place someone holds in the chain of proofs, shown after a solve. */
function ChainBadge({ n }: { n: number | null }) {
  return (
    <AnimatePresence>
      {n !== null && (
        <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
          className="num absolute -right-1.5 -top-1.5 z-20 grid size-6 place-items-center rounded-full bg-violet text-xs font-bold text-white shadow-[0_2px_0_#4a2fc4]">{n}</motion.span>
      )}
    </AnimatePresence>
  )
}

/** The Honest / Liar choice that springs up under a picked person. `aim` lets How to play point at the buttons. */
export function Choice({ open, onPick, aim, still }: {
  open: boolean; onPick: (liar: boolean) => void; aim?: (liar: boolean) => (el: HTMLElement | null) => void; still?: boolean
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={still ? false : { opacity: 0, y: 8, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.9 }}
          transition={{ type: 'spring', stiffness: 600, damping: 28 }}
          className="absolute inset-x-0 -bottom-4 z-20 flex justify-center gap-1">
          <span ref={aim?.(false)}><Btn tone="mint" depth={4} className="px-2 py-1.5 text-sm" silent onClick={e => { e.stopPropagation(); onPick(false) }}>Honest</Btn></span>
          <span ref={aim?.(true)}><Btn tone="coral" depth={4} className="px-2 py-1.5 text-sm" silent onClick={e => { e.stopPropagation(); onPick(true) }}>Liar</Btn></span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** The grid of people, with row numbers and column letters when there's more than one row, since clues name rows and columns. */
export function Grid({ b, gap, cell }: { b: Pick<Board, 'rows' | 'cols'>; gap: number; cell: (i: number) => ReactNode }) {
  const labels = b.rows > 1
  return (
    <div className="grid" style={{ gridTemplateColumns: `${labels ? '14px ' : ''}repeat(${b.cols}, minmax(0, 1fr))`, columnGap: gap, rowGap: gap + 14 }}>
      {labels && <div />}
      {labels && Array.from({ length: b.cols }, (_, c) => <div key={c} className="-mb-2 text-center font-display text-xs font-bold text-muted">{COLS[c]}</div>)}
      {Array.from({ length: b.rows }, (_, r) => [
        labels && <div key={`r${r}`} className="grid place-items-center font-display text-xs font-bold text-muted">{r + 1}</div>,
        ...rowCells(b, r).map(i => <div key={i} className="min-w-0">{cell(i)}</div>),
      ])}
    </div>
  )
}

/** Face size for a board: bigger faces when there are fewer columns. */
export const faceSize = (cols: number) => (cols <= 3 ? 58 : cols === 4 ? 46 : 38)

/**
 * The clues showing, newest first. A liar's clue is tagged FALSE; with
 * `flip`, it also says what it really means.
 */
export function ClueFeed({ b, order, marks, flip, still }: { b: Board; order: readonly number[]; marks: ArrayLike<number>; flip?: boolean; still?: boolean }) {
  return (
    <div className="grid gap-2">
      <AnimatePresence initial={false}>
        {[...order].reverse().map(i => {
          const liar = marks[i] === 1
          return (
            <motion.div key={i} layout={!still} initial={still ? false : { opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="flex items-start gap-2">
              <div className="shrink-0"><Face i={i} mark={marks[i]} size={34} still /></div>
              <div className={`relative flex-1 rounded-2xl px-3 py-2 text-sm font-bold ${liar ? 'bg-coral-l' : 'bg-card'}`} style={{ boxShadow: `0 3px 0 ${liar ? '#ff6b6b' : 'var(--color-side)'}` }}>
                <span className="font-display">{NAMES[i]}:</span> “{clueText(b, b.clues[i], i)}”
                {liar && <span className="ml-1.5 rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-extrabold text-white">FALSE</span>}
                {liar && flip && <div className="mt-0.5 text-xs font-bold text-muted">So really: {truthText(b, b.clues[i])}</div>}
              </div>
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/** After a solve: each person gets their place in the chain, one by one, with a rising note. */
export function useChain(order: readonly number[], onStep: (i: number) => void) {
  const [step, setStep] = useState(-1)
  useEffect(() => {
    if (step < 0 || step >= order.length) return
    onStep(step)
    const t = setTimeout(() => setStep(s => s + 1), 240)
    return () => clearTimeout(t)
  }, [step, order.length, onStep])
  const badge = (i: number) => { const k = order.indexOf(i); return step >= 0 && k >= 0 && k <= step ? k + 1 : null }
  return { badge, play: () => setStep(0), playing: step >= 0 && step < order.length }
}
