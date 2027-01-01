import { describe, expect, it } from 'vitest'
import { replay, stepProblems, stillShot, STEP_RANGE } from './howto'
import { beatTimes, bestRun, judge, makeTrack, rowBeat, slidPast, trackById, type Mark } from './beatTables'
import type { Heard } from './beatRun'
import { BEAT_HOWTO, BeatDemoRun, DEMO_HITS, DEMO_LEVEL, DEMO_ROWS } from './beatTablesHowto'

// The demos must never show something the real game wouldn't: every tap is
// judged by Beat Tables' own judge at the moment on the track that the demo is at.

const laneOf = (hand: string | null) => Number(hand?.replace('key', ''))
const runOf = (marks: Mark[]) => { let r = 0; for (const m of marks) r = m === 'miss' ? 0 : m === 'open' ? r : r + 1; return r }

describe("Beat Tables' How to play", () => {
  it('has a sensible number of steps, each following the house rules', () => {
    expect(BEAT_HOWTO.length).toBeGreaterThanOrEqual(STEP_RANGE[0])
    expect(BEAT_HOWTO.length).toBeLessThanOrEqual(STEP_RANGE[1])
    for (const st of BEAT_HOWTO) expect(stepProblems(st), st.caption).toEqual([])
  })

  it('the demo rows are real × 5 rows: right answers, near distractors, the answer in its lane', () => {
    const t = trackById('x5')
    expect(t.level).toBe(DEMO_LEVEL)
    for (const r of DEMO_ROWS) {
      expect(r.q).toBe(`${r.a} × ${r.b}`)
      expect(t.tables).toContain(r.b)
      expect(r.answer).toBe(r.a * r.b)
      expect(r.opts[r.lane]).toBe(r.answer)
      expect(new Set(r.opts).size).toBe(3)
      for (const n of r.opts) if (n !== r.answer) expect([r.b, 1, 10]).toContain(Math.abs(n - r.answer))
    }
    // The same shape the generator makes.
    expect(Object.keys(makeTrack('x5')[0]).sort()).toEqual(Object.keys(DEMO_ROWS[0]).sort())
    expect(DEMO_HITS).toEqual(DEMO_ROWS.map((_, i) => beatTimes(DEMO_LEVEL)[rowBeat(i)]))
  })

  it('every tap is judged by the real rules at the moment it lands', () => {
    let hits = 0, wrongs = 0, perfects = 0, goods = 0
    for (const st of BEAT_HOWTO) {
      const shots = replay(st)
      for (let k = 1; k < shots.length; k++) {
        const a = shots[k - 1], b = shots[k]
        if (b.taps === a.taps) {
          expect(b.demo.marks).toEqual(a.demo.marks)
          continue
        }
        expect(b.taps).toBe(a.taps + 1)
        expect(b.demo.t).toBe(a.demo.t)
        const lane = laneOf(b.hand)
        const r = judge(DEMO_ROWS, DEMO_HITS, a.demo.marks, lane, b.demo.t)
        expect(r.k, st.caption).not.toBe('none')
        if (r.k === 'none') continue
        const changed = b.demo.marks.map((m, i) => (m !== a.demo.marks[i] ? i : -1)).filter(i => i >= 0)
        expect(changed).toEqual([r.row])
        expect(b.demo.hitLanes[r.row]).toBe(lane)
        expect(b.demo.keys[lane].n).toBe(a.demo.keys[lane].n + 1)
        if (r.k === 'hit') { expect(b.demo.marks[r.row]).toBe(r.grade); expect(b.demo.said?.text).toBe(r.grade === 'perfect' ? 'Perfect' : 'Good'); hits++; if (r.grade === 'perfect') perfects++; else goods++ }
        else { expect(b.demo.marks[r.row]).toBe('miss'); expect(b.demo.said?.good).toBe(false); wrongs++ }
      }
      expect(shots.at(-1)!.hand).toBeNull()
    }
    expect(perfects).toBeGreaterThan(0)
    expect(goods).toBeGreaterThan(0)
    expect(wrongs).toBe(1)
    expect(hits).toBe(3)
  })

  it('the run shown is the real run, and no row ever slides past untouched', () => {
    for (const st of BEAT_HOWTO) for (const x of replay(st)) {
      expect(x.demo.combo).toBe(runOf(x.demo.marks))
      expect(slidPast(DEMO_HITS, x.demo.marks, x.demo.t)).toEqual([])
      expect(bestRun(x.demo.marks)).toBeGreaterThanOrEqual(x.demo.combo)
    }
  })

  it('the clock only moves forward, and each loop starts from its start', () => {
    for (const st of BEAT_HOWTO) {
      const shots = replay(st)
      expect(shots[0].demo).toEqual(st.start)
      for (let k = 1; k < shots.length; k++) expect(shots[k].demo.t).toBeGreaterThanOrEqual(shots[k - 1].demo.t)
    }
  })

  it('every still frame is a moment the demo really reaches', () => {
    for (const st of BEAT_HOWTO) {
      const s = stillShot(st)
      const pick = (d: typeof s.demo) => ({ t: d.t, marks: d.marks, hitLanes: d.hitLanes, combo: d.combo })
      expect(replay(st).some(x => JSON.stringify(pick(x.demo)) === JSON.stringify(pick(s.demo))), st.caption).toBe(true)
      expect(s.hand).not.toBeNull()
    }
  })
})

describe('a demo on the game’s own stage', () => {
  it('glides to each step’s time, says each tap once, and starts over without a word', () => {
    for (const st of BEAT_HOWTO) {
      let wall = 1000
      const r = new BeatDemoRun(() => wall), heard: Heard[] = [], shots = replay(st); r.on(e => { heard.push(e) })
      for (let round = 0; round < 2; round++) {
        heard.length = 0
        shots.forEach((x, k) => {
          const was = r.now; r.show(x.demo)
          if (k) { expect(r.now).toBeCloseTo(was, 6); expect(r.now).toBeLessThanOrEqual(x.demo.t + 1e-6) } else expect(r.now).toBeCloseTo(x.demo.t, 6)
          wall += st.frames[k - 1]?.ms ?? 0; expect(r.now).toBeCloseTo(x.demo.t, 6)
          expect(r.marks).toEqual(x.demo.marks); expect(r.lanes).toEqual(x.demo.hitLanes); expect(r.run).toBe(x.demo.combo)
        })
        expect(heard.length, st.caption).toBe(shots.at(-1)!.taps); expect(heard.every(e => e.k === 'hit' || e.k === 'miss')).toBe(true)
        expect(r.over).toBe(false); expect(r.gone).toBeLessThan(0.5)
      }
    }
    expect(new BeatDemoRun().now).toBeLessThanOrEqual(0)
  })
})
