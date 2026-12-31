import { describe, expect, it } from 'vitest'
import { dealRun, layCard, lineState, PERKS, type Hand, type PerkId, type Placed } from '../lib/deckrun'
import { DECKRUN_HOWTO } from '../lib/deckrunHowto'
import { replay } from '../lib/howto'
import { seeded } from '../lib/rng'
import { DeckShow, showHeight, type Options, type Tell } from './deckrunShow'

// The table throws, squashes and counts the cards, but the rules decide what
// is on the line and what it scores. These tests play whole rounds with no
// canvas and hold everything on the table against src/lib/deckrun.ts.

interface Pos { x: number; y: number; z: number; flip: number; spin: number; lean: number; s: number }
interface Piece { kind: 'num' | 'op'; i: number; face: number; v?: number; at: string; slot: number; p: Pos; j: number; fl: unknown; got: { s: string } | null; seals: { s: string }[] }
/** What is on the table (the show keeps it to itself, so look at it as data). */
const inside = (s: DeckShow) => s as unknown as { pieces: Piece[]; miss: Piece[]; goal(q: Piece): Pos; shown: number; towers: { h: number }[]; pi: { z: number }; hat: unknown; dance: boolean; bits: { bits: unknown[] }; clock: { shake: number } }
const run = (s: DeckShow, sec: number, dt = 1 / 60) => { for (let t = 0; t < sec; t += dt) s.update(dt) }
const make = (hand: Hand, o: Partial<Options> & { told?: Tell[] } = {}) => new DeckShow({ hand, perks: new Set(), quick: true, ...o, tell: e => o.told?.push(e) })
const deal = (seed: number) => { const rng = seeded(seed); return { rng, hand: dealRun(rng).hands[seed % 5], perks: new Set<PerkId>(PERKS.filter(() => rng() < 0.3).map(p => p.id)) } }
const kinds = (told: Tell[], k: Tell['k']) => told.filter(e => e.k === k).length

/** Every line of a hand that lands on the target, worst first. */
function lines(hand: Hand, perks: ReadonlySet<PerkId>) {
  const out: { points: number; line: Placed[] }[] = []
  const go = (line: Placed[]) => {
    const st = lineState(hand, line, perks)
    if (st.exact) out.push({ points: st.points, line })
    hand.nums.forEach((_, i) => { const n = layCard(hand, line, perks, { kind: 'num', i }); if (Array.isArray(n)) go(n) })
    hand.ops.forEach((_, i) => { const n = layCard(hand, line, perks, { kind: 'op', i }); if (Array.isArray(n)) go(n) })
  }
  go([]); return out.sort((a, b) => a.points - b.points)
}
const lay = (s: DeckShow, line: readonly Placed[]) => { for (const c of line) expect(s.lay(c.kind, c.i)).toBe('ok') }
const none = new Set<PerkId>()

/** Every card stands where it belongs: the line in order from left to right, the rest in the hand. */
function stands(s: DeckShow, line: readonly Placed[], why: string) {
  run(s, 1.5)
  const { pieces } = inside(s), on = pieces.filter(q => q.at === 'line').sort((a, b) => a.p.x - b.p.x)
  expect(on.map(q => `${q.kind}${q.i}`), why).toEqual(line.map(c => `${c.kind}${c.i}`))
  expect(pieces.filter(q => q.at === 'hand').length, why).toBe(8 - line.length)
  for (const q of pieces) { const g = inside(s).goal(q); expect(q.fl, why).toBeNull(); for (const k of ['x', 'y', 'spin', 'flip'] as const) expect(q.p[k], `${why} ${q.kind}${q.i} ${k}`).toBeCloseTo(g[k], 1) }
}

describe("Deck Run's table", () => {
  it('after any taps at any speed, the line on the table is the one the rules say', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const { rng, hand, perks } = deal(seed), told: Tell[] = [], calm = seed % 4 === 0, s = make(hand, { perks, calm, quick: seed % 3 > 0, told })
      let line: Placed[] = [], refused = 0
      for (let k = 0; k < 24; k++) {
        if (rng() < 0.15) { expect(s.undo()).toBe(line.length > 0); line = line.slice(0, -1) } else {
          const kind = rng() < 0.6 ? 'num' : 'op', i = Math.floor(rng() * (kind === 'num' ? 5 : 3)), v = kind === 'num' && hand.nums[i] === 7 && perks.has('wild7') ? 1 + Math.floor(rng() * 10) : undefined
          const want = layCard(hand, line, perks, { kind, i }, v), got = s.lay(kind, i, v)
          if (Array.isArray(want)) { line = want; expect(got).toBe('ok') } else { refused++; expect(got).toBe(want) }
        }
        // It is right at once, before anything has moved.
        expect(s.line).toEqual(line)
        if (rng() < 0.6) run(s, rng() * 0.4)
        for (const q of inside(s).pieces) expect(Number.isFinite(q.p.x + q.p.y + q.p.z) && q.p.z > -0.01 && q.p.z < 8, `${seed}`).toBe(true)
      }
      // Every refusal is answered, each with its own reason.
      expect(kinds(told, 'order') + kinds(told, 'used') + kinds(told, 'no')).toBe(refused)
      if (!lineState(hand, line, perks).exact) stands(s, line, `${seed}`)
    }
  })

  it('counts a line card by card to exactly its points, once', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const { hand, perks } = deal(seed), all = lines(hand, perks), pick = all[(seed * 7) % all.length], told: Tell[] = [], calm = seed % 5 === 0, s = make(hand, { perks, calm, told })
      lay(s, pick.line); expect(s.bank()).toBe(true); expect(s.bank()).toBe(false); expect(s.lay('num', 0)).toBe('used'); expect(s.undo()).toBe(false)
      let was = 0
      for (let t = 0; s.state !== 'done'; t += 1 / 60) { if (t > 3) throw new Error('it never ends'); s.update(1 / 60); expect(inside(s).shown).toBeGreaterThanOrEqual(was); was = inside(s).shown }
      expect(inside(s).shown).toBe(pick.points); expect(s.points).toBe(pick.points)
      const scores = told.filter(e => e.k === 'score')
      expect(scores.map(e => e.i)).toEqual(pick.line.map((_, i) => i))
      expect(scores.reduce((a, e) => a + e.points, 0) + (kinds(told, 'bonus') ? 25 : 0)).toBe(pick.points)
      const par = pick.points === s.par.points
      expect([kinds(told, 'done'), kinds(told, 'par'), kinds(told, 'short')]).toEqual([1, +par, +!par])
      run(s, 2)
      // Pi stands on the tower, as high as the line got, and the bell hangs at par.
      expect(inside(s).pi.z).toBeCloseTo((pick.points / s.par.points) * 5.6, 1)
      expect(inside(s).towers.reduce((a, q) => a + q.h, 0)).toBe(pick.points)
      const { miss } = inside(s)
      expect(miss.length).toBe(par ? 0 : s.par.faces.length * 2 - 1)
      expect(s.turn()).toBe(!par); expect(s.turn()).toBe(false); run(s, 1.5)
      expect(kinds(told, 'turn')).toBe(miss.length)
      expect(miss.filter(q => q.kind === 'num').map(q => q.v)).toEqual(par ? [] : s.par.nums)
      for (const q of miss) expect(Math.cos(q.p.flip)).toBeCloseTo(1, 2)
    }
  })

  it('counts any line in under 1.2 seconds, and a tap finishes it at once', () => {
    const longest: Record<number, number> = {}
    for (let seed = 1; seed <= 30; seed++) {
      const { hand } = deal(seed)
      for (const perks of [none, new Set<PerkId>(['allin'])]) for (const { line, points } of lines(hand, perks).filter((_, i, a) => i === 0 || i === a.length - 1)) {
        const s = make(hand, { perks }); lay(s, line); s.bank()
        let t = 0; while (s.state !== 'done') { s.update(1 / 60); t += 1 / 60 }
        longest[line.length] = Math.max(longest[line.length] ?? 0, t)
        for (const wait of [0, 0.35, 0.6]) {
          const told: Tell[] = [], q = make(hand, { perks, told }); lay(q, line); q.bank(); run(q, wait)
          if (q.state === 'done') continue
          expect(q.finish()).toBe(true); expect(q.state).toBe('done'); expect(inside(q).shown).toBe(points); expect(kinds(told, 'done')).toBe(1); expect(q.finish()).toBe(false)
          run(q, 1); expect(inside(q).shown).toBe(points); expect(kinds(told, 'done')).toBe(1)
          expect(inside(q).pieces.filter(p => p.at === 'line').every(p => p.got)).toBe(true)
        }
      }
    }
    expect(longest[5]).toBeLessThan(1.2)
    // All seven cards and the All in jump take the longest there is.
    expect(Math.max(...Object.values(longest))).toBeLessThan(1.4)
  })

  it('a pass shows what was there, face down until it is turned', () => {
    const { hand } = deal(3), told: Tell[] = [], s = make(hand, { told })
    s.lay('num', 0); expect(s.pass()).toBe(true); expect(s.pass()).toBe(false)
    expect(s.state).toBe('done'); expect(s.points).toBe(0); run(s, 2)
    expect(inside(s).miss.length).toBeGreaterThan(2)
    for (const q of inside(s).miss) expect(Math.cos(q.p.flip)).toBeCloseTo(-1, 2)
    expect(inside(s).pi.z).toBeCloseTo(0, 1); expect(kinds(told, 'done')).toBe(1)
  })

  it('gives every card in the hand its own place to tap, inside the canvas', () => {
    const at = (kind: 'num' | 'op', i: number) => { const p = DeckShow.spot(kind, i); return { l: parseFloat(p.left), t: parseFloat(p.top), w: parseFloat(p.width), h: parseFloat(p.height) } }
    for (const [kind, n] of [['num', 5], ['op', 3]] as const) {
      const all = Array.from({ length: n }, (_, i) => at(kind, i))
      all.forEach((p, i) => {
        expect(p.l).toBeGreaterThanOrEqual(-1); expect(p.l + p.w).toBeLessThanOrEqual(101); expect(p.t + p.h).toBeLessThan(100)
        // At least 44 pixels each way on a 336 pixel wide canvas, the narrowest phone.
        expect((p.w / 100) * 336).toBeGreaterThan(44); expect((p.h / 100) * showHeight(336)).toBeGreaterThan(44)
        if (i) expect(all[i - 1].l + all[i - 1].w).toBeLessThanOrEqual(p.l + 1)
      })
    }
    expect(at('num', 0).t + at('num', 0).h).toBeLessThan(at('op', 0).t + 3)
  })

  it('plays the How to play as it is written', () => {
    for (const st of DECKRUN_HOWTO) {
      const s = make(st.start.deal)
      for (const { demo } of replay(st)) { for (const c of demo.line.slice(s.line.length)) s.lay(c.kind, c.i); if (demo.banked && s.state === 'play') expect(s.bank()).toBe(true); run(s, 0.3) }
      expect(s.line).toEqual(replay(st).at(-1)!.demo.line)
    }
  })

  it('with reduced motion nothing hops, shakes, flies off or freezes', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { hand } = deal(seed), all = lines(hand, none), s = make(hand, { calm: true, quick: false }), at = inside(s), quiet = () => { expect(at.pieces.every(q => q.j === 0)).toBe(true); expect(at.bits.bits.length).toBe(0); expect(at.clock.shake).toBe(0); expect(at.hat).toBeNull(); expect(at.dance).toBe(false) }
      expect(s.busy).toBe(false)
      for (const c of all[seed % 2 ? 0 : all.length - 1].line) { s.lay(c.kind, c.i); run(s, 0.05); quiet() }
      s.lay('num', 0); s.bank(); for (let i = 0; i < 200; i++) { s.update(1 / 60); quiet() }
      s.turn(); run(s, 3); quiet()
      expect(s.resting).toBe(true)
    }
  })
})
