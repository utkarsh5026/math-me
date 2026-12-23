import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { UNTANGLE_FREE_HOWTO, type FreeDemo } from './untangleFreeHowto'
import { addBall, B, dropBall, isOut, roomAt, world, type World } from './untangleFree'

/** The world a moment of a demo shows. */
const build = (d: FreeDemo): World => world({ home: d.balls.map(b => b.at), edges: d.edges })
const shape = (w: World) => ({ at: w.balls.map(b => ({ x: b.x, y: b.y })), bands: w.bands.map(s => [s.a, s.b]) })
const [add, put, pop] = UNTANGLE_FREE_HOWTO

describe('untangle free play how to play', () => {
  it('has a few steps that follow the house rules, and end with nothing in the hand', () => {
    expect(UNTANGLE_FREE_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(UNTANGLE_FREE_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const s of UNTANGLE_FREE_HOWTO) {
      expect(stepProblems(s)).toEqual([])
      const shots = replay(s), end = shots[shots.length - 1]
      expect(end.hand).toBe(null)
      expect(end.demo.held).toBe(null)
    }
  })

  it('adds the ball a tap on that spot adds', () => {
    const w = build(add.start), shots = replay(add)
    expect(roomAt(w, add.spot)).toBe(true)
    addBall(w, add.spot)
    const tapped = shots.findIndex(s => s.demo.balls.length === 4)
    expect(shots[tapped].hand).toBe('spot')
    expect(shots[tapped].taps).toBe(1)
    expect(shape(build(shots[tapped].demo))).toEqual(shape(w))
  })

  it('moves only the held ball, to the spot, and leaves it there', () => {
    const shots = replay(put), end = shots[shots.length - 1].demo
    for (let k = 1; k < shots.length; k++) {
      const a = shots[k - 1].demo, b = shots[k].demo
      b.balls.forEach((x, i) => { if (x.at.x !== a.balls[i].at.x) { expect(a.held).toBe(i); expect(x.at).toEqual(put.spot) } })
    }
    expect(end.balls[0].at).toEqual(put.spot)
    expect(end.edges).toEqual(put.start.edges)
  })

  it('pops the ball carried to the edge of the board, with its bands', () => {
    const w = build(pop.start), shots = replay(pop), end = shots[shots.length - 1].demo
    const held = shots.filter(s => s.demo.held !== null).pop()!.demo
    expect(held.balls[held.held!].at.y + B).toBeGreaterThan(980)
    expect(isOut({ x: pop.spot.x, y: pop.spot.y })).toBe(true)
    dropBall(w, held.held!)
    expect(end.balls.length).toBe(pop.start.balls.length - 1)
    expect(shape(build(end)).bands).toEqual(shape(w).bands)
  })

  it('has still frames that the demos reach', () => {
    for (const s of UNTANGLE_FREE_HOWTO) {
      const { demo } = stillShot(s)
      expect(replay(s).some(x => JSON.stringify(x.demo) === JSON.stringify(demo))).toBe(true)
    }
  })
})
