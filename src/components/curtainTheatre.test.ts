import { describe, expect, it } from 'vitest'
import type { Pen } from './buddies/body'
import { unpack } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import file from './curtainTheatre.bin?url&inline'
import { gapAt, HIGH, spotOf, STEP } from './curtainPlace'
import { placesOf } from './CurtainPieces'
import type { Scene } from './curtainScene'
import { CurtainTheatre } from './curtainTheatre'
import { shapeOf, type Lens, type Mat } from './show/solid3d'
import { applyAll, apply, generate, LEVELS, movesFor, solve, sortedRow } from '../lib/curtain'
import { seeded } from '../lib/rng'

const open = async (u: string) => { const b = await (await fetch(u)).arrayBuffer(); return [b.byteLength, unpack(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())] as const }
const [, buddies] = await open(cast), [size, models] = await open(file)
addModels(buddies); addModels(models)

const inside = (t: CurtainTheatre) => t as unknown as { solids(p: Pen): void; frame(a?: number): void; lens: Lens }
const run = (t: CurtainTheatre, sec: number, each?: () => void) => { for (let i = 0; i < Math.round(sec * 60); i++) { t.update(1 / 60); each?.() } }
const drawn = (t: CurtainTheatre) => { const all: { name: string; m: Mat }[] = []; inside(t).solids({ draw: (name, m) => { all.push({ name, m }) } }); return all }
/** The numbers in the picture, left to right. A card face down has none. */
const numbers = (t: CurtainTheatre) => drawn(t).filter(d => d.name.startsWith('cNum')).sort((a, b) => a.m[12] - b.m[12]).map(d => +d.name.slice(4))
const make = (s: Scene, calm = false) => { const t = new CurtainTheatre(s); t.pi.calm = calm; return t }
const jumble = (n: number, seed: number) => { const r = seeded(seed); return applyAll(sortedRow(n), Array.from({ length: 6 }, () => { const all = movesFor(n); return all[Math.floor(r() * all.length)] })) }

describe('Curtain’s theatre', () => {
  it('is small to download', () => { expect(size).toBeLessThan(90 * 1024) })

  it('has every card where the rules say after a thousand moves, however fast they come', () => {
    for (const calm of [false, true]) for (const n of [4, 5, 6, 7]) {
      const r = seeded(n), all = movesFor(n); let row = jumble(n, n); const t = make({ row, act: 'study' }, calm); run(t, 1)
      for (let i = 0; i < 150; i++) { row = apply(row, all[Math.floor(r() * all.length)]); t.play({ row, act: 'study' }); expect(t.row).toEqual(row); run(t, r() * 0.3) }
      run(t, 1); expect(t.moving).toBe(false); expect(numbers(t)).toEqual(row)
      drawn(t).filter(d => d.name.startsWith('cNum')).sort((a, b) => a.m[12] - b.m[12]).forEach((d, i) => { expect(d.m[12]).toBeCloseTo(spotOf(i, n), 2) })
    }
  })

  it('never draws a number that is hidden, and turns up only the cards the reveal has reached', () => {
    for (const calm of [false, true]) for (const l of LEVELS) {
      const b = generate(l, seeded(7)), n = b.row.length, t = make({ row: b.shown, act: 'study' }, calm); run(t, 1); expect(numbers(t)).toEqual([...b.shown])
      let row: readonly number[] = b.shown; t.play({ row, act: 'trick' }); run(t, 1.4)
      for (const m of b.trick) { row = apply(row, m); t.play({ row, act: 'trick', spot: placesOf(m, n) }); run(t, 0.95, () => { expect(numbers(t)).toEqual([]) }) }
      t.play({ row, act: 'blind' }); run(t, 1, () => { expect(numbers(t)).toEqual([]) })
      for (let up = 0; up <= n; up++) { t.play({ row, act: 'roll', up }); run(t, 1); expect(numbers(t)).toEqual(row.slice(0, up)) }
    }
  })

  it('shows nothing of right or wrong until the verdict: Ip, Pi and the audience do the same for both', () => {
    const film = (row: readonly number[]) => {
      const t = make({ row, act: 'blind' }), out: string[] = []; const snap = () => { out.push(JSON.stringify(drawn(t).filter(d => !d.name.startsWith('c')).map(d => [d.name, [...d.m].map(v => v.toFixed(4))]))) }
      run(t, 2, snap); t.play({ row, act: 'roll', up: 0 }); run(t, 1.2, snap); return out
    }
    expect(film([1, 2, 3, 4, 5])).toEqual(film([3, 5, 1, 4, 2]))
  })

  it('draws only what the app ships, through whole rounds', () => {
    for (const calm of [false, true]) for (const act of ['study', 'trick', 'blind', 'peek', 'roll', 'ok', 'bad', 'replay'] as const) for (const n of [4, 7]) {
      const t = make({ row: act === 'ok' ? sortedRow(n) : jumble(n, 3), act, up: n, stars: 3 }, calm); let i = 0; t.say('pi')
      run(t, 2.5, () => { if (i++ % 8 === 0) for (const { name } of drawn(t)) expect(hasModel(name) || shapeOf(name) !== undefined, name).toBe(true) })
    }
  })

  it('gives Ip’s hat to Pi for full marks and nothing less, and there is always just one', () => {
    for (const calm of [false, true]) for (const stars of [1, 2, 3]) {
      const t = make({ row: sortedRow(5), act: 'roll', up: 5 }, calm); run(t, 1); t.play({ row: sortedRow(5), act: 'ok', stars })
      run(t, 3, () => { expect(drawn(t).filter(d => d.name === 'topHat')).toHaveLength(1) })
      const at = (name: string) => drawn(t).find(d => d.name === name)!.m, near = (name: string) => Math.hypot(at('topHat')[12] - at(name)[12], at('topHat')[13] - at(name)[13])
      expect(near('hood') < near('hood2')).toBe(stars === 3)
    }
  })

  it('keeps Pi off the cards while it sits and talks', () => {
    for (const n of [4, 5, 6, 7]) {
      const t = make({ row: jumble(n, 2), act: 'study' }); run(t, 1); inside(t).frame(); t.say('pi')
      const foot = inside(t).lens.see([0, 0.02, 0.1]).y
      const clear = () => { const hood = drawn(t).find(d => d.name === 'hood')!.m, top = inside(t).lens.see([hood[12], hood[13] + 0.62 * Math.hypot(hood[4], hood[5], hood[6]), hood[14]]).y; expect(top).toBeGreaterThan(foot) }
      run(t, 2, clear)
      for (const feel of ['sad', 'cross', 'proud', 'cheeky'] as const) for (const act of ['bad', 'replay'] as const) { t.play({ row: jumble(n, 2), act }); t.say('pi', feel); run(t, 3, clear); expect(t.pi.feel).toBe(feel); t.say(null) }
    }
  })

  it('fits the whole row in the picture, with each ⇄ halfway between its cards', () => {
    for (const n of [4, 5, 6, 7]) {
      const t = make({ row: sortedRow(n), act: 'study' }); inside(t).frame(); const see = (x: number, y: number) => inside(t).lens.see([x, y, 0.1])
      for (const x of [spotOf(0, n) - STEP / 2, spotOf(n - 1, n) + STEP / 2]) for (const y of [0, HIGH]) { const p = see(x, y); expect(p.x).toBeGreaterThan(0.02); expect(p.x).toBeLessThan(0.98); expect(p.y).toBeLessThan(0.9) }
      for (let i = 0; i < n - 1; i++) expect(gapAt(i, n)).toBeCloseTo(see(spotOf(i + 0.5, n), HIGH / 2).x, 1)
    }
  })

  it('takes over in the middle of a round, and rests with reduced motion', () => {
    const b = generate('Hard', seeded(2)), t = make({ row: b.row, act: 'blind' }, true); run(t, 0.1); expect(numbers(t)).toEqual([]); expect(t.row).toEqual([...b.row])
    const end = applyAll(b.row, solve(b.row)); t.play({ row: end, act: 'ok', stars: 3 }); run(t, 0.1); expect(numbers(t)).toEqual(sortedRow(6)); run(t, 2); expect(t.resting).toBe(true)
  })
})
