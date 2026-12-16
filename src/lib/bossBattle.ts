import { nextLevel, targetMs } from './adaptive'
import { xpForAnswer } from './game'
import { generate, type Op, type Problem } from './problems'
import { pick, shuffle, type Rng } from './rng'

/**
 * Boss Battle (Training): every right answer is an attack on a boss, and
 * faster answers hit harder. The boss hits back when its red bar fills (or,
 * with the clock off, after every few answers). Each boss is weak to one
 * operation (those cards hit ×2) and shielded against another (½), so picking
 * which of the three cards in your hand to answer is a real choice.
 *
 * The sums come from the Adaptive staircase (src/lib/adaptive.ts), one level
 * per operation, unchanged: a quick right answer steps that operation up, a
 * miss steps it down. So the card a boss is weak to gets harder the more you
 * lean on it, and the choice stays a choice. Damage comes only from right
 * answers and their speed, never from luck.
 *
 * Everything here is pure: the page (src/pages/BossBattle.tsx) runs the clock,
 * the sounds and the animations, and asks these functions what happens.
 */

export type BossOp = Extract<Op, 'add' | 'sub' | 'mul' | 'div'>
export const BOSS_OPS: readonly BossOp[] = ['add', 'sub', 'mul', 'div']
export const SYM: Record<BossOp, string> = { add: '+', sub: '−', mul: '×', div: '÷' }

/** Clock: the boss strikes when its red bar fills. Calm (No clock): it strikes after every TURNS answers. */
export type Style = 'clock' | 'calm'
export const STYLES: readonly Style[] = ['clock', 'calm']

export type Shape = 'blob' | 'crab' | 'owl' | 'golem'
export type BossTone = 'lime' | 'coral' | 'sky' | 'orange'
export interface Boss { name: string; shape: Shape; tone: BossTone; hp: number; pace: number; weak: BossOp; shield: BossOp | null; line: string }

/**
 * The tower, climbed in order. `pace` sets how often a boss strikes: pace ×
 * the average "fluent" answer time (targetMs) at your current levels, so a
 * fight keeps the same rhythm whatever level you play at.
 */
export const BOSSES: readonly Boss[] = [
  { name: 'Gloop', shape: 'blob', tone: 'lime', hp: 100, pace: 3.4, weak: 'add', shield: null, line: 'A wobbly warm-up.' },
  { name: 'Pinch', shape: 'crab', tone: 'coral', hp: 140, pace: 2.9, weak: 'mul', shield: 'add', line: 'Hard shell, soft spot.' },
  { name: 'Hoot', shape: 'owl', tone: 'sky', hp: 180, pace: 2.6, weak: 'div', shield: 'mul', line: 'Sees every sum coming.' },
  { name: 'Grumble', shape: 'golem', tone: 'orange', hp: 230, pace: 2.3, weak: 'sub', shield: 'div', line: 'The last stone of the tower.' },
]

export const HEARTS = 3
/** A miss gives the boss this much of a head start on its next strike (clock only). */
export const MISS_CHARGE = 0.2
/** Calm: the boss strikes after this many answers. */
export const TURNS = 3
/** Time allowed for picking a card before the answer clock counts against you. */
export const CHOOSE_MS = 700
/** A level for an operation you haven't played in Adaptive yet (Adaptive starts there too). */
export const START_LEVEL = 2
/** You pick at least this many operations, so a hand always has a choice in it. */
export const MIN_OPS = 2

/**
 * Combo: fast right answers in a row (within the staircase's target time). A plain right answer keeps
 * it; a miss or a strike you take ends it. It multiplies all damage: ×1.2 from 2, ×1.5 from 4, ×2 from 6.
 */
export const COMBO_STEPS: readonly (readonly [number, number])[] = [[6, 2], [4, 1.5], [2, 1.2]]
export const comboBoost = (c: number) => COMBO_STEPS.find(([n]) => c >= n)?.[1] ?? 1

/**
 * Parry (clock only): when the red bar reaches PARRY_AT it stops, and an easy sum (your lowest
 * operation, one level down) takes the place of the cards. Answer it within PARRY_MS to block the strike
 * and hit back for COUNTER (times the combo, which the parry also adds to). Miss it and the boss strikes.
 */
export const PARRY_AT = 0.85
export const PARRY_MS = 2500
export const COUNTER = 15
/** The bar is this full when the boss winds up (its growl and squint). */
export const WINDUP_AT = 0.8

/** Damage: from speed only (×1, ×1.5, ×2 of 10), then the boss's weakness or shield. Wrong answers do nothing. */
export const BASE = { fast2: 20, fast: 15, plain: 10 } as const
export type Speed = keyof typeof BASE
export type Match = 'weak' | 'shield' | 'plain'

export type Levels = Record<BossOp, number>

/** Your levels for the four operations: Adaptive's saved ones, START_LEVEL for any you haven't played. */
export function levelsFrom(saved: Partial<Record<Op, number>>): Levels {
  return { add: saved.add ?? START_LEVEL, sub: saved.sub ?? START_LEVEL, mul: saved.mul ?? START_LEVEL, div: saved.div ?? START_LEVEL }
}

/** The operations to play, in the usual order, or null when fewer than MIN_OPS are picked. */
export function opsFrom(picked: readonly string[]): BossOp[] | null {
  const ops = BOSS_OPS.filter(o => picked.includes(o))
  return ops.length >= MIN_OPS ? ops : null
}

/** A boss's weakness and shield among the operations you picked: its own where it can, never the same one. */
export function matchup(i: number, ops: readonly BossOp[]): { weak: BossOp; shield: BossOp | null } {
  const b = BOSSES[i]
  const weak = ops.includes(b.weak) ? b.weak : ops[i % ops.length]
  if (!b.shield) return { weak, shield: null }
  const shield = ops.includes(b.shield) && b.shield !== weak ? b.shield : ops.find(o => o !== weak) ?? null
  return { weak, shield }
}

export function matchOf(op: BossOp, m: { weak: BossOp; shield: BossOp | null }): Match {
  return op === m.weak ? 'weak' : op === m.shield ? 'shield' : 'plain'
}

/** The time an answer took, less the moment allowed for picking a card. */
export const answerMs = (ms: number) => Math.max(0, ms - CHOOSE_MS)

/** Very fast within half the staircase's target time, fast within it, plain after. */
export function speedOf(op: BossOp, lv: number, ms: number): Speed {
  const t = targetMs(op, Math.round(lv)), m = answerMs(ms)
  return m <= t * 0.5 ? 'fast2' : m <= t ? 'fast' : 'plain'
}

/** A hit before the combo: ×2 on the weak spot, half (rounded up) on the shield. */
export const damage = (s: Speed, m: Match) => (m === 'weak' ? BASE[s] * 2 : m === 'shield' ? Math.ceil(BASE[s] / 2) : BASE[s])

/** The average fluent answer time over your operations at their current levels. */
export const avgTarget = (ops: readonly BossOp[], lv: Levels) => ops.reduce((t, o) => t + targetMs(o, Math.round(lv[o])), 0) / ops.length

/** How long the boss takes to fill its red bar, in ms. */
export const strikeMs = (boss: number, ops: readonly BossOp[], lv: Levels) => BOSSES[boss].pace * avgTarget(ops, lv)

// ---------- cards ----------

export interface Card { id: number; op: BossOp; p: Problem; lv: number }

/** The next card's operation: the boss's weakness if the hand has none, else one the hand lacks. */
export function pickOp(ops: readonly BossOp[], hand: readonly Card[], weak: BossOp, rng: Rng = Math.random): BossOp {
  if (!hand.some(c => c.op === weak)) return weak
  const fresh = ops.filter(o => !hand.some(c => c.op === o))
  return pick(rng, fresh.length ? fresh : ops)
}

// ---------- a run ----------

export type Phase = 'intro' | 'fight' | 'ko' | 'won' | 'lost'

export interface Parry { op: BossOp; p: Problem }

export interface Run {
  phase: Phase
  /** Which boss of the tower. */
  boss: number
  hp: number
  hearts: number
  /** The red bar, 0 to 1 (clock). */
  charge: number
  /** Answers since the boss last struck (calm). */
  turns: number
  hand: Card[]
  levels: Levels
  parry: Parry | null
  /** Fast right answers in a row; multiplies damage. */
  combo: number
  bestCombo: number
  /** Right answers in a row, for XP (the same rule as every Training mode). */
  streak: number
  hits: number
  misses: number
  dmg: number
  best: number
  beaten: number
  parries: number
  xp: number
  /** The id the next card gets. */
  seq: number
}

export function newRun(levels: Levels): Run {
  return {
    phase: 'intro', boss: 0, hp: BOSSES[0].hp, hearts: HEARTS, charge: 0, turns: 0, hand: [], levels: { ...levels }, parry: null,
    combo: 0, bestCombo: 0, streak: 0, hits: 0, misses: 0, dmg: 0, best: 0, beaten: 0, parries: 0, xp: 0, seq: 1,
  }
}

const card = (r: Run, op: BossOp, rng: Rng): Card => ({ id: r.seq++, op, p: generate(op, r.levels[op], rng), lv: r.levels[op] })

/** The fight against the current boss begins: a full heart row, an empty bar and a fresh hand of three. */
export function startFight(r0: Run, ops: readonly BossOp[], rng: Rng = Math.random): Run {
  const r: Run = { ...r0, phase: 'fight', hearts: HEARTS, charge: 0, turns: 0, parry: null, hand: [] }
  const { weak } = matchup(r.boss, ops)
  const hand: Card[] = []
  while (hand.length < 3) hand.push(card(r, pickOp(ops, hand, weak, rng), rng))
  return { ...r, hand: shuffle(rng, hand) }
}

/** Card i leaves the hand and a new one takes its place, at your levels now. */
export function replaceCard(r0: Run, i: number, ops: readonly BossOp[], rng: Rng = Math.random): Run {
  const r = { ...r0 }
  const rest = r.hand.filter((_, k) => k !== i)
  const fresh = card(r, pickOp(ops, rest, matchup(r.boss, ops).weak, rng), rng)
  return { ...r, hand: [...rest.slice(0, i), fresh, ...rest.slice(i)] }
}

/** What a hit did, for the page's floater, sound and Pi. */
export interface Hit { damage: number; speed: Speed; match: Match; boost: number; ko: boolean }

/** You took a hit: a heart goes, the bar empties and the combo ends. The run is lost at no hearts. */
export function strike(r: Run): Run {
  const hearts = r.hearts - 1
  return { ...r, hearts, charge: 0, turns: 0, combo: 0, parry: null, phase: hearts <= 0 ? 'lost' : r.phase }
}

/** Damage lands on the boss; at 0 health it's beaten. */
function wound(r: Run, d: number): Run {
  const hp = Math.max(0, r.hp - d)
  return { ...r, hp, dmg: r.dmg + Math.min(d, r.hp), best: Math.max(r.best, d), phase: hp === 0 ? 'ko' : r.phase }
}

/** With the clock off, the boss strikes once you've used its turns (unless it was just beaten). */
const afterTurn = (r: Run, style: Style): Run => (style === 'calm' && r.phase === 'fight' && r.turns >= TURNS ? strike(r) : r)

/**
 * Card i answered right after `ms` (from when the hand was ready): it hits for its speed and matchup
 * times the combo, the staircase steps that operation, and a new card takes its place.
 */
export function land(r: Run, i: number, ms: number, ops: readonly BossOp[], style: Style, rng: Rng = Math.random): { run: Run; hit: Hit } {
  const c = r.hand[i]
  const speed = speedOf(c.op, c.lv, ms), match = matchOf(c.op, matchup(r.boss, ops))
  const combo = speed === 'plain' ? r.combo : r.combo + 1, boost = comboBoost(combo)
  const d = Math.round(damage(speed, match) * boost)
  const levels = { ...r.levels, [c.op]: nextLevel(r.levels[c.op], c.op, true, answerMs(ms)) }
  let next: Run = {
    ...r, levels, combo, bestCombo: Math.max(r.bestCombo, combo), streak: r.streak + 1, xp: r.xp + xpForAnswer(r.streak, answerMs(ms)),
    turns: r.turns + 1, hits: r.hits + 1,
  }
  next = replaceCard(next, i, ops, rng)
  next = wound(next, d)
  next = afterTurn(next, style)
  return { run: next, hit: { damage: d, speed, match, boost, ko: next.phase === 'ko' } }
}

/**
 * Card i answered wrong after `ms`: no damage, the staircase steps that operation down, the combo
 * ends, and the boss gets a head start (clock) or a turn (calm). The card stays in the hand while
 * its answer shows; replaceCard swaps it after.
 */
export function miss(r: Run, i: number, ms: number, style: Style): Run {
  const c = r.hand[i]
  const levels = { ...r.levels, [c.op]: nextLevel(r.levels[c.op], c.op, false, answerMs(ms)) }
  const next: Run = {
    ...r, levels, combo: 0, streak: 0, misses: r.misses + 1, turns: r.turns + 1,
    charge: style === 'clock' ? Math.min(0.99, r.charge + MISS_CHARGE) : r.charge,
  }
  return afterTurn(next, style)
}

/** The bar moves on by `ms` of the boss's clock (it stands still during a parry). */
export function tick(r: Run, ms: number, ops: readonly BossOp[]): Run {
  if (r.phase !== 'fight' || r.parry) return r
  return { ...r, charge: r.charge + ms / strikeMs(r.boss, ops, r.levels) }
}

/** The parry sum: your lowest operation (the first of a tie), one level below it. */
export function parrySum(r: Run, ops: readonly BossOp[], rng: Rng = Math.random): Parry {
  const op = ops.reduce((a, b) => (r.levels[b] < r.levels[a] ? b : a))
  return { op, p: generate(op, Math.max(1, r.levels[op] - 1), rng) }
}

/** The bar reached PARRY_AT: the cards give way to the parry sum. */
export const openParry = (r: Run, ops: readonly BossOp[], rng: Rng = Math.random): Run => ({ ...r, charge: Math.max(r.charge, PARRY_AT), parry: parrySum(r, ops, rng) })

/** The parry answered in time: the strike is blocked and you hit back for COUNTER, which adds to the combo. */
export function block(r: Run): { run: Run; hit: Hit } {
  const combo = r.combo + 1, boost = comboBoost(combo)
  const d = Math.round(COUNTER * boost)
  let next: Run = { ...r, parry: null, charge: 0, combo, bestCombo: Math.max(r.bestCombo, combo), parries: r.parries + 1 }
  next = wound(next, d)
  return { run: next, hit: { damage: d, speed: 'fast2', match: 'plain', boost, ko: next.phase === 'ko' } }
}

/** After a beaten boss: the next one, or the tower is cleared. */
export function nextBoss(r: Run): Run {
  const beaten = r.beaten + 1
  if (r.boss >= BOSSES.length - 1) return { ...r, beaten, phase: 'won' }
  return { ...r, beaten, phase: 'intro', boss: r.boss + 1, hp: BOSSES[r.boss + 1].hp, hearts: HEARTS, charge: 0, turns: 0, parry: null, hand: [] }
}

/** XP for a run: what its right answers earned, by the rule every Training mode uses (xpForAnswer). */
export const xpFor = (r: Run) => r.xp

/** Saved bests are kept per style. */
export const styleTag = (s: Style) => `boss:${s}`
