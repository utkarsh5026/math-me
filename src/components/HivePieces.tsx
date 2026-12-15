import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Burst } from './Celebrate'
import { isSeven, STAGES } from '../lib/hive'
import { PETALS } from './MiniFlower'

/**
 * Hive's pieces, shared by the game and its How to play: the flower of
 * letters (a sun centre and six candy petals), the word being typed, the
 * one-line message after Enter, the meter and the garden of found words.
 */


/** What the last Enter did. `n` counts messages, so the same one twice still animates. */
export type Flash = { kind: 'bad' | 'centre' | 'dup' | 'bonus' | 'good' | 'seven'; msg: string; n: number; word?: string } | null

/**
 * The flower: six petals in fixed slots around the middle letter. `ring` is
 * the outer letters in slot order, so a shuffle springs letters between slots.
 * `tapped` makes that letter bounce (its `n` replays the bounce).
 */
export function Flower({ ring, centre, onLetter, tapped, flash, aim, scale = 1, still }: {
  ring: readonly string[]; centre: string; onLetter?: (c: string) => void
  tapped?: { c: string; n: number } | null; flash?: Flash
  aim?: (c: string) => (el: HTMLElement | null) => void
  scale?: number; still?: boolean
}) {
  const reduce = useReducedMotion() || still
  const R = 88 * scale, P = 72 * scale, C = 88 * scale, box = 256 * scale
  const spring = { type: 'spring', stiffness: 500, damping: 24 } as const
  const [sun, sunSide] = PALETTE.sun
  return (
    <div className="relative mx-auto" style={{ width: box, height: box }}>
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
