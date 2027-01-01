import { describe, expect, it } from 'vitest'
import { DIRS, generate, LEVELS, ORIENTATIONS, NORMAL, roll, solve, type Board } from '../lib/roll'
import { ROLL_HOWTO } from '../lib/rollHowto'
import { seeded } from '../lib/rng'
import type { Pen } from './buddies/body'
import { unpack } from './buddies/pack'
import { addModels, hasModel, trianglesIn } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import { RollBasket, solidTurn } from './rollBasket'
import file from './rollBasket.bin?url&inline'
import { aim, basketSpot, bubbleAt, cellOn, mustSee, SHAPE, spotOn } from './rollPlace'
import { PI, TALL } from './rollPi'
import { RollShow, type Tell } from './rollShow'
import { Lens, shapeOf, type Mat } from './show/solid3d'

// The rules are held in rollShow.test.ts, and the basket paints that same
// show. These hold what the picture adds: the die lies as the rules say, a tap
// finds its square, Pi is where the show wants it and never in the way, and
// nothing is drawn that the app doesn't ship.

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [bytes, models] = await open(file)
addModels(buddies); addModels(models)

const board = (seed: number, can = true): Board => { for (let k = seed; ; k += 97) { const b = generate(LEVELS[seed % LEVELS.length], seeded(k)); if ((b.par !== null) === can) return b } }
const play = (b: Board, o: { calm?: boolean; quick?: boolean; stars?: number; told?: Tell[] } = {}) => {
  const game = new RollShow({ board: b, skin: 1, quick: o.quick ?? true, calm: o.calm, stars: () => o.stars ?? 3, tell: e => o.told?.push(e) }), s = new RollBasket(game); s.pi.calm = !!o.calm
  return { game, s, run: (sec: number, each?: () => void) => { for (let i = 0; i < Math.round(sec * 30); i++) { s.update(1 / 30); each?.() } } }
}
const drawn = (s: RollBasket) => { const all: { name: string; m: Mat }[] = []; s.solids({ draw: (name: string, m: Mat) => { all.push({ name, m }) } } as Pen); return all }
const settle = ({ game, s }: ReturnType<typeof play>, each?: () => void) => { for (let i = 0; game.busy; i++) { if (i > 900) throw new Error('it never stops'); s.update(1 / 30); each?.() } }

describe('Roll’s basket', () => {
  it('is small to download', () => { expect(bytes).toBeLessThan(160 * 1024) })

  it('turns the die in the picture exactly as the rules do, all 24 ways', () => {
    for (const R of ORIENTATIONS) for (const n of Object.values(NORMAL)) {
      const M = solidTurn(R), p = [n[0], n[2], n[1]], to = [0, 1, 2].map(i => M[i] * p[0] + M[4 + i] * p[1] + M[8 + i] * p[2]), want = R.map(r => r[0] * n[0] + r[1] * n[1] + r[2] * n[2])
      expect(to[0]).toBeCloseTo(want[0]); expect(to[1]).toBeCloseTo(want[2]); expect(to[2]).toBeCloseTo(want[1])
    }
  })

  it('draws the die on its square after every roll and undo, and only models the app ships, through whole games', () => {
    for (const calm of [false, true]) for (const seed of [1, 2, 3, 4, 5, 6]) {
      const b = board(seed), p = play(b, { calm, quick: seed % 2 === 0 }), { game, s } = p, rnd = seeded(seed), names = new Set<string>(), look = () => { for (const d of drawn(s)) names.add(d.name) }
      let f = 0; settle(p, () => { if (f++ % 4 === 0) look() })
      for (let k = 0; k < 30 && game.state === 'play'; k++) {
        if (rnd() < 0.2) game.undo(); else { const d = DIRS[Math.floor(rnd() * 4)]; if (rnd() < 0.5) { game.lean(d); p.run(0.3, () => { if (f++ % 5 === 0) look() }) } game.go(d) }
        settle(p, () => { if (f++ % 7 === 0) look() }); game.fid = null; p.run(0.5); game.fid = null
        const die = drawn(s).find(d => d.name === 'aDie')!.m; expect(die[12]).toBeCloseTo(game.pos.x + 0.5 - b.n / 2, 2); expect(die[14]).toBeCloseTo(game.pos.y + 0.5 - b.n / 2, 2)
      }
      for (const n of names) expect(hasModel(n) || shapeOf(n as never) !== undefined, n).toBe(true)
    }
  })

  it('takes a tap to mean the square under it, and keeps the whole basket in the picture, in any shape', () => {
    const l = new Lens()
    for (const n of [3, 4, 5]) for (const aspect of [1 / SHAPE, 1, 0.8, 1.3, 1.6]) {
      aim(l, n, aspect)
      for (let i = 0; i < n * n; i++) { const p = spotOn(l, n, (i % n) + 0.5, Math.floor(i / n) + 0.5); expect(cellOn(l, n, p.x, p.y)).toBe(i) }
      for (const q of mustSee(n)) { const p = l.see(q); for (const v of [p.x, p.y]) { expect(v).toBeGreaterThan(-0.02); expect(v).toBeLessThan(1.02) } }
      // On a phone 358 wide every square is at least a fingertip apart.
      if (aspect === 1 / SHAPE) { const a = spotOn(l, n, 0.5, 0.5), b = spotOn(l, n, 1.5, 0.5); expect((b.x - a.x) * 358).toBeGreaterThan(40); expect(parseFloat(basketSpot(n, 0).left)).toBeCloseTo(a.x * 100, 3) }
    }
  })

  it('can take over in the middle of a roll, and the game ends the same', () => {
    const b = board(4), told: Tell[] = [], game = new RollShow({ board: b, skin: 0, quick: true, stars: () => 3, tell: e => told.push(e) }), way = solve(b, b.start)!
    game.go(way[0]); for (let i = 0; i < 5; i++) game.update(1 / 60)
    const s = new RollBasket(game); for (let i = 0; i < 60; i++) s.update(1 / 60)
    for (const d of way.slice(1)) { game.go(d); for (let i = 0; i < 90; i++) s.update(1 / 60) }
    expect(game.state).toBe('home'); expect(told.filter(e => e.k === 'home')).toHaveLength(1)
  })
})

describe('Pi in the basket', () => {
  it('stands where the show wants it once it is done moving, and dances on top of a die that is home', () => {
    for (const seed of [1, 2, 3, 4, 5]) for (const calm of [false, true]) {
      const b = board(seed), p = play(b, { calm }), { game, s } = p
      for (const d of solve(b, b.start)!) { game.go(d); settle(p); game.fid = null }
      p.run(1.2); const [x, , z] = s.pi.at
      expect(x * PI).toBeCloseTo(game.pos.x + 0.5 - b.n / 2, 0); expect(z * PI).toBeCloseTo(game.pos.y + 0.5 - b.n / 2, 0); expect(s.pi.at[1] * PI).toBeGreaterThan(0.75)
      expect(s.pi.feel).toBe('party')
    }
  })
  it('never holds up the player: whatever it is doing, a roll counts at once', () => {
    for (const k of ['wool', 'knit', 'wave', 'yawn', 'nudge'] as const) {
      const b = board(2), { game, s, run } = play(b), d = solve(b, b.start)![0]
      game.fid = { k, t: 0, dur: 4, x: 0 }; run(0.7); game.go(d)
      expect(game.pos).toEqual(roll(b, b.start, d)); s.update(1 / 30); expect(game.fid).toBeNull()
    }
  })
  it('finds things to do when it waits, and nods off in the end', () => {
    const b = board(3), told: Tell[] = [], { run } = play(b, { told }); run(120)
    const did = new Set(told.map(e => (e.k === 'pastime' ? e.what : e.k))); for (const k of ['wool', 'knit', 'wave', 'yawn']) expect(did, k).toContain(k)
  })
  it('takes things as they come: a bonk, a near miss, a wrong claim, a proof', () => {
    const b = board(2), one = play(b), wall = DIRS.find(d => !roll(b, b.start, d))!
    one.game.go(wall); one.run(0.1); expect(one.s.pi.feel).toBe('dizzy'); one.run(1.6); one.game.fid = null; one.run(0.1); expect(one.s.pi.feel).not.toBe('dizzy')
    one.game.nope(); one.run(0.1); expect(one.s.pi.feel).toBe('fume')
    const no = play(board(2, false)); no.game.prove(); no.run(4); expect(no.s.pi.feel).toBe('proud')
  })
  it('never stands on gold or on the hint’s arrow while there is another side', () => {
    for (let seed = 1; seed < 30; seed++) {
      const b = board(seed), { game, run } = play(b), d = solve(b, b.start)![0]; game.setAids({ chess: true, dir: d }); run(0.6)
      const on = [Math.floor(game.pal.x), Math.floor(game.pal.y)], next = roll(b, b.start, d)!, free = (s: number) => { const x = b.start.x + s; return x >= 0 && x < b.n && !b.walls.includes(b.start.y * b.n + x) && !(x === b.goal.x && b.start.y === b.goal.y) && x !== next.x }
      if (free(1) || free(-1)) expect(on).not.toEqual([next.x, next.y])
    }
  })
  it('has small feet: it stands on the floor, not in it', () => { const { s, run } = play(board(1), { calm: true }); run(1); expect((s.pi.at[1] - TALL) * PI).toBeGreaterThan(-0.05) })
  it('speaks in a bubble that stays in the picture and leaves the die, the gold and the mirror alone when it can', () => {
    const W = 358, H = W * SHAPE; let clear = 0, all = 0
    for (let seed = 1; seed < 20; seed++) {
      const b = board(seed), p = play(b), { game, s } = p, l = (s as unknown as { frame(w: number, h: number): void })
      for (const d of solve(b, b.start)!) {
        l.frame(W, H); const { head, feet, keep } = s.bubble()
        for (const w of [60, 190]) { const at = bubbleAt(head, feet, w, 28, keep, W, H); expect(at.left).toBeGreaterThanOrEqual(0); expect(at.left + w).toBeLessThanOrEqual(W); expect(at.top).toBeGreaterThanOrEqual(0); expect(at.top + 28).toBeLessThanOrEqual(H); all++; if (keep.slice(1).every(r => at.left + w <= r.x0 + 4 || at.left >= r.x1 - 4 || at.top + 28 <= r.y0 + 4 || at.top >= r.y1 - 4)) clear++ }
        game.go(d); settle(p); game.fid = null
      }
    }
    expect(clear / all).toBeGreaterThan(0.85)
  })
})

describe('How to play', () => {
  it('has a basket of its own size, and every frame is drawn from models that ship', () => {
    for (const st of ROLL_HOWTO) { const { s, run } = play(st.board); run(0.2); for (const d of drawn(s)) expect(hasModel(d.name) || shapeOf(d.name as never) !== undefined, d.name).toBe(true) }
  })
})

it('is light enough for a phone: the board, Pi and the mirror’s second look together', () => {
  const { s, run } = play(board(1)); run(0.5)
  const heavy = (l: { name: string }[]) => l.reduce((n, d) => n + trianglesIn(d.name as never), 0), all = drawn(s)
  expect(heavy(all) + heavy(all.filter(d => /^(aDie|aCord|aPip)/.test(d.name)))).toBeLessThan(160_000)
})
