import { describe, expect, it } from 'vitest'
import { seeded } from '../lib/rng'
import { apply, debut, DIRS, generate, LEVELS, PIECES, slide, trace, type Board } from '../lib/robots'
import { ROBOTS_HOWTO } from '../lib/robotsHowto'
import { RobotShow, showHeight, spotAt, type Tell } from './robotShow'

// The show drives, bumps, swallows and spits the robots, but the rules decide
// where they end up. These tests play whole boards with no canvas and hold
// every robot on screen against src/lib/robots.ts.

const board = (seed: number): Board => {
  const k = seed % 5
  return k === 4 ? debut(PIECES[seed % 4], seed % 3, seeded(seed)) : generate(LEVELS[k % 3], seeded(seed), undefined, k === 3 ? [PIECES[seed % 4]] : [])
}
const show = (b: Board, o: { calm?: boolean; told?: Tell[] } = {}) => new RobotShow({ board: b, calm: o.calm, tell: e => o.told?.push(e) })
/** Lets a show play until nothing is waiting. */
function settle(s: RobotShow, dt = 1 / 30) { for (let i = 0; s.busy; i++) { if (i > 900) throw new Error('it never stops'); s.update(dt) } }
/** Every robot on screen stands still on its square, the right size, on the floor. */
function stands(s: RobotShow, pos: readonly number[], why: string) {
  const n = s.o.board.n
  pos.forEach((c, i) => {
    const p = s.pose(i)
    expect(p.x, why).toBeCloseTo((c % n) + 0.5, 6); expect(p.y, why).toBeCloseTo(Math.floor(c / n) + 0.5, 6)
    expect(p.z, why).toBe(0); expect(p.size, why).toBe(1)
  })
}

describe('Robots: the show', () => {
  it('after every move, every robot stands where the rules say, with or without reduced motion', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const b = board(seed), rnd = seeded(seed * 17), told: Tell[] = [], s = show(b, { calm: seed % 3 === 0, told })
      let pos = [...b.robots]
      for (let k = 0; k < 20 && s.state === 'play'; k++) {
        const i = Math.floor(rnd() * pos.length), d = Math.floor(rnd() * 4), to = slide(b.n, b.walls, pos, i, d, b.pieces)
        if (rnd() < 0.3) s.pick(i)
        told.length = 0; s.go(i, d)
        const next = to === pos[i] ? pos : apply(b.n, b.walls, pos, { robot: i, dir: d }, b.pieces)
        // The state is right at once, before anything has moved.
        expect(s.pos, `${seed}: move ${k}`).toEqual(next)
        settle(s)
        const kinds = told.map(e => e.k)
        if (to === pos[i]) { expect(kinds).toEqual(['strain']) }
        else {
          expect(kinds.filter(x => x === 'go')).toHaveLength(1); expect(kinds.filter(x => x === 'stop')).toHaveLength(1)
          expect(kinds.filter(x => x === 'home')).toHaveLength(i === 0 && to === b.target ? 1 : 0)
          // Each piece the slide touched spoke once.
          const path = trace(b.n, b.walls, pos, i, d, b.pieces).path, pieces = path.filter(st => st.event === 'bump' || st.event === 'warp-in' || st.event === 'pad').length + path.filter(st => st.door != null && !st.shut).length
          expect(kinds.filter(x => x === 'piece'), `${seed}: move ${k}`).toHaveLength(pieces)
        }
        pos = next
        stands(s, pos, `${seed}: move ${k}`)
      }
    }
  })

  it('names what a slide stopped against', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const b = board(seed), told: Tell[] = [], s = show(b, { told })
      for (let i = 0; i < b.robots.length; i++) for (let d = 0; d < 4 && s.state === 'play'; d++) {
        const t = trace(b.n, b.walls, s.pos, i, d, b.pieces)
        if (t.to === s.pos[i]) continue
        const D = DIRS[t.dir], ahead = t.to + D.dr * b.n + D.dc, after = s.pos.slice()
        after[i] = t.to
        told.length = 0; s.go(i, d); settle(s)
        const stop = told.find(e => e.k === 'stop') as Extract<Tell, { k: 'stop' }>, end = t.path[t.path.length - 1]
        const hit = b.walls[t.to] & D.bit ? -1 : after.findIndex((p, j) => j !== i && p === ahead)
        expect(stop.hit).toBe(hit)
        expect(stop.on).toBe(hit >= 0 ? 'robot' : end.shut ? 'door' : end.event === 'pad' ? 'pad' : 'wall')
      }
    }
  })

  it('plays moves made too fast, every one, in order', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const b = board(seed), s = show(b), told: Tell[] = []
      s.o.tell = e => told.push(e)
      // Two moves at once: the second waits for the first and hurries it.
      const m = b.solution.slice(0, 2)
      m.forEach(x => s.go(x.robot, x.dir))
      settle(s)
      const want = m.reduce<readonly number[]>((p, x) => apply(b.n, b.walls, p, x, b.pieces), b.robots)
      expect(s.pos).toEqual(want); expect(told.filter(e => e.k === 'go')).toHaveLength(m.length)
      stands(s, want, `${seed}`)
    }
  })

  it('undoes in the middle of a slide back to the place before', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const b = board(seed), s = show(b), m = b.solution[0], told: Tell[] = []
      if (b.par < 2) continue
      s.o.tell = e => told.push(e)
      s.go(m.robot, m.dir)
      for (let i = 0; i < 1 + (seed % 6); i++) s.update(1 / 30)
      expect(s.undo()).toBe(true)
      expect(s.pos).toEqual([...b.robots]); expect(s.busy).toBe(false)
      stands(s, b.robots, `${seed}`)
      expect(told.filter(e => e.k === 'undo')).toHaveLength(1)
      expect(s.undo()).toBe(false)
    }
  })

  it('solves every board along its solution, says home once, and high-fives exactly the robots that helped', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const b = board(seed), told: Tell[] = [], s = show(b, { calm: seed % 4 === 0, told })
      for (const m of b.solution) { s.go(m.robot, m.dir); settle(s) }
      expect(s.state).toBe('home')
      for (let i = 0; i < 120; i++) s.update(1 / 30)
      const helped = [...new Set(b.solution.filter(m => m.robot > 0).map(m => m.robot))].sort()
      expect(told.filter(e => e.k === 'home')).toHaveLength(1)
      expect(told.filter(e => e.k === 'five').map(e => (e as { i: number }).i).sort()).toEqual(helped)
      // Once home, nothing moves any more.
      s.go(0, 0); expect(s.undo()).toBe(false); expect(s.busy).toBe(false)
    }
  })

  it('takes a tap on a robot as that robot, and a tap on the floor as that square', () => {
    for (const seed of [1, 2, 3, 7, 11]) {
      const b = board(seed), s = show(b), w = 358, h = showHeight(w), cam = (s as unknown as { cam: { p(x: number, y: number, z: number): { x: number; y: number } } })
      s.frame(w, h)
      b.robots.forEach((c, i) => { const q = cam.cam.p((c % b.n) + 0.5, Math.floor(c / b.n) + 0.5, 0.35); expect(s.robotAt(q.x, q.y)).toBe(i) })
      for (let c = 0; c < b.n * b.n; c++) {
        const q = cam.cam.p((c % b.n) + 0.5, Math.floor(c / b.n) + 0.5, 0)
        expect(s.cellAt(q.x, q.y)).toBe(c)
        // The spot that places a button or a bubble is the same place, in percent.
        const p = spotAt(b.n, c)
        expect(p.left).toBeCloseTo((q.x / w) * 100, 0); expect(p.top).toBeCloseTo((q.y / h) * 100, 0)
      }
    }
  })

  it('an illegal move changes nothing and is told once', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const b = board(seed), told: Tell[] = [], s = show(b, { told, calm: seed % 2 === 0 })
      for (let i = 0; i < b.robots.length; i++) for (let d = 0; d < 4; d++) {
        if (slide(b.n, b.walls, s.pos, i, d, b.pieces) !== s.pos[i]) continue
        told.length = 0; s.go(i, d); settle(s)
        expect(told.map(e => e.k)).toEqual(['strain']); expect(s.pos).toEqual([...b.robots]); expect(s.hist).toHaveLength(0)
        stands(s, b.robots, `${seed}`)
      }
    }
  })

  it('How to play ends where its script says', () => {
    for (const step of ROBOTS_HOWTO) {
      const b: Board = { level: 'Easy', n: step.n, walls: step.walls, robots: step.start.pos, target: step.target ?? -1, par: 0, solution: [], pieces: [] }
      for (const calm of [false, true]) {
        const s = new RobotShow({ board: b, calm, at: step.start.pos, sel: step.start.sel })
        let d = step.start
        for (const f of step.frames) {
          if (!f.set) continue
          const next = { ...d, ...f.set }
          if (next.moves > d.moves) {
            const i = next.pos.findIndex((p, j) => p !== d.pos[j]), dir = [0, 1, 2, 3].find(k => slide(b.n, b.walls, d.pos, i, k) === next.pos[i])!
            s.go(i, dir); settle(s)
          } else if (next.sel !== d.sel) s.pick(next.sel)
          d = next
        }
        expect(s.pos).toEqual([...d.pos]); expect(s.state === 'home').toBe(d.won)
        stands(s, d.pos, step.caption)
      }
    }
  })

  it('rests with reduced motion once everything has settled', () => {
    const b = board(2), s = show(b, { calm: true })
    for (let i = 0; i < 60; i++) s.update(1 / 30)
    expect(s.resting).toBe(true)
    s.go(b.solution[0].robot, b.solution[0].dir)
    expect(s.resting).toBe(false)
  })
})
