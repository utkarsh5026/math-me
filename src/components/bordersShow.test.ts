import { describe, expect, it } from 'vitest'
import { canTrade, cutOff, generate, groups, isWin, LEVELS, partners, solve, swap, won, type Board } from '../lib/borders'
import { BORDERS_HOWTO } from '../lib/bordersHowto'
import { replay } from '../lib/howto'
import { seeded } from '../lib/rng'
import { ALONE, outline, traits, seedOf } from './bordersArt'
import { BordersShow, showHeight, spotAt, type Tell } from './bordersShow'

// The show flies, lands and ices the cake, but the rules decide where every
// square ends up. These tests play whole cakes with no canvas and hold what is
// on the stand against src/lib/borders.ts.

const board = (seed: number, can?: boolean) => generate(LEVELS[seed % 4], seeded(seed), can)
const show = (b: Board, o: { calm?: boolean; told?: Tell[]; enter?: boolean } = {}) => new BordersShow({ votes: b.votes, map: b.start, calm: o.calm, enter: o.enter, tell: e => o.told?.push(e) })
/** Lets a show play until nothing is waiting, and then a moment more for the springs. */
function settle(s: BordersShow, dt = 1 / 30) { for (let i = 0; s.busy; i++) { if (i > 900) throw new Error('it never stops'); s.update(dt) } for (let i = 0; i < 60; i++) s.update(dt) }
/** Every square lies flat in its place, in its winner's icing, with its own fruit on it. */
function stands(s: BordersShow, votes: readonly boolean[], map: readonly number[], why: string) {
  const n = s.n, mine = won(votes, map)
  expect(s.map, why).toEqual(map)
  map.forEach((a, c) => {
    const p = s.pose(c)
    expect(p.gone, why).toBe(false); expect(p.x, why).toBe(0); expect(p.z, why).toBeCloseTo(s.picked === c ? 0.36 : 0, 1); expect(p.tint, why).toBe(mine.includes(a) ? 1 : 0)
    expect(p.fruit.x, why).toBeCloseTo((c % n) + 0.5, 6); expect(p.fruit.y, why).toBeCloseTo(Math.floor(c / n) + 0.56, 6); expect(p.fruit.size, why).toBe(1)
  })
}
const kinds = (told: readonly Tell[]) => told.map(e => e.k)

describe('Borders: the show', () => {
  it('after every trade and undo, the cake is what the rules say, with or without reduced motion', () => {
    for (let seed = 1; seed <= 32; seed++) {
      const b = board(seed), rnd = seeded(seed * 17), told: Tell[] = [], s = show(b, { calm: seed % 3 === 0, told }), past: (readonly number[])[] = []
      let map = b.start
      for (let k = 0; k < 24 && s.state === 'play'; k++) {
        const a = Math.floor(rnd() * map.length), ok = partners(map, a), c = ok.length && rnd() < 0.8 ? ok[Math.floor(rnd() * ok.length)] : Math.floor(rnd() * map.length)
        told.length = 0
        if (rnd() < 0.2) {
          expect(s.undo()).toBe(past.length > 0); map = past.pop() ?? map
          expect(s.map).toEqual(map); settle(s); expect(kinds(told).filter(x => x === 'undo')).toHaveLength(told.length ? 1 : 0)
        } else if (map[a] !== map[c]) {
          const legal = canTrade(map, a, c)
          s.trade(a, c)
          if (legal) { past.push(map); map = swap(map, a, c) }
          // The state is right at once, before anything has landed.
          expect(s.map, `${seed}: ${k}`).toEqual(map); expect(s.state).toBe(isWin(b.votes, map) ? 'won' : 'play')
          settle(s)
          if (legal) { expect(kinds(told).slice(0, 2)).toEqual(['trade', 'land']); expect(told[1]).toEqual({ k: 'land', gain: won(b.votes, map).length - won(b.votes, past.at(-1)!).length }) }
          else expect(told).toEqual([{ k: 'no', loose: cutOff(map, a, c) }])
        }
        if (s.state === 'play') stands(s, b.votes, map, `${seed}: ${k}`)
        expect(s.free).toEqual(map.flatMap((_, x) => (partners(map, x).length ? [x] : [])))
      }
    }
  })

  it('loses nothing when a player is faster than the show, and undo works in mid-air', () => {
    for (let seed = 1; seed <= 24; seed++) {
      const b = board(seed, true), told: Tell[] = [], s = show(b, { told, enter: true })
      let map = b.start
      for (let left = b.par!; left > 0; left--) {
        const [a, c] = solve(b.votes, map)!.first!
        s.update(0.03 * (seed % 5)); s.tap(a); s.tap(c); map = swap(map, a, c); expect(s.map).toEqual(map)
        if (left > 1) { s.update(0.1); expect(s.undo()).toBe(true); s.update(0.02); s.trade(a, c); expect(s.map).toEqual(map) }
      }
      expect(s.state).toBe('won'); expect(s.hist).toHaveLength(b.par!)
      settle(s)
      // Each area berries won stands up once, then the turn, then the end.
      const end = kinds(told).filter(k => k === 'stand' || k === 'home' || k === 'done')
      expect(end).toEqual([...won(b.votes, map).map(() => 'stand'), 'home', 'done'])
      expect(s.undo()).toBe(false); s.tap(0); expect(s.picked).toBeNull()
    }
  })

  it('picking: a tap picks up, a second puts down, a mate is picked instead, and pearls are exactly the legal partners', () => {
    const b = board(6, true), told: Tell[] = [], s = show(b, { told }), mate = b.start.findIndex((a, c) => c > 0 && a === b.start[0])
    s.tap(0); expect(s.picked).toBe(0); expect(s.may).toEqual(partners(b.start, 0)); settle(s); stands(s, b.votes, b.start, 'picked')
    s.tap(mate); expect(s.picked).toBe(mate); expect(s.may).toEqual(partners(b.start, mate))
    s.drag(100, 100); s.letGo(); s.tap(mate); expect(s.picked).toBeNull(); expect(s.may).toEqual([])
    expect(kinds(told)).toEqual(['pick', 'pick', 'drop']); settle(s); stands(s, b.votes, b.start, 'put down')
  })

  it("shows why a cake can't be done: berries line up in groups and the last is one short", () => {
    for (const calm of [false, true]) {
      const b = board(7, false), told: Tell[] = [], s = show(b, { told, calm })
      s.tap(3); s.claim(); settle(s)
      expect(told.filter(e => e.k === 'group')).toEqual([{ k: 'group', i: 0, full: true }, { k: 'group', i: 1, full: true }, { k: 'group', i: 2, full: false }])
      expect(kinds(told).filter(k => k === 'done')).toHaveLength(1)
      groups(b.votes).forEach((g, i) => g.forEach((c, k) => { const f = s.pose(c).fruit; expect(f.z).toBe(0); expect(Math.floor(f.y / (5 / 3))).toBe(i); expect(Math.floor((f.x - 0.5) / (4 / 3))).toBe(k) }))
      b.votes.forEach((berry, c) => { if (!berry) expect(s.pose(c).fruit.size).toBe(0) })
      s.claim(); s.trade(0, 24); expect(s.map).toEqual(b.start)
    }
  })

  it('drops the cake in once, area by area, and a tap during it lands on a finished cake', () => {
    const b = board(5, true), told: Tell[] = [], s = show(b, { told, enter: true })
    s.update(0.05); expect(s.pose(24).z).toBeGreaterThan(1)
    s.tap(0); expect(told.filter(e => e.k === 'arrive')).toHaveLength(b.n); settle(s); stands(s, b.votes, b.start, 'entered')
  })

  it('a tap on a square means that square, at every size, however the stand is turned', () => {
    for (const seed of [4, 5]) for (const w of [280, 358, 440]) {
      const b = board(seed, true), s = show(b), h = showHeight(w)
      s.frame(w, h)
      b.start.forEach((_, c) => { const q = spotAt(b.n, c); expect(s.cellAt((q.left / 100) * w, (q.top / 100) * h), `${w}: ${c}`).toBe(c); expect(q.left > 0 && q.left < 100 && q.top > 0 && q.top < 100).toBe(true) })
      expect(s.cellAt(2, h - 2)).toBe(-1)
      // Turned right round, the first square is where the last one was. Let go, and it comes back.
      s.turn(0.5); s.turn(0.5); s.update(1 / 60); s.turn(-0.5); s.turn(-0.5); s.turn(1); s.update(1 / 60)
      const q = spotAt(b.n, 0); expect(s.cellAt((q.left / 100) * w, (q.top / 100) * h)).toBe(b.n ** 2 - 1)
      s.turn(null); for (let i = 0; i < 200; i++) s.update(1 / 60)
      expect(s.cellAt((q.left / 100) * w, (q.top / 100) * h)).toBe(0)
    }
  })

  it('rests with reduced motion once it has settled, and only then', () => {
    const b = board(5, true), s = show(b, { calm: true })
    settle(s); expect(s.resting).toBe(true)
    const [a, c] = solve(b.votes, b.start)!.first!
    s.trade(a, c); expect(s.resting).toBe(false); settle(s); expect(s.resting).toBe(true)
    const busy = show(b); settle(busy); expect(busy.resting).toBe(false)
  })

  it('feels only what anyone can see: how its own area is going', () => {
    const b: Board = { level: 'Learn', n: 3, votes: [...'110100000'].map(x => x === '1'), start: [0, 0, 0, 1, 1, 1, 2, 2, 2], par: 1 }, s = show(b)
    expect([0, 1, 2, 3, 4, 6].map(c => s.feel(c))).toEqual(['glad', 'glad', 'hope', 'hope', 'glad', 'glad'])
  })

  it('How to play ends where its script says', () => {
    for (const step of BORDERS_HOWTO) {
      const s = new BordersShow({ votes: step.votes, map: step.start.map }), end = replay(step)
      end.slice(1).forEach((x, k) => {
        const was = end[k].demo
        if (x.demo.trades > was.trades) { const [a, c] = x.demo.map.flatMap((v, i) => (v !== was.map[i] ? [i] : [])); s.trade(a, c) } else if (x.demo.proved && !was.proved) s.claim()
        s.update(0.2)
      })
      settle(s); expect(s.map).toEqual(end.at(-1)!.demo.map); expect(s.state).toBe(end.at(-1)!.demo.won ? 'won' : end.at(-1)!.demo.proved ? 'cant' : 'play')
    }
    expect(new BordersShow({ votes: BORDERS_HOWTO[2].votes, map: BORDERS_HOWTO[2].start.map, calm: true, pose: 'cant' }).state).toBe('cant')
  })
})

describe('Borders: the pieces', () => {
  it('two squares of one area meet with no gap, and a square on its own is cut on every side', () => {
    expect(ALONE.every(([, , wall]) => wall)).toBe(true)
    // Joined on the right: its outline reaches the full half on that side, and nowhere else.
    const right = outline([true, false, true, true], [false, false, false, false]), xs = right.map(p => p[0]), ys = right.map(p => p[1])
    expect(Math.max(...xs)).toBe(0.5); expect(Math.min(...xs)).toBeGreaterThan(-0.5); expect(Math.min(...ys)).toBeGreaterThan(-0.5); expect(Math.max(...ys)).toBeLessThan(0.5)
    // Joined all round but with a corner missing, only that corner is cut.
    expect(outline([false, false, false, false], [false, true, false, false]).filter(p => p[2])).toHaveLength(2)
  })
  it('gives neighbours different faces', () => {
    for (const berry of [true, false]) expect(new Set(Array.from({ length: 25 }, (_, c) => JSON.stringify(traits(seedOf(c, berry))))).size).toBeGreaterThan(12)
  })
})
