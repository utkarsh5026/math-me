import { describe, expect, it } from 'vitest'
import { replay } from '../lib/howto'
import { check, CROSS, edgeCount, edgeEnds, generate, hEdge, LEVELS, LINE, loopOf, randomRegion, UNKNOWN, vEdge, type Board, type Level } from '../lib/loop'
import { LOOP_HOWTO } from '../lib/loopHowto'
import { seeded, type Rng } from '../lib/rng'
import { K, Rope, S, STRAY } from './loopRope'
import { LoopShow, type Tell } from './loopShow'

// The show swings rope and throws sweets about, but it decides nothing. These
// tests play it with no canvas and hold it against what the rules said.

/** A few boards for each level: making one is the slow part. */
const boards: Record<Level, Board[]> = Object.fromEntries(LEVELS.map(l => { const r = seeded(l.length * 7); return [l, Array.from({ length: l === 'Medium' ? 4 : 8 }, () => generate(l, r))] })) as Record<Level, Board[]>
const deal = (rng: Rng, level = LEVELS[Math.floor(rng() * LEVELS.length)]) => boards[level][Math.floor(rng() * boards[level].length)]

type Move = { e: number; from: number }
/** A loop as moves, in the order a finger draws it. */
function trace(b: Board, loop: readonly boolean[]): Move[] {
  const path = check(b, loop.map(v => (v ? LINE : UNKNOWN))).path
  return path.map(([r, c], i) => { const [y, x] = path[(i + 1) % path.length]; return { e: r === y ? hEdge(b.w, r, Math.min(c, x)) : vEdge(b.w, b.h, Math.min(r, y), c), from: r * (b.w + 1) + c } })
}
/** A closed loop that some sweets disagree with. */
function wrong(b: Board, rng: Rng): Move[] {
  for (;;) { const loop = loopOf(b.w, b.h, randomRegion(b.w, b.h, rng, 0.3)); if (!check(b, loop.map(v => (v ? LINE : UNKNOWN))).solved) return trace(b, loop) }
}
/** The page's part: it asks the rules and hands the answer to the show. */
function play(b: { w: number; h: number; clues: (number | null)[] }, calm = false, seed = 1) {
  const told: Tell[] = [], show = new LoopShow({ ...b, calm, dice: seeded(seed), tell: t => told.push(t) }), marks = new Int8Array(edgeCount(b.w, b.h)), from = new Int16Array(marks.length).fill(-1)
  return {
    told, show, marks,
    put(e: number, v: number, dot = -1, stars = 3) { marks[e] = v; from[e] = v === LINE ? dot : -1; show.sync(marks, from, check(b, marks), stars) },
    run(sec: number, each?: () => void) { for (let t = 0; t < sec; t += 1 / 60) { show.update(1 / 60); each?.() } },
    count: (k: Tell['k']) => told.filter(t => t.k === k).length,
  }
}
/** How far the rope is off its lines. */
function off(r: Rope) {
  let most = 0
  for (let e = 0; e < r.E; e++) if (r.on[e]) for (let k = 0; k <= K; k++) { const i = r.bead(e, k); most = Math.max(most, Math.hypot(r.x[i] - r.hx[i], r.y[i] - r.hy[i])) }
  return most
}

describe('Loop: the rope', () => {
  it('is the board at once however fast you go, never strays far, and comes back to straight lines', () => {
    const rng = seeded(5)
    for (const calm of [false, true]) for (let n = 0; n < 40; n++) {
      const b = deal(rng), g = play(b, calm), r = g.show.rope
      for (let q = 0; q < 50 && g.show.state !== 'won'; q++) {
        const e = Math.floor(rng() * r.E), ends = edgeEnds(b.w, b.h, e)[rng() < 0.5 ? 0 : 1]
        g.put(e, [UNKNOWN, LINE, LINE, CROSS][Math.floor(rng() * 4)], ends[0] * (b.w + 1) + ends[1])
        expect(Array.from(r.on)).toEqual(Array.from(g.marks, v => +(v === LINE)))
        g.run(rng() * 0.15, () => expect(off(r)).toBeLessThanOrEqual(calm ? 1e-3 : STRAY))
      }
      let t = 0
      while (!r.still) { expect(t += 1 / 60).toBeLessThan(2); g.show.update(1 / 60) }
      if (g.show.state !== 'play') continue
      // Only a last piece with a loose end may still move.
      for (let e = 0; e < r.E; e++) if (r.on[e] && r.dotsOf(e).every(d => r.deg[d] > 1)) for (let k = 0; k <= K; k++) { const i = r.bead(e, k); expect([r.x[i], r.y[i]]).toEqual([r.hx[i], r.hy[i]]) }
    }
  })

  it('moves the same whatever the numbers and the answer are, so a loose end is never a hint', () => {
    const rng = seeded(11)
    let seen = 0
    for (let n = 0; n < 40; n++) {
      const a = deal(rng, 'Easy'), b = deal(rng, 'Easy'), moves = trace(a, a.loop).slice(0, 1 + Math.floor(rng() * 7))
      const all = [play(a), play(b, false, 9), play({ w: a.w, h: a.h, clues: a.clues.map(() => null) })], [A, B, C] = all.map(g => g.show.rope)
      for (const m of moves) for (const g of all) { g.put(m.e, LINE, m.from); g.run(0.1) }
      if (all.some(g => g.show.state !== 'play')) continue
      for (let f = 0; f < 200; f++) { for (const g of all) g.show.update(1 / 60); for (const r of [B, C]) { expect(r.x).toEqual(A.x); expect(r.y).toEqual(A.y); expect(r.slip).toEqual(A.slip) } }
      seen++
    }
    expect(seen).toBeGreaterThan(20)
  })

  it('a loose end wriggles as much to one side as to the other, the same in every place, and its tip stays put', () => {
    const sizes = new Set<string>()
    for (let e = 0; e < edgeCount(3, 3); e++) for (const end of [0, 1] as const) {
      const r = new Rope(3, 3), marks = new Int8Array(r.E), from = new Int16Array(r.E)
      marks[e] = LINE; from[e] = r.dotsOf(e)[end]; r.set(marks, from)
      for (let i = 0; i < 120; i++) r.update(1 / 60)
      let most = 0, sum = 0
      for (let i = 0; i < 162; i++) {
        r.update(1 / 60)
        for (let k = 1; k < K; k++) { const j = r.bead(e, k), d = r.x[j] - r.hx[j] + r.y[j] - r.hy[j]; most = Math.max(most, Math.abs(d)); sum += d }
        for (const d of r.dotsOf(e)) expect([r.x[d], r.y[d]]).toEqual([r.hx[d], r.hy[d]])
      }
      sizes.add(most.toFixed(1)); expect(Math.abs(sum / 162)).toBeLessThan(0.01)
    }
    expect(sizes.size).toBe(1); expect(+[...sizes][0]).toBeGreaterThan(1)
  })
})

describe('Loop: the show', () => {
  it('a loop drawn one piece a frame is all heard, and ends with a candy in every square the answer has inside', () => {
    const rng = seeded(21)
    for (const calm of [false, true]) for (let n = 0; n < 24; n++) for (const stars of [1, 2, 3]) {
      const b = deal(rng), g = play(b, calm), moves = trace(b, b.loop)
      for (const m of moves) { g.put(m.e, LINE, m.from, stars); g.show.update(1 / 60) }
      expect(g.show.state).toBe('won')
      let t = 0
      while (!g.show.over) { expect(t += 1 / 60).toBeLessThan(3.2); g.show.update(1 / 60) }
      expect(g.count('lay')).toBe(moves.length); expect(g.count('sour')).toBe(0)
      expect(['hit', 'thud', 'done'].map(k => g.count(k as Tell['k']))).toEqual([1, calm ? 0 : 1, 1])
      // Full marks goes round twice.
      expect(g.count('zip')).toBe(stars === 3 && !calm ? 2 : 1)
      expect(g.show.cells.map(c => c.i)).toEqual(b.inside.flatMap((v, i) => (v ? [i] : [])))
      expect(g.show.cells.every(c => c.candy && c.show === 1)).toBe(true)
    }
  })

  it('a tap hurries the ending, and never skips a part of it', () => {
    const b = boards.Easy[0], time = (hurry: boolean) => { const g = play(b); for (const m of trace(b, b.loop)) g.put(m.e, LINE, m.from); if (hurry) g.show.hurry(); let t = 0; while (!g.show.over) { g.show.update(1 / 60); t += 1 / 60 } return [t, g.told.map(x => x.k).join()] as const }
    const [slow, all] = time(false), [fast, same] = time(true)
    expect(fast).toBeLessThan(slow * 0.6); expect(same).toBe(all)
  })

  it('a wrong loop turns sour once, every unhappy sweet spits once, and opening it stops all of it at any moment', () => {
    const rng = seeded(31)
    for (let n = 0; n < 120; n++) {
      const calm = n % 5 === 0, b = deal(rng), g = play(b, calm, n), moves = wrong(b, rng)
      for (const m of moves) g.put(m.e, LINE, m.from)
      expect([g.show.state, g.count('sour'), g.count('hit')]).toEqual(['sour', 1, 0])
      const cross = g.show.sweets.filter(s => s.state !== 'met').length
      if (n % 2) { g.run(3); if (!calm) expect(g.count('spit')).toBe(cross); const r = g.show.rope; for (let e = 0; e < r.E; e++) if (r.on[e]) for (let k = 0; k <= K; k++) expect(r.sour[r.bead(e, k)]).toBe(1) }
      else g.run(rng() * 1.3)
      g.put(moves[2].e, UNKNOWN)
      const spits = g.count('spit')
      expect(g.show.state).toBe('play'); expect(g.show.rope.sour.every(v => v === 0)).toBe(true)
      g.run(2)
      expect(g.count('spit')).toBe(spits); expect(g.show.sweets.every(s => s.puff === 0 && s.z === 0)).toBe(true)
      g.put(moves[2].e, LINE, moves[2].from); expect(g.count('sour')).toBe(2)
    }
  })

  it('says what each move did: rope, ✕, taken up, a sweet happy, a sweet with too many', () => {
    const g = play({ w: 2, h: 2, clues: [1, null, null, null] })
    const last = () => g.told.splice(0).map(t => t.k)
    g.put(0, LINE, 0); expect(last()).toEqual(['lay', 'met'])
    g.put(hEdge(2, 1, 0), LINE, 3); expect(last()).toEqual(['lay', 'over'])
    g.put(hEdge(2, 1, 0), CROSS); expect(last()).toEqual(['cross', 'met'])
    g.put(5, CROSS); expect(last()).toEqual(['cross'])
    g.put(5, UNKNOWN); expect(last()).toEqual(['up'])
  })

  it('a board that is already part drawn is laid out in silence', () => {
    const b = boards.Easy[1], told: Tell[] = [], s = new LoopShow({ ...b, tell: t => told.push(t) }), marks = b.loop.map((v, e) => (v && e % 3 ? LINE : UNKNOWN))
    s.begin(marks, undefined, check(b, marks))
    expect(told).toEqual([]); expect(Array.from(s.rope.on)).toEqual(marks.map(v => +(v === LINE)))
    s.update(1 / 60); expect(s.rope.still).toBe(true); expect(s.sweets.every(x => x.z === 0 && x.q === 0)).toBe(true)
  })

  it('rests between blinks, and always wakes for a move', () => {
    const b = boards.Easy[2], g = play(b), draw = () => { (g.show as unknown as { painted: string; pose(): string }).painted = (g.show as unknown as { pose(): string }).pose() }
    g.run(1); draw(); g.show.update(1 / 60)
    let still = 0
    g.run(5, () => { if (g.show.resting) still++; else draw() })
    expect(still).toBeGreaterThan(200)
    g.put(trace(b, b.loop)[0].e, LINE); g.show.update(1 / 60)
    expect(g.show.resting).toBe(false)
  })

  it('How to play ends as its script says', () => {
    for (const step of LOOP_HOWTO) {
      const b = step.board, shots = replay(step), g = play(b)
      for (const { demo } of shots) { demo.marks.forEach((v, e) => { g.marks[e] = v }); g.show.sync(g.marks, undefined, check(b, g.marks), 2); g.run(0.4) }
      expect(g.show.state).toBe(shots[shots.length - 1].demo.won ? 'won' : 'play')
      g.run(3); if (g.show.state === 'won') expect(g.show.over).toBe(true)
    }
  })

  it('leaves room: the furthest a piece of rope can swing never reaches a sweet', () => {
    expect(S / 2 - 14 - 5 - STRAY).toBeGreaterThan(5)
  })
})
