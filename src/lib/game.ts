import { getData, playedOn, streak, update, type Data, type Mode } from './storage'
import { dayKey } from './dates'
import { int } from './rng'
import { FULL_MARKS, pairsTrap, threeStars } from './pour'
import { needsFraction } from './target'

/**
 * The game layer: XP, levels, combos, badges and the daily chest.
 *
 * Why these mechanics? Each one maps to something that helps practice stick:
 *  - Combos reward runs of correct answers, which nudges accuracy over guessing.
 *  - XP and levels make small, steady progress visible, so short daily sessions feel worth it.
 *  - The daily goal + chest reward showing up every day (spacing beats cramming).
 *  - Badges point at skills worth trying: optimal play (par), proofs of
 *    impossibility, and in Training speed, accuracy, tricks and memory.
 */

// ---------- Combos ----------
/** Multiplier for the current run of correct answers. */
export function comboMult(run: number): number {
  return run >= 10 ? 4 : run >= 6 ? 3 : run >= 3 ? 2 : 1
}
/** Answers until the next multiplier (or 0 at max). */
export function toNextMult(run: number): number {
  return run >= 10 ? 0 : run >= 6 ? 10 - run : run >= 3 ? 6 - run : 3 - run
}

export const FAST_MS = 1500
/** XP for one correct answer: 10 × combo multiplier, +5 if it was fast. */
export function xpForAnswer(run: number, ms: number): number {
  return 10 * comboMult(run) + (ms < FAST_MS ? 5 : 0)
}

// ---------- Levels ----------
/** Titles name what a player does at each stage: try things, spot patterns, plan, prove. */
export const TITLES = ['Tinkerer', 'Explorer', 'Puzzler', 'Pattern Spotter', 'Solver', 'Planner', 'Strategist', 'Prover', 'Mastermind', 'Grandmaster']
/**
 * What each title means, shown on the level-up card. Plain words about how the
 * puzzles get played, never a claim about intelligence (CLAUDE.md, principle 10).
 */
export const TITLE_LINES: Record<string, string> = {
  Tinkerer: 'You poke at a puzzle to see how it works.',
  Explorer: 'You go looking for new kinds of puzzles.',
  Puzzler: 'You stay with a board until it gives.',
  'Pattern Spotter': 'You notice what repeats, and use it.',
  Solver: 'You turn a tangle into an answer.',
  Planner: 'You think several moves ahead.',
  Strategist: 'You pick a plan before the first move.',
  Prover: 'You can say why, not just what.',
  Mastermind: 'Few boards here are new to you.',
  Grandmaster: 'The top title. Every level from here is a bonus.',
}
/** The level-up line for a title. */
export const titleLine = (title: string) => TITLE_LINES[title] ?? ''
/** XP needed to go from level n to n + 1. Grows gently so early levels come fast. */
export const xpToNext = (level: number) => 100 + 60 * (level - 1)

export function levelInfo(xp: number) {
  let level = 1, rest = xp
  while (rest >= xpToNext(level)) { rest -= xpToNext(level); level++ }
  return { level, into: rest, need: xpToNext(level), title: TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 2))] }
}

// ---------- Badges ----------
export interface SessionResult {
  mode: Mode
  correct: number
  attempted: number
  bestCombo: number
  /** answers under 1 second */
  fastCount: number
  durationMs: number
  tag?: string
}

export interface Badge {
  id: string
  title: string
  desc: string
  icon: 'spark' | 'bolt' | 'target' | 'flame' | 'star' | 'brain' | 'crown' | 'gem' | 'book' | 'calendar' | 'lightbulb' | 'jug' | 'plus' | 'check' | 'prism'
  color: string
  check: (d: Data, s?: SessionResult) => boolean
}

const total = (d: Data, f: (m: Mode) => boolean = () => true) => d.sessions.filter(s => f(s.mode)).reduce((a, s) => a + s.correct, 0)
/** Correct "Impossible" calls, in any puzzle. */
export const proofs = (d: Data) => d.sessions.filter(s => s.proved).length
const atPar = (d: Data, mode: Mode, tag?: string) => d.sessions.some(s => s.mode === mode && s.par && !s.retry && (tag === undefined || s.tag === tag))
/** 3 stars on FULL_MARKS different Hard Pour boards, impossible ones (proved correctly) included. */
export const pourFullMarks = (d: Data) => threeStars(d.best, 'Hard') >= FULL_MARKS
/** A Pour trap board (every pair of jugs shares a factor, all three don't) made with no help. Its tag is the board, `pour:6-10-15-1`. */
const pourTrap = (d: Data) => d.sessions.some(s => s.mode === 'pour' && s.correct > 0 && !s.proved && !s.retry && s.helped === false && !!s.tag?.startsWith('pour:') && pairsTrap(s.tag.slice(5).split('-').map(Number).slice(0, -1)))
const fractionTrap = (s?: SessionResult) => s?.mode === 'target' && s.correct > 0 && !!s.tag && needsFraction(s.tag.split(',').map(Number))

export const BADGES: Badge[] = [
  { id: 'first', title: 'First Steps', desc: 'Finish your first game', icon: 'spark', color: '#ffc83d', check: d => d.sessions.length >= 1 },
  { id: 'combo10', title: 'On Fire', desc: 'Hit a 10-answer combo', icon: 'flame', color: '#ffa76b', check: (_, s) => (s?.bestCombo ?? 0) >= 10 },
  { id: 'combo25', title: 'Unstoppable', desc: 'Hit a 25-answer combo', icon: 'flame', color: '#ff8fb8', check: (_, s) => (s?.bestCombo ?? 0) >= 25 },
  { id: 'speed', title: 'Speed Demon', desc: '10 answers under 1 second in one game', icon: 'bolt', color: '#6fd3ff', check: (_, s) => (s?.fastCount ?? 0) >= 10 },
  { id: 'perfect', title: 'Sharpshooter', desc: '20+ answers with no misses', icon: 'target', color: '#22c493', check: (_, s) => !!s && s.correct >= 20 && s.correct === s.attempted && s.mode !== 'memory' && s.mode !== 'target' && s.mode !== 'slide' },
  { id: 'century', title: 'Century', desc: '100 correct answers in total', icon: 'star', color: '#b8f28c', check: d => total(d) >= 100 },
  { id: 'thousand', title: 'Thousand Club', desc: '1,000 correct answers in total', icon: 'crown', color: '#ffc83d', check: d => total(d) >= 1000 },
  { id: 'streak3', title: 'Warming Up', desc: '3-day streak', icon: 'calendar', color: '#ffa76b', check: d => streak(d.sessions, dayKey(), d.frozenDays) >= 3 },
  { id: 'streak7', title: 'Week Warrior', desc: '7-day streak', icon: 'calendar', color: '#ff8fb8', check: d => streak(d.sessions, dayKey(), d.frozenDays) >= 7 },
  { id: 'streak30', title: 'Habit Formed', desc: '30-day streak', icon: 'crown', color: '#c9b8ff', check: d => streak(d.sessions, dayKey(), d.frozenDays) >= 30 },
  { id: 'tricks3', title: 'Trickster', desc: 'Perfect drills on 3 tricks', icon: 'book', color: '#b8f28c', check: d => Object.keys(d.best).filter(k => k.startsWith('trick:')).length >= 3 },
  { id: 'make24', title: 'Puzzle Solver', desc: 'Solve 10 Make 24 puzzles', icon: 'target', color: '#ff8fb8', check: d => total(d, m => m === 'target') >= 10 },
  { id: 'slide4', title: 'Tile Slider', desc: 'Solve a 4×4 Slide puzzle', icon: 'star', color: '#b8f28c', check: (_, s) => s?.mode === 'slide' && s.correct === 1 && Number(s.tag?.split(':')[0]) >= 4 },
  { id: 'memory8', title: 'Elephant', desc: 'Remember 8 digits in Digit span', icon: 'brain', color: '#c9b8ff', check: d => Math.max(d.best['span:forward'] ?? 0, d.best['span:backward'] ?? 0) >= 8 },
  // Puzzles: optimal play and proofs, not speed (principle 3 in CLAUDE.md).
  { id: 'par-glow', title: 'Lights Out', desc: 'Clear a Glow board at par', icon: 'lightbulb', color: '#ffc83d', check: d => atPar(d, 'glow') },
  { id: 'par-glow5', title: 'Blackout', desc: 'Clear a 5×5 Glow board at par', icon: 'lightbulb', color: '#ffa76b', check: d => atPar(d, 'glow', '5') },
  { id: 'par-pour', title: 'Measured', desc: 'Solve a Pour board at par, no help', icon: 'jug', color: '#6fd3ff', check: d => atPar(d, 'pour') },
  { id: 'pour-stars', title: 'Full Marks', desc: '3 stars on 10 different Hard Pour boards', icon: 'star', color: '#ffc83d', check: pourFullMarks },
  { id: 'pour-trio', title: 'All Three', desc: 'Make an amount in Pour that no two of the jugs could make, though every two share a factor (no help)', icon: 'jug', color: '#c9b8ff', check: pourTrap },
  { id: 'proved', title: 'Proved It', desc: 'Correctly call a board impossible', icon: 'check', color: '#22c493', check: d => proofs(d) >= 1 },
  { id: 'prover', title: 'Prover', desc: 'Call 10 impossible boards correctly', icon: 'crown', color: '#c9b8ff', check: d => proofs(d) >= 10 },
  { id: 'fraction', title: 'Fraction Trap', desc: 'Make 24 from a hand that needs a fraction', icon: 'plus', color: '#ff8fb8', check: (_, s) => fractionTrap(s) },
  // Hard Pi never slips, so an unaided win there means every move of yours was a winning one.
  { id: 'nim-hard', title: 'Outplayed', desc: 'Beat Ip at Nim on Hard, no coach', icon: 'gem', color: '#ffa76b', check: d => d.sessions.some(s => s.mode === 'nim' && s.correct > 0 && s.tag === 'nim:Hard' && s.helped === false) },
  // Hard Dots has 63 cards; clearing it without a hint means every group was found by deduction alone.
  { id: 'dots-hard', title: 'Pigeonhole', desc: 'Clear a Hard Dots deck with no hints', icon: 'prism', color: '#b8f28c', check: d => d.sessions.some(s => s.mode === 'dots' && s.correct > 0 && s.tag === 'dots:Hard' && s.helped === false) },
  { id: 'rich', title: 'Gem Hoarder', desc: 'Hold 200 gems at once', icon: 'gem', color: '#6fd3ff', check: d => d.gems >= 200 },
]

export interface Reward {
  xpGained: number
  before: ReturnType<typeof levelInfo>
  after: ReturnType<typeof levelInfo>
  leveledUp: boolean
  badges: Badge[]
  goalJustMet: boolean
  /** This was another go at a board already finished. */
  retry?: boolean
}

/**
 * Apply a finished game: add XP (answers + a completion bonus), then check
 * every badge. Call once per game, after recordSession(). A retry gets no
 * completion bonus and can't meet the daily goal.
 */
export function award(answerXp: number, s: SessionResult, retry = false): Reward {
  const d0 = getData()
  const bonus = s.attempted > 0 && !retry ? 20 : 0
  const xpGained = Math.round(answerXp + bonus)
  const before = levelInfo(d0.xp)
  const today = dayKey()
  const playedToday = playedOn(d0.sessions, today) // includes this game (recorded already)
  update(d => { d.xp += xpGained })
  const d1 = getData()
  const fresh = BADGES.filter(b => !d1.badges[b.id] && b.check(d1, s))
  if (fresh.length) update(d => { fresh.forEach(b => { d.badges[b.id] = today }) })
  const after = levelInfo(getData().xp)
  return { xpGained, before, after, leveledUp: after.level > before.level, badges: fresh, goalJustMet: !retry && playedToday === d1.dailyGoal, retry }
}

/**
 * XP earned by doing a board just finished again, added to the reward it
 * already gave. No session, completion bonus or badges: the board counted once
 * when it was first solved, so a retry can't fill the daily goal.
 */
export function awardRetry(xp: number, first: Reward): Reward {
  if (xp <= 0) return first
  update(d => { d.xp += xp })
  const after = levelInfo(getData().xp)
  return { ...first, xpGained: first.xpGained + xp, after, leveledUp: after.level > first.before.level }
}

// ---------- Daily chest & shop ----------
export const chestAvailable = (d: Data, today = dayKey()) =>
  playedOn(d.sessions, today) >= d.dailyGoal && !d.chests.includes(today)

/** Opens today's chest: 20–60 gems, with a 1-in-5 chance of a streak freeze instead. */
export function openChest(): { gems: number; freeze: boolean } {
  const freeze = Math.random() < 0.2
  const gems = freeze ? 0 : int(Math.random, 20, 60)
  update(d => { d.chests.push(dayKey()); d.gems += gems; if (freeze) d.freezes++ })
  return { gems, freeze }
}

export const FREEZE_COST = 50
export function buyFreeze(): boolean {
  if (getData().gems < FREEZE_COST) return false
  update(d => { d.gems -= FREEZE_COST; d.freezes++ })
  return true
}
