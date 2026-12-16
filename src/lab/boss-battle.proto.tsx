import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { blast, PopTile } from '../components/Celebrate'
import HowTo, { HowToBtn, type Aim } from '../components/HowTo'
import Mascot, { usePi, type Mood } from '../components/Mascot'
import { Icon } from '../components/icons'
import { nextLevel, targetMs } from '../lib/adaptive'
import { generate, type Problem } from '../lib/problems'
import type { HowToStep, Shot } from '../lib/howto'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * PROTOTYPE: Boss Battle (Training, RPG battles). Every right answer is an
 * attack on a boss; faster answers hit harder. The boss hits back when its red
 * bar fills. Each boss is weak to one operation (those cards hit ×2) and
 * shielded against another (those hit ½), so picking which sum to answer is a
 * real choice. The sums come from the Adaptive staircase (src/lib/adaptive.ts),
 * one level per operation, unchanged: a quick right answer steps that
 * operation up, a miss steps it down. So the card the boss is weak to gets
 * harder the more you lean on it, and the choice stays a choice.
 *
 * Chosen design: Hand. Three cards with their sums showing; pick one and
 * type its answer. Seeing every sum is what makes the pick a real trade-off
 * (the weak-spot card for ×2, or an easier card answered faster).
 *
 *  Clock     The default: the boss strikes when its red bar fills.
 *  No clock  The relaxed option: the boss strikes after every 3 answers, so
 *            speed only adds damage. For calmer sessions and younger players.
 *
 * Combo: fast right answers in a row multiply damage (×1.2 from 2, ×1.5 from
 * 4, ×2 from 6); a miss or a strike ends it. Parry (Clock only): just before
 * the bar fills it stops, and an easy sum replaces the cards for 2.5 seconds;
 * answer it to block the strike and hit back. Both make every fight tense:
 * a streak is worth protecting, and the scariest moment becomes a chance.
 *
 * The Moves idea (one move per operation, its sum hidden until you commit)
 * stays behind a link at the bottom of the page for comparison only: with the
 * sum hidden there is nothing to weigh, so you'd always pick the weak spot.
 *
 * Fake runs only: nothing is saved or rewarded. The How to play sheet opens
 * on every visit here; in the real mode it opens once (useHowTo).
 */

// ---------- rules ----------

type Op4 = 'add' | 'sub' | 'mul' | 'div'
const ALL_OPS: Op4[] = ['add', 'sub', 'mul', 'div']
const SYM: Record<Op4, string> = { add: '+', sub: '−', mul: '×', div: '÷' }
const OP_TONE: Record<Op4, Tone> = { add: 'mint', sub: 'sky', mul: 'pink', div: 'orange' }

type Shape = 'blob' | 'crab' | 'owl' | 'golem'
interface BossDef { name: string; shape: Shape; tone: Tone; hp: number; pace: number; weak: Op4; shield: Op4 | null; line: string }

/**
 * The tower. `pace` sets how often a boss strikes: pace × the average
 * "fluent" answer time (targetMs) at your current levels, so a fight keeps
 * the same rhythm whatever level you play at.
 */
const BOSSES: BossDef[] = [
  { name: 'Gloop', shape: 'blob', tone: 'lime', hp: 100, pace: 3.4, weak: 'add', shield: null, line: 'A wobbly warm-up.' },
  { name: 'Pinch', shape: 'crab', tone: 'coral', hp: 140, pace: 2.9, weak: 'mul', shield: 'add', line: 'Hard shell, soft spot.' },
  { name: 'Hoot', shape: 'owl', tone: 'sky', hp: 180, pace: 2.6, weak: 'div', shield: 'mul', line: 'Sees every sum coming.' },
  { name: 'Grumble', shape: 'golem', tone: 'orange', hp: 230, pace: 2.3, weak: 'sub', shield: 'div', line: 'The last stone of the tower.' },
]

/** A boss's weakness and shield among the operations you picked. */
function matchup(i: number, ops: Op4[]): { weak: Op4; shield: Op4 | null } {
  const b = BOSSES[i]
  const weak = ops.includes(b.weak) ? b.weak : ops[i % ops.length]
  if (!b.shield) return { weak, shield: null }
  const shield = ops.includes(b.shield) && b.shield !== weak ? b.shield : ops.find(o => o !== weak) ?? null
  return { weak, shield }
}

const HEARTS = 3
/** A miss gives the boss this much of a head start on its next strike. */
const MISS_CHARGE = 0.2
/** Turns direction: the boss strikes after this many answers. */
const TURNS = 3
/** Time allowed for picking a card before the answer clock counts against you. */
const CHOOSE_MS = 700
const START_LEVEL = 2
/**
 * Combo: fast right answers in a row (within the staircase's target time). A plain right answer keeps
 * it; a miss or a strike you take ends it. It multiplies all damage: ×1.2 from 2, ×1.5 from 4, ×2 from 6.
 */
const COMBO_STEPS: [number, number][] = [[6, 2], [4, 1.5], [2, 1.2]]
const comboMult = (c: number) => COMBO_STEPS.find(([n]) => c >= n)?.[1] ?? 1
/**
 * Parry (with the clock on): when the red bar reaches PARRY_AT it stops, and an easy sum (your lowest
 * operation, one level down) takes the place of the cards. Answer it within PARRY_MS to block the strike
 * and hit back for COUNTER (times the combo, which the parry also adds to). Miss it and the boss strikes.
 */
const PARRY_AT = 0.85
const PARRY_MS = 2500
const COUNTER = 15

/** Damage: from speed only (×1, ×1.5, ×2 of 10), then the boss's weakness or shield. Wrong answers do nothing. */
const BASE = { fast2: 20, fast: 15, plain: 10 } as const
type Speed = keyof typeof BASE
type Match = 'weak' | 'shield' | 'plain'
const answerMs = (ms: number) => Math.max(0, ms - CHOOSE_MS)
function speedOf(op: Op4, lv: number, ms: number): Speed {
  const t = targetMs(op, Math.round(lv)), m = answerMs(ms)
  return m <= t * 0.5 ? 'fast2' : m <= t ? 'fast' : 'plain'
}
const damage = (s: Speed, m: Match) => (m === 'weak' ? BASE[s] * 2 : m === 'shield' ? Math.ceil(BASE[s] / 2) : BASE[s])
const SPEED_WORD: Record<Speed, string> = { fast2: 'Very fast!', fast: 'Fast!', plain: '' }

type Levels = Record<Op4, number>
const avgTarget = (ops: Op4[], lv: Levels) => ops.reduce((t, o) => t + targetMs(o, Math.round(lv[o])), 0) / ops.length

// ---------- cards ----------

interface Slot { id: number; op: Op4; p: Problem; lv: number }
let uid = 0
const makeSlot = (op: Op4, lv: Levels): Slot => ({ id: ++uid, op, p: generate(op, lv[op]), lv: lv[op] })

/** The next card's operation: the boss's weakness if the hand has none, else one the hand lacks. */
function pickOp(ops: Op4[], hand: Slot[], weak: Op4): Op4 {
  if (!hand.some(s => s.op === weak)) return weak
  const fresh = ops.filter(o => !hand.some(s => s.op === o))
  const pool = fresh.length ? fresh : ops
  return pool[Math.floor(Math.random() * pool.length)]
}
function dealHand(dir: Dir, ops: Op4[], lv: Levels, weak: Op4): Slot[] {
  if (dir === 'moves') return ops.map(o => makeSlot(o, lv))
  const hand: Slot[] = []
  while (hand.length < 3) hand.push(makeSlot(pickOp(ops, hand, weak), lv))
  return hand.sort(() => Math.random() - 0.5)
}

// ---------- proposed sounds (move into sfx in src/lib/sound.ts when built) ----------

let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const proto = {
  /** A hit lands: a low thump and a short swipe, with a bright ping on a very fast one. */
  hit(s: Speed = 'plain') {
    tone(150, 0, 0.09, 'sine', 0.18, 70)
    tone(s === 'plain' ? 900 : 1200, 0, 0.05, 'sawtooth', 0.035, 300)
    if (s === 'fast2') tone(1760, 0.04, 0.12, 'triangle', 0.08)
  },
  /** A hit on the weak spot: the thump, then three quick notes up (G-C-E). */
  weak() { this.hit('fast'); [784, 1046, 1318].forEach((f, i) => tone(f, 0.05 + i * 0.04, 0.1, 'triangle', 0.09)) },
  /** A shielded hit: a metal clank, high and short, with almost no thump. */
  clank() { tone(1250, 0, 0.06, 'square', 0.035); tone(1800, 0.01, 0.14, 'triangle', 0.05, 1500); tone(150, 0, 0.05, 'sine', 0.08) },
  /** The red bar nearly full: a low growl that rises. */
  windup() { tone(110, 0, 0.6, 'sawtooth', 0.03, 220) },
  /** The boss strikes you: a falling swoosh and a heavy thud. */
  strike() { tone(320, 0, 0.25, 'sawtooth', 0.05, 80); tone(90, 0.06, 0.28, 'sine', 0.22, 50) },
  /** Boss beaten: four notes tumbling down, then a soft flop. */
  ko() { [523, 440, 349, 262].forEach((f, i) => tone(f, i * 0.09, 0.14, 'triangle', 0.11)); tone(200, 0.4, 0.4, 'sine', 0.12, 60) },
  /** The combo grows: a ping that climbs a semitone with each link. */
  combo(n: number) { tone(660 * Math.pow(2, Math.min(n, 10) / 12), 0, 0.09, 'triangle', 0.08) },
  /** The combo breaks: a short slide down. */
  comboBreak() { tone(440, 0, 0.2, 'triangle', 0.07, 160) },
  /** A parry chance: two sharp alarm beeps. */
  parryCall() { tone(1046, 0, 0.07, 'square', 0.04); tone(1046, 0.11, 0.07, 'square', 0.04) },
  /** A parry: a bright ring, then the counter hit. */
  parry() { tone(2093, 0, 0.3, 'triangle', 0.08, 1760); tone(1568, 0.02, 0.22, 'sine', 0.06); this.hit('fast2') },
}

// ---------- pieces (move to src/components/BossPieces.tsx when built) ----------

type BossMood = 'idle' | 'wind' | 'hurt' | 'ko'

const BODY: Record<Shape, string> = {
  blob: 'M20 96 C8 62 28 22 60 22 C92 22 112 62 100 96 Q92 104 82 97 Q72 106 60 97 Q48 106 38 97 Q28 104 20 96Z',
  crab: 'M18 74 C18 52 38 42 60 42 C82 42 102 52 102 74 C102 94 84 104 60 104 C36 104 18 94 18 74Z',
  owl: 'M28 100 V50 L22 22 L44 38 Q60 32 76 38 L98 22 L92 50 V100 Q60 114 28 100Z',
  golem: 'M26 40 Q26 28 38 28 H82 Q94 28 94 40 V96 Q94 106 84 106 H36 Q26 106 26 96Z',
}
const EYES: Record<Shape, [number, number, number]> = { blob: [46, 58, 9], crab: [48, 34, 8], owl: [47, 58, 12], golem: [46, 56, 8] }

/** A boss, drawn in the candy style: the body twice (the darker "side" under it), eyes that tell its mood. */
function BossArt({ shape, tone: t, mood, size = 120 }: { shape: Shape; tone: Tone; mood: BossMood; size?: number | string }) {
  const [face, side] = PALETTE[t]
  const [ex, ey, er] = EYES[shape]
  const eyes = [ex, 120 - ex]
  const deep = '#2a1f5c'
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      <ellipse cx="60" cy="112" rx="38" ry="5" fill="rgb(42 31 92 / .15)" />
      {shape === 'crab' && [20, 100].map(x => (
        <g key={x}>
          <path d={`M${x} 64 L${x === 20 ? 30 : 90} 72`} stroke={side} strokeWidth="7" strokeLinecap="round" />
          <circle cx={x} cy="52" r="15" fill={side} />
          <circle cx={x} cy="48" r="15" fill={face} />
          <path d={`M${x - 4} 34 L${x} 46 L${x + 4} 34Z`} fill={side} />
        </g>
      ))}
      {shape === 'crab' && eyes.map(x => <path key={x} d={`M${x} 46 V${ey + 4}`} stroke={side} strokeWidth="5" strokeLinecap="round" />)}
      {shape === 'golem' && [16, 104].map(x => <rect key={x} x={x - 10} y="48" width="20" height="34" rx="8" fill={side} />)}
      <path d={BODY[shape]} fill={side} transform="translate(0 6)" />
      <path d={BODY[shape]} fill={face} />
      {shape === 'owl' && <ellipse cx="60" cy="86" rx="18" ry="14" fill="#fff" opacity=".35" />}
      {shape === 'golem' && <path d="M40 92 L48 84 L44 78" stroke={side} strokeWidth="3" fill="none" strokeLinecap="round" />}
      {shape === 'blob' && <ellipse cx="44" cy="38" rx="9" ry="5" fill="#fff" opacity=".45" transform="rotate(-20 44 38)" />}
      {eyes.map((x, k) => mood === 'ko'
        ? <path key={x} d={`M${x - 6} ${ey - 6} L${x + 6} ${ey + 6} M${x + 6} ${ey - 6} L${x - 6} ${ey + 6}`} stroke={deep} strokeWidth="4" strokeLinecap="round" />
        : mood === 'hurt'
          ? <path key={x} d={k === 0 ? `M${x - 7} ${ey - 5} L${x + 5} ${ey} L${x - 7} ${ey + 5}` : `M${x + 7} ${ey - 5} L${x - 5} ${ey} L${x + 7} ${ey + 5}`} stroke={deep} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          : <g key={x}>
              <circle cx={x} cy={ey} r={er} fill="#fff" />
              <circle cx={x + (k === 0 ? 2 : -2)} cy={ey + 2} r={er * 0.5} fill={deep} />
              {mood === 'wind' && <path d={k === 0 ? `M${x - er - 2} ${ey - er - 4} L${x + er} ${ey - er + 3}` : `M${x + er + 2} ${ey - er - 4} L${x - er} ${ey - er + 3}`} stroke={deep} strokeWidth="4" strokeLinecap="round" />}
            </g>)}
      {mood === 'wind'
        ? <path d={`M48 ${ey + 22} Q60 ${ey + 12} 72 ${ey + 22}`} stroke={deep} strokeWidth="4" fill={deep} strokeLinejoin="round" />
        : mood === 'idle'
          ? <path d={`M50 ${ey + 18} Q60 ${ey + 24} 70 ${ey + 18}`} stroke={deep} strokeWidth="4" fill="none" strokeLinecap="round" />
          : <path d={`M48 ${ey + 20} q4 -4 8 0 q4 4 8 0 q4 -4 8 0`} stroke={deep} strokeWidth="3.5" fill="none" strokeLinecap="round" />}
    </svg>
  )
}

/** The boss's health, with a pale "ghost" that catches up a moment later so you see how big the hit was. */
function HpBar({ hp, max }: { hp: number; max: number }) {
  const w = `${Math.max(0, hp / max) * 100}%`
  return (
    <div className="relative h-4 overflow-hidden rounded-full bg-line" role="meter" aria-valuenow={hp} aria-valuemin={0} aria-valuemax={max} aria-label="Boss health">
      <motion.div className="absolute inset-y-0 left-0 rounded-full bg-[#ffb3b3]" initial={false} animate={{ width: w }} transition={{ delay: 0.35, duration: 0.4 }} />
      <motion.div className="absolute inset-y-0 left-0 rounded-full bg-mint" initial={false} animate={{ width: w }} transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        style={{ boxShadow: 'inset 0 -4px 0 rgba(0,0,0,.12), inset 0 3px 0 rgba(255,255,255,.35)' }} />
    </div>
  )
}

/** The boss's attack: a red bar that fills on a timer, or (Turns) pips for the answers left before it strikes. */
function Charge({ charge, turns }: { charge: number; turns?: number }) {
  if (turns !== undefined) {
    return (
      <div className="flex items-center justify-center gap-1.5" aria-label={`The boss strikes in ${TURNS - turns} answers`}>
        <span className="mr-1 text-[11px] font-extrabold tracking-widest text-muted">STRIKES IN</span>
        {Array.from({ length: TURNS }, (_, i) => (
          <motion.span key={i} animate={{ scale: i < turns ? 0.8 : 1 }} className={`block size-3.5 rounded-full ${i < turns ? 'bg-line' : 'bg-coral'}`} />
        ))}
      </div>
    )
  }
  const hot = charge >= 0.8
  return (
    <div className="flex items-center gap-2">
      <span className={`text-[11px] font-extrabold tracking-widest ${hot ? 'text-bad' : 'text-muted'}`}>ATTACK</span>
      <div className="relative h-3 flex-1 overflow-hidden rounded-full bg-line" role="meter" aria-valuenow={Math.round(charge * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Boss attack">
        <motion.div className="absolute inset-y-0 left-0 rounded-full bg-coral" animate={{ width: `${Math.min(charge, 1) * 100}%`, opacity: hot ? [1, 0.55, 1] : 1 }}
          transition={{ width: { duration: 0.1, ease: 'linear' }, opacity: { duration: 0.4, repeat: hot ? Infinity : 0 } }} />
      </div>
    </div>
  )
}

function Hearts({ n, hurt }: { n: number; hurt: number }) {
  return (
    <motion.div key={hurt} animate={hurt ? { x: [0, -8, 8, -5, 5, 0] } : undefined} transition={{ duration: 0.35 }} className="flex gap-0.5" role="img" aria-label={`${n} of ${HEARTS} hearts left`}>
      {Array.from({ length: HEARTS }, (_, i) => (
        <motion.span key={i} animate={i < n ? { scale: 1, opacity: 1 } : { scale: [1.5, 0.8], opacity: 0.3 }} className={i < n ? 'text-coral' : 'text-lilac-d'}>
          <Icon name="heart" size={24} fill="currentColor" weight={0} />
        </motion.span>
      ))}
    </motion.div>
  )
}

/** What a card does to this boss: ×2 on its weakness, ½ on its shield. */
function Tag({ match }: { match: Match }) {
  if (match === 'plain') return null
  return match === 'weak'
    ? <span className="absolute -right-2 -top-2.5 rotate-6 rounded-full bg-sun px-2 py-0.5 font-display text-sm font-bold text-deep shadow-[0_2px_0_#d99a00]">×2</span>
    : <span className="absolute -right-2 -top-2.5 -rotate-6 rounded-full bg-lilac px-2 py-0.5 font-display text-sm font-bold text-deep shadow-[0_2px_0_#9a85e6]">½</span>
}

/** One question card: the operation badge, the sum (or "?" until it's chosen, in Moves), and what it does to this boss. */
function CardFace({ op, text, lv, match, picked, hidden }: { op: Op4; text: string; lv?: number; match: Match; picked: boolean; hidden?: boolean }) {
  const [face, side] = PALETTE[OP_TONE[op]]
  return (
    <div className={`relative rounded-2xl border-[3px] bg-card px-2 pb-2.5 pt-2 text-center transition-colors ${picked ? 'border-violet' : 'border-line'}`}
      style={{ boxShadow: `0 ${picked ? 6 : 4}px 0 var(--color-side)` }}>
      <Tag match={match} />
      <div className="mx-auto grid size-8 place-items-center rounded-xl font-display text-xl font-bold text-deep" style={{ background: face, boxShadow: `0 3px 0 ${side}` }}>{SYM[op]}</div>
      <div className="num mt-1.5 whitespace-nowrap font-display text-[clamp(15px,4.6vw,22px)] font-bold leading-tight">{hidden ? '?' : text}</div>
      {lv !== undefined && <div className="mt-0.5 text-[10px] short:hidden font-extrabold tracking-widest text-muted">LEVEL {Math.round(lv)}</div>}
    </div>
  )
}

function AnswerBox({ value, reveal, active }: { value: string; reveal?: string | null; active: boolean }) {
  return (
    <div className={`num mx-auto flex h-[clamp(44px,7dvh,56px)] w-full max-w-56 items-center justify-center rounded-2xl border-[3px] text-3xl font-bold transition-colors ${reveal ? 'border-coral bg-coral-l text-bad' : value ? 'border-violet bg-soft text-ink' : 'border-line bg-soft text-lilac'}`}>
      {reveal ?? (value || (active ? '?' : '·'))}
    </div>
  )
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
function Keypad({ onKey, disabled, skip }: { onKey: (k: string) => void; disabled: boolean; skip?: string }) {
  const key = (k: string, label: ReactNode, aria?: string) => (
    <motion.button key={k} type="button" aria-label={aria} disabled={disabled} onClick={() => { sfx.tap(); onKey(k) }}
      whileTap={disabled ? undefined : { y: 3, boxShadow: '0 1px 0 var(--color-side)' }} transition={{ type: 'spring', stiffness: 800, damping: 30 }}
      className="h-[clamp(40px,6.5dvh,52px)] rounded-2xl border-2 border-line bg-card font-display text-2xl font-semibold text-ink shadow-[0_4px_0_var(--color-side)] disabled:opacity-40">
      {label}
    </motion.button>
  )
  return (
    <div className="grid grid-cols-3 gap-2">
      {KEYS.map(d => key(d, d))}
      {key('ok', <span className="text-base">{skip ?? 'Check'}</span>, skip ?? 'Check')}
      {key('0', '0')}
      {key('del', <Icon name="del" size={26} className="mx-auto text-muted" />, 'Delete')}
    </div>
  )
}

// ---------- the fight ----------

type Dir = 'hand' | 'moves' | 'turns'
type Phase = 'intro' | 'fight' | 'ko' | 'down' | 'won' | 'lost'
interface Run {
  phase: Phase; boss: number; hp: number; hearts: number; charge: number; turns: number
  hand: Slot[]; sel: number | null; input: string; levels: Levels; reveal: string | null
  hits: number; misses: number; dmg: number; best: number; beaten: number
  combo: number; bestCombo: number; parries: number; parry: Parry | null
}
interface Parry { id: number; op: Op4; p: Problem; input: string }
const freshRun = (): Run => ({
  phase: 'intro', boss: 0, hp: BOSSES[0].hp, hearts: HEARTS, charge: 0, turns: 0, hand: [], sel: null, input: '',
  levels: { add: START_LEVEL, sub: START_LEVEL, mul: START_LEVEL, div: START_LEVEL }, reveal: null,
  hits: 0, misses: 0, dmg: 0, best: 0, beaten: 0, combo: 0, bestCombo: 0, parries: 0, parry: null,
})
interface Floater { id: number; text: string; sub: string; color: string }

function Play({ dir, ops }: { dir: Dir; ops: Op4[] }) {
  const [paused, setPaused] = useState(false)
  const [testing, setTesting] = useState(false)
  const reduce = useReducedMotion()
  const [run, setRun] = useState<Run>(freshRun)
  const latest = useRef(run)
  latest.current = run
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const [hurt, setHurt] = useState(0)
  const [bossMood, setBossMood] = useState<BossMood>('idle')
  const exitHow = useRef<'hit' | 'miss'>('hit')
  const lastAt = useRef(0)
  const wound = useRef(false)
  const flinch = useAnimationControls()
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const [pi, react] = usePi(run.hearts === 1 || run.charge >= 0.8 ? 'nervous' : 'focus')

  const boss = BOSSES[run.boss]
  const { weak, shield } = matchup(run.boss, ops)
  const matchOf = (op: Op4): Match => (op === weak ? 'weak' : op === shield ? 'shield' : 'plain')
  const strikeMs = boss.pace * avgTarget(ops, run.levels)
  const timed = dir !== 'turns'
  // While the fight covers the screen, the page under it stays still.
  const fighting = run.phase === 'fight' || run.phase === 'ko' || run.phase === 'down'
  useEffect(() => {
    if (!fighting) return
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [fighting])

  // The boss's attack bar fills on a clock (Hand and Moves).
  useEffect(() => {
    if (!timed || paused || run.phase !== 'fight') return
    const t = window.setInterval(() => setRun(r => (r.phase === 'fight' && !r.parry ? { ...r, charge: r.charge + 100 / (BOSSES[r.boss].pace * avgTarget(ops, r.levels)) } : r)), 100)
    return () => clearInterval(t)
  }, [timed, paused, run.phase, ops])
  useEffect(() => {
    if (run.phase !== 'fight') return
    if (run.charge >= 0.8 && !wound.current) { wound.current = true; proto.windup(); setBossMood('wind') }
    if (run.parry) return
    if (run.charge >= 1) setRun(strike(latest.current))
    else if (timed && run.charge >= PARRY_AT) setRun(startParry(latest.current))
  }, [run.charge]) // eslint-disable-line react-hooks/exhaustive-deps

  /** The boss hits you: a heart goes. Returns the run after the hit. */
  function strike(r: Run): Run {
    const hearts = r.hearts - 1
    wound.current = false
    proto.strike(); buzz(120); setHurt(h => h + 1); setBossMood('idle')
    react(hearts <= 0 ? 'deflated' : 'oops')
    if (r.combo >= 2) later(() => proto.comboBreak(), 250)
    const after = { ...r, charge: 0, turns: 0, combo: 0, parry: null }
    if (hearts > 0) return { ...after, hearts }
    later(() => setRun(x => ({ ...x, phase: 'lost' })), 1100)
    return { ...after, hearts: 0, phase: 'down' }
  }

  /** The boss reels from a hit: a shake, a squash and a hurt face. */
  function reel() {
    flinch.start(reduce ? { opacity: [1, 0.5, 1], transition: { duration: 0.2 } } : { x: [0, 12, -8, 4, 0], scale: [1, 0.92, 1], transition: { duration: 0.3 } })
    setBossMood('hurt'); later(() => setBossMood(b => (b === 'hurt' ? (latest.current.charge >= 0.8 ? 'wind' : 'idle') : b)), 380)
  }

  /** The bar is nearly full: an easy sum replaces the cards, on its own short clock. */
  function startParry(r: Run): Run {
    const op = ops.reduce((a, b) => (r.levels[b] < r.levels[a] ? b : a))
    const id = ++uid
    proto.parryCall(); buzz(30)
    later(() => { const x = latest.current; if (x.phase === 'fight' && x.parry?.id === id) setRun(failParry(x)) }, PARRY_MS)
    return { ...r, sel: null, input: '', parry: { id, op, p: generate(op, Math.max(1, r.levels[op] - 1)), input: '' } }
  }
  function failParry(r: Run): Run {
    lastAt.current = performance.now()
    return strike({ ...r, parry: null })
  }
  function blockParry(r: Run): Run {
    const combo = r.combo + 1, mult = comboMult(combo)
    const d = Math.round(COUNTER * mult)
    proto.parry(); buzz(50); react('impressed')
    if (combo >= 2) later(() => proto.combo(combo), 120)
    float(`−${d}`, ['Parried!', mult > 1 ? `Combo ×${mult}` : ''].filter(Boolean).join(' · '), '#2a9fd6')
    wound.current = false
    reel()
    lastAt.current = performance.now()
    const hp = Math.max(0, r.hp - d)
    const next: Run = { ...r, parry: null, charge: 0, hp, combo, bestCombo: Math.max(r.bestCombo, combo), parries: r.parries + 1, dmg: r.dmg + Math.min(d, r.hp), best: Math.max(r.best, d) }
    return hp === 0 ? koSequence(next) : next
  }

  function float(text: string, sub: string, color: string) {
    const id = Date.now() + Math.random()
    setFloaters(f => [...f, { id, text, sub, color }])
    later(() => setFloaters(f => f.filter(x => x.id !== id)), 1000)
  }
  function say(text: string) {
    const id = Date.now()
    setToast({ id, text })
    later(() => setToast(t => (t?.id === id ? null : t)), 1500)
  }

  function startFight(r: Run): Run {
    wound.current = false
    lastAt.current = performance.now()
    setBossMood('idle')
    const m = matchup(r.boss, ops)
    return { ...r, phase: 'fight', charge: 0, turns: 0, sel: null, input: '', reveal: null, parry: null, hand: dealHand(dir, ops, r.levels, m.weak) }
  }

  /** A card leaves the hand and a new one takes its place. */
  function replace(r: Run, i: number, levels: Levels): Slot[] {
    if (dir === 'moves') return r.hand.map((s, k) => (k === i ? makeSlot(s.op, levels) : s))
    const rest = r.hand.filter((_, k) => k !== i)
    const fresh = makeSlot(pickOp(ops, rest, matchup(r.boss, ops).weak), levels)
    return [...rest.slice(0, i), fresh, ...rest.slice(i)]
  }

  /** After an answer in Turns, the boss strikes once you've used its turns. */
  const afterTurn = (r: Run): Run => (dir === 'turns' && r.phase === 'fight' && r.turns >= TURNS ? strike(r) : r)

  function stepToast(op: Op4, before: number, after: number) {
    const a = Math.round(before), b = Math.round(after)
    if (b > a) say(`${SYM[op]} sums step up to level ${b}`)
    else if (b < a) say(`${SYM[op]} sums step down to level ${b}`)
  }

  function koSequence(r: Run): Run {
    proto.ko(); react('cheer'); buzz(40); setBossMood('ko')
    if (!reduce) blast(0.6)
    const last = r.boss === BOSSES.length - 1
    later(() => {
      if (last) { sfx.win(); react('party'); setRun(x => ({ ...x, phase: 'won', beaten: x.beaten + 1 })) }
      else { sfx.levelUp(); setRun(x => ({ ...x, phase: 'intro', boss: x.boss + 1, hp: BOSSES[x.boss + 1].hp, hearts: HEARTS, beaten: x.beaten + 1 })) }
    }, 1600)
    return { ...r, hp: 0, phase: 'ko', sel: null, input: '' }
  }

  /** A right answer: damage from speed and the boss's matchup, then the staircase steps that operation. */
  function land(r: Run, i: number) {
    const s = r.hand[i]
    const ms = performance.now() - lastAt.current
    const sp = speedOf(s.op, s.lv, ms), m = matchOf(s.op)
    const combo = sp === 'plain' ? r.combo : r.combo + 1, mult = comboMult(combo)
    const d = Math.round(damage(sp, m) * mult)
    if (combo > r.combo && combo >= 2) later(() => proto.combo(combo), 110)
    const lv = nextLevel(r.levels[s.op], s.op, true, answerMs(ms))
    const levels = { ...r.levels, [s.op]: lv }
    stepToast(s.op, r.levels[s.op], lv)
    exitHow.current = 'hit'
    lastAt.current = performance.now()
    if (m === 'shield') proto.clank(); else if (m === 'weak') proto.weak(); else proto.hit(sp)
    buzz(m === 'weak' ? 40 : 20)
    float(`−${d}`, [SPEED_WORD[sp], m === 'weak' ? 'Weak spot ×2' : m === 'shield' ? 'Shielded ½' : '', mult > 1 ? `Combo ×${mult}` : ''].filter(Boolean).join(' · '), m === 'weak' ? '#d99a00' : m === 'shield' ? '#9a85e6' : '#d64545')
    reel()
    react(m === 'weak' || sp === 'fast2' ? 'impressed' : 'correct')
    const hp = Math.max(0, r.hp - d)
    let next: Run = { ...r, hp, levels, hand: replace(r, i, levels), sel: null, input: '', turns: r.turns + 1, hits: r.hits + 1, dmg: r.dmg + Math.min(d, r.hp), best: Math.max(r.best, d), combo, bestCombo: Math.max(r.bestCombo, combo) }
    next = hp === 0 ? koSequence(next) : afterTurn(next)
    setRun(next)
  }

  /** A wrong answer (or skipping a move): no damage, the answer shows, the boss gets a head start. */
  function miss(r: Run) {
    if (r.sel === null) return
    const s = r.hand[r.sel]
    const ms = performance.now() - lastAt.current
    const lv = nextLevel(r.levels[s.op], s.op, false, answerMs(ms))
    const levels = { ...r.levels, [s.op]: lv }
    stepToast(s.op, r.levels[s.op], lv)
    sfx.wrong(); buzz(60); react('oops')
    if (r.combo >= 2) later(() => proto.comboBreak(), 150)
    const sel = r.sel
    const next = afterTurn({ ...r, levels, reveal: `${s.p.text} = ${s.p.answer}`, input: '', misses: r.misses + 1, turns: r.turns + 1, combo: 0, charge: timed ? Math.min(0.99, r.charge + MISS_CHARGE) : r.charge })
    setRun(next)
    later(() => {
      exitHow.current = 'miss'
      lastAt.current = performance.now()
      setRun(x => (x.phase === 'fight' ? { ...x, reveal: null, sel: null, hand: replace(x, sel, x.levels) } : { ...x, reveal: null }))
    }, 1000)
  }

  function choose(i: number) {
    const r = latest.current
    if (r.phase !== 'fight' || r.reveal || r.parry) return
    if (dir === 'moves' && r.sel !== null) return // a move is locked in once picked
    sfx.tap()
    setRun({ ...r, sel: i, input: '' })
  }

  function key(k: string) {
    const r = latest.current
    if (r.phase === 'fight' && r.parry) {
      const pr = r.parry
      if (k === 'del') { setRun({ ...r, parry: { ...pr, input: pr.input.slice(0, -1) } }); return }
      if (k === 'ok') { if (pr.input) setRun(failParry(r)); return }
      const v = (pr.input + k).slice(0, 7)
      if (Number(v) === pr.p.answer) setRun(blockParry(r))
      else setRun({ ...r, parry: { ...pr, input: v } })
      return
    }
    if (r.phase !== 'fight' || r.sel === null || r.reveal) return
    if (k === 'del') { setRun({ ...r, input: r.input.slice(0, -1) }); return }
    if (k === 'ok') { if (r.input || dir === 'moves') miss(r); return }
    const v = (r.input + k).slice(0, 7)
    if (Number(v) === r.hand[r.sel].p.answer) land(r, r.sel)
    else setRun({ ...r, input: v })
  }

  // Keyboard: digits, Backspace, Enter checks; ← → move between cards (Hand and Turns), 1–4 pick a move (Moves).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const r = latest.current
      if (/^\d$/.test(e.key) && dir === 'moves' && r.sel === null) { const i = Number(e.key) - 1; if (i >= 0 && i < r.hand.length) choose(i) }
      else if (/^\d$/.test(e.key)) key(e.key)
      else if (e.key === 'Backspace') key('del')
      else if (e.key === 'Enter') key('ok')
      else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && dir !== 'moves') {
        const n = r.hand.length, d = e.key === 'ArrowRight' ? 1 : -1
        choose(r.sel === null ? (d > 0 ? 0 : n - 1) : (r.sel + d + n) % n)
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // ---- buttons that act out every moment, for looking at the prototype ----
  const fake = (kind: 'fast' | 'fast2' | 'weak' | 'shield' | 'plain') => {
    const r = latest.current
    if (r.phase !== 'fight') return
    const m: Match = kind === 'weak' ? 'weak' : kind === 'shield' ? 'shield' : 'plain'
    const sp: Speed = kind === 'fast2' ? 'fast2' : kind === 'fast' || kind === 'weak' ? 'fast' : 'plain'
    const i = Math.max(0, r.hand.findIndex(s => matchOf(s.op) === m))
    // Answer the card for real, as fast as the moment needs.
    lastAt.current = performance.now() - (sp === 'fast2' ? 0 : sp === 'fast' ? targetMs(r.hand[i].op, Math.round(r.hand[i].lv)) * 0.75 + CHOOSE_MS : 60000)
    land({ ...r, sel: i }, i)
  }
  const moments: [string, () => void][] = [
    ['Hit', () => fake('plain')],
    ['Fast hit', () => fake('fast')],
    ['Very fast hit', () => fake('fast2')],
    ['Weak spot', () => fake('weak')],
    ['Shielded', () => fake('shield')],
    ['Miss', () => { const r = latest.current; if (r.phase === 'fight') miss({ ...r, sel: r.sel ?? 0, input: r.input || '1' }) }],
    ['Combo ×1.5', () => setRun(r => (r.phase === 'fight' ? { ...r, combo: 4, bestCombo: Math.max(r.bestCombo, 4) } : r))],
    ['Combo breaks', () => { const r = latest.current; if (r.phase === 'fight' && !r.parry) miss({ ...r, combo: 4, sel: r.sel ?? 0, input: r.input || '1' }) }],
    ['Parry', () => setRun(r => (r.phase === 'fight' && timed && !r.parry ? { ...r, charge: PARRY_AT } : r))],
    ['Wind-up', () => setRun(r => (r.phase === 'fight' ? { ...r, charge: 0.8, turns: TURNS - 1 } : r))],
    ['Boss strikes', () => { const r = latest.current; if (r.phase === 'fight') setRun(strike(r)) }],
    ['Boss KO', () => { const r = latest.current; if (r.phase === 'fight') { float(`−${r.hp}`, 'Very fast!', '#d64545'); setRun(koSequence({ ...r, dmg: r.dmg + r.hp })) } }],
    ['Lose', () => { const r = latest.current; if (r.phase === 'fight') setRun(strike({ ...r, hearts: 1 })) }],
    ['Win the tower', () => { const r = latest.current; setRun(koSequence({ ...startFight({ ...r, boss: BOSSES.length - 1 }), beaten: BOSSES.length - 1 })) }],
  ]
  const momentsCard = (
    <Card className={run.phase === 'intro' ? 'mt-6' : 'shadow-xl'}>
      <div className="mb-2 text-[11px] font-extrabold tracking-widest text-muted">TRY EVERY MOMENT (DURING A FIGHT)</div>
      <div className="flex flex-wrap gap-2">{moments.map(([label, fn]) => <Chip key={label} on={false} onClick={fn}>{label}</Chip>)}</div>
      <div className="mb-2 mt-4 text-[11px] font-extrabold tracking-widest text-muted">NEW SOUNDS</div>
      <div className="flex flex-wrap gap-2">
        <Chip on={false} onClick={() => proto.hit()}>Hit</Chip>
        <Chip on={false} onClick={() => proto.hit('fast2')}>Very fast hit</Chip>
        <Chip on={false} onClick={() => proto.weak()}>Weak spot</Chip>
        <Chip on={false} onClick={() => proto.clank()}>Shield clank</Chip>
        <Chip on={false} onClick={() => proto.windup()}>Wind-up</Chip>
        <Chip on={false} onClick={() => proto.strike()}>Boss strikes</Chip>
        <Chip on={false} onClick={() => proto.ko()}>Boss KO</Chip>
        <Chip on={false} onClick={() => proto.combo(4)}>Combo up</Chip>
        <Chip on={false} onClick={() => proto.comboBreak()}>Combo breaks</Chip>
        <Chip on={false} onClick={() => proto.parryCall()}>Parry chance</Chip>
        <Chip on={false} onClick={() => proto.parry()}>Parry</Chip>
      </div>
    </Card>
  )

  // ---- results ----
  if (run.phase === 'won' || run.phase === 'lost') {
    const won = run.phase === 'won'
    const answered = run.hits + run.misses
    return (
      <div className="text-center">
        <Mascot mood={won ? 'party' : 'encourage'} size={110} className="mx-auto" />
        <div className="mt-1 text-[11px] font-extrabold tracking-widest text-muted">{won ? 'TOWER CLEARED' : `${boss.name.toUpperCase()} WON THIS ONE`}</div>
        <div className="font-display text-4xl font-bold">{won ? 'Every boss beaten!' : `${run.beaten} of ${BOSSES.length} bosses beaten`}</div>
        <motion.div initial="h" animate="s" transition={{ staggerChildren: 0.08 }} className="mt-4 grid grid-cols-3 gap-3">
          <PopTile label="BOSSES" tone="mint">{run.beaten}</PopTile>
          <PopTile label="DAMAGE" tone="pink">{run.dmg}</PopTile>
          <PopTile label="BEST HIT" tone="sun">{run.best}</PopTile>
          <PopTile label="BEST COMBO" tone="orange">{run.bestCombo}</PopTile>
          <PopTile label="PARRIES" tone="lilac">{run.parries}</PopTile>
          <PopTile label="RIGHT" tone="sky">{answered ? `${Math.round((run.hits / answered) * 100)}%` : '–'}</PopTile>
        </motion.div>
        <Card className="mt-4 text-left">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">YOUR LEVELS NOW</div>
          <div className="mt-1 flex flex-wrap gap-2">
            {ops.map(o => <span key={o} className="num rounded-full bg-soft px-3 py-1 font-display font-bold">{SYM[o]} level {Math.round(run.levels[o])}</span>)}
          </div>
          <p className="mt-2 text-sm font-semibold text-muted">The same staircase as Adaptive: sums you answer quickly step up, misses step down.</p>
        </Card>
        <Btn tone="violet" className="mt-5 w-full" onClick={() => setRun(freshRun())}>Play again</Btn>
      </div>
    )
  }

  // ---- a boss's intro: who it is, and what it's weak to ----
  if (run.phase === 'intro') {
    return (
      <div>
        <Card className="text-center">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">BOSS {run.boss + 1} OF {BOSSES.length}</div>
          <motion.div key={run.boss} initial={reduce ? false : { scale: 0.4, y: 30, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 16 }} className="mx-auto w-fit">
            <BossArt shape={boss.shape} tone={boss.tone} mood="idle" size={140} />
          </motion.div>
          <div className="font-display text-3xl font-bold">{boss.name}</div>
          <div className="font-semibold text-muted">{boss.line} {boss.hp} health.</div>
          <div className="mt-4 grid gap-2 text-left">
            <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
              <span className="rounded-full bg-sun px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#d99a00]">×2</span>
              <span className="font-semibold"><b>Weak to {SYM[weak]}.</b> {SYM[weak]} cards hit twice as hard.</span>
            </div>
            {shield && (
              <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
                <span className="rounded-full bg-lilac px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#9a85e6]">½</span>
                <span className="font-semibold"><b>Shielded against {SYM[shield]}.</b> {SYM[shield]} cards hit half as hard.</span>
              </div>
            )}
            <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
              <span className="text-coral"><Icon name="heart" size={26} fill="currentColor" weight={0} /></span>
              <span className="font-semibold">{timed ? `It strikes about every ${Math.round(strikeMs / 1000)} seconds, when its red bar fills.` : `It strikes after every ${TURNS} answers.`} You have {HEARTS} hearts.</span>
            </div>
            {timed && (
              <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
                <span className="rounded-full bg-sky px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#2a9fd6]">Parry</span>
                <span className="font-semibold">Just before it strikes, a quick sum appears. <b>Answer it in time</b> to block the hit and strike back.</span>
              </div>
            )}
            <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
              <span className="rounded-full bg-orange px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#d6702e]">Combo</span>
              <span className="font-semibold"><b>Fast answers in a row</b> multiply your damage, up to ×2. A miss or a strike ends the combo.</span>
            </div>
          </div>
          <Btn tone="coral" className="mt-4 w-full" onClick={() => setRun(startFight(latest.current))}>Fight!</Btn>
        </Card>
        {momentsCard}
      </div>
    )
  }

  // ---- the fight ----
  const picked = run.sel !== null ? run.hand[run.sel] : null
  const hint = run.phase !== 'fight' ? '' : run.parry ? 'Parry! Answer to block' : run.reveal ? 'Missed: no damage' : picked ? 'Type the answer' : dir === 'moves' ? 'Pick a move. Its sum shows once you commit' : 'Pick a card to attack with'

  return (
    // The fight takes the whole screen (over the app's bottom bar), as one column that never scrolls:
    // the boss grows and shrinks with the space left, and the cards, answer and keypad keep their size.
    <div className="fixed inset-0 z-40 flex justify-center bg-bg">
      <div className="relative flex h-dvh w-full max-w-md select-none flex-col gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" aria-label="Leave the fight" onClick={() => { timers.current.forEach(clearTimeout); timers.current = []; setTesting(false); setRun(r => ({ ...r, phase: 'intro' })) }}
            className="grid size-9 place-items-center rounded-xl border-2 border-line bg-card text-muted shadow-[0_3px_0_var(--color-side)]">
            <Icon name="x" size={20} />
          </button>
          <Hearts n={run.hearts} hurt={hurt} />
          <Mascot {...pi} size={34} />
          <div className="min-w-0 flex-1 truncate text-right text-sm font-bold text-muted">{hint}</div>
          {timed && (
            <button type="button" aria-label={paused ? 'Resume the clock' : 'Pause the clock'} aria-pressed={paused} disabled={!!run.parry} onClick={() => setPaused(v => !v)}
              className={`grid size-9 place-items-center rounded-xl border-2 shadow-[0_3px_0_var(--color-side)] ${paused ? 'border-sky bg-sky text-deep' : 'border-line bg-card text-muted'}`}>
              <Icon name={paused ? 'skip' : 'clock'} size={20} />
            </button>
          )}
          <button type="button" aria-label="Test moments and sounds" aria-pressed={testing} onClick={() => setTesting(v => !v)}
            className={`grid size-9 place-items-center rounded-xl border-2 shadow-[0_3px_0_var(--color-side)] ${testing ? 'border-violet bg-violet text-white' : 'border-line bg-card text-muted'}`}>
            <Icon name="spark" size={20} />
          </button>
        </div>

        <Card className="relative flex min-h-0 flex-1 flex-col !p-3 short:!p-2">
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-display text-lg font-bold">{boss.name}</span>
            <div className="flex-1"><HpBar hp={run.hp} max={boss.hp} /></div>
            <span className="num w-16 text-right font-display font-bold">{run.hp}/{boss.hp}</span>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center py-1">
            <AnimatePresence>
              {run.combo >= 2 && (
                <motion.div key="combo" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={reduce ? { opacity: 0 } : { y: 24, rotate: -12, opacity: 0 }}
                  className="absolute left-0 top-1 z-10" aria-label={`Combo ${run.combo}, damage times ${comboMult(run.combo)}`}>
                  <motion.div key={run.combo} initial={reduce ? false : { scale: 1.35 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }}
                    className="rounded-2xl bg-orange px-2.5 py-1 text-center font-display font-bold leading-tight text-deep shadow-[0_3px_0_#d6702e]">
                    <div className="text-[10px] tracking-widest">COMBO {run.combo}</div>
                    <div className="num text-lg">×{comboMult(run.combo)}</div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
            <motion.div animate={flinch} className="aspect-square h-full max-h-36">
              <motion.div className="size-full" animate={bossMood === 'wind' && !reduce ? { scale: [1, 1.06, 1] } : bossMood === 'ko' && !reduce ? { scaleY: 0.3, y: 40, opacity: 0 } : { scale: 1 }}
                transition={bossMood === 'ko' ? { duration: 0.6, delay: 0.3 } : { duration: 0.5, repeat: bossMood === 'wind' ? Infinity : 0 }}>
                <BossArt shape={boss.shape} tone={boss.tone} mood={bossMood} size="100%" />
              </motion.div>
            </motion.div>
            <div className="pointer-events-none absolute inset-x-0 top-2" aria-live="polite">
              <AnimatePresence>
                {floaters.map(f => (
                  <motion.div key={f.id} initial={{ y: 20, opacity: 0, scale: 0.5 }} animate={{ y: -10, opacity: [0, 1, 1, 0], scale: 1.15 }} exit={{ opacity: 0 }}
                    transition={{ duration: 0.95, ease: 'easeOut' }} className="absolute inset-x-0 text-center">
                    <div className="num font-display text-4xl font-bold" style={{ color: f.color, WebkitTextStroke: '1.5px white' }}>{f.text}</div>
                    {f.sub && <div className="font-display text-sm font-bold" style={{ color: f.color }}>{f.sub}</div>}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            {run.phase === 'ko' && <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute inset-0 grid place-items-center font-display text-4xl font-bold text-mint-d">Beaten!</motion.div>}
          </div>
          <div className="flex shrink-0 flex-wrap justify-center gap-1.5 text-xs font-extrabold tiny:hidden">
            <span className="rounded-full bg-[light-dark(#fff3d1,#3a2d0d)] px-2.5 py-1 text-[light-dark(#8a5a00,#ffd36b)]">Weak to {SYM[weak]} · ×2</span>
            {shield && <span className="rounded-full bg-soft px-2.5 py-1 text-muted">Shielded against {SYM[shield]} · ½</span>}
          </div>
          <div className="mt-2 shrink-0"><Charge charge={run.charge} turns={timed ? undefined : run.turns} /></div>
        </Card>

        <div className="relative shrink-0 pt-2">
        <div className={`grid gap-2 transition-opacity ${run.parry ? 'pointer-events-none opacity-20' : ''} ${run.hand.length === 4 ? 'grid-cols-4' : run.hand.length === 2 ? 'grid-cols-2' : 'grid-cols-3'}`}>
          <AnimatePresence mode="popLayout" custom={exitHow.current}>
            {run.hand.map((s, i) => (
              <motion.button key={s.id} type="button" layout custom={exitHow.current} onClick={() => choose(i)} aria-pressed={run.sel === i}
                aria-label={dir === 'moves' && run.sel !== i ? `${SYM[s.op]} move` : `${s.p.text}`}
                initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0, scale: 0.8 }} animate={{ y: run.sel === i ? -6 : 0, opacity: 1, scale: 1 }}
                exit="gone" variants={{ gone: (how: 'hit' | 'miss') => (how === 'hit' ? { y: -240, scale: 0.4, rotate: 18, opacity: 0, transition: { duration: 0.28 } } : { y: 50, rotate: -8, opacity: 0, transition: { duration: 0.25 } }) }}
                transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="text-left">
                <CardFace op={s.op} text={s.p.text} lv={s.lv} match={matchOf(s.op)} picked={run.sel === i} hidden={dir === 'moves' && run.sel !== i} />
              </motion.button>
            ))}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {run.parry && (
            <motion.div key={run.parry.id} role="alert" initial={reduce ? { opacity: 0 } : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={reduce ? { opacity: 0 } : { scale: 1.25, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 520, damping: 18 }}
              className="absolute inset-x-4 bottom-0 top-2 flex flex-col items-center justify-center rounded-2xl border-[3px] border-sky-d bg-card shadow-[0_5px_0_var(--color-sky-d)]">
              <div className="text-[11px] font-extrabold tracking-widest text-sky-d">PARRY! BLOCK THE STRIKE</div>
              <div className="num font-display text-[clamp(22px,6.5vw,32px)] font-bold leading-tight">{run.parry.p.text}</div>
              <div className="mt-1 h-2 w-3/4 overflow-hidden rounded-full bg-soft">
                <motion.div className="h-full rounded-full bg-sky-d" initial={{ width: '100%' }} animate={{ width: '0%' }} transition={{ duration: PARRY_MS / 1000, ease: 'linear' }} />
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        </div>
        <div className="h-4 shrink-0 text-center text-xs font-bold leading-4 text-muted">
          <AnimatePresence mode="wait">
            {toast
              ? <motion.span key={toast.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-violet-d">{toast.text}</motion.span>
              : <motion.span key="legend" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>Fast ×1.5 · very fast ×2 · weak spot ×2 · shield ½</motion.span>}
          </AnimatePresence>
        </div>

        <div className="shrink-0"><AnswerBox value={run.parry ? run.parry.input : run.input} reveal={run.reveal} active={!!picked || !!run.parry} /></div>
        <div className="shrink-0"><Keypad onKey={key} disabled={(!picked && !run.parry) || !!run.reveal || run.phase !== 'fight'} skip={dir === 'moves' && !run.input ? 'Skip' : undefined} /></div>
        <p className="hidden shrink-0 text-center text-xs font-bold text-muted sm:block">
          {dir === 'moves' ? 'Keys 1–4 pick a move' : '← → pick a card'} · right answers hit instantly · Enter checks a wrong one
        </p>

        {testing && (
          <div className="absolute inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] max-h-[60%] overflow-y-auto">
            {momentsCard}
          </div>
        )}
      </div>
    </div>
  )
}

// ---------- How to play (the real one moves to src/lib/bossHowto.ts + src/components/BossHowTo.tsx, with a replay test) ----------

type DemoCard = { op: Op4; text: string }
type Demo = {
  shape: Shape; tone: Tone; weak: Op4 | null; shield: Op4 | null; hp: number; max: number; hearts: number; charge: number
  cards: DemoCard[]; sel: number | null; typed: string; hit: string | null; mood: BossMood; pi: Mood
}
type Target = 'c0' | 'c1' | 'c2' | 'box'
type Step = HowToStep<Demo, Target>

const D1: Demo = {
  shape: 'blob', tone: 'lime', weak: null, shield: null, hp: 100, max: 100, hearts: 3, charge: 0.15,
  cards: [{ op: 'add', text: '12 + 9' }, { op: 'mul', text: '7 × 8' }, { op: 'sub', text: '45 − 18' }], sel: null, typed: '', hit: null, mood: 'idle', pi: 'focus',
}
const D2: Demo = {
  ...D1, shape: 'crab', tone: 'coral', weak: 'mul', shield: 'add', hp: 140, max: 140,
  cards: [{ op: 'add', text: '24 + 15' }, { op: 'mul', text: '6 × 7' }, { op: 'sub', text: '30 − 12' }],
}
const D3: Demo = {
  ...D1, shape: 'owl', tone: 'sky', weak: 'div', shield: null, hp: 20, max: 180, charge: 0.55,
  cards: [{ op: 'div', text: '56 ÷ 8' }, { op: 'add', text: '17 + 6' }, { op: 'sub', text: '40 − 25' }],
}

const HOWTO: Step[] = [
  {
    caption: 'Pick a card, then type its answer',
    sub: 'A right answer hits the boss. **Faster** answers hit harder, and fast ones in a row build a **combo**.',
    start: D1,
    frames: [
      { hand: 'c1', ms: 650 }, { tap: true, set: { sel: 1 }, ms: 500 }, { hand: 'box', ms: 450 },
      { tap: true, set: { typed: '5' }, ms: 380 }, { tap: true, set: { typed: '56' }, ms: 220 },
      { set: { typed: '', sel: null, hp: 85, hit: '−15 Fast!', mood: 'hurt', pi: 'correct', cards: [D1.cards[0], { op: 'mul', text: '9 × 6' }, D1.cards[2]] }, ms: 1000 },
      { hand: null, set: { hit: null, mood: 'idle' }, ms: 1300 },
    ],
    still: { sel: 1, typed: '56', hp: 85, hit: '−15 Fast!', mood: 'hurt', hand: 'box' },
  },
  {
    caption: 'Hit its weak spot for double damage',
    sub: 'Cards the boss is **weak to** hit ×2. **Shielded** ones hit half.',
    start: D2,
    frames: [
      { hand: 'c1', ms: 650 }, { tap: true, set: { sel: 1 }, ms: 500 }, { hand: 'box', ms: 450 },
      { tap: true, set: { typed: '4' }, ms: 380 }, { tap: true, set: { typed: '42' }, ms: 220 },
      { set: { typed: '', sel: null, hp: 110, hit: '−30 Weak spot ×2', mood: 'hurt', pi: 'impressed', cards: [D2.cards[0], { op: 'mul', text: '8 × 4' }, D2.cards[2]] }, ms: 1100 },
      { hand: null, set: { hit: null, mood: 'idle' }, ms: 1300 },
    ],
    still: { sel: 1, typed: '42', hp: 110, hit: '−30 Weak spot ×2', mood: 'hurt', hand: 'box' },
  },
  {
    caption: 'Beat it before its red bar fills',
    sub: 'A full bar costs a **heart**. Answer the **parry** sum that pops up to block it.',
    start: D3,
    frames: [
      { set: { charge: 0.8, mood: 'wind', pi: 'nervous' }, ms: 600 }, { set: { charge: 1 }, ms: 350 },
      { set: { charge: 0, hearts: 2, mood: 'idle', pi: 'oops' }, ms: 800 },
      { hand: 'c0', ms: 550 }, { tap: true, set: { sel: 0, pi: 'focus' }, ms: 450 }, { hand: 'box', ms: 450 },
      { tap: true, set: { typed: '7' }, ms: 250 },
      { set: { typed: '', sel: null, hp: 0, hit: '−30 Weak spot ×2', mood: 'ko', pi: 'cheer' }, ms: 1500 },
      { hand: null, ms: 800 },
    ],
    still: { hearts: 2, charge: 0.85, mood: 'wind', pi: 'nervous', hand: 'c0' },
  },
]

function DemoBoard(_step: Step, { demo: d }: Shot<Demo, Target>, aim: Aim<Target>, still: boolean) {
  const match = (op: Op4): Match => (op === d.weak ? 'weak' : op === d.shield ? 'shield' : 'plain')
  return (
    <div style={{ minHeight: 360 }} className="relative">
      <div className="rounded-3xl bg-soft p-3">
        <div className="flex items-center gap-2"><div className="flex-1"><HpBar hp={d.hp} max={d.max} /></div><span className="num font-display text-sm font-bold">{d.hp}</span></div>
        <div className="relative flex justify-center">
          <motion.div animate={d.mood === 'ko' && !still ? { scaleY: 0.3, y: 30, opacity: 0 } : { scaleY: 1, y: 0, opacity: 1 }} transition={{ duration: 0.5, delay: 0.4 }}>
            <BossArt shape={d.shape} tone={d.tone} mood={d.mood} size={88} />
          </motion.div>
          <AnimatePresence>
            {d.hit && (
              <motion.div key={d.hit} initial={still ? false : { y: 10, opacity: 0, scale: 0.6 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
                className="num absolute inset-x-0 top-6 text-center font-display text-2xl font-bold" style={{ color: d.hit.includes('Weak') ? '#d99a00' : '#d64545', WebkitTextStroke: '1px white' }}>{d.hit}</motion.div>
            )}
          </AnimatePresence>
        </div>
        {(d.weak || d.shield) && (
          <div className="flex justify-center gap-1.5 text-[11px] font-extrabold">
            {d.weak && <span className="rounded-full bg-[light-dark(#fff3d1,#3a2d0d)] px-2 py-0.5 text-[light-dark(#8a5a00,#ffd36b)]">Weak to {SYM[d.weak]} · ×2</span>}
            {d.shield && <span className="rounded-full bg-card px-2 py-0.5 text-muted">Shielded against {SYM[d.shield]} · ½</span>}
          </div>
        )}
        <div className="mt-2"><Charge charge={d.charge} /></div>
      </div>
      <div className="mt-2 flex items-center gap-2"><Mascot mood={d.pi} rest="focus" size={38} /><Hearts n={d.hearts} hurt={0} /></div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {d.cards.map((c, i) => (
          <div key={i} ref={aim(`c${i}` as Target)} style={{ transform: d.sel === i ? 'translateY(-6px)' : undefined }}>
            <CardFace op={c.op} text={c.text} match={match(c.op)} picked={d.sel === i} />
          </div>
        ))}
      </div>
      <div ref={aim('box')} className="mt-3"><AnswerBox value={d.typed} active={d.sel !== null} /></div>
    </div>
  )
}

// ---------- the page ----------

const MODES: { v: Dir; label: string }[] = [{ v: 'hand', label: 'Clock' }, { v: 'turns', label: 'No clock' }]
const NOTE: Record<Dir, ReactNode> = {
  hand: <>Pick a card and type its answer before the boss's red bar fills. The choice: an easy card, or the one the boss is weak to, which gets harder the more you use it.</>,
  moves: <>The older Moves idea, for comparison: one move per operation, its sum hidden until you pick it, and then you must answer it (or skip).</>,
  turns: <>The same cards with no clock. The boss strikes after every {TURNS} answers, so speed only adds damage. Calmer, for younger players.</>,
}

export default function BossBattleProto() {
  const [dir, setDir] = useState<Dir>('hand')
  const [ops, setOps] = useState<Op4[]>(ALL_OPS)
  const [help, setHelp] = useState(true)
  const toggle = (o: Op4) => setOps(cur => (cur.includes(o) ? (cur.length > 2 ? cur.filter(x => x !== o) : cur) : ALL_OPS.filter(x => x === o || cur.includes(x))))
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Boss Battle" back="/lab" sub="Answer sums to hit the boss before it hits you." action={<HowToBtn onClick={() => setHelp(true)} />} />
      {dir !== 'moves' && <div className="mb-2 flex justify-center"><Segmented value={dir} onChange={setDir} options={MODES} /></div>}
      <p className="mb-3 text-center text-sm font-semibold text-muted">{NOTE[dir]}</p>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2 text-sm font-bold text-muted">
        {ALL_OPS.map(o => <Chip key={o} on={ops.includes(o)} tone={OP_TONE[o]} onClick={() => toggle(o)}>{SYM[o]}</Chip>)}
      </div>
      <Play key={`${dir}:${ops.join()}`} dir={dir} ops={ops} />
      <div className="mt-6 text-center">
        <button type="button" className="text-sm font-bold text-muted underline underline-offset-4 hover:text-deep" onClick={() => setDir(d => (d === 'moves' ? 'hand' : 'moves'))}>
          {dir === 'moves' ? 'Back to the cards' : 'Compare the Moves idea'}
        </button>
      </div>
      <AnimatePresence>{help && <HowTo<Demo, Target, Step> title="Boss Battle" steps={HOWTO} board={DemoBoard} onClose={() => setHelp(false)} />}</AnimatePresence>
    </div>
  )
}
