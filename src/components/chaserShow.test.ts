import { describe, expect, it } from 'vitest'
import { emptyWalls, generate, KINDS, LEVELS, turn, WAIT } from '../lib/chaser'
import { CHASER_HOWTO, HOWTOS } from '../lib/chaserHowto'
import { seeded } from '../lib/rng'
import { ChaserShow, showHeight, squareSpot, sticksOf, type Tell } from './chaserShow'

// The show throws two bodies about, but the rules decide where they end up.
// These tests play whole boards with no canvas and hold every square, bump and
// ending on screen against src/lib/chaser.ts.

/** Every monster gets its turn, on every level. */
const board = (seed: number) => generate(LEVELS[seed % LEVELS.length], seeded(seed), undefined, KINDS[seed % KINDS.length])
/** Lets a show play until nobody is moving. */
function settle(s: ChaserShow, dt = 1 / 30) { for (let i = 0; s.busy; i++) { if (i > 900) throw new Error('it never stops'); s.update(dt) } }
/** The squares the two bodies are standing on (the show keeps bodies to itself, so look at them as data). */
function standing(s: ChaserShow) {
  const { me, him } = s as unknown as Record<'me' | 'him', { x: number; y: number; z: number; spin: number; size: number; hide: boolean; mood: string | null }>, n = s.n
  const cell = (b: { x: number; y: number; spin: number; size: number }) => { expect(b.x % 1).toBeCloseTo(0.5, 6); expect(b.y % 1).toBeCloseTo(0.5, 6); expect([b.spin, b.size]).toEqual([0, 1]); return Math.floor(b.y) * n + Math.floor(b.x) }
  return { you: cell(me), pi: cell(him), hidden: me.hide || him.hide, moods: [me.mood, him.mood], up: Math.max(me.z, him.z) }
}

describe('Chaser: the show', () => {
  it('after every move, both stand where the rules say, with a word for every bump', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const b = board(seed), rnd = seeded(seed * 17), told: Tell[] = []
      const s = new ChaserShow({ board: b, sweet: seed, calm: seed % 4 === 0, quick: seed % 3 === 0, tell: e => told.push(e) })
      settle(s)
      for (let k = 0; k < 25 && s.state !== 'won'; k++) {
        const m = Math.floor(rnd() * 5), t = turn(b, s.you, s.pi, m, s.beat), before = s.hist.length
        told.length = 0
        s.go(m); settle(s)
        const kinds = told.map(e => e.k)
        if (t.out === 'blocked') { expect(kinds).toContain('blocked'); expect(s.hist).toHaveLength(before) } else {
          expect(s.hist).toHaveLength(before + 1)
          expect(s.hist.at(-1)).toEqual({ you: t.you, pi: t.pi, beat: t.beat })
          expect(s.state).toBe(t.out)
          // Each kind of move has its own moments.
          expect(kinds.includes('nap')).toBe(t.steps[0]?.k === 'nap')
          expect(kinds.includes('sulk')).toBe(t.steps[0]?.k === 'still')
          const calm = seed % 4 === 0, went = t.steps.filter(x => x.k === 'go').length - (t.out === 'caught' && t.steps.length ? 1 : 0), says = { pi: 'hop', gumbo: 'hop', gobb: 'smack', boing: 'spring', floss: 'float' }[b.kind]
          expect(kinds.filter(x => x === says).length, `${b.kind}${calm ? ', calm' : ''}`).toBe(went)
          expect(kinds.includes('bonk')).toBe(t.bumps.length > 0)
          expect(kinds.filter(x => x === 'caught')).toHaveLength(t.out === 'caught' ? 1 : 0)
        }
        if (s.state === 'play') expect(standing(s)).toMatchObject({ you: s.you, pi: s.pi, hidden: false, moods: [null, null] })
        if (s.state === 'caught') { expect(s.undo()).toBe(true); settle(s); expect(s.state).toBe('play'); expect(s.hist).toHaveLength(before); expect(standing(s)).toMatchObject({ you: s.you, pi: s.pi, hidden: false, moods: [null, null] }) }
      }
    }
  })

  it('moves made too fast are kept in order, never lost to an animation', () => {
    for (let seed = 1; seed <= 18; seed++) {
      const b = board(seed), rnd = seeded(seed), told: string[] = [], s = new ChaserShow({ board: b, sweet: 0, calm: seed % 5 === 0, tell: e => told.push(e.k) })
      let i = 0
      const kept = s as unknown as { queue: number[] }
      for (let f = 0; f < 3000 && !(s.state === 'won' && !s.busy); f++) {
        // At most two are kept, so a mashed button can't run away with the board.
        if (i < b.solution.length && kept.queue.length < 2 && rnd() < 0.3) s.go(b.solution[i++])
        s.update(rnd() < 0.05 ? 0.05 : 1 / 60)
      }
      expect(s.state).toBe('won')
      expect(s.hist).toHaveLength(b.par + 1)
      expect(told.filter(k => k === 'won')).toHaveLength(1)
    }
  })

  it('undo works at any moment, even while Pi is in the air', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const b = board(seed), rnd = seeded(seed * 5), s = new ChaserShow({ board: b, sweet: 0, quick: true })
      for (let k = 0; k < 12 && s.state !== 'won'; k++) {
        s.go(Math.floor(rnd() * 5))
        for (let f = Math.floor(rnd() * 45); f > 0; f--) s.update(1 / 60)
        if (s.undo()) { settle(s); expect(standing(s)).toMatchObject({ you: s.you, pi: s.pi, hidden: false, moods: [null, null] }); expect(s.hist.at(-1)).toEqual({ you: s.you, pi: s.pi, beat: s.beat }) }
      }
    }
  })

  it('there is nothing to undo at the start, and no way back from outside', () => {
    const b = board(2), s = new ChaserShow({ board: b, sweet: 0, quick: true })
    expect(s.undo()).toBe(false)
    for (const m of b.solution) { s.go(m); settle(s) }
    expect(s.state).toBe('won')
    expect(s.undo()).toBe(false)
    s.go(WAIT)
    expect(s.hist).toHaveLength(b.par + 1)
  })

  it('counts how many times in a row Pi falls for it', () => {
    // Pi stands on a stick straight above you and pushes into it as long as you wait.
    const { maze } = CHASER_HOWTO[1], rows: number[] = []
    const s = new ChaserShow({ board: { ...maze, you: 5, pi: 1 }, sweet: 0, quick: true, tell: e => { if (e.k === 'bonk' && e.row) rows.push(e.row) } })
    for (let i = 0; i < 3; i++) { s.go(WAIT); settle(s) }
    expect(rows).toEqual([1, 2, 3])
    expect(s.pi).toBe(1)
  })

  it('draws each wall once and leaves the door open', () => {
    const open = sticksOf({ n: 4, walls: emptyWalls(4), exit: 15 })
    expect(open).toHaveLength(15)
    expect(open.some(s => s.cell === 15 && s.d === 2)).toBe(false)
    for (let seed = 1; seed <= 9; seed++) {
      const list = sticksOf(board(seed)), keys = list.map(s => [s.x1, s.y1, s.x2, s.y2].join())
      expect(new Set(keys).size).toBe(keys.length)
    }
  })

  it('a tap on a square lands on that square', () => {
    for (const n of [4, 5, 6]) {
      const s = new ChaserShow({ board: { n, walls: emptyWalls(n), exit: 0, you: 1, pi: n * n - 1 }, sweet: 0, quick: true }), w = 360, h = showHeight(w)
      ;(s as unknown as { frame(w: number, h: number): void }).frame(w, h)
      for (let c = 0; c < n * n; c++) {
        const { left, top } = squareSpot(n, c), x = (parseFloat(left) / 100) * w, y = (parseFloat(top) / 100) * h
        expect(s.cellAt(x, y)).toBe(c)
        expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(w); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(h)
      }
      expect(s.cellAt(2, 2)).toBe(-1)
    }
  })

  it('How to play is the real show: every step plays its moves and ends where the demo does', () => {
    for (const st of Object.values(HOWTOS).flat()) {
      const s = new ChaserShow({ board: { ...st.maze, you: st.start.you, pi: st.start.pi, beat: st.start.beat }, sweet: 0, quick: true })
      let you = st.start.you, last = st.start
      for (const f of st.frames) {
        if (f.tap && f.set) {
          // The move before this one is over by the time the hand taps again.
          expect(s.busy).toBe(false)
          const to = f.set.you!, d = [-st.maze.n, 1, st.maze.n, -1].indexOf(to - you)
          s.go(d < 0 ? WAIT : d); you = to; last = { ...last, ...f.set }
        }
        for (let k = 0; k < f.ms / 20; k++) s.update(0.02)
      }
      expect(s.busy).toBe(false)
      expect([s.you, s.pi, s.state === 'won']).toEqual([last.you, last.pi, last.won])
    }
  })
})
