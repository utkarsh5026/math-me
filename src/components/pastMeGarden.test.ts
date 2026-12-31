import { describe, expect, it } from 'vitest'
import type { Pen } from './buddies/body'
import { unpack } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import file from './pastMeGarden.bin?url&inline'
import { PastMeGarden, type Act, type GardenScene } from './pastMeGarden'
import { across, along, ASPECT, cellUnder, see, seeCell, viewOf } from './pastMePlace'
import { shapeOf, type Lens, type Mat, type V3 } from './show/solid3d'
import { replay } from '../lib/howto'
import { dest, flood, generate, LEVELS, play, record, shutDoor, solve, stuckGates, type Room } from '../lib/pastme'
import { PASTME_HOWTO } from '../lib/pastmeHowto'
import { seeded } from '../lib/rng'

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [size, models] = await open(file)
addModels(buddies); addModels(models)

interface Self { from: [number, number]; to: [number, number]; k: number; body: { feel: string; at: V3; talking: boolean } }
const inside = (g: PastMeGarden) => g as unknown as { solids(p: Pen): void; frame(a: number): void; lens: Lens; cast: Self[]; doors: { y: number }[] }
const run = (g: PastMeGarden, sec: number, each?: () => void) => { for (let i = 0; i < Math.round(sec * 60); i++) { g.update(1 / 60); each?.() } }
const drawn = (g: PastMeGarden) => { const all: { name: string; m: Mat }[] = []; inside(g).solids({ draw: (name, m) => { all.push({ name, m }) } }); return all }
const make = (s: GardenScene, calm = false) => { const g = new PastMeGarden(s); g.pi.calm = calm; return g }
/** The scene the page would hand over for this plan at this turn. */
const sceneOf = (room: Room, walks: number[][], t: number, act: Act = 'play', more: Partial<GardenScene> = {}): GardenScene => {
  const at = play(room, walks, Math.max(t, ...walks.map(w => w.length))).at
  return { room, act, turn: t, trails: at.map(a => a.slice(0, t + 1)), open: room.gates.map(g => at.some(a => a[t] === g.pad)), ...more }
}
const spots = (s: GardenScene) => s.trails.map(w => w[w.length - 1])
/** Everybody stands on the square the rules say (a little to the side when they share one), and the doors are as they should be. */
const settled = (g: PastMeGarden, s: GardenScene) => {
  const n = s.room.n; expect(inside(g).cast).toHaveLength(s.trails.length)
  spots(s).forEach((c, i) => { const { at } = inside(g).cast[i].body; expect(Math.abs(at[0] * 0.45 - across(c, n))).toBeLessThan(0.45); expect(Math.abs(at[2] * 0.45 - along(c, n))).toBeLessThan(0.45) })
  inside(g).doors.forEach((d, i) => { expect(d.y).toBeCloseTo(s.open[i] ? 1 : 0, 1) })
}

describe('Past Me’s garden', () => {
  it('is small to download', () => { expect(size).toBeLessThan(90 * 1024) })

  it('has everybody and every door where the rules say, through hundreds of steps, rewinds and undos, however fast they come', () => {
    for (const calm of [false, true]) for (const level of LEVELS) for (const seed of [1, 2, 3]) {
      const r = seeded(seed), room = generate(level, r); let walks: number[][] = [[]], t = 0, s = sceneOf(room, walks, t); const g = make(s, calm), past: [number[][], number][] = []
      for (let i = 0; i < 60; i++) {
        const cur = walks.length - 1, rep = play(room, walks, Math.max(t, ...walks.map(w => w.length))), now = rep.at.map(a => a[t]), roll = r()
        if (roll < 0.1 && past.length) [walks, t] = past.pop()!
        else if (roll < 0.18 && cur + 1 < room.selves && walks[cur].length) { past.push([walks, t]); for (let k = t; k >= 0; k--) { s = sceneOf(room, walks, k, 'rewind'); g.play(s); run(g, 0.03) } walks = [...walks, []]; t = 0 }
        else {
          const m = Math.floor(r() * 5), to = dest(room, now[cur], m), gate = to === null ? -1 : shutDoor(room, now[cur], to, now.slice(0, cur))
          if (to === null || gate >= 0) { s = { ...s, bump: { id: i + 1, dir: m, gate } }; g.play(s); run(g, r() * 0.1); continue }
          past.push([walks, t]); walks = walks.map((w, j) => (j === cur ? record(w, rep.jam[cur], t, m) : w)); t++
        }
        s = sceneOf(room, walks, t); g.play(s); run(g, r() * 0.12); if (i % 12 === 11) { run(g, 1); settled(g, s) }
      }
      run(g, 1); settled(g, s)
    }
  })

  it('leans into a step that can’t be made and comes back to where it was', () => {
    const room = generate('Easy', seeded(3)), s = sceneOf(room, [[]], 0), dir = [0, 1, 2, 3].find(m => dest(room, room.start, m) === null)!
    for (const calm of [false, true]) {
      const g = make(s, calm); run(g, 0.5); g.play({ ...s, bump: { id: 1, dir, gate: -1 } }); let far = 0; const home = [across(room.start, room.n), along(room.start, room.n)]
      run(g, 0.3, () => { const { at } = inside(g).cast[0].body; far = Math.max(far, Math.hypot(at[0] * 0.45 - home[0], at[2] * 0.45 - home[1])) }); run(g, 1); settled(g, s); expect(far > 0.03).toBe(!calm)
    }
  })

  it('always shows which one is you: only you have the golden pi, and every earlier self is a snowman until the end', () => {
    for (const calm of [false, true]) for (const seed of [4, 5]) {
      const room = generate('Hard', seeded(seed)), way = solve(room); if (!way) continue
      const count = (g: PastMeGarden, name: string) => drawn(g).filter(d => d.name === name).length, t = Math.floor(way.par / 2)
      for (const act of ['play', 'rewind', 'won', 'final'] as const) { const g = make(sceneOf(room, way.walks, t, act), calm); run(g, 0.4); expect([count(g, 'goldPi'), count(g, 'carrot'), count(g, 'scarf')]).toEqual([1, way.walks.length - 1, way.walks.length - 1]) }
      const g = make(sceneOf(room, way.walks, way.par, 'out'), calm); run(g, 0.4); expect([count(g, 'goldPi'), count(g, 'carrot')]).toEqual([way.walks.length, 0]); expect(inside(g).cast.every(a => a.body.feel === 'party')).toBe(true)
    }
  })

  it('knows the square under a finger, and puts words where the lens does', () => {
    for (const n of [3, 4, 5, 6]) {
      const room: Room = { n, start: 0, exit: n * n - 1, walls: [], gates: [], selves: 2 }, g = make(sceneOf(room, [[]], 0)); inside(g).frame(ASPECT)
      for (let c = 0; c < n * n; c++) {
        for (const [dx, dz] of [[0, 0], [0.42, 0.42], [-0.42, 0.42], [0.42, -0.42], [-0.42, -0.42]]) { const p = see(viewOf(n), across(c, n) + dx, 0, along(c, n) + dz); expect(cellUnder(p.x, p.y, n)).toBe(c); for (const q of [p.x, p.y]) { expect(q).toBeGreaterThan(0); expect(q).toBeLessThan(1) } }
        const a = seeCell(c, n, 0.9), b = inside(g).lens.see([across(c, n), 0.9, along(c, n)]); expect(a.x).toBeCloseTo(b.x, 5); expect(a.y).toBeCloseTo(b.y, 5)
      }
      expect(cellUnder(0.5, 0.001, n)).toBeNull(); expect(cellUnder(0.001, 0.001, n)).toBeNull()
    }
  })

  it('hides no pad and no door sign behind a tree, a door or the way out', () => {
    // The highest thing on a square is under 0.75 tall and 0.36 deep at its top; the middle of the square behind it stays in view.
    for (const n of [4, 5, 6]) for (let c = n; c < n * n; c++) { const top = see(viewOf(n), across(c, n), 0.75, along(c, n) - 0.12), behind = seeCell(c - n, n, 0.08); expect(top.y).toBeGreaterThan(behind.y) }
  })

  it('draws only what the app ships, in every act', () => {
    for (const calm of [false, true]) for (const act of ['play', 'rewind', 'won', 'final', 'out', 'cant'] as const) {
      const r = seeded(11); let room = generate('Hard', r); while ((room.par === null) !== (act === 'cant')) room = generate('Hard', r)
      const way = solve(room)?.walks ?? [[]], g = make(sceneOf(room, way, act === 'cant' ? 0 : 6, act, { rounds: flood(room), stuck: stuckGates(room), ring: [0], arrow: act === 'play' ? room.start : room.exit }), calm); let i = 0; g.say(0, 'happy')
      run(g, 1.5, () => { if (i++ % 9 === 0) for (const { name } of drawn(g)) expect(hasModel(name) || shapeOf(name) !== undefined, name).toBe(true) })
    }
  })

  it('has whoever speaks move their mouth, and nobody else, and is ready when the speaker has gone', () => {
    const room = generate('Easy', seeded(3)), way = solve(room)!, s = sceneOf(room, way.walks, 2), g = make(s), talking = () => inside(g).cast.map(a => a.body.talking)
    g.say(0, 'happy'); expect(talking()).toEqual([true, false]); g.say(1, 'giggle'); expect(talking()).toEqual([false, true]); g.play(sceneOf(room, [[]], 0)); g.say(null); expect(talking()).toEqual([false]); g.say(5); expect(talking()).toEqual([false])
  })

  it('plays How to play to the end of each script', () => {
    for (const calm of [false, true]) for (const step of PASTME_HOWTO) {
      let s: GardenScene | null = null, g: PastMeGarden | null = null
      for (const { demo: d } of replay(step)) { s = sceneOf(step.room, d.walks.slice(0, d.cur + 1).map(w => [...w]), d.t, d.won ? 'out' : d.proved ? 'cant' : 'play'); if (g) g.play(s); else g = make(s, calm); run(g, 0.2) }
      run(g!, 1); if (s!.act !== 'cant') settled(g!, s!)
    }
  })

  it('rests with reduced motion', () => { const room = generate('Learn', seeded(1)), g = make(sceneOf(room, [[]], 0), true); run(g, 2); expect(g.resting).toBe(true) })
})
