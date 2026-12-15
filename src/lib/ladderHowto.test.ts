import { describe, expect, it } from 'vitest'
import data from '../data/words.json'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { changedAt } from './ladder'
import { checkStep, distances, parseWords, type WordData } from './words'
import { LADDER_HOWTO } from './ladderHowto'

// The demos must never show a step the real game wouldn't allow: every rung
// added is replayed against Ladder's own step check and the real word list,
// made by tapping the tile and the key the game takes for it.

const D = parseWords(data as WordData)
const dict = (w: string) => D[w.length as 3]

describe("Ladder's How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(LADDER_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(LADDER_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of LADDER_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('every rung is one legal step, made by tapping its tile and then its new letter', () => {
    for (const st of LADDER_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.path === a.demo.path) continue
        const from = a.demo.path.at(-1)!, to = b.demo.path.at(-1)!
        expect(b.demo.path.slice(0, -1), st.caption).toEqual(a.demo.path)
        expect(checkStep(dict(from), from, to), `${from} -> ${to}`).toBe('ok')
        const i = changedAt(from, to)
        expect(a.demo.sel).toBe(i)
        expect(b.taps).toBe(a.taps + 1)
        expect(b.hand).toBe(`key${to[i]}`)
        expect(b.demo.sel).toBeNull()
      }
    }
  })

  it('a tile is only picked by tapping it', () => {
    for (const st of LADDER_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.sel !== null && b.demo.sel !== a.demo.sel) {
          expect(b.taps).toBe(a.taps + 1)
          expect(b.hand).toBe(`tile${b.demo.sel}`)
        }
      }
    }
  })

  it('a bounce really is a non-word, one letter away, and adds no rung', () => {
    let bounces = 0
    for (const st of LADDER_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.demo.shake === a.demo.shake) continue
        bounces++
        const from = a.demo.path.at(-1)!, letter = b.hand!.slice(3)
        const tried = from.slice(0, a.demo.sel!) + letter + from.slice(a.demo.sel! + 1)
        expect(checkStep(dict(from), from, tried), tried).toBe('word')
        expect(b.demo.path).toEqual(a.demo.path)
        expect(b.demo.msg).toBe('word')
        expect(b.demo.shake).toBe(a.demo.shake + 1)
      }
    }
    expect(bounces).toBeGreaterThan(0)
  })

  it('the goal step climbs from start to goal in exactly par, and only then shows the solve', () => {
    const goalSteps = LADDER_HOWTO.filter(st => replay(st).some(s => s.demo.solved))
    expect(goalSteps.length).toBeGreaterThan(0)
    for (const st of LADDER_HOWTO) {
      for (const s of replay(st)) expect(s.demo.solved).toBe(s.demo.path.at(-1) === st.goal)
    }
    for (const st of goalSteps) {
      const end = replay(st).at(-1)!.demo.path
      const par = distances(dict(st.goal), end[0]).get(st.goal)
      expect(end.length - 1).toBe(par)
      expect(st.par).toBe(par)
    }
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of LADDER_HOWTO) {
      const still = stillShot(st).demo
      const hit = replay(st).some(s => s.demo.path.join() === still.path.join() && s.demo.solved === still.solved && s.demo.shake === still.shake && s.demo.msg === still.msg)
      expect(hit, st.caption).toBe(true)
    }
  })

  it('every loop starts on one word and ends with the hand gone and nothing picked', () => {
    for (const st of LADDER_HOWTO) {
      expect(st.start.path).toHaveLength(1)
      expect(dict(st.goal).isCommon(st.goal)).toBe(true)
      const end = replay(st).at(-1)!
      expect(end.hand).toBeNull()
      expect(end.demo.sel).toBeNull()
    }
  })
})
