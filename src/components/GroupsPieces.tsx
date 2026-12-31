import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition } from 'motion/react'
import { Card, PALETTE, type Tone } from './ui'
import { Burst } from './Celebrate'
import { isMeaning, RULES, RULES_FOR, type Level, type MeaningId, type RuleId } from '../lib/groups'
import { binMood, CHEW_MS, lookOf, type BinMood } from '../lib/groupsBin'

/**
 * Groups' pieces, shared by the page and its How to play: a word with the
 * letters that show its rule lit up, a word tile for the pile, a rule bin (a
 * hungry creature with a face of its own) and the rule book. The rules themselves live in src/lib/groups.ts.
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

export type BinState = 'shut' | 'open' | 'chew' | 'done' | 'bad'

const INK = '#2a1f5c'
const GULLET = '#4a1d3f'
const TONGUE = '#ff6b8b'
const BAG = ['#ecd3a4', '#b8894f'] as const

type LidShape = 'dome' | 'box' | 'peak' | 'bun'
type EyeKind = 'round' | 'sleepy' | 'specs' | 'lashes'
type Top = 'tuft' | 'ears' | 'antenna' | 'bow'

/**
 * Each bin's own body and face, by its place on the table (never by its rule,
 * so a face gives nothing away): the shape of its lid, its eyes, what's on its
 * head and its teeth. Drawn in a 120 wide box; the lid's lip is at y 46.
 */
const FOLK: readonly { lid: LidShape; eyes: EyeKind; top: Top; teeth: readonly [x: number, w: number, h: number][] }[] = [
  { lid: 'dome', eyes: 'round', top: 'tuft', teeth: [[51, 8, 7], [61, 8, 7]] },
  { lid: 'box', eyes: 'sleepy', top: 'ears', teeth: [[44, 9, 6]] },
  { lid: 'peak', eyes: 'specs', top: 'antenna', teeth: [[42, 5, 4], [50, 5, 4], [58, 5, 4], [66, 5, 4], [74, 5, 4]] },
  { lid: 'bun', eyes: 'lashes', top: 'bow', teeth: [[32, 6, 7], [82, 6, 7]] },
]

const LIDS: Record<LidShape, string> = {
  dome: 'M14 46Q8 46 8 40V30C8 12 30 5 60 5S112 12 112 30V40Q112 46 106 46Z',
  box: 'M22 9H98Q112 9 112 23V40Q112 46 106 46H14Q8 46 8 40V23Q8 9 22 9Z',
  peak: 'M8 40V28L52 7Q60 3 68 7L112 28V40Q112 46 106 46H14Q8 46 8 40Z',
  bun: 'M8 40V25Q8 13 21 13Q28 3 42 8Q60 0 78 8Q92 3 99 13Q112 13 112 25V40Q112 46 106 46H14Q8 46 8 40Z',
}

const stroke = (d: string, c: string, w = 3) => <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />
const EYE_X = [44, 76] as const, EYE_Y = 27

/** On the head, behind the lid (ears, a tuft, an antenna) or in front of it (a bow). */
function TopOf({ top, face, side, front }: { top: Top; face: string; side: string; front: boolean }) {
  if (front) return top === 'bow'
    ? <g><path d="M90 14L78 6v16zM90 14l12-8v16z" fill="#fff" stroke={side} strokeWidth="2" strokeLinejoin="round" /><circle cx="90" cy="14" r="3.4" fill={side} /></g>
    : null
  switch (top) {
    case 'tuft': return stroke('M60 7Q57-3 48-4M60 7V-7M60 7Q63-3 72-4', side, 4)
    case 'ears': return <g>{[['M16 22L18-4L40 11Z'], ['M104 22L102-4L80 11Z']].map(([d]) => <path key={d} d={d} style={{ fill: face }} stroke={side} strokeWidth="2.4" strokeLinejoin="round" />)}</g>
    case 'antenna': return <g>{stroke('M60 6V-9', side, 3)}<circle cx="60" cy="-12" r="4.5" fill="#ffc83d" stroke="#d99a00" strokeWidth="1.5" /></g>
    default: return null
  }
}

/**
 * The eyes on the lid. Chewing and grinning squeeze them shut, a spat-out
 * four turns them to > <, a word in your hand makes them bigger and look down
 * at it, and a bin with two or three words looks across at the others'.
 */
function Eyes({ kind, mood, look, lid, anim, blinkEvery }: { kind: EyeKind; mood: BinMood; look: number; lid: string; anim: boolean; blinkEvery: number }) {
  const specs = kind === 'specs' && <>{EYE_X.map(x => <circle key={x} cx={x} cy={EYE_Y} r="10" fill="#ffffff55" stroke={INK} strokeWidth="2.4" />)}{stroke(`M54 ${EYE_Y}h12`, INK, 2.4)}</>
  if (mood === 'chew' || mood === 'yum') return <>{specs}{EYE_X.map(x => <g key={x}>{stroke(`M${x - 6} ${EYE_Y + 2}q6-8 12 0`, INK)}</g>)}</>
  if (mood === 'yuck') return <>{specs}{stroke(`M38 ${EYE_Y - 5}l9 5-9 5`, INK)}{stroke(`M82 ${EYE_Y - 5}l-9 5 9 5`, INK)}</>
  const r = (kind === 'round' ? 7.5 : kind === 'specs' ? 5 : 6.5) * (mood === 'open' ? 1.15 : 1)
  const p = kind === 'specs' ? 2.6 : r * 0.52
  const at = mood === 'open' ? { x: 0, y: 2.2 } : { x: 0, y: 0.5 }
  const dart = anim && mood === 'wait'
  return (
    <>
      {specs}
      {EYE_X.map((x, i) => (
        <motion.g key={x} style={{ transformBox: 'fill-box', transformOrigin: '50% 50%' }}
          animate={anim && mood !== 'open' ? { scaleY: [1, 1, 0.12, 1] } : { scaleY: 1 }}
          transition={anim && mood !== 'open' ? { duration: 0.24, times: [0, 0.3, 0.6, 1], repeat: Infinity, repeatDelay: blinkEvery } : { duration: 0.15 }}>
          <circle cx={x} cy={EYE_Y} r={r} fill="#fff" />
          <motion.g initial={false} animate={dart ? { x: [0, look * r * 0.5, look * r * 0.5, 0], y: [at.y, 0, 0, at.y] } : at}
            transition={dart ? { duration: 1.6, times: [0, 0.15, 0.75, 1], repeat: Infinity, repeatDelay: 1.2 + i * 0.05 } : { type: 'spring', stiffness: 500, damping: 26 }}>
            <circle cx={x} cy={EYE_Y} r={p} fill={INK} />
            <circle cx={x + p * 0.35} cy={EYE_Y - p * 0.35} r={p * 0.34} fill="#fff" />
          </motion.g>
          {kind === 'sleepy' && <><path d={`M${x - r - 0.6} ${EYE_Y}a${r + 0.6} ${r + 0.6} 0 0 1 ${2 * r + 1.2} 0z`} style={{ fill: lid }} />{stroke(`M${x - r} ${EYE_Y}h${2 * r}`, INK, 2.4)}</>}
          {kind === 'lashes' && stroke(i ? `M${x + 4} ${EYE_Y - 5}l4-3M${x + 6} ${EYE_Y - 1.5}l4-1` : `M${x - 4} ${EYE_Y - 5}l-4-3M${x - 6} ${EYE_Y - 1.5}l-4-1`, INK, 2)}
        </motion.g>
      ))}
    </>
  )
}

/** How the lid moves in each mood. Chewing is the same three bites for every four. */
const LID_MOVE: Record<BinMood, { to: TargetAndTransition; loop?: boolean }> = {
  idle: { to: { y: 0, rotate: 0, transition: { type: 'spring', stiffness: 420, damping: 22 } } },
  open: { to: { y: -11, rotate: -5, transition: { type: 'spring', stiffness: 420, damping: 16 } } },
  wait: { to: { y: [0, -4, -4, 0], rotate: 0, transition: { duration: 1.6, times: [0, 0.15, 0.75, 1], repeat: Infinity, repeatDelay: 1.2 } }, loop: true },
  chew: { to: { y: [0, -9, 0, -7, 0, -9, 0], rotate: [0, -3, 0, 2, 0, -3, 0], transition: { duration: CHEW_MS / 1000, ease: 'easeInOut' } } },
  yum: { to: { y: [0, -7, 1, 0], rotate: 0, transition: { duration: 0.45, ease: 'easeOut' } } },
  yuck: { to: { y: -15, rotate: 7, transition: { type: 'spring', stiffness: 520, damping: 14 } } },
}
const LID_STILL: Record<BinMood, { y: number; rotate: number }> = {
  idle: { y: 0, rotate: 0 }, wait: { y: 0, rotate: 0 }, chew: { y: 0, rotate: 0 }, yum: { y: 0, rotate: 0 }, open: { y: -11, rotate: -5 }, yuck: { y: -15, rotate: 7 },
}

/**
 * A bin's face: a box with a lid for a mouth, eyes on the lid, cheeks that fill
 * up as it's given words, and teeth. A "?" bin wears a paper bag over its head
 * until a right four names it.
 */
function Face({ who, mood, held, bagged, lid, side, anim }: { who: number; mood: BinMood; held: number; bagged: boolean; lid: string; side: string; anim: boolean }) {
  const f = FOLK[who % FOLK.length]
  const look = lookOf(who)
  const move = anim ? LID_MOVE[mood].to : LID_STILL[mood]
  const puff = mood === 'yum' ? 0 : held
  const cheek = 4 + puff * 2.4
  return (
    <svg aria-hidden viewBox="0 -18 120 88" className="w-[104px] max-w-full shrink-0" overflow="visible">
      {/* Inside the mouth, seen when the lid lifts. */}
      <rect x="14" y="25" width="92" height="23" rx="9" fill={GULLET} />
      <ellipse cx="60" cy="45" rx="18" ry="5" fill={TONGUE} />

      {/* Cheeks: one puff more for every word it holds, wobbling while it chews. */}
      {[22, 98].map((cx, i) => (
        <motion.g key={cx} style={{ transformBox: 'fill-box', transformOrigin: '50% 50%' }}
          animate={anim && mood === 'chew' ? { scale: [1, 1.18, 0.95, 1.15, 1] } : anim && mood === 'yum' ? { scale: [1.3, 0.7, 1] } : { scale: 1 }}
          transition={mood === 'chew' ? { duration: CHEW_MS / 1000, delay: i * 0.05 } : { duration: 0.35 }}>
          <motion.circle cx={cx} cy={55} initial={false} animate={{ r: cheek }} transition={{ type: 'spring', stiffness: 520, damping: 15 }}
            style={{ fill: lid }} stroke={side} strokeWidth="2" />
          <ellipse cx={cx} cy={56} rx={Math.max(3, cheek * 0.6)} ry={Math.max(2, cheek * 0.36)} fill={TONGUE} opacity={puff || mood === 'yum' ? 0.45 : 0.2} />
        </motion.g>
      ))}

      {/* The big grin after a gulp. */}
      {mood === 'yum' && (
        <motion.g initial={anim ? { scaleY: 0, opacity: 0 } : false} animate={{ scaleY: 1, opacity: 1 }} style={{ transformBox: 'fill-box', transformOrigin: '50% 0%' }}
          transition={{ delay: anim ? 0.3 : 0, type: 'spring', stiffness: 520, damping: 16 }}>
          <path d="M34 47Q60 70 86 47Z" fill={GULLET} />
          <path d="M48 57Q60 51 72 57Q60 64 48 57Z" fill={TONGUE} />
        </motion.g>
      )}

      {/* Tongue out after a wrong four. */}
      {mood === 'yuck' && (
        <motion.path d="M50 44h20v15a10 10 0 0 1-20 0z" fill={TONGUE} stroke={INK} strokeWidth="1.5"
          style={{ transformBox: 'fill-box', transformOrigin: '50% 0%' }}
          initial={anim ? { scaleY: 0 } : false} animate={anim ? { scaleY: 1, rotate: [0, -8, 8, -5, 0] } : { scaleY: 1 }}
          transition={{ duration: 0.5 }} />
      )}
      {/* Spit: a few drops fly out with the words. */}
      {mood === 'yuck' && anim && [-1, 0, 1].map(d => (
        <motion.circle key={d} cx="60" cy="48" r="2.4" fill="#ffffffcc" initial={{ x: 0, y: 0, opacity: 1 }}
          animate={{ x: d * 30, y: [0, -10 + Math.abs(d) * 6, 22], opacity: [1, 1, 0] }} transition={{ duration: 0.55, ease: 'easeOut' }} />
      ))}

      {/* Licking its lips while it waits. */}
      {mood === 'wait' && anim && (
        <motion.ellipse cx="60" cy="49" rx="7" ry="4" fill={TONGUE} stroke={INK} strokeWidth="1.2"
          initial={{ x: -16, opacity: 0 }} animate={{ x: [-16, -16, 16, 16], opacity: [0, 1, 1, 0] }}
          transition={{ duration: 1.6, times: [0, 0.2, 0.7, 0.85], repeat: Infinity, repeatDelay: 1.2 }} />
      )}

      {/* The lid, with the eyes, the teeth and whatever is on its head, hinged at the back. */}
      <motion.g initial={false} animate={move} style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
        {!bagged && <TopOf top={f.top} face={lid} side={side} front={false} />}
        <path d={LIDS[f.lid]} style={{ fill: lid }} stroke={side} strokeWidth="2" strokeLinejoin="round" />
        {stroke('M11 46H109', side, 4)}
        {f.teeth.map(([x, w, h]) => <path key={x} d={`M${x} 46h${w}v${h - 2}q0 2-2 2h-${w - 4}q-2 0-2-2z`} fill="#fff" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />)}
        <AnimatePresence initial={false}>
          {bagged && (
            <motion.g key="bag" exit={anim ? { y: -46, rotate: -24, opacity: 0, transition: { duration: 0.45, ease: 'easeOut' } } : { opacity: 0 }}
              style={{ transformBox: 'fill-box', transformOrigin: '50% 100%' }}>
              <path d="M5 47L9-2L19-7L30-1L42-8L54-1L66-7L78-1L90-8L101-1L111-6L115 47Z" fill={BAG[0]} stroke={BAG[1]} strokeWidth="2" strokeLinejoin="round" />
              {stroke('M24 8l3 6M95 10l-4 5M70 40l5-3', BAG[1], 1.6)}
              {EYE_X.map(x => <ellipse key={x} cx={x} cy={EYE_Y} rx="10" ry="9.5" fill="#3b2a1a" />)}
              <text x="60" y="15" textAnchor="middle" fontSize="17" fontWeight="800" fill={BAG[1]} fontFamily="inherit">?</text>
            </motion.g>
          )}
        </AnimatePresence>
        <Eyes kind={bagged ? 'round' : f.eyes} mood={mood} look={look} lid={lid} anim={anim} blinkEvery={2.6 + who * 0.9} />
        {!bagged && <TopOf top={f.top} face={lid} side={side} front />}
      </motion.g>
    </svg>
  )
}

/**
 * A rule bin, as a creature. Named bins wear their rule as a sign over their
 * head; "?" bins wear a paper bag until a right four names them. Holding a
 * word, every bin with room lifts its lid (the same for any word) and breathes
 * with a dashed edge. Words go into its cheeks. At four the lid shuts and it
 * chews (state 'chew', the same length for right and wrong, set by the page),
 * then a right four is gulped with a grin, the rule flips up and the words act
 * on top of its head, and a wrong four is spat back with its tongue out.
 */
export function Bin({ name, hint, tone, who, words, state, glow, solved, flash = 0, onClick, onWord, still = false }: {
  /** The rule's name, or null for a "?" bin. */
  name: string | null; hint?: string; tone: Tone
  /** Its place on the table, 0 to 3, which picks its face. */
  who: number
  words: readonly { w: string; rule?: RuleId; lit: boolean }[]
  state: BinState
  /** A word is in your hand and this bin has room: its lid opens. */
  glow: boolean; solved: boolean
  /** Bumps on each right four, to replay the burst. */
  flash?: number
  onClick: () => void; onWord?: (w: string) => void; still?: boolean
}) {
  const reduced = !!useReducedMotion()
  const anim = !still && !reduced
  const [face, side, ink] = PALETTE[tone]
  const coloured = name !== null || solved
  const mood = binMood({ words: words.length, open: glow, chewing: state === 'chew', bad: state === 'bad', solved })
  const body = coloured ? face : 'var(--color-card)', edge = coloured ? side : 'var(--color-side)'
  const list = (
    <div className="flex min-h-7 flex-wrap justify-center gap-1">
      {words.map(({ w, rule, lit }) => (
        <motion.span key={w} layoutId={still ? undefined : `w-${w}`} onClick={e => { if (onWord) { e.stopPropagation(); onWord(w) } }}
          transition={{ layout: { type: 'spring', stiffness: 420, damping: 30 } }}
          className="rounded-xl px-2 py-1" style={state === 'bad' ? { background: PALETTE.coral[0], color: '#fff' } : { background: 'color-mix(in srgb, var(--color-card) 82%, transparent)', color: 'var(--color-ink)' }}>
          <Word w={w} rule={rule} lit={lit} tone={tone} size="sm" still={still} />
        </motion.span>
      ))}
    </div>
  )
  return (
    <motion.button type="button" onClick={onClick} aria-label={name ? `${name} bin` : 'Hidden rule bin'}
      animate={state === 'bad' && anim ? { x: [0, -10, 10, -6, 6, 0] }
        : state === 'chew' && anim ? { scaleY: [1, 0.97, 1, 0.975, 1, 0.97, 1], scaleX: [1, 1.02, 1, 1.015, 1, 1.02, 1] }
          : glow && anim ? { scale: [1, 1.025, 1] } : { scale: 1, scaleX: 1, scaleY: 1, x: 0 }}
      transition={state === 'bad' ? { duration: 0.35 } : state === 'chew' ? { duration: CHEW_MS / 1000 } : glow ? { duration: 1.1, repeat: Infinity } : { type: 'spring', stiffness: 500, damping: 24 }}
      className="relative flex min-h-44 flex-col items-center gap-1 overflow-visible rounded-3xl px-2 pb-2.5 pt-2"
      style={{
        background: body, color: coloured ? ink : 'var(--color-ink)', transformOrigin: '50% 100%',
        boxShadow: `0 5px 0 ${edge}`,
        outline: glow ? `3px dashed ${coloured ? side : PALETTE.violet[0]}` : undefined, outlineOffset: 2,
      }}>
      <div className="flex min-h-[34px] flex-col items-center justify-end" style={{ perspective: 300 }}>
        {name && (
          <motion.div key={`${name}-${solved}`} initial={!anim || !solved ? false : { rotateX: -100, y: 14, opacity: 0 }} animate={{ rotateX: 0, y: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 380, damping: 16, delay: anim && solved ? 0.35 : 0 }} style={{ transformOrigin: '50% 100%' }}
            className="flex flex-col items-center">
            <span className="font-display text-[15px] font-bold leading-tight">{name}</span>
            {hint && <span className="mt-0.5 text-[11px] font-semibold leading-tight opacity-80">{hint}</span>}
          </motion.div>
        )}
      </div>
      {solved && list}
      <Face who={who} mood={mood} held={solved ? 0 : words.length} bagged={name === null && !solved} lid={body} side={edge} anim={anim} />
      {!solved && list}
      {!solved && (
        <div className="mt-auto flex gap-1" aria-label={`${words.length} of 4`}>
          {[0, 1, 2, 3].map(i => (
            <motion.span key={i} initial={false} animate={{ scale: i < words.length ? [1.6, 1] : 1, opacity: i < words.length ? 1 : 0.3 }}
              className="size-2 rounded-full" style={{ background: coloured ? side : PALETTE.violet[0] }} />
          ))}
        </div>
      )}
      {solved && flash > 0 && anim && (
        <motion.span key={`flash-${flash}`} aria-hidden className="pointer-events-none absolute inset-0 rounded-3xl bg-white"
          initial={{ opacity: 0 }} animate={{ opacity: [0, 0.7, 0] }} transition={{ duration: 0.55, times: [0, 0.4, 1] }} />
      )}
      {solved && flash > 0 && anim && <span key={`burst-${flash}`} className="pointer-events-none absolute left-1/2 top-1/3"><Burst color={side} r={70} n={12} /></span>}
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
