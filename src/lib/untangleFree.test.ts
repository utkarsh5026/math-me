import { describe, expect, it } from 'vitest'
import { EDGE, SIZE, type Pt } from './untangle'
import { advance, atHome, bunched, calm, FREE_NETS, pull, speed, STEP, wheee, type FreeState } from './untangleFree'

const second = Math.round(1 / STEP)
const far = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const onBoard = (s: FreeState) => s.pos.every(p => [p.x, p.y].every(k => Number.isFinite(k) && k >= EDGE && k <= SIZE - EDGE))

describe('untangle free play: the networks', () => {
  it('are whole: real bands, none twice, every dot on two or more, homes on the board and well apart', () => {
    for (const { edges, home } of FREE_NETS) {
      expect(new Set(edges.map(([u, v]) => `${u}-${v}`)).size).toBe(edges.length)
      for (const [u, v] of edges) { expect(u).toBeLessThan(v); expect(v).toBeLessThan(home.length) }
      home.forEach((p, i) => {
        expect(edges.filter(e => e.includes(i)).length).toBeGreaterThanOrEqual(2)
        expect(Math.min(p.x, p.y)).toBeGreaterThanOrEqual(EDGE)
        expect(Math.max(p.x, p.y)).toBeLessThanOrEqual(SIZE - EDGE)
        home.slice(i + 1).forEach(q => expect(far(p, q)).toBeGreaterThan(150))
      })
    }
  })
})

describe('untangle free play: the motion', () => {
  it('stays put when nobody is pulling', () => {
    for (const net of FREE_NETS) {
      const s = advance(net, atHome(net), null, second)
      expect(calm(net, s)).toBe(true)
      s.pos.forEach((p, v) => expect(far(p, net.home[v])).toBeLessThan(0.001))
    }
  })

  it('bursts open from the middle and comes to rest at home within 5 seconds, never leaving the board', () => {
    for (const net of FREE_NETS) {
      let s = bunched(net)
      expect(calm(net, s)).toBe(false)
      for (let k = 0; k < 5 * second; k++) { s = advance(net, s, null, 1); if (!onBoard(s)) throw new Error('left the board') }
      expect(calm(net, s)).toBe(true)
    }
  })

  it('keeps the held dot under the finger and tugs its neighbours after it', () => {
    for (const net of FREE_NETS) {
      const s = advance(net, pull(atHome(net), 0, { x: 5000, y: 5000 }), 0, second)
      expect(s.pos[0]).toEqual({ x: SIZE - EDGE, y: SIZE - EDGE })
      expect(speed(s, 0)).toBe(0)
      const [u, v] = net.edges.find(e => e.includes(0))!
      expect(far(s.pos[u === 0 ? v : u], net.home[u === 0 ? v : u])).toBeGreaterThan(10)
    }
  })

  it('boings: a dot let go shoots past home before it settles there, bouncing off the edge if it gets that far', () => {
    for (const net of FREE_NETS) for (const corner of [{ x: EDGE, y: EDGE }, { x: SIZE - EDGE, y: SIZE - EDGE }]) {
      let s = pull(atHome(net), 1, corner), past = false
      const away = { x: corner.x - net.home[1].x, y: corner.y - net.home[1].y }
      for (let k = 0; k < 5 * second; k++) {
        s = advance(net, s, null, 1)
        if (!onBoard(s)) throw new Error('left the board')
        if ((s.pos[1].x - net.home[1].x) * away.x + (s.pos[1].y - net.home[1].y) * away.y < 0) past = true
      }
      expect(past).toBe(true)
      expect(calm(net, s)).toBe(true)
    }
  })

  it('copes with two joined dots in the same spot, and never changes what it is given', () => {
    const net = FREE_NETS[0], [u, v] = net.edges[0]
    const s = pull(atHome(net), u, net.home[v]), before = structuredClone(s)
    expect(onBoard(advance(net, s, null, second))).toBe(true)
    expect(s).toEqual(before)
  })
})

describe('untangle free play: faces', () => {
  it('go wheee when fast and stop only once slow again', () => {
    const at = (v: number): FreeState => ({ pos: [{ x: 500, y: 500 }], vel: [{ x: 0, y: v }] })
    expect([...wheee(new Set(), at(500))]).toEqual([0])
    expect([...wheee(new Set(), at(300))]).toEqual([])
    expect([...wheee(new Set([0]), at(300))]).toEqual([0])
    expect([...wheee(new Set([0]), at(100))]).toEqual([])
  })
})
