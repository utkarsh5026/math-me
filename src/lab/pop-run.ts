import { afterWave, budget, canRelease, driftMs, example, holdMs, levelFor, makeWave, newPlan, nextRule, popPoints, RELEASE_GAP, waveBonus, type Plan, type Rule } from '../lib/pop'
import { comboMult } from '../lib/game'
import type { Rng } from '../lib/rng'

/**
 * One run of Pop with no page in it: the same waves, reading budget, pace,
 * hearts and points as src/pages/Pop.tsx, on whatever clock it is given. The
 * lab plays its tanks with it. It keeps to itself which bubbles fit: a bubble
 * is told to the tank as `Riser`, which has no such field.
 */
export const HEARTS = 3
/** Lanes in percent of the tank's width. Sums are bigger, so they get three wider ones. */
const COLS = [15, 38, 62, 85], SUM_COLS = [20, 50, 80]
/** Everything the tank is told about a new bubble. Whether it fits the rule isn't in here. */
export interface Riser { id: number; text: string; golden: boolean; size: number; x: number; /** Where it waits with reduced motion, 0 to 1 of the way down. */ rest: number; at: number; dur: number }
export type News =
  | { k: 'wave'; wave: number; level: number; rule: Rule; ex: { hit: string; miss: string } | null; up: boolean }
  | { k: 'rise'; b: Riser }
  | { k: 'right'; id: number; gain: number; run: number; golden: boolean; more: boolean }
  | { k: 'wrong'; id: number; why: string; hearts: number }
  | { k: 'away'; id: number; why: string }
  | { k: 'gone'; id: number }
  | { k: 'rush'; id: number; at: number }
  | { k: 'end'; clean: boolean; bonus: number; missed: number; left: number[] }
  | { k: 'aha'; text: string }
  | { k: 'over'; left: number[] }
  | { k: 'final' }

type St = 'wait' | 'live' | 'done'
interface Bub { id: number; text: string; note: string; n?: number; hit: boolean; golden: boolean; cost: number; st: St; at: number }

export class PopRun {
  hearts = HEARTS; run = 0; best = 0; score = 0; popped = 0; wave = 0; level = 1; rule: Rule | null = null; over = false
  bubs: Bub[] = []
  private readonly tell: (e: News) => void
  private readonly rng: Rng
  private plan: Plan = newPlan()
  private aha = new Set<string>()
  private drift = 8000
  private ending = false
  private miss = 0
  private bad = 0
  private quick: number[] = []
  private ready = 0
  private last = -1e9
  private lanes: readonly number[] = COLS
  private cols: number[] = []
  private due: { at: number; go: (now: number) => void }[] = []
  private skip: ((now: number) => void) | null = null
  constructor(rng: Rng, tell: (e: News) => void) { this.rng = rng; this.tell = tell }

  start(now: number, wave = 0) { this.deal(wave, now) }
  private later(now: number, ms: number, go: (now: number) => void) { this.due.push({ at: now + ms, go }) }
  private deal(w: number, now: number) {
    const level = levelFor(w), next = nextRule(this.plan, level, this.rng), r = next.rule, sums = r.kind === 'expr', up = w > 0 && levelFor(w - 1) < level
    this.plan = next.plan; this.wave = w; this.rule = r; this.level = level; this.ending = false; this.miss = 0; this.bad = 0; this.quick = []
    this.lanes = sums ? SUM_COLS : COLS; this.cols = this.lanes.map(() => 0); this.drift = driftMs(level, sums)
    this.bubs = makeWave(r, level, this.rng).map(b => ({ id: ++this.ids, text: b.text, note: b.note, n: b.n, hit: b.hit, golden: b.golden, cost: b.cost, st: 'wait', at: 0 }))
    this.ready = now + (next.fresh ? 1300 : 750)
    this.tell({ k: 'wave', wave: w, level, rule: r, ex: next.fresh ? example(r, this.rng) : null, up })
  }
  private ids = 0

  /** Moves the run on to `now` (in ms): what is due happens, and the next bubble comes up when there is room to read it. */
  tick(now: number) {
    for (const d of this.due.filter(x => x.at <= now).sort((a, b) => a.at - b.at)) { this.due = this.due.filter(x => x !== d); d.go(now) }
    if (this.over || this.ending || now < this.ready || now - this.last < RELEASE_GAP) return
    const next = this.bubs.find(b => b.st === 'wait')
    if (!next) return
    const live = this.bubs.filter(b => b.st === 'live').map(b => ({ cost: b.cost, age: now - b.at }))
    if (!canRelease(live, next.cost, budget(this.level), holdMs(this.drift))) return
    this.last = now
    const free = Math.min(...this.cols), pick = this.cols.map((t, i) => (t === free ? i : -1)).filter(i => i >= 0), col = pick[Math.floor(this.rng() * pick.length)]
    this.cols[col] = now; next.st = 'live'; next.at = now
    this.tell({ k: 'rise', b: { id: next.id, text: next.text, golden: next.golden, size: this.rule!.kind === 'expr' ? 84 : 64, x: this.lanes[col] + Math.round(this.rng() * 6 - 3), rest: this.rng(), at: now, dur: this.drift } })
    this.later(now, this.drift, t => this.leave(next, t))
  }
  private leave(b: Bub, now: number) {
    if (b.st !== 'live') return
    b.st = 'done'
    if (b.hit && !this.over) { this.run = 0; this.miss++; this.tell({ k: 'away', id: b.id, why: b.note }) } else this.tell({ k: 'gone', id: b.id })
    this.check(now)
  }
  tap(id: number, now: number) {
    const b = this.bubs.find(x => x.id === id)
    if (!b || b.st !== 'live' || this.over || this.ending) return
    b.st = 'done'
    if (b.hit) {
      this.run++; this.best = Math.max(this.best, this.run); this.popped++; this.quick.push(now - b.at)
      const gain = popPoints(this.run, b.golden); this.score += gain
      this.tell({ k: 'right', id, gain, run: this.run, golden: b.golden, more: comboMult(this.run) > comboMult(this.run - 1) })
    } else {
      this.hearts--; this.run = 0; this.bad++
      this.tell({ k: 'wrong', id, why: b.note, hearts: this.hearts })
      if (this.hearts <= 0) { this.over = this.ending = true; this.tell({ k: 'over', left: this.sweep() }); this.later(now, 1700, () => this.tell({ k: 'final' })); return }
    }
    this.check(now)
  }
  /** The bubbles still up leave together, and the ones that never came don't. */
  private sweep() { const left = this.bubs.filter(b => b.st === 'live').map(b => b.id); for (const b of this.bubs) b.st = 'done'; return left }
  private check(now: number) {
    const rule = this.rule
    if (this.ending || !rule || this.bubs.some(b => b.st !== 'done' && b.hit)) return
    this.ending = true
    const left = this.sweep(), clean = !this.miss && !this.bad, quick = this.quick.length ? this.quick.reduce((a, b) => a + b, 0) / this.quick.length : this.drift, bonus = waveBonus(clean, quick, this.drift)
    this.plan = afterWave(this.plan, rule.family, this.miss + this.bad); this.score += bonus
    this.tell({ k: 'end', clean, bonus, missed: this.miss, left })
    const next = (t: number) => { if (this.skip !== next) return; this.skip = null; this.deal(this.wave + 1, t) }
    this.skip = next
    if (rule.aha && !this.aha.has(rule.id)) { this.aha.add(rule.id); this.later(now, 500, () => this.tell({ k: 'aha', text: rule.aha! })); this.later(now, 3100, next) } else this.later(now, 600, next)
  }
  /** A tap on the Aha card. */
  goOn(now: number) { this.skip?.(now) }
  // ---------- the lab's own buttons ----------

  /** A bubble that is up and fits, or doesn't. */
  find(hit: boolean) { return this.bubs.find(b => b.st === 'live' && b.hit === hit)?.id }
  /** Sends a right one nearly to the top, so it gets away. */
  rush(now: number) {
    const b = this.bubs.find(x => x.st === 'live' && x.hit)
    if (!b) return false
    this.later(now, 500, t => this.leave(b, t)); this.tell({ k: 'rush', id: b.id, at: now + 500 - this.drift }); return true
  }
  /** Calls off everything that hasn't come up yet and forgets the slips, so the next right pops end the wave cleanly. */
  tidy() { this.miss = this.bad = 0; for (const b of this.bubs) if (b.st === 'wait') b.st = 'done' }
}
