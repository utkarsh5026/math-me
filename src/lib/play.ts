import type { Op } from './problems'
import type { Mode, OpStat, Session } from './storage'
import { recordSession } from './storage'
import { award, type Reward } from './game'
import { retryXp } from './puzzle'
import { addMiss, SLOW_MS } from './srs'
import type { Problem } from './problems'

export interface Answer { problem: Problem; correct: boolean; ms: number; given: string; xp: number }
export interface DrillResult { answers: Answer[]; durationMs: number; bestCombo: number; xp: number; livesLeft?: number }

export function summarise(r: { answers: Answer[] }) {
  const n = r.answers.length
  const correct = r.answers.filter(a => a.correct).length
  const correctMs = r.answers.filter(a => a.correct).map(a => a.ms)
  const avgMs = correctMs.length ? correctMs.reduce((x, y) => x + y, 0) / correctMs.length : 0
  const perOp: Partial<Record<Op, OpStat>> = {}
  for (const a of r.answers) {
    if (a.problem.op === 'trick') continue
    const s = (perOp[a.problem.op] ??= { n: 0, correct: 0, totalMs: 0 })
    s.n++
    if (a.correct) { s.correct++; s.totalMs += a.ms }
  }
  const fastCount = r.answers.filter(a => a.correct && a.ms < 1000).length
  return { n, correct, accuracy: n ? correct / n : 0, avgMs, perOp, fastCount }
}

/** Problems worth reviewing: anything missed, plus correct-but-slow ones. */
export const needsReview = (a: Answer) => !a.correct || a.ms > SLOW_MS

/**
 * Everything that happens when a drill-based game ends: save the session,
 * feed misses to the review deck, and hand out XP and badges.
 */
export function completeDrill(mode: Mode, r: DrillResult, opts: { score?: number; tag?: string; review?: boolean } = {}): Reward {
  const s = summarise(r)
  recordSession({ mode, durationMs: r.durationMs, attempted: s.n, correct: s.correct, score: opts.score ?? s.correct, perOp: s.perOp, tag: opts.tag, bestCombo: r.bestCombo })
  if (opts.review !== false) r.answers.filter(needsReview).forEach(a => addMiss(a.problem))
  return award(r.xp, { mode, correct: s.correct, attempted: s.n, bestCombo: r.bestCombo, fastCount: s.fastCount, durationMs: r.durationMs, tag: opts.tag })
}

/**
 * For games that are not a drill (the puzzles, Compare, Digit span). Puzzles also pass what the solve proved: par, stars, an impossible board.
 * `paid` marks a retry of a board already finished: the XP that board has paid so far. A retry pays only what it adds,
 * with no finishing bonus, and is kept out of the daily goal and the par rate.
 */
export function completeOther(mode: Mode, x: { correct: number; attempted: number; durationMs: number; score: number; xp: number; bestCombo?: number; tag?: string; paid?: number } & Pick<Session, 'par' | 'stars' | 'proved' | 'helped'>): Reward {
  const retry = x.paid !== undefined
  recordSession({ mode, durationMs: x.durationMs, attempted: x.attempted, correct: x.correct, score: x.score, tag: x.tag, bestCombo: x.bestCombo, par: x.par, stars: x.stars, proved: x.proved, helped: x.helped, ...(retry ? { retry } : {}) })
  return award(retryXp(x.paid ?? 0, x.xp), { mode, correct: x.correct, attempted: x.attempted, bestCombo: x.bestCombo ?? 0, fastCount: 0, durationMs: x.durationMs, tag: x.tag }, retry)
}
