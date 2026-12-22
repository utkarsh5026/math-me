import { motion, useReducedMotion, type TargetAndTransition } from 'motion/react'
import { Card, PALETTE, type Tone } from './ui'
import { Burst } from './Celebrate'
import { isMeaning, RULES, RULES_FOR, type Level, type MeaningId, type RuleId } from '../lib/groups'

/**
 * Groups' pieces, shared by the page and its How to play: a word with the
 * letters that show its rule lit up, a word tile for the pile, a rule bin and
 * the rule book. The rules themselves live in src/lib/groups.ts.
 */

/** Each answer group's colour, by its index on the board. */
export const GROUP_TONES: readonly Tone[] = ['sun', 'mint', 'sky', 'pink']

/** A small fixed tilt per word, so the pile looks like loose letter tiles (the same word always tilts the same way). */
export const tiltOf = (w: string) => ((w.charCodeAt(0) * 7 + w.length * 13) % 7) - 3

/** How a word shows a meaning rule once it's sorted: animals hop, clothes swing on a hanger, vehicles drive in, weather drifts down. */
const ACTS: Record<MeaningId, TargetAndTransition> = {
  creature: { y: [0, -9, 0, -5, 0], transition: { duration: 0.6, delay: 0.15 } },
  wear: { rotate: [0, -9, 7, -4, 0], transition: { duration: 0.7, delay: 0.15 } },
  vehicle: { x: [-18, 3, 0], transition: { duration: 0.5, delay: 0.1, ease: 'easeOut' } },
  weather: { y: [-12, 2, 0], opacity: [0.3, 1, 1], transition: { duration: 0.7, delay: 0.15, ease: 'easeOut' } },
}

/**
 * A word in capitals. With `lit`, the letters that show `rule` light up one
 * after another: ABC words climb like stairs, ZYX words step down, mirror
 * words get a mirror line down the middle, and the rest get a bright pill
 * under each marked letter. A word sorted by its meaning has no letters to
 * light, so the whole word acts it out (see ACTS).
 */
export function Word({ w, rule, lit = false, tone = 'sun', size = 'md', still = false }: {
  w: string; rule?: RuleId; lit?: boolean; tone?: Tone; size?: 'lg' | 'md' | 'sm'; still?: boolean
}) {
  const reduced = !!useReducedMotion()
  const on = lit && rule !== undefined
  const marks = on ? new Set(RULES[rule].marks(w)) : new Set<number>()
  const stairs = !on ? 0 : rule === 'abc' ? -1 : rule === 'zyx' ? 1 : 0
  const mirror = on && rule === 'mirror'
  const pill = on && !stairs && !mirror
  const mid = (w.length - 1) / 2
  const text = size === 'lg' ? 'text-lg' : size === 'md' ? 'text-[15px]' : 'text-[13px]'
  return (
    <motion.span className={`relative inline-flex font-display font-bold uppercase tracking-wide ${text}`} style={{ transformOrigin: 'top' }} aria-label={w}
      animate={on && isMeaning(rule) && !still && !reduced ? ACTS[rule] : undefined}>
      {[...w].map((c, i) => (
        <motion.span key={i} aria-hidden initial={still || reduced ? false : undefined}
          animate={{ y: stairs * (i - mid) * 1.6, scale: marks.has(i) && pill ? [1, 1.35, 1] : 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 22, delay: on ? 0.12 + i * 0.05 : 0 }}
          className="inline-block rounded-md px-[1.5px]"
          style={marks.has(i) && pill ? { background: 'var(--color-card)', color: 'var(--color-ink)', boxShadow: `0 2px 0 ${PALETTE[tone][1]}` } : undefined}>
          {c}
        </motion.span>
      ))}
      {mirror && <motion.span aria-hidden initial={still || reduced ? false : { scaleY: 0 }} animate={{ scaleY: 1 }} transition={{ delay: 0.15, duration: 0.3 }}
        className="absolute inset-y-[-3px] left-1/2 border-l-2 border-dashed border-current opacity-60" />}
    </motion.span>
  )
}

export type ChipState = 'idle' | 'held' | 'bad'

/**
 * A word tile in the pile. Tiles drop in one after another when a board is
 * dealt, lean a little like loose tiles, and the one you're holding lifts and
 * wobbles. `layoutId` lets a tile fly into its bin and back.
 */
export function Chip({ w, state, order = 0, onClick, still = false }: { w: string; state: ChipState; order?: number; onClick: () => void; still?: boolean }) {
  const reduced = !!useReducedMotion()
  const held = state === 'held'
  const face = held ? PALETTE.violet[0] : state === 'bad' ? PALETTE.coral[0] : 'var(--color-card)'
  const side = held ? PALETTE.violet[1] : state === 'bad' ? PALETTE.coral[1] : 'var(--color-side)'
  return (
    <motion.button type="button" layoutId={still ? undefined : `w-${w}`} onClick={onClick} aria-pressed={held}
      initial={still || reduced ? false : { y: -70, opacity: 0, rotate: tiltOf(w) * 4 }}
      animate={{ y: held ? -6 : 0, opacity: 1, rotate: held && !reduced ? [0, -5, 5, -3, 0] : tiltOf(w) * 0.7, scale: held ? 1.08 : 1 }}
      transition={{
        y: { type: 'spring', stiffness: 520, damping: 20, delay: still ? 0 : Math.min(order, 16) * 0.035 },
        opacity: { duration: 0.15, delay: still ? 0 : Math.min(order, 16) * 0.035 },
        rotate: held && !reduced ? { duration: 0.5, repeat: Infinity, repeatDelay: 0.6 } : { type: 'spring', stiffness: 400, damping: 18 },
        scale: { type: 'spring', stiffness: 600, damping: 22 },
        layout: { type: 'spring', stiffness: 420, damping: 30 },
      }}
      whileTap={{ scale: 0.92 }}
      className="rounded-2xl px-3 py-2"
      style={{ background: face, color: held || state === 'bad' ? '#fff' : 'var(--color-ink)', boxShadow: `0 ${held ? 6 : 3}px 0 ${side}`, zIndex: held ? 2 : 1 }}>
      <Word w={w} still={still} />
    </motion.button>
  )
}

export type BinState = 'shut' | 'open' | 'done' | 'bad'

/**
 * A rule bin. Named bins show their rule and a short line; "?" bins show only
 * a question mark until a right four names them (the card flips). When you're
 * holding a word the open bins breathe; four dots fill as words land; a right
 * four flashes, punches out and throws sparks; a wrong four shakes.
 */
export function Bin({ name, hint, tone, words, state, glow, solved, flash = 0, onClick, onWord, still = false }: {
  /** The rule's name, or null for a "?" bin. */
  name: string | null; hint?: string; tone: Tone; words: readonly { w: string; rule?: RuleId; lit: boolean }[]
  state: BinState; glow: boolean; solved: boolean
  /** Bumps on each right four, to replay the burst. */
  flash?: number
  onClick: () => void; onWord?: (w: string) => void; still?: boolean
}) {
  const reduced = !!useReducedMotion()
  const [face, side, ink] = PALETTE[tone]
  const coloured = name !== null || solved
  return (
    <motion.button type="button" onClick={onClick} aria-label={name ? `${name} bin` : 'Hidden rule bin'}
      animate={state === 'bad' && !reduced ? { x: [0, -10, 10, -6, 6, 0] } : glow && !reduced ? { scale: [1, 1.025, 1] } : { scale: 1, x: 0 }}
      transition={state === 'bad' ? { duration: 0.35 } : glow ? { duration: 1.1, repeat: Infinity } : { type: 'spring', stiffness: 500, damping: 24 }}
      className="relative flex min-h-36 flex-col items-center gap-1.5 overflow-visible rounded-3xl p-2.5"
      style={{
        background: coloured ? face : 'var(--color-card)', color: coloured ? ink : 'var(--color-ink)',
        boxShadow: `0 5px 0 ${coloured ? side : 'var(--color-side)'}`,
        outline: glow ? `3px dashed ${coloured ? side : PALETTE.violet[0]}` : undefined, outlineOffset: 2,
      }}>
      <motion.div key={`${name ?? '?'}-${solved}`} initial={still || reduced || !solved ? false : { rotateY: 90, scale: 1.4 }} animate={{ rotateY: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 380, damping: 18 }} className="flex flex-col items-center">
        <span className={`font-display font-bold leading-tight ${name ? 'text-[15px]' : 'text-3xl'}`}>{name ?? '?'}</span>
        {name && hint && <span className="mt-0.5 text-[11px] font-semibold leading-tight opacity-80">{hint}</span>}
      </motion.div>
      <div className="flex flex-wrap justify-center gap-1">
        {words.map(({ w, rule, lit }) => (
          <motion.span key={w} layoutId={still ? undefined : `w-${w}`} onClick={e => { if (onWord) { e.stopPropagation(); onWord(w) } }}
            transition={{ layout: { type: 'spring', stiffness: 420, damping: 30 } }}
            className="rounded-xl px-2 py-1" style={state === 'bad' ? { background: PALETTE.coral[0], color: '#fff' } : { background: 'color-mix(in srgb, var(--color-card) 82%, transparent)', color: 'var(--color-ink)' }}>
            <Word w={w} rule={rule} lit={lit} tone={tone} size="sm" still={still} />
          </motion.span>
        ))}
      </div>
      {!solved && (
        <div className="mt-auto flex gap-1" aria-label={`${words.length} of 4`}>
          {[0, 1, 2, 3].map(i => (
            <motion.span key={i} initial={false} animate={{ scale: i < words.length ? [1.6, 1] : 1, opacity: i < words.length ? 1 : 0.3 }}
              className="size-2 rounded-full" style={{ background: coloured ? side : PALETTE.violet[0] }} />
          ))}
        </div>
      )}
      {solved && flash > 0 && !still && !reduced && (
        <motion.span key={`flash-${flash}`} aria-hidden className="pointer-events-none absolute inset-0 rounded-3xl bg-white"
          initial={{ opacity: 0.7 }} animate={{ opacity: 0 }} transition={{ duration: 0.45 }} />
      )}
      {solved && flash > 0 && !still && !reduced && <span key={`burst-${flash}`} className="pointer-events-none absolute left-1/2 top-1/2"><Burst color={side} r={70} n={12} /></span>}
    </motion.button>
  )
}

/** Every rule a level can use, with an example word lit up, so Hard's hidden rules are never a guess from nowhere. */
export function RuleBook({ level }: { level: Level }) {
  const ids = RULES_FOR[level].rules
  const meaning = ids.filter(isMeaning), letters = ids.filter(id => !isMeaning(id))
  const row = (id: RuleId) => {
    const k = ids.indexOf(id)
    return (
      <motion.li key={id} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: k * 0.04 }}
        className="flex items-center justify-between gap-2 text-sm">
        <span className="leading-snug"><b className="text-ink">{RULES[id].name}</b> <span className="text-muted">· {RULES[id].hint}</span></span>
        <span className="shrink-0 rounded-xl bg-soft px-2 py-1 text-ink"><Word w={RULES[id].example.toLowerCase()} rule={id} lit tone={GROUP_TONES[k % 4]} size="sm" /></span>
      </motion.li>
    )
  }
  return (
    <Card className="mb-3">
      <div className="mb-2 font-display text-lg font-bold">Rule book · {level}</div>
      {meaning.length > 0 && <>
        <h3 className="mb-1 font-display text-sm font-bold text-violet-d">What the word means</h3>
        <ul className="mb-3 grid gap-2">{meaning.map(row)}</ul>
        <h3 className="mb-1 font-display text-sm font-bold text-violet-d">How it’s spelled</h3>
      </>}
      <ul className="grid gap-2">{letters.map(row)}</ul>
    </Card>
  )
}
