import { useLayoutEffect, useRef, useState, type Ref, type RefObject } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Burst } from './Celebrate'
import { isSeven, STAGES } from '../lib/hive'
import { beeMode, byDepth, headOf, MEADOW_H, MEADOW_W, pollenFor, type Plant } from '../lib/hiveMeadow'
import { PETALS } from './MiniFlower'

/**
 * Hive's pieces, shared by the game and its How to play: the flower of
 * letters (a sun centre and six candy petals), the word being typed, the
 * one-line message after Enter, the meter, the meadow where found words grow
 * as flowers (with the list of them a tap away), and the bee that flies from
 * letter to letter. `Garden`, the older list of word chips, is Trace's.
 */


/** What the last Enter did. `n` counts messages, so the same one twice still animates. */
export type Flash = { kind: 'bad' | 'centre' | 'dup' | 'bonus' | 'good' | 'seven'; msg: string; n: number; word?: string } | null

/**
 * The flower: six petals in fixed slots around the middle letter. `ring` is
 * the outer letters in slot order, so a shuffle springs letters between slots.
 * `tapped` makes that letter bounce (its `n` replays the bounce).
 */
export function Flower({ ring, centre, onLetter, tapped, flash, aim, scale = 1, still, boxRef }: {
  ring: readonly string[]; centre: string; onLetter?: (c: string) => void
  tapped?: { c: string; n: number } | null; flash?: Flash
  aim?: (c: string) => (el: HTMLElement | null) => void
  scale?: number; still?: boolean
  /** The flower's square box, for the bee to find its letters. */
  boxRef?: Ref<HTMLDivElement>
}) {
  const reduce = useReducedMotion() || still
  const R = 88 * scale, P = 72 * scale, C = 88 * scale, box = 256 * scale
  const spring = { type: 'spring', stiffness: 500, damping: 24 } as const
  const [sun, sunSide] = PALETTE.sun
  return (
    <div ref={boxRef} className="relative mx-auto" style={{ width: box, height: box }}>
      {ring.map((c, i) => {
        const a = (i * Math.PI) / 3 - Math.PI / 2
        const [face, side, ink] = PALETTE[PETALS[i]]
        const hit = !reduce && tapped?.c === c
        return (
          <motion.button key={c} type="button" ref={aim?.(c)} aria-label={c.toUpperCase()} onClick={onLetter ? () => onLetter(c) : undefined} tabIndex={onLetter ? 0 : -1}
            className="absolute left-1/2 top-1/2 grid place-items-center rounded-full font-display font-bold uppercase"
            style={{ width: P, height: P, marginLeft: -P / 2, marginTop: -P / 2, fontSize: 30 * scale, background: face, color: ink, boxShadow: `0 ${5 * scale}px 0 ${side}` }}
            initial={false} animate={{ x: Math.cos(a) * R, y: Math.sin(a) * R, scale: hit ? [1, 1.18, 1] : 1 }}
            transition={hit ? { scale: { duration: 0.22 }, default: spring } : spring}>
            <motion.span key={hit ? tapped!.n : 'k'}>{c}</motion.span>
          </motion.button>
        )
      })}
      <motion.button type="button" ref={aim?.(centre)} aria-label={`${centre.toUpperCase()}, the middle letter`} onClick={onLetter ? () => onLetter(centre) : undefined} tabIndex={onLetter ? 0 : -1}
        className="absolute left-1/2 top-1/2 grid place-items-center rounded-full font-display font-bold uppercase text-[#4a2c00]"
        style={{ width: C, height: C, marginLeft: -C / 2, marginTop: -C / 2, fontSize: 38 * scale, background: sun, boxShadow: `0 ${6 * scale}px 0 ${sunSide}, 0 0 0 ${6 * scale}px color-mix(in srgb, ${sun} 30%, transparent)` }}
        initial={false}
        animate={reduce ? {} : flash?.kind === 'centre' ? { scale: [1, 1.15, 1, 1.15, 1] } : flash?.kind === 'seven' ? { rotate: [0, 360] } : tapped?.c === centre ? { scale: [1, 1.12, 1] } : { scale: 1, rotate: 0 }}
        transition={{ duration: flash?.kind === 'seven' ? 0.6 : 0.4 }} key={`c${flash?.n ?? 0}-${tapped?.c === centre ? tapped.n : 0}`}>
        {centre}
        {!reduce && flash?.kind === 'seven' && <Burst key={flash.n} color={sun} r={70 * scale} n={12} />}
      </motion.button>
    </div>
  )
}

/** The word being typed: the middle letter in sun, the rest in ink. Shakes when a word bounces. */
export function WordLine({ word, centre, shake = 0, placeholder = 'type or tap', still }: { word: string; centre: string; shake?: number; placeholder?: string; still?: boolean }) {
  const reduce = useReducedMotion() || still
  const size = word.length > 10 ? 'text-2xl' : word.length > 7 ? 'text-3xl' : 'text-4xl'
  return (
    <div className="relative flex h-14 items-center justify-center short:h-12" aria-live="polite">
      <motion.div key={shake} animate={shake && !reduce ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.32 }}
        className={`flex min-w-24 items-center justify-center gap-0.5 border-b-4 border-line px-2 pb-1 font-display font-bold uppercase tracking-wide ${size}`}>
        {word
          ? [...word].map((c, i) => <motion.span key={i} initial={reduce ? false : { y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 700, damping: 26 }}
              className={c === centre ? 'text-sun-d' : 'text-ink'}>{c}</motion.span>)
          : <span className="text-xl normal-case tracking-normal text-lilac-d">{placeholder}</span>}
        {!reduce && <motion.span aria-hidden className="ml-0.5 h-8 w-1 rounded bg-violet" animate={{ opacity: [1, 0.2, 1] }} transition={{ duration: 1, repeat: Infinity }} />}
      </motion.div>
    </div>
  )
}

const FLASH_TONE: Record<NonNullable<Flash>['kind'], string> = {
  bad: 'bg-coral-l text-bad', centre: 'bg-coral-l text-bad', dup: 'bg-soft text-muted', bonus: 'bg-lilac text-deep', good: 'bg-mint-l text-mint-d', seven: 'bg-sun text-[#4a2c00]',
}

/** One line under the word: what the last Enter did. */
export function FlashLine({ flash, still }: { flash: Flash; still?: boolean }) {
  return (
    <div className="flex h-8 items-center justify-center" aria-live="polite">
      <AnimatePresence mode="wait">
        {flash && <motion.span key={flash.n} initial={still ? false : { y: 6, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 26 }}
          className={`whitespace-nowrap rounded-full px-3 py-1 text-sm font-extrabold ${FLASH_TONE[flash.kind]}`}>
          {flash.msg}{flash.word && (flash.kind === 'good' || flash.kind === 'seven' || flash.kind === 'bonus' || flash.kind === 'dup') ? `: ${flash.word.toUpperCase()}` : ''}
        </motion.span>}
      </AnimatePresence>
    </div>
  )
}

/** Progress: everyday words found out of the board's, with a pip at each stage. */
export function Meter({ found, total, bonus = 0, stage }: { found: number; total: number; bonus?: number; stage: number }) {
  return (
    <div className="flex-1 rounded-2xl bg-card px-3 py-2 shadow-[0_4px_0_var(--color-side)]">
      <div className="flex items-baseline justify-between gap-2">
        <motion.span key={stage} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="font-display text-base font-bold">{STAGES[stage].name}</motion.span>
        <span className="num whitespace-nowrap text-sm font-extrabold text-muted">{found} / {total}{bonus > 0 && <span className="text-violet-d"> · +{bonus} bonus</span>}</span>
      </div>
      <div className="relative mt-1.5 h-3 rounded-full bg-soft" role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={found} aria-label="Words found">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-mint" initial={false} animate={{ width: `${(found / total) * 100}%` }} transition={{ type: 'spring', stiffness: 260, damping: 28 }} />
        {STAGES.slice(1, -1).map((s, i) => (
          <span key={s.at} className={`absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card ${stage > i ? 'bg-mint-d' : 'bg-line'}`} style={{ left: `${s.at * 100}%` }} />
        ))}
      </div>
    </div>
  )
}

/** A found word's chip colour: sun for a seven, then by length. */
export const chipTone = (w: string): Tone => (isSeven(w) ? 'sun' : w.length >= 7 ? 'pink' : w.length >= 6 ? 'sky' : w.length === 5 ? 'mint' : 'lime')

export function WordChip({ w, faded }: { w: string; faded?: boolean }) {
  const [face, side, ink] = PALETTE[chipTone(w)]
  return <span className={`rounded-lg px-1.5 py-0.5 font-display text-sm font-bold uppercase ${faded ? 'bg-soft text-lilac-d' : ''}`}
    style={faded ? undefined : { background: face, color: ink, boxShadow: `0 2px 0 ${side}` }}>{w}</span>
}

/** Found words as chips, newest first. Two rows show; the rest wait in "+n more". */
export function Garden({ words, still, rows = 'h-[4.25rem]' }: { words: readonly string[]; still?: boolean; rows?: string }) {
  const newest = [...words].reverse()
  return (
    <div className={`flex flex-wrap content-start gap-1.5 overflow-hidden ${rows}`}>
      {newest.length === 0 && <p className="w-full text-center text-sm font-bold text-muted">Your words grow here</p>}
      <AnimatePresence initial={false}>
        {newest.map(w => (
          <motion.span key={w} layout={!still} initial={still ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}>
            <WordChip w={w} />
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* The meadow: every found word grows as a flower (src/lib/hiveMeadow.ts). */

const STEM = PALETTE.mint[1], LEAF = PALETTE.mint[0]
const SEED_BROWN = '#7a4a12'

/** One flower's head, drawn at its own origin. */
function Head({ p }: { p: Plant }) {
  if (p.kind === 'sun') {
    return <g>
      {Array.from({ length: 12 }, (_, i) => {
        const a = (i * Math.PI) / 6
        return <ellipse key={i} cx={Math.cos(a) * 6.4} cy={Math.sin(a) * 6.4} rx={3.4} ry={1.9} transform={`rotate(${(a * 180) / Math.PI} ${Math.cos(a) * 6.4} ${Math.sin(a) * 6.4})`} fill={PALETTE.sun[0]} stroke={PALETTE.sun[1]} strokeWidth={0.5} />
      })}
      <circle r={4.6} fill={SEED_BROWN} />
      <circle r={2.4} cx={-0.8} cy={-0.8} fill="#9a6420" />
    </g>
  }
  if (p.kind === 'daisy') {
    return <g>
      {Array.from({ length: 5 }, (_, i) => {
        const a = (i * 2 * Math.PI) / 5 - Math.PI / 2
        return <circle key={i} cx={Math.cos(a) * 2.6} cy={Math.sin(a) * 2.6} r={2.1} fill="#ffffff" stroke="#c9c3dd" strokeWidth={0.5} />
      })}
      <circle r={1.7} fill={PALETTE.sun[0]} />
    </g>
  }
  const [face, side] = PALETTE[p.tone]
  return <g>
    {Array.from({ length: p.petals }, (_, i) => {
      const a = (i * 2 * Math.PI) / p.petals - Math.PI / 2
      return <circle key={i} cx={Math.cos(a) * 4.3} cy={Math.sin(a) * 4.3} r={3.5} fill={face} stroke={side} strokeWidth={0.6} />
    })}
    <circle r={2.9} fill={PALETTE.sun[0]} stroke={PALETTE.sun[1]} strokeWidth={0.5} />
  </g>
}

const headR = (p: Plant) => (p.kind === 'sun' ? 9 : p.kind === 'daisy' ? 4.5 : 7.5)

/** One planted word: a stem with a leaf, leaning a little, and a head. It springs up from the ground the first time it shows. */
function Bloom({ p, delay, mark, grow, still }: { p: Plant; delay: number; mark: { n: number; point?: boolean } | null; grow: boolean; still: boolean }) {
  const top = -p.h
  return (
    <g transform={`translate(${p.x.toFixed(1)} ${p.y.toFixed(1)}) scale(${p.s})`}>
      <title>{p.word.toUpperCase()}</title>
      <motion.g initial={grow ? { scale: 0 } : false} animate={{ scale: 1 }} style={{ originX: 0.5, originY: 1 }}
        transition={{ type: 'spring', stiffness: 220, damping: 13, delay }}>
        <path d={`M0 0 Q ${(p.lean * 0.15).toFixed(2)} ${(top / 2).toFixed(1)} ${p.lean.toFixed(2)} ${top}`} stroke={STEM} strokeWidth={p.kind === 'daisy' ? 1.4 : 2} fill="none" strokeLinecap="round" />
        {p.kind !== 'daisy' && <path d={`M${(p.lean * 0.1).toFixed(2)} ${(top * 0.38).toFixed(1)} q ${p.petals === 5 ? 6 : -6} -5 ${p.petals === 5 ? 10 : -10} -2 q ${p.petals === 5 ? -5 : 5} 4 ${p.petals === 5 ? -10 : 10} 2z`} fill={LEAF} />}
        <g transform={`translate(${p.lean.toFixed(2)} ${top})`}>
          <motion.g key={mark?.n ?? 'k'} initial={false} style={{ originX: 0.5, originY: 0.5 }}
            animate={mark && !still ? (mark.point ? { rotate: [0, -14, 12, -8, 0], scale: [1, 1.25, 1] } : { scale: [1, 1.2, 1] }) : {}}
            transition={{ duration: 0.6, delay: mark?.point ? 0.25 : delay + 0.2 }}>
            <Head p={p} />
          </motion.g>
        </g>
      </motion.g>
    </g>
  )
}

/** A word shown over its flower for a moment: the newest one as it's planted, or the one the bee points at. */
function Label({ p, n, delay, still }: { p: Plant; n: number; delay: number; still: boolean }) {
  const { x, y } = headOf(p)
  const text = p.word.toUpperCase(), w = text.length * 6.2 + 8
  const ty = Math.max(1, y - headR(p) * p.s - 13)
  const lx = Math.min(Math.max(x - w / 2, 1), MEADOW_W - w - 1)
  return (
    <motion.g key={n} initial={{ opacity: 0 }} animate={{ opacity: still ? [1, 1, 0] : [0, 1, 1, 0] }} pointerEvents="none"
      transition={{ duration: still ? 1.6 : 1.9, delay: still ? 0 : delay, times: still ? [0, 0.85, 1] : [0, 0.12, 0.82, 1] }}>
      <rect x={lx} y={ty} width={w} height={12} rx={6} fill="var(--color-card)" stroke="var(--color-line)" strokeWidth={0.8} />
      <text x={lx + w / 2} y={ty + 9} textAnchor="middle" fontSize={9} fontWeight={800} fill="var(--color-ink)" className="font-display">{text}</text>
    </motion.g>
  )
}

/**
 * The meadow: a strip of hills where every found word comes up as a flower,
 * taller for a longer word, a sunflower for a word with all seven letters and
 * a little white daisy for a bonus word. With `onToggle` it is a button that
 * opens the list of words. `mark` shows a word over its flower for a moment.
 * `wave` brings every flower up one after another, for the end of a board.
 */
export function Meadow({ plants, onToggle, open, mark, still, wave, boxRef, count, className = '' }: {
  plants: readonly Plant[]; onToggle?: () => void; open?: boolean
  mark?: { word: string; n: number; point?: boolean } | null
  still?: boolean; wave?: boolean; boxRef?: Ref<HTMLDivElement>; count?: number; className?: string
}) {
  const reduce = !!useReducedMotion() || !!still
  // Flowers that were there before this meadow was drawn just stand there; new ones wait for the bee to bring them.
  const seen = useRef<Set<string> | null>(null)
  if (seen.current === null) seen.current = new Set(wave ? [] : plants.map(p => p.word))
  const order = new Map(plants.map((p, i) => [p.word, i]))
  const marked = mark ? plants.find(p => p.word === mark.word) : undefined
  const n = count ?? plants.length
  const body = (
    <div ref={boxRef} className="relative">
      <svg viewBox={`0 0 ${MEADOW_W} ${MEADOW_H}`} className="block w-full" aria-hidden>
        <path d={`M0 32 Q 70 22 150 30 T ${MEADOW_W} 28 V ${MEADOW_H} H 0 Z`} fill={PALETTE.lime[0]} opacity={0.3} />
        <path d={`M0 58 Q 90 48 175 56 T ${MEADOW_W} 54 V ${MEADOW_H} H 0 Z`} fill={PALETTE.mint[0]} opacity={0.26} />
        <path d={`M0 80 Q 110 72 200 79 T ${MEADOW_W} 77 V ${MEADOW_H} H 0 Z`} fill={PALETTE.mint[0]} opacity={0.22} />
        {byDepth(plants).map(p => {
          const fresh = !seen.current!.has(p.word)
          const delay = reduce || !fresh ? 0 : wave ? 0.15 + (order.get(p.word) ?? 0) * 0.045 : 0.32
          return <Bloom key={p.word} p={p} delay={delay} grow={fresh && !reduce} still={reduce} mark={marked === p ? mark! : null} />
        })}
        {marked && mark && <Label key={mark.n} p={marked} n={mark.n} delay={mark.point ? 0.2 : 0.45} still={reduce} />}
      </svg>
      {plants.length === 0 && <p className="absolute inset-x-0 bottom-3 text-center text-sm font-bold text-muted">Your words grow here</p>}
      {onToggle && plants.length > 0 && (
        <span className="absolute right-2 top-1.5 flex items-center gap-1 rounded-full bg-card/85 px-2 py-0.5 text-xs font-extrabold text-muted shadow-[0_2px_0_var(--color-side)]">
          <span className="num">{n}</span> {n === 1 ? 'word' : 'words'}
          <motion.span animate={{ rotate: open ? 180 : 0 }} className="inline-block">▾</motion.span>
        </span>
      )}
    </div>
  )
  const box = `block w-full overflow-hidden rounded-2xl bg-card shadow-[0_4px_0_var(--color-side)] ${className}`
  if (!onToggle) return <div className={box}>{body}</div>
  return (
    <motion.button type="button" className={`${box} text-left`} onClick={onToggle} aria-expanded={!!open}
      aria-label={plants.length ? `Your meadow, ${n} ${n === 1 ? 'word' : 'words'}. ${open ? 'Hide' : 'Show'} the list` : 'Your meadow. Your words grow here'}
      whileTap={{ y: 2 }} transition={{ type: 'spring', stiffness: 700, damping: 30 }}>
      {body}
    </motion.button>
  )
}

/** The list of words under the meadow, newest first, the bonus words after them in lilac. */
export function MeadowList({ found, bonus }: { found: readonly string[]; bonus: readonly string[] }) {
  return (
    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
      <div className="flex max-h-40 flex-wrap content-start gap-1.5 overflow-y-auto pt-2">
        {found.length === 0 && <span className="text-sm font-bold text-muted">No everyday words yet.</span>}
        {[...found].reverse().map(w => <WordChip key={w} w={w} />)}
        {bonus.length > 0 && <span className="w-full pt-1 text-xs font-extrabold uppercase tracking-wide text-violet-d">Bonus</span>}
        {[...bonus].reverse().map(w => <span key={w} className="rounded-lg bg-lilac px-1.5 py-0.5 font-display text-sm font-bold uppercase text-deep">{w}</span>)}
      </div>
    </motion.div>
  )
}

/* ------------------------------------------------------------------ */
/* The bee: it flies from letter to letter as you spell. */

const BEE = 38
const BODY = '#ffc83d', STRIPE = '#3b2a12'

/**
 * The bee itself, facing right, centred on its own origin: a round striped
 * body, two flapping wings, eyes that look where `gaze` points, legs with
 * `pollen` grains on them (falling off when `drop` changes), and a front leg
 * that points down when `point`.
 */
function BeeBody({ pollen, gaze, point, drop, still }: { pollen: number; gaze: { x: number; y: number }; point: boolean; drop: { n: number; grains: number } | null; still: boolean }) {
  const legs = [-5, 0, 5]
  const grain = (k: number) => ({ x: legs[k % 3] + 0.6, y: 12.5 + Math.floor(k / 3) * 2.6 })
  return (
    <svg viewBox="-20 -20 40 40" width={BEE} height={BEE} overflow="visible">
      {/* Wings, behind the body. */}
      <motion.g style={{ originX: 0.5, originY: 1 }} animate={still ? {} : { scaleY: [1, 0.45, 1] }} transition={{ duration: 0.13, repeat: Infinity }}>
        <ellipse cx={-3} cy={-11} rx={6} ry={8} fill="#e8f6ff" stroke="#9cc9e6" strokeWidth={0.8} opacity={0.92} transform="rotate(-18 -3 -11)" />
        <ellipse cx={3.5} cy={-10} rx={5} ry={7} fill="#f4fbff" stroke="#9cc9e6" strokeWidth={0.8} opacity={0.92} transform="rotate(16 3.5 -10)" />
      </motion.g>
      {/* Legs. */}
      {legs.map((x, i) => <path key={i} d={`M${x} 6 l ${i === 2 && point ? 6 : 0.6} ${i === 2 && point ? 9 : 6}`} stroke={STRIPE} strokeWidth={1.4} strokeLinecap="round" />)}
      {/* Body and stripes. */}
      <ellipse cx={0} cy={0} rx={13} ry={10.5} fill={BODY} stroke="#d99a00" strokeWidth={1} />
      <path d="M-6 -9.6 q -2.4 9.6 0 19.2" stroke={STRIPE} strokeWidth={3.2} fill="none" />
      <path d="M-0.8 -10.4 q -2 10.4 0 20.8" stroke={STRIPE} strokeWidth={3.2} fill="none" />
      <path d="M-13 0 l -4 0" stroke={STRIPE} strokeWidth={1.6} strokeLinecap="round" />
      {/* Face on the right. */}
      <circle cx={6.6} cy={-2} r={3.1} fill="#fff" />
      <circle cx={6.6 + gaze.x} cy={-2 + gaze.y} r={1.6} fill={STRIPE} />
      <path d="M5.6 3.6 q 2 1.8 4.2 0" stroke={STRIPE} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <circle cx={10.4} cy={1.6} r={1.4} fill="#ff8fb8" opacity={0.7} />
      {/* Antennae. */}
      <path d="M7 -9.5 q 1 -5 4 -6.5" stroke={STRIPE} strokeWidth={1.1} fill="none" strokeLinecap="round" />
      <circle cx={11} cy={-16} r={1.3} fill={STRIPE} />
      {/* Pollen on its legs. */}
      {Array.from({ length: pollen }, (_, k) => { const g = grain(k); return <circle key={k} cx={g.x} cy={g.y} r={1.9} fill="#ffb02e" stroke="#d98a00" strokeWidth={0.5} /> })}
      {/* Pollen falling off. */}
      {drop && !still && Array.from({ length: drop.grains }, (_, k) => {
        const g = grain(k)
        return <motion.circle key={`${drop.n}-${k}`} cx={g.x} cy={g.y} r={1.9} fill="#ffb02e" initial={{ y: 0, opacity: 1 }} animate={{ y: 26 + (k % 3) * 5, x: (k % 2 ? 3 : -3), opacity: 0 }}
          transition={{ duration: 0.55, delay: k * 0.03, ease: 'easeIn' }} />
      })}
    </svg>
  )
}

type Box = { x: number; y: number; k: number }

/**
 * The bee and its dotted trail, drawn over the play area: the element it is
 * put in, which must be `relative`. It finds the letters from the flower's box
 * and the ring order, and the flowers from the meadow's box and the plan in
 * src/lib/hiveMeadow.ts. It only ever follows the game: a spring chases
 * wherever it should be, so typing never waits for it, and a new letter turns
 * it round mid-flight.
 */
export function BeeLayer({ flower, meadow, ring, centre, word, flash, plants, still }: {
  flower: RefObject<HTMLElement | null>; meadow: RefObject<HTMLElement | null>
  ring: readonly string[]; centre: string; word: string; flash: Flash; plants: readonly Plant[]; still?: boolean
}) {
  const reduce = !!useReducedMotion() || !!still
  const [box, setBox] = useState<{ f: Box; m: Box } | null>(null)
  const layer = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const stage = layer.current?.parentElement
    const measure = () => {
      const s = stage?.getBoundingClientRect(), f = flower.current?.getBoundingClientRect(), m = meadow.current?.getBoundingClientRect()
      if (!s || !f || !m || !f.width || !m.width) return
      const next = {
        f: { x: f.left - s.left + f.width / 2, y: f.top - s.top + f.height / 2, k: f.width / 256 },
        m: { x: m.left - s.left, y: m.top - s.top, k: m.width / MEADOW_W },
      }
      setBox(b => (b && JSON.stringify(b) === JSON.stringify(next) ? b : next))
    }
    measure()
    // Again once the page has settled (fonts, the scroll to the play area), then whenever the play area changes size.
    const raf = requestAnimationFrame(measure)
    const ro = typeof ResizeObserver === 'undefined' || !stage ? null : new ResizeObserver(measure)
    ro?.observe(stage!)
    window.addEventListener('resize', measure)
    return () => { cancelAnimationFrame(raf); ro?.disconnect(); window.removeEventListener('resize', measure) }
  }, [flower, meadow])

  // Where it was last over a letter, and how much pollen it had then: a word that bounces happens there.
  const last = useRef<{ c: string; len: number } | null>(null)
  if (word) last.current = { c: word.at(-1)!, len: word.length }
  const face = useRef(1), prevX = useRef<number | null>(null)

  if (!box) return <div ref={layer} className="pointer-events-none absolute inset-0" aria-hidden />
  const { f, m } = box
  const letterAt = (c: string) => {
    const i = ring.indexOf(c)
    if (i < 0 || c === centre) return { x: f.x, y: f.y }
    const a = (i * Math.PI) / 3 - Math.PI / 2
    return { x: f.x + Math.cos(a) * 88 * f.k, y: f.y + Math.sin(a) * 88 * f.k }
  }
  const over = (c: string) => { const p = letterAt(c); return { x: p.x + 24 * f.k, y: p.y - 34 * f.k } }
  const flowerAt = (w: string | undefined) => {
    const p = w ? plants.find(q => q.word === w) : undefined
    if (!p) return null
    const h = headOf(p)
    return { x: m.x + h.x * m.k, y: m.y + (h.y - headR(p) * p.s) * m.k - 16 }
  }
  const rest = { x: f.x + 104 * f.k, y: f.y - 112 * f.k }

  const mode = beeMode(word, flash?.kind)
  let at = rest, pollen = 0, gaze = { x: 0.7, y: 0 }
  let point = false
  if (mode === 'letter') { at = over(word.at(-1)!); pollen = pollenFor(word.length) }
  else if (mode === 'plant' || mode === 'dance') { const p = flowerAt(flash?.word); if (p) at = p; gaze = { x: 0.4, y: 0.9 } }
  else if (mode === 'point') { const p = flowerAt(flash?.word); if (p) { at = { x: p.x - 14, y: p.y - 6 }; point = true; gaze = { x: 0.6, y: 0.9 } } }
  else if ((mode === 'drop' || mode === 'look') && last.current) {
    at = over(last.current.c)
    if (mode === 'look') pollen = pollenFor(last.current.len)
  }
  // Face the way it flies; to look back at the middle it turns towards it.
  if (prevX.current !== null && Math.abs(at.x - prevX.current) > 2) face.current = at.x < prevX.current ? -1 : 1
  if (mode === 'point') face.current = 1
  if (mode === 'look') {
    face.current = f.x < at.x ? -1 : 1
    const dx = (f.x - at.x) * face.current, dy = f.y - at.y, d = Math.hypot(dx, dy) || 1
    gaze = { x: (dx / d) * 1.5, y: (dy / d) * 1.5 }
  }
  prevX.current = at.x

  const far = mode === 'plant' || mode === 'dance' || mode === 'point'
  const fly = reduce ? { duration: 0 } : far ? { type: 'spring', stiffness: 150, damping: 19 } as const : { type: 'spring', stiffness: 420, damping: 30 } as const
  const trail = word.length > 1 ? [...word].map(letterAt) : []
  const drop = mode === 'drop' && last.current ? { n: flash!.n, grains: pollenFor(last.current.len) } : null
  const carry = (mode === 'plant' || mode === 'dance') && flash?.word ? flash : null

  return (
    <div ref={layer} className="pointer-events-none absolute inset-0 z-10" aria-hidden>
      <svg className="absolute inset-0 h-full w-full overflow-visible">
        <AnimatePresence>
          {trail.length > 1 && (
            <motion.polyline key="trail" points={trail.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')} fill="none"
              stroke="#d99a00" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" strokeDasharray="0.1 7"
              initial={{ opacity: 0 }} animate={{ opacity: 0.75 }} exit={{ opacity: 0, transition: { duration: 0.3 } }} />
          )}
        </AnimatePresence>
      </svg>
      <motion.div className="absolute left-0 top-0" style={{ width: BEE, height: BEE, marginLeft: -BEE / 2, marginTop: -BEE / 2 }}
        initial={false} animate={{ x: at.x, y: at.y }} transition={fly}>
        {/* Bobbing while it waits; the dance over a sunflower; a quick shake of the head when the middle is missing. */}
        <motion.div key={`${mode}-${mode === 'letter' ? 0 : flash?.n ?? 0}`}
          animate={reduce ? {} : mode === 'dance'
            ? { x: [0, 9, 0, -9, 0, 9, 0, -9, 0], y: [0, -6, -10, -6, 0, -6, -10, -6, 0], rotate: [0, 18, 0, -18, 0, 18, 0, -18, 0] }
            : mode === 'look' ? { rotate: [0, -10, 8, -6, 0] }
            : mode === 'rest' ? { y: [0, -4, 0] } : { y: 0 }}
          transition={mode === 'dance' ? { duration: 1.4, delay: 0.35 } : mode === 'rest' ? { duration: 1.6, repeat: Infinity, ease: 'easeInOut' } : { duration: 0.5 }}>
          <div style={{ transform: `scaleX(${face.current})` }}>
            <BeeBody pollen={pollen} gaze={gaze} point={point} drop={drop} still={reduce} />
          </div>
          {carry && (
            <motion.span key={carry.n} className="absolute left-1/2 top-full -translate-x-1/2 whitespace-nowrap rounded-full bg-card px-1.5 font-display text-[11px] font-bold uppercase text-ink shadow-[0_2px_0_var(--color-side)]"
              initial={{ opacity: 1, y: 0 }} animate={{ opacity: reduce ? 0 : [1, 1, 0], y: reduce ? 0 : [0, 0, 8] }} transition={{ duration: 0.55, times: [0, 0.7, 1] }}>
              {carry.word}
            </motion.span>
          )}
        </motion.div>
      </motion.div>
    </div>
  )
}
