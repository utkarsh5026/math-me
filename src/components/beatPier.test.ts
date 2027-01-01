import { describe, expect, it } from 'vitest'
import type { Pen } from './buddies/body'
import { unpack, type Model } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import file from './beatPier.bin?url&inline'
import { BeatShow, LANE_X, SMALL } from './beatShow'
import { shapeOf } from './show/solid3d'
import { BeatRun } from '../lib/beatRun'
import { ROWS } from '../lib/beatTables'
import { BeatDemoRun, BEAT_HOWTO } from '../lib/beatTablesHowto'
import { replay } from '../lib/howto'
import { seeded } from '../lib/rng'

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [size, models] = await open(file)
addModels(buddies); addModels(models)
const listed = (b: ArrayBuffer) => JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, new DataView(b).getUint32(0, true)))) as Model[]

/** A song and its pier, moved on by hand. `slips` are the rows somebody gets wrong, `lets` the ones they let go. */
function song({ first = 0, slips = [] as number[], lets = [] as number[], calm = false, dark = false } = {}) {
  const run = new BeatRun('mix', first, seeded(7)); let t = run.from; run.clock = () => t
  const s = new BeatShow(run); s.pi.calm = calm; s.dark = dark; run.on(e => { s.hear(e) })
  const go = (ms: number, each?: () => void) => { for (const end = t + ms; t < end; t += 1000 / 60) { const i = run.next; if (i >= 0 && t >= run.hits[i] && !lets.includes(i)) run.tap((run.rows[i].lane + +slips.includes(i)) % 3); run.pass(); s.update(1 / 60); each?.() } }
  return { run, s, go }
}
const names = (s: BeatShow, seen: Set<string>) => { const pen: Pen = { draw: x => { seen.add(x) } }; s.solids(pen) }
/** Phones and a desktop window: the stage's width and height. */
const SHAPES = [[328, 432], [343, 459], [358, 608], [398, 608], [448, 608], [310, 290]] as const

describe('the pier', () => {
  it('is small to download', () => { expect(size).toBeLessThan(260 * 1024) })
  it('draws only what the app ships, and ships only what it draws', () => {
    const seen = new Set<string>()
    for (const calm of [false, true]) for (const dark of [false, true]) { const g = song({ slips: [11], lets: [13], calm, dark }); g.go(45_000, () => { names(g.s, seen) }); expect(g.run.over).toBe(true) }
    for (const x of seen) expect(hasModel(x) || shapeOf(x) !== undefined, x).toBe(true)
    expect(listed(models).map(m => m.name).filter(x => !seen.has(x))).toEqual([])
  })
  it('shows a number on every answer that is still open, and none on one that has been played', () => {
    const g = song({ first: 10 }); g.go(1500)
    for (let k = 0; k < 40; k++) {
      g.go(180); let digits = 0; g.s.solids({ draw: x => { if (/^n\d$/.test(x)) digits++ } })
      const up = g.run.rows.filter((_, i) => g.run.marks[i] === 'open' && g.run.along(i) >= -0.12 && g.run.along(i) <= 1.35)
      expect(digits).toBeGreaterThanOrEqual(up.flatMap(r => r.opts).join('').length); if (!up.length) break
    }
  })
  it('has each key, and the answer about to reach it, under its own finger, in every shape of screen', () => {
    const { s } = song()
    for (const [w, h] of SHAPES) { const l = s.aim(w, h); LANE_X.forEach((x, lane) => { for (const z of [0, -1]) { const p = l.see([x * SMALL, 0.3 * SMALL, z * SMALL]); expect(Math.floor(p.x * 3), `${w}x${h}`).toBe(lane); expect(p.y).toBeLessThan(1); expect(p.y).toBeGreaterThan(0) } expect(l.see([x * SMALL, 0, 0]).y).toBeGreaterThan(0.4) }) }
  })
  it('keeps the whole band in the picture to the end', () => {
    const g = song(); g.go(45_000)
    for (const [w, h] of SHAPES) { const l = g.s.aim(w, h); for (const x of [-3, 3]) for (const y of [0.42, 3.5]) { const p = l.see([x * 1.2 * SMALL, y * SMALL, -13.4 * SMALL]); expect(Math.min(p.x, p.y)).toBeGreaterThan(-0.01); expect(Math.max(p.x, p.y)).toBeLessThan(1.01) } }
  })
  it('gets darker through the song, by day and by night', () => {
    for (const dark of [false, true]) { const g = song({ dark }); let was = g.s.dusk; for (let k = 0; k < 9; k++) { g.go(5000); expect(g.s.dusk).toBeGreaterThanOrEqual(was - 1e-9); was = g.s.dusk } expect(was).toBeGreaterThan(0.85) }
  })
  it('never draws more than a phone can take', () => { const g = song(); let most = 0; g.go(45_000, () => { most = Math.max(most, g.s.weigh().tris) }); expect(most).toBeLessThan(200_000) })
  it('decides nothing: the run comes out the same with nobody watching', () => {
    const a = song({ slips: [3, 9], lets: [15] }); a.go(45_000); const r = new BeatRun('mix', 0, seeded(7)); let t = r.from; r.clock = () => t
    for (; !r.over; t += 1000 / 60) { const i = r.next; if (i >= 0 && t >= r.hits[i] && i !== 15) r.tap((r.rows[i].lane + +[3, 9].includes(i)) % 3); r.pass() }
    expect(a.run.marks).toEqual(r.marks); expect(a.run.right).toBe(ROWS - 3)
  })
  it('plays How to play to where its script says', () => {
    for (const st of BEAT_HOWTO) {
      let wall = 1; const r = new BeatDemoRun(() => wall), s = new BeatShow(r), seen = new Set<string>(); r.on(e => { s.hear(e) })
      replay(st).forEach((x, k) => { r.show(x.demo); for (const end = wall + (st.frames[k - 1]?.ms ?? 200); wall < end; wall += 16) { s.update(0.016); names(s, seen) } })
      for (const x of seen) expect(hasModel(x) || shapeOf(x) !== undefined, x).toBe(true); expect(s.dusk).toBeLessThan(0.3)
    }
  })
})

describe('every game’s models', () => {
  it('share one list of names, so no two are called the same unless they are the same', async () => {
    const files = import.meta.glob<string>('./**/*.bin', { query: '?url&inline', import: 'default', eager: true }), had = new Map<string, string>(); expect(Object.keys(files).length).toBeGreaterThan(5)
    for (const [f, u] of Object.entries(files)) for (const m of listed((await open(u))[1])) { const same = JSON.stringify([m.half, m.mid, m.verts, m.tris]), was = had.get(m.name); if (was) expect(was, `${m.name} in ${f}`).toBe(same); had.set(m.name, same) }
  })
})
