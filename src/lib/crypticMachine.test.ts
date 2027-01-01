import { describe, expect, it } from 'vitest'
import { CLUES, fodder, hiddenAt, runOrder } from './cryptic'
import { BH, BW, boxRow, CHUTE, flipWorks, hideWorks, mixWorks, pose, RUN, runMs, type Way } from './crypticMachine'

// The machine runs the wordplay after a solve and carries each letter to a box.
// It must put the right letter in every box, keep every letter inside the
// machine on a phone, and finish when runMs says it does, because the page
// waits that long before the light and the results.

const WIDTHS = [296, 320, 360, 420, 560]
const works = (clue: (typeof CLUES)[number], w: number) =>
  clue.kind === 'mix' ? mixWorks(clue, [], w) : clue.kind === 'flip' ? flipWorks(clue, w) : hideWorks(clue, w)
const last = (way: Way[]) => way[way.length - 1]

describe("Cryptic's machine", () => {
  it('lands the right letter, full size and upright, in every answer box, for every clue at every width', () => {
    for (const clue of CLUES) for (const w of WIDTHS) {
      const { h, ways } = works(clue, w), f = fodder(clue), n = clue.answer.length, box = boxRow(w, n, h + CHUTE)
      runOrder(clue).forEach((j, k) => {
        const end = last(ways[j])
        expect(end.x, `${clue.answer} ${w}`).toBeCloseTo(box.x(k))
        expect(end.y).toBeCloseTo(box.y)
        expect(end.s).toBe(box.s)
        expect(end.r ?? 0).toBe(0)
        expect(end.o ?? 1).toBe(1)
        expect(f[j]).toBe(clue.answer[k])
      })
    }
  })

  it('keeps every letter inside the machine on its way', () => {
    for (const clue of CLUES) for (const w of WIDTHS) {
      for (const way of works(clue, w).ways) for (const p of way) {
        const half = (BW * p.s) / 2
        expect(p.x - half, `${clue.answer} at ${w}`).toBeGreaterThanOrEqual(0)
        expect(p.x + half).toBeLessThanOrEqual(w)
        expect(p.y - (BH * p.s) / 2).toBeGreaterThanOrEqual(-6)
      }
    }
  })

  it('answer boxes fit side by side across the width', () => {
    for (const clue of CLUES) for (const w of WIDTHS) {
      const n = clue.answer.length, box = boxRow(w, n, 0)
      expect(box.x(0) - (BW * box.s) / 2).toBeGreaterThanOrEqual(0)
      expect(box.x(n - 1) + (BW * box.s) / 2).toBeLessThanOrEqual(w)
    }
  })

  it('every way moves forward in time and the run ends when runMs says', () => {
    for (const clue of CLUES) {
      const { ways } = works(clue, 360)
      for (const way of ways) for (let i = 1; i < way.length; i++) expect(way[i].t).toBeGreaterThanOrEqual(way[i - 1].t)
      const end = Math.max(...runOrder(clue).map(j => last(ways[j]).t))
      expect(Math.round(end * 1000)).toBe(runMs(clue))
    }
  })

  it('Mix lets the letters out in the answer order, one at a time, after the drum has spun', () => {
    for (const clue of CLUES.filter(c => c.kind === 'mix')) {
      const { ways } = mixWorks(clue, [], 360), order = runOrder(clue)
      const leave = order.map(j => ways[j].find(p => p.t > RUN.mix.spin && p.s !== ways[j][0].s)!.t)
      for (let k = 1; k < leave.length; k++) expect(leave[k]).toBeGreaterThan(leave[k - 1])
      expect(leave[0]).toBeGreaterThan(RUN.mix.spin)
    }
  })

  it('Flip brings the letters back along the bottom in reverse, the last letter first', () => {
    for (const clue of CLUES.filter(c => c.kind === 'flip')) {
      const g = flipWorks(clue, 360), n = fodder(clue).length
      const back = g.ways.map(way => way.find(p => Math.abs(p.t - RUN.flip.ride) < 1e-9)!)
      for (const p of back) expect(p.y).toBeCloseTo(g.y2)
      for (let i = 1; i < n; i++) expect(back[i].x).toBeLessThan(back[i - 1].x)
      // Before the ride they sit on the top in the clue's order.
      for (let i = 1; i < n; i++) expect(g.ways[i][0].x).toBeGreaterThan(g.ways[i - 1][0].x)
    }
  })

  it('Hidden closes the gaps and stops its window over the answer', () => {
    for (const clue of CLUES.filter(c => c.kind === 'hide')) {
      const g = hideWorks(clue, 360), at = hiddenAt(clue)
      const shut = g.ways.map(way => way[1].x)
      const pitch = shut[1] - shut[0]
      shut.forEach((x, i) => expect(x).toBeCloseTo(shut[0] + i * pitch))
      expect(g.winX.length).toBe(at + 1)
      expect(g.winX[at] + 3 + pitch / 2).toBeCloseTo(shut[at])
    }
  })

  it("a Mix carries the letters the player built, in their order, and pose turns a moment into a tile's top-left corner", () => {
    const tide = CLUES.find(c => c.answer === 'TIDE')!
    const { ways, h } = mixWorks(tide, [3, 1, 0, 2], 360), box = boxRow(360, 4, h + CHUTE)
    expect(last(ways[3]).x).toBeCloseTo(box.x(0))
    expect(pose({ t: 0, x: 100, y: 50, s: 0.5 })).toEqual({ x: 100 - BW / 2, y: 50 - BH / 2, scale: 0.5, rotate: 0, opacity: 1 })
    expect(pose({ t: 1, x: 0, y: 0, s: 1, r: 90, o: 0.25 })).toMatchObject({ rotate: 90, opacity: 0.25 })
  })
})
