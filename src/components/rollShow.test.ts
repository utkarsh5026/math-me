import { describe, expect, it } from 'vitest'
import { seeded } from '../lib/rng'
import { atGoal, checks, DIRS, distance, generate, LEVELS, mul, roll, sameOrientation, solve, type Board, type Dir, type Mat, type Pos } from '../lib/roll'
import { ROLL_HOWTO } from '../lib/rollHowto'
import { RollShow, showHeight, squareSpot, type Tell } from './rollShow'

// The show tips, tosses and spins the die, but the rules decide where it ends
// up. These tests play whole boards with no canvas and hold the die on screen
// against src/lib/roll.ts.

const board = (seed: number) => generate(LEVELS[seed % LEVELS.length], seeded(seed))
const solvable = (seed: number): Board => { for (let k = seed; ; k += 97) { const b = board(k); if (b.par !== null) return b } }
const impossible = (seed: number): Board => { for (let k = seed; ; k += 97) { const b = board(k); if (b.par === null) return b } }
const show = (b: Board, o: { calm?: boolean; quick?: boolean; skin?: number; told?: Tell[]; stars?: number } = {}) =>
  new RollShow({ board: b, skin: o.skin ?? 0, calm: o.calm, quick: o.quick ?? true, stars: () => o.stars ?? 3, tell: e => o.told?.push(e) })
/** Lets a show play until nothing is waiting. */
function settle(s: RollShow, dt = 1 / 30) { for (let i = 0; s.busy; i++) { if (i > 900) throw new Error('it never stops'); s.update(dt) } }
const same = (a: Pos, b: Pos) => a.x === b.x && a.y === b.y && sameOrientation(a.R, b.R)
/** The die as it is painted (the show keeps it to itself, so look at it as data). */
const drawn = (s: RollShow) => (s as unknown as { body(): { at: readonly number[]; M: Mat } }).body()
const inside = (s: RollShow) => s as unknown as { queue: Dir[]; fid: unknown; sunk: number; hide: boolean; cam: { p(x: number, y: number, z: number): { x: number; y: number } } }
/** The die on screen lies on its square exactly as the rules say. */
function lies(s: RollShow, p: Pos, why: string) {
  inside(s).fid = null
  const { at, M } = drawn(s)
  expect(at[0], why).toBeCloseTo(p.x + 0.5, 6); expect(at[1], why).toBeCloseTo(p.y + 0.5, 6)
  M.forEach((row, i) => row.forEach((v, j) => expect(v, why).toBeCloseTo(p.R[i][j], 6)))
  expect(inside(s).hide, why).toBe(false)
}

describe('Roll: the show', () => {
  it('after every roll, the die on screen lies as the rules say', () => {
    for (let seed = 1; seed <= 45; seed++) {
      const b = board(seed), rnd = seeded(seed * 31), told: Tell[] = [], s = show(b, { calm: seed % 4 === 0, quick: seed % 3 === 0, skin: seed, told })
      settle(s); lies(s, b.start, `${seed}: start`)
      let pos = b.start, rolls = 0
      for (let k = 0; k < 25 && s.state === 'play'; k++) {
        const d = DIRS[Math.floor(rnd() * 4)], next = roll(b, pos, d)
        // Sometimes a press leans it first, one way or another, and lets go or doesn't.
        if (rnd() < 0.3) { s.lean(DIRS[Math.floor(rnd() * 4)]); for (let i = rnd() * 12; i > 0; i--) s.update(1 / 30); if (rnd() < 0.5) s.lean(null) }
        told.length = 0; s.go(d)
        const at = next ?? pos
        // The state is right at once, before anything has moved.
        expect(same(s.pos, at)).toBe(true); expect(s.hist).toHaveLength(next ? ++rolls : rolls)
        settle(s)
        const kinds = told.map(e => e.k), was = checks(pos, b.goal), now = checks(at, b.goal), sum = (c: typeof was) => +c.square + +c.top + +c.far
        expect(kinds.filter(x => x === (next ? 'roll' : 'blocked'))).toHaveLength(1)
        expect(kinds.includes('blocked')).toBe(!next)
        expect(kinds.includes('tick')).toBe(!!next && sum(now) > sum(was))
        expect(kinds.includes('misfit')).toBe(!!next && now.square && sum(now) < 3)
        expect(kinds.filter(x => x === 'home')).toHaveLength(atGoal(at, b.goal) ? 1 : 0)
        pos = at
        lies(s, pos, `${seed}: roll ${k}`)
      }
    }
  })

  it('every frame of a roll keeps the die solid, and it never leaves the two squares it moves between', () => {
    const b = solvable(3), s = show(b)
    let pos = b.start
    for (const d of solve(b, b.start)!) {
      const next = roll(b, pos, d)!
      s.go(d)
      while (s.busy) {
        s.update(1 / 60)
        const { at, M } = drawn(s), I = mul(M, [0, 1, 2].map(i => [0, 1, 2].map(j => M[j][i])) as unknown as Mat)
        I.forEach((r, i) => r.forEach((v, j) => expect(v).toBeCloseTo(+(i === j), 6)))
        expect(at[0]).toBeGreaterThan(Math.min(pos.x, next.x) + 0.44); expect(at[0]).toBeLessThan(Math.max(pos.x, next.x) + 0.56)
        expect(at[1]).toBeGreaterThan(Math.min(pos.y, next.y) + 0.44); expect(at[1]).toBeLessThan(Math.max(pos.y, next.y) + 0.56)
      }
      pos = next
    }
    expect(s.state).toBe('home')
  })

  it('rolls made too fast are kept in order, never lost to an animation', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const b = solvable(seed), path = solve(b, b.start)!, rnd = seeded(seed), told: Tell[] = [], s = show(b, { calm: seed % 5 === 0, quick: seed % 2 === 0, told })
      let i = 0
      for (let f = 0; f < 3000 && !(s.state === 'home' && !s.busy); f++) {
        // At most two are kept, so a mashed button can't run away with the die.
        if (i < path.length && inside(s).queue.length < 2 && rnd() < 0.3) s.go(path[i++])
        s.update(rnd() < 0.05 ? 0.05 : 1 / 60)
      }
      expect(s.state, `${seed}`).toBe('home'); expect(s.hist).toHaveLength(b.par!)
      expect(told.filter(e => e.k === 'home')).toHaveLength(1)
    }
    const s = show(solvable(1), { quick: false })
    for (let k = 0; k < 9; k++) s.go('E')
    expect(inside(s).queue).toHaveLength(2)
  })

  it('an undo in the middle of anything goes back exactly one roll', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const b = board(seed), rnd = seeded(seed * 7), s = show(b, { calm: seed % 4 === 0 }), places = [b.start]
      expect(s.undo()).toBe(false)
      for (let k = 0; k < 25; k++) {
        const d = DIRS[Math.floor(rnd() * 4)], next = roll(b, places.at(-1)!, d)
        if (next && atGoal(next, b.goal)) continue
        s.go(d); if (next) places.push(next)
        for (let i = rnd() * 20; i > 0; i--) s.update(1 / 60)
        if (rnd() < 0.5 && places.length > 1) { expect(s.undo()).toBe(true); places.pop() }
        if (rnd() < 0.5) settle(s)
        else { inside(s).queue.length = 0; settle(s) }
        expect(same(s.pos, places.at(-1)!), `${seed}: ${k}`).toBe(true); expect(s.hist).toHaveLength(places.length - 1)
        lies(s, places.at(-1)!, `${seed}: ${k}`)
      }
    }
  })

  it('home is the end: it sits in its socket and nothing moves it, bigger for more stars', () => {
    for (const stars of [1, 2, 3]) {
      const b = solvable(5), told: Tell[] = [], s = show(b, { told, stars })
      for (const d of solve(b, b.start)!) { s.go(d); settle(s) }
      expect(told.filter(e => e.k === 'home')).toEqual([{ k: 'home', stars }])
      expect(inside(s).sunk).toBe(1)
      const { pos } = s
      expect(s.undo()).toBe(false); s.go('N'); s.lean('N'); s.nope(); s.prove(); settle(s)
      expect(s.pos).toBe(pos); expect(s.state).toBe('home')
    }
  })

  it('a claim plays its scene and leaves the die where it stood', () => {
    for (const calm of [false, true]) {
      const told: Tell[] = [], b = impossible(2), s = show(b, { told, calm })
      s.prove(); settle(s)
      expect(s.state).toBe('cant'); lies(s, b.start, 'proved')
      expect(told.map(e => e.k)).toEqual(calm ? ['chess', 'proved'] : ['chess', 'turn', 'turn', 'turn', 'turn', 'proved'])
      const wrong = show(solvable(2), { calm })
      wrong.nope(); settle(wrong)
      expect(wrong.state).toBe('play'); lies(wrong, wrong.o.board.start, 'wrong claim')
    }
  })

  it('a press leans the die and letting go puts it back, without a move', () => {
    const b = solvable(4), s = show(b), d = DIRS.find(q => roll(b, b.start, q))!
    s.lean(d); for (let i = 0; i < 40; i++) s.update(1 / 60)
    expect(drawn(s).at[2]).toBeGreaterThan(0.44)
    s.lean(null); for (let i = 0; i < 60; i++) s.update(1 / 60)
    lies(s, b.start, 'let go'); expect(s.hist).toHaveLength(0)
  })

  it('a tap means the square under the finger, and the whole box fits on the canvas', () => {
    for (const w of [240, 358, 460]) for (const l of LEVELS) {
      const b = generate(l, seeded(2)), s = show(b), h = showHeight(w)
      s.frame(w, h)
      for (let i = 0; i < b.n * b.n; i++) {
        const x = i % b.n, y = Math.floor(i / b.n), p = inside(s).cam.p(x + 0.5, y + 0.5, 0)
        expect(s.cellAt(p.x, p.y)).toBe(i)
        const beside = distance({ x, y }, b.start) === 1, d = s.dirAt(p.x, p.y)
        expect(d !== null).toBe(beside)
        const spot = squareSpot(b.n, i)
        expect(parseFloat(spot.left)).toBeCloseTo((p.x / w) * 100, 0); expect(parseFloat(spot.top)).toBeCloseTo((p.y / h) * 100, 0)
        // Every square is at least a fingertip apart on a phone.
        if (w === 358 && x) expect(p.x - inside(s).cam.p(x - 0.5, y + 0.5, 0).x).toBeGreaterThan(40)
      }
      for (const [x, y, z] of [[-0.2, b.n + 0.2, 0], [b.n + 0.2, b.n + 0.2, 0], [0, 0, b.n * 0.4], [b.n, 0, b.n * 0.4]]) { const p = inside(s).cam.p(x, y, z); expect(p.x).toBeGreaterThan(0); expect(p.x).toBeLessThan(w); expect(p.y).toBeGreaterThan(0); expect(p.y).toBeLessThan(h) }
    }
  })

  it('with reduced motion it comes to rest and stays there', () => {
    const b = solvable(6), s = show(b, { calm: true })
    for (const d of solve(b, b.start)!) { s.go(d); expect(s.resting).toBe(false); settle(s) }
    for (let i = 0; i < 90; i++) s.update(1 / 30)
    expect(s.state).toBe('home'); expect(s.resting).toBe(true)
    s.setLook(true, true); expect(s.resting).toBe(false)
  })

  it('plays each How to play demo to the end the script says', () => {
    for (const st of ROLL_HOWTO) {
      const s = show(st.board)
      let demo = st.start
      for (const f of st.frames) {
        const next = { ...demo, ...f.set }
        s.lean(next.preview)
        if (next.moves > demo.moves) s.go(DIRS.find(d => { const to = roll(st.board, demo.at, d); return to && same(to, next.at) })!)
        if (next.cant === 'right' && demo.cant === 'idle') s.prove()
        demo = next
        for (let t = 0; t < f.ms; t += 50) s.update(0.05)
      }
      expect(same(s.pos, demo.at)).toBe(true); expect(s.busy).toBe(false)
      expect(s.state).toBe(demo.won ? 'home' : demo.cant === 'right' ? 'cant' : 'play')
    }
  })
})
