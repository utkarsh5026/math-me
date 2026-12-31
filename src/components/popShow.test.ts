import { describe, expect, it } from 'vitest'
import { comboMult } from '../lib/game'
import { replay, stillShot } from '../lib/howto'
import { budget, canRelease, driftMs, holdMs, levelFor, makeWave, newPlan, nextRule, popPoints, RELEASE_GAP, type Plan, type Rule } from '../lib/pop'
import { POP_HOWTO } from '../lib/popHowto'
import { seeded, type Rng } from '../lib/rng'
import { follow } from './PopHowTo'
import { BORN, CROWD, H, PopShow, PRESS, RISE, SINK, SIZE, SUM_SIZE, type Options, type Riser, type Tell } from './popShow'

// The tank moves bubbles and creatures about, but it decides nothing and it
// doesn't know which bubbles fit. These tests play whole runs in it with no
// canvas, and hold it against what the rules said.

const W = 358, [NEAR] = CROWD[0]
interface Bub { id: number; text: string; note: string; hit: boolean; golden: boolean; cost: number; st: 'wait' | 'live' | 'done'; at: number }

/** One run as src/pages/Pop.tsx plays it, on a clock of its own. */
class Run {
  t = 0; bubs: Bub[] = []; hearts = 3; run = 0; popped = 0; clean = 0; over = false; told: Tell[] = []; sent: Riser[] = []
  /** What the page did, counted, to hold the tells against. */
  did = { right: 0, wrong: 0, away: 0, left: 0 }
  readonly show: PopShow
  private readonly rng: Rng
  private plan: Plan = newPlan()
  private rule!: Rule
  private wave: number
  private drift = 0
  private ready = 0
  private last = -1e9
  private slips = 0
  private next = Infinity
  private ids = 0
  constructor(seed: number, o: Partial<Options> = {}, wave = 0) { this.rng = seeded(seed); this.wave = wave; this.show = new PopShow({ seed, ...o, now: () => this.t, tell: e => this.told.push(e) }); this.show.w = W; this.deal() }
  get live() { return this.bubs.filter(b => b.st === 'live') }
  private deal() {
    const level = levelFor(this.wave), n = nextRule(this.plan, level, this.rng); this.plan = n.plan; this.rule = n.rule; this.drift = driftMs(level, n.rule.kind === 'expr'); this.slips = 0
    this.bubs = makeWave(n.rule, level, this.rng).map(b => ({ id: ++this.ids, text: b.text, note: b.note, hit: b.hit, golden: b.golden, cost: b.cost, st: 'wait', at: 0 })); this.ready = this.t + 750; this.next = Infinity
  }
  step(dt = 1 / 60) {
    this.t += dt * 1000; const { t, show } = this
    if (!this.over) {
      if (t >= this.next) { this.wave++; this.deal() }
      for (const b of this.live) if (t - b.at >= this.drift) { b.st = 'done'; if (b.hit) { this.run = 0; this.slips++; this.did.away++; show.away(b.id, b.note) } else show.gone(b.id); this.end() }
      const b = this.bubs.find(x => x.st === 'wait'), level = levelFor(this.wave), sums = this.rule.kind === 'expr'
      if (b && this.next === Infinity && t >= this.ready && t - this.last >= RELEASE_GAP && canRelease(this.live.map(x => ({ cost: x.cost, age: t - x.at })), b.cost, budget(level), holdMs(this.drift))) {
        this.last = t; b.st = 'live'; b.at = t; const r: Riser = { id: b.id, text: b.text, golden: b.golden, size: sums ? SUM_SIZE : SIZE, x: (sums ? [20, 50, 80] : [15, 38, 62, 85])[b.id % (sums ? 3 : 4)], rest: 80 + this.rng() * 200, at: t, dur: this.drift }
        this.sent.push(r); show.rise(r)
      }
    }
    show.update(dt)
  }
  tap(id: number) {
    const b = this.live.find(x => x.id === id); if (!b || this.over) return
    b.st = 'done'
    if (b.hit) { this.run++; this.popped++; this.did.right++; this.show.right(id, popPoints(this.run, b.golden), this.run); if (comboMult(this.run) > comboMult(this.run - 1)) this.show.cheer() }
    else { this.hearts--; this.run = 0; this.slips++; this.did.wrong++; this.show.wrong(id, b.note); if (!this.hearts) { this.over = true; this.show.over(this.live.map(x => x.id)); return } }
    this.end()
  }
  private end() {
    if (this.next < Infinity || this.bubs.some(b => b.hit && b.st !== 'done')) return
    const left = this.live.map(b => b.id), clean = !this.slips; for (const b of this.bubs) b.st = 'done'
    if (left.length) this.did.left++; if (clean) this.clean++; this.show.end(left, clean); this.next = this.t + 600
  }
  /** Plays on for a while, tapping as somebody would: mostly right, by where the bubble is. */
  play(sec: number, dice: Rng, good = 0.9) { for (let i = 0; i < sec * 60 && !this.over; i++) { this.step(); if (dice() < 0.06) { const want = dice() < good, b = this.live.find(x => x.hit === want), r = b && this.show.riders.find(x => x.b.id === b.id); if (r) { const p = this.show.at(r), id = this.show.hit(p.x, p.y); if (id !== undefined) this.tap(id) } } } }
}
const count = (told: readonly Tell[], k: Tell['k']) => told.filter(e => e.k === k).length
const riser = (o: Partial<Riser> = {}): Riser => ({ id: 1, text: '49', golden: false, size: SIZE, x: 50, rest: 200, at: 0, dur: 8000, ...o })
const wait = (s: PopShow, sec: number) => { for (let t = 0; t < sec; t += 1 / 60) s.update(1 / 60) }

describe('Pop: the tank', () => {
  it('whole runs, with and without motion, end with the tank saying what the rules said', () => {
    let overs = 0, cleans = 0
    for (const calm of [false, true]) for (let seed = 1; seed <= 24; seed++) {
      const r = new Run(seed, { calm }, (seed % 4) * 7), dice = seeded(seed * 31)
      for (let k = 0; k < 6 && !r.over; k++) {
        r.play(5, dice, 0.9)
        // Every bubble that is up in the rules is up in the tank, and no other can be popped.
        expect(r.show.riders.filter(x => x.st === 'live').map(x => x.b.id).sort()).toEqual((r.over ? [] : r.live).map(b => b.id).sort())
        expect(r.show.freed).toBe(r.popped); expect(r.show.shoal.length).toBe(Math.min(NEAR, r.popped))
        for (const s of r.show.shoal) for (const n of [s.x, s.y, s.z, s.yaw, s.scale]) expect(Number.isFinite(n)).toBe(true)
      }
      // Let everything that is under way finish, with no new bubbles.
      wait(r.show, 4)
      const { told, did } = r
      expect(told.filter(e => e.k === 'pop').length).toBe(did.right)
      expect([count(told, 'thud'), count(told, 'huff'), count(told, 'press'), count(told, 'fizz'), count(told, 'sink'), count(told, 'loop')]).toEqual([did.wrong, did.wrong, did.away, did.left, r.over ? 1 : 0, r.clean])
      expect([r.show.sulkers.length, r.show.pressers.length]).toEqual([0, 0])
      if (r.over) { overs++; expect(r.show.riders).toEqual([]) }
      cleans += r.clean
    }
    expect(overs).toBeGreaterThan(5); expect(cleans).toBeGreaterThan(20)
  })

  it('is told nothing about whether a bubble fits', () => {
    for (let seed = 1; seed <= 10; seed++) { const r = new Run(seed); r.play(10, seeded(seed)); expect(r.sent.length).toBeGreaterThan(3); for (const b of r.sent) expect(Object.keys(b).sort()).toEqual(['at', 'dur', 'golden', 'id', 'rest', 'size', 'text', 'x']) }
  })

  it('what a creature is and does goes no more with a right bubble than with a wrong one', () => {
    const seen: Record<string, [number, number]> = {}, all = [0, 0], add = (k: string, i: number) => { (seen[k] ??= [0, 0])[i]++ }
    for (let seed = 1; seed <= 800; seed++) {
      const r = new Run(seed, {}, seed % 30), met = new Map<number, { i: number; last: unknown }>()
      for (let f = 0; f < 60 * 8; f++) {
        r.step()
        for (const x of r.show.riders) {
          const b = r.live.find(q => q.id === x.b.id); if (!b) continue
          const i = b.hit ? 0 : 1; let m = met.get(b.id)
          if (!m) { met.set(b.id, (m = { i, last: null })); if (!b.golden) { all[i]++; add(x.m.kind, i); add(x.m.eyes, i); add(x.m.mouth, i); add(x.m.wear, i); add(x.m.tone[0], i) } }
          if (!b.golden && x.antic && x.antic !== m.last) { m.last = x.antic; add(`does ${x.antic.a}`, i) }
        }
      }
    }
    expect(Math.min(...all)).toBeGreaterThan(1000)
    // Five standard errors: noise stays well inside it, and a rule that dealt creatures by the answer would be far outside.
    for (const [k, n] of Object.entries(seen)) { const [p, q] = [n[0] / all[0], n[1] / all[1]]; expect(Math.abs(p - q), k).toBeLessThan(5 * Math.sqrt(p / all[0] + q / all[1]) + 0.005) }
  })

  it('a bubble rises and spreads out exactly as it always has', () => {
    let t = 0
    const s = new PopShow({ now: () => t }); s.w = W; s.rise(riser({ x: 15 }))
    const at = () => s.at(s.riders[0])
    expect(at()).toEqual({ x: W / 2, y: BORN })
    t = 8000; expect(at().y).toBeCloseTo(-30 - SIZE / 2)
    // cubic-bezier(.35, .15, .7, 1): x and y of its middle.
    expect(RISE(0.125 * (0 + 3 * 0.35 + 3 * 0.7 + 1))).toBeCloseTo(0.125 * (3 * 0.15 + 3 + 1), 4)
    for (let k = 0, y = Infinity; k <= 40; k++) { t = 200 * k; expect(at().y).toBeLessThanOrEqual(y); y = at().y; if (t > 500) expect(Math.abs(at().x - 0.15 * W)).toBeLessThanOrEqual(6.001) }
  })

  it('a finger gets the bubble it is on, the nearest of two, and nothing on plain water', () => {
    const s = new PopShow({ now: () => 4000, calm: true }); s.w = W
    s.rise(riser({ id: 1, x: 40, rest: 200 })); s.rise(riser({ id: 2, x: 50, rest: 200 }))
    expect(s.hit(0.4 * W - 10, 200)).toBe(1); expect(s.hit(0.5 * W + 10, 200)).toBe(2); expect(s.hit(0.47 * W, 200)).toBe(2)
    expect(s.hit(0.4 * W - SIZE / 2 - 4, 200)).toBe(1); expect(s.hit(0.4 * W - SIZE / 2 - 8, 200)).toBeUndefined()
    const ids = s.riders.map(r => r.b.id); s.miss(20, 20); expect(s.riders.map(r => r.b.id)).toEqual(ids); expect(s.freed).toBe(0)
    // A bubble that is on its way out can't be popped.
    s.over([1, 2]); expect(s.hit(0.4 * W, 200)).toBeUndefined()
  })

  it('asking the tank about a bubble it no longer has does nothing', () => {
    const told: Tell[] = [], s = new PopShow({ now: () => 0, tell: e => told.push(e) }); s.rise(riser())
    s.right(1, 10, 1); s.right(1, 10, 1); s.wrong(1, 'no'); s.away(1, 'no'); s.gone(1); s.pin(1, 5, 5)
    expect(s.freed).toBe(1); expect(told.map(e => e.k)).toEqual(['pop'])
  })

  it('one that got away looks in only after it has gone, and then leaves', () => {
    const r = new Run(3)
    while (!r.did.away) { expect(r.show.pressers).toEqual([]); r.step() }
    const id = r.sent.find(b => !r.live.some(x => x.id === b.id))!.id
    expect(r.show.pressers.length).toBe(1); expect(r.show.riders.some(x => x.b.id === id)).toBe(false)
    wait(r.show, PRESS + 0.1); expect(r.show.pressers).toEqual([])
  })

  it('after a clean wave the shoal goes round once, and the last bubbles sink when the hearts are gone', () => {
    const s = new PopShow({ now: () => 0 }); s.w = W; s.stock(20); expect(s.shoal.length).toBe(NEAR); expect(s.freed).toBe(20)
    s.end([], true); expect(s.looping).toBe(true); let close = 0; for (let i = 0; i < 60 * 4; i++) { s.update(1 / 60); close = Math.min(close, ...s.shoal.map(p => p.z)) }
    expect(close).toBeLessThan(-60); expect(s.looping).toBe(false); for (const p of s.shoal) expect(p.z).toBeGreaterThan(0)
    s.rise(riser()); s.over([1]); wait(s, SINK / 2); expect(s.riders.length).toBe(1); wait(s, SINK); expect(s.riders).toEqual([])
  })

  it('a phone that can’t keep up draws fewer of the shoal, and never fewer bubbles', () => {
    const slow = new PopShow({ now: () => 0 }), fine = new PopShow({ now: () => 0 })
    for (const s of [slow, fine]) { s.stock(40); for (let i = 1; i <= 10; i++) s.rise(riser({ id: i })) }
    // One long pause isn't a slow phone.
    fine.update(0.05); wait(fine, 8); expect(fine.tier).toBe(0)
    for (let i = 0; i < 300; i++) slow.update(0.04)
    expect(slow.tier).toBe(CROWD.length - 1); expect(slow.riders.length).toBe(10); expect(slow.freed).toBe(40)
  })

  it('How to play ends each step where its script says, moving or still', () => {
    for (const step of POP_HOWTO) {
      const shots = replay(step), last = shots[shots.length - 1].demo
      let t = 0
      const s = new PopShow({ h: 300, now: () => t }); s.w = 330
      let was: typeof last | null = null
      for (const { demo } of [{ demo: step.start }, ...shots]) { if (demo !== was) follow(s, was, demo); was = demo; for (let i = 0; i < 30; i++) { t += 1000 / 60; s.update(1 / 60) } }
      expect(s.freed, step.caption).toBe(last.bubbles.filter(b => b.st === 'pop').length)
      expect(s.riders.filter(r => r.st === 'live').length).toBe(last.bubbles.filter(b => b.st === 'live').length)
      const { demo: still } = stillShot(step), calm = new PopShow({ h: 300, now: () => 0, calm: true }); calm.w = 330; follow(calm, null, still)
      expect(calm.riders.length).toBe(still.bubbles.filter(b => b.st === 'live').length); expect(calm.sulkers.length).toBe(still.bubbles.filter(b => b.st === 'bad').length); expect(calm.pressers.length).toBe(still.escaped ? 1 : 0)
    }
  })

  it('bubbles are born above the rule card', () => { expect(BORN + SUM_SIZE / 2).toBeLessThan(H - 80) })
})
