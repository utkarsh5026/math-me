import { describe, expect, it } from 'vitest'
import { SIZE, type Pt } from './untangle'
import {
  addBall, B, bandAt, bandReach, dropBall, FREE_NETS, isOut, MOST, nearest, OUT, REACH, reachOf, release, roomAt, speedOf, stepAt, STEP, strummed, THROW, tick, TOP, world,
  type Bump, type World,
} from './untangleFree'
import { seeded } from './rng'
import { PARTS } from './untangleGroove'

const second = Math.round(1 / STEP)
const far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const NONE = new Map<number, Pt>()
const spots = (w: World) => w.balls.map(b => ({ x: b.x, y: b.y }))
const onBoard = (w: World) => w.balls.every(b => [b.x, b.y].every(k => Number.isFinite(k) && k >= B && k <= SIZE - B))
/** Runs `steps` steps; with `path`, ball i follows it (0 to 1). Returns every hit. */
function run(w: World, steps: number, i = -1, path?: (u: number) => Pt) {
  const bumps: Bump[] = []
  for (let k = 1; k <= steps; k++) { tick(w, path ? new Map([[i, path(k / steps)]]) : NONE, bumps); if (!onBoard(w)) throw new Error('left the board') }
  return bumps
}
const slide = (a: Pt, b: Pt) => (u: number) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u })

describe('untangle free play: the networks', () => {
  it('are whole: real bands, none twice, every ball on two or more, on the board and well apart', () => {
    for (const { edges, home } of FREE_NETS) {
      expect(new Set(edges.map(([u, v]) => `${u}-${v}`)).size).toBe(edges.length)
      expect(home.length).toBeLessThanOrEqual(MOST)
      for (const [u, v] of edges) { expect(u).toBeLessThan(v); expect(v).toBeLessThan(home.length) }
      home.forEach((p, i) => {
        expect(edges.filter(e => e.includes(i)).length).toBeGreaterThanOrEqual(2)
        home.slice(i + 1).forEach(q => expect(far(p, q)).toBeGreaterThan(2 * B))
      })
      expect(onBoard(world({ edges, home }))).toBe(true)
    }
  })

  it('starts with three balls and room to add one where the hint is', () => {
    const w = world(FREE_NETS[0])
    expect(w.balls.length).toBe(3)
    expect(roomAt(w, { x: 800, y: 800 })).toBe(true)
    expect(roomAt(w, w.balls[0])).toBe(false)
  })
})

describe('untangle free play: nothing to wait for', () => {
  it('starts in place and stays there', () => {
    for (const net of FREE_NETS) {
      const w = world(net), was = spots(w)
      expect(run(w, second)).toEqual([])
      expect(spots(w)).toEqual(was)
    }
  })

  it('leaves a ball exactly where it is put down, with every other ball still within half a second', () => {
    for (const net of FREE_NETS) for (const secs of [0.4, 1.2]) {
      const w = world(net), to = { x: 150, y: 850 }
      run(w, secs * second, 0, slide(spots(w)[0], to))
      run(w, 0.1 * second, 0, () => to)
      expect(release(w, 0)).toBe(0)
      run(w, 0.5 * second)
      const then = spots(w)
      run(w, second)
      expect(far(w.balls[0], to)).toBeLessThan(2 * B)
      w.balls.forEach((b, i) => expect(far(b, then[i])).toBeLessThan(1))
    }
  })

  it('throws a ball that is let go on the move: it flies on, bounces, and is slow enough to catch within a second', () => {
    for (const net of FREE_NETS) {
      const w = world(net), a = spots(w)[1]
      run(w, 0.1 * second, 1, slide(a, { x: 500, y: 500 }))
      const v = release(w, 1)
      expect(v).toBeGreaterThan(THROW)
      expect(v).toBeLessThanOrEqual(3400)
      const from = { ...w.balls[1] }
      run(w, 0.05 * second)
      expect(far(w.balls[1], from)).toBeGreaterThan(30)
      run(w, 1.2 * second)
      for (const b of w.balls) expect(speedOf(b)).toBeLessThan(400)
    }
  })

  it('picks up the nearest ball in reach, where it is or where it just was, but not one already held', () => {
    const w = world(FREE_NETS[0]), [a] = spots(w)
    expect(nearest(w, { x: a.x + REACH - 5, y: a.y }, [], NONE)).toBe(0)
    expect(nearest(w, { x: a.x - REACH - 5, y: a.y }, [], NONE)).toBe(-1)
    expect(nearest(w, { x: 100, y: 900 }, [{ x: 100, y: 890 }], NONE)).toBe(0)
    expect(nearest(w, a, [], new Map([[0, a]]))).toBe(-1)
  })

  it('tugs the others along when a ball is yanked, and stops at the edge', () => {
    const w = world(FREE_NETS[1]), was = spots(w)
    run(w, 0.3 * second, 0, slide(was[0], { x: 5000, y: 5000 }))
    expect(w.balls[0].x).toBe(SIZE - B - 6)
    expect(w.balls.slice(1).some((b, i) => far(b, was[i + 1]) > 40)).toBe(true)
  })
})

describe('untangle free play: balls are solid', () => {
  it('bounces off the edge, and says what was hit and which way is out', () => {
    const w = world(FREE_NETS[0]), b = w.balls[0]
    b.vx = -3000; b.vy = 0
    const [hit] = run(w, 0.3 * second).filter(h => h.i === 0 && h.j === -1)
    expect(hit).toMatchObject({ j: -1, x: 1, y: 0 })
    expect(hit.force).toBeGreaterThan(500)
    const v = world(FREE_NETS[0])
    v.balls[1].vy = -3000
    expect(run(v, 0.3 * second).some(h => h.j === -1 && h.y === 1)).toBe(true)
  })

  it('keeps balls from sitting on each other, and a held one pushes without giving way', () => {
    const w = world(FREE_NETS[0]), to = spots(w)[1]
    const bumps = run(w, 0.5 * second, 0, slide(spots(w)[0], to))
    expect(bumps.some(h => h.i === 0 && h.j === 1)).toBe(true)
    expect(far(w.balls[0], to)).toBeLessThan(0.001)
    expect(far(w.balls[0], w.balls[1])).toBeGreaterThan(2 * B - 1)
    // Two fingers can hold two balls in one spot, and two free ones there come apart.
    const both = new Map([[0, to], [1, to]])
    for (let k = 0; k < 20; k++) tick(w, both, [])
    expect(far(w.balls[0], w.balls[1])).toBe(0)
    for (const b of w.balls) b.vx = b.vy = 0
    run(w, second)
    expect(far(w.balls[0], w.balls[1])).toBeGreaterThan(2 * B - 1)
  })
})

describe('untangle free play: adding and popping', () => {
  it('joins a new ball to the two nearest and gives it the next instrument', () => {
    const w = world(FREE_NETS[0]), i = addBall(w, { x: 900, y: 60 })
    expect(i).toBe(3)
    expect(w.bands.slice(-2).map(s => [s.a, s.b])).toEqual([[3, 1], [3, 0]])
    expect(w.balls.map(b => b.part)).toEqual([0, 1, 2, 3])
    expect(onBoard(w)).toBe(true)
  })

  it('pops a ball with its bands, frees its instrument for the next, and leaves nobody alone', () => {
    const w = world(FREE_NETS[0])
    addBall(w, { x: 850, y: 850 })
    dropBall(w, 1)
    expect(w.balls.map(b => b.part)).toEqual([0, 2, 3])
    addBall(w, { x: 100, y: 900 })
    expect(w.balls.map(b => b.part)).toEqual([0, 2, 3, 1])
    while (w.balls.length > 2) dropBall(w, 0)
    expect(w.bands.length).toBe(1)
    dropBall(w, 0)
    expect(w.bands).toEqual([])
    expect(reachOf(w, 0)).toBe(0.4)
  })

  it('stays whole through a long, wild game', () => {
    const rnd = seeded(5), w = world(FREE_NETS[1]), any = () => ({ x: rnd() * 1400 - 200, y: rnd() * 1400 - 200 })
    for (let n = 0; n < 250; n++) {
      if (rnd() < 0.35 && w.balls.length < MOST) addBall(w, any())
      else if (rnd() < 0.4 && w.balls.length > 2) dropBall(w, Math.floor(rnd() * w.balls.length))
      const held = new Map([[Math.floor(rnd() * w.balls.length), any()], [Math.floor(rnd() * w.balls.length), any()]])
      for (let k = 0; k < 20; k++) tick(w, held, [])
      for (const i of held.keys()) release(w, i)
      run(w, 20)
      const ids = [...w.balls.map(b => b.id)], parts = w.balls.map(b => b.part)
      expect(new Set(ids).size).toBe(ids.length)
      expect(new Set(parts).size).toBe(parts.length)
      expect(Math.max(...parts)).toBeLessThan(PARTS.length)
      w.balls.forEach((_, i) => expect(w.bands.some(s => s.a === i || s.b === i)).toBe(true))
      for (const s of w.bands) { expect(s.a).not.toBe(s.b); expect(w.balls[s.a] && w.balls[s.b]).toBeTruthy() }
    }
  })

  it('pops only well outside the board', () => {
    expect(isOut({ x: 500, y: 1000 + OUT - 1 })).toBe(false)
    for (const p of [{ x: 500, y: 1000 + OUT + 1 }, { x: 500, y: -OUT - 1 }, { x: -OUT - 1, y: 0 }, { x: 1000 + OUT + 1, y: 0 }]) expect(isOut(p)).toBe(true)
  })
})

describe('untangle free play: the bands as strings', () => {
  it('finds the bands a swipe crosses and the one under a tap', () => {
    const w = world(FREE_NETS[0])
    expect(strummed(w, { x: 470, y: 100 }, { x: 470, y: 420 })).toEqual([0])
    expect(strummed(w, { x: 100, y: 450 }, { x: 900, y: 450 })).toEqual([1, 2])
    const [a, b] = w.balls
    expect(bandAt(w, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + 10 })).toBe(0)
    expect(bandAt(w, { x: 900, y: 900 })).toBe(-1)
  })

  it('plays higher the further a ball is stretched, from the bottom of the scale to the top', () => {
    const w = world(FREE_NETS[0])
    let last = -1
    for (const y of [330, 500, 700, 900]) { w.balls[1].x = 930; w.balls[1].y = y; w.balls[0].x = 930 - (y - 200); const r = reachOf(w, 1); expect(r).toBeGreaterThanOrEqual(0); expect(r).toBeLessThanOrEqual(1); last = Math.max(last, r) }
    expect(last).toBeGreaterThan(0.5)
    w.balls[0].x = w.balls[0].y = 66; w.balls[1].x = w.balls[1].y = 934
    expect(bandReach(w, 0)).toBe(1)
    expect([stepAt(0), stepAt(1)]).toEqual([0, TOP])
  })
})
