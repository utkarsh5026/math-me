import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { unpack } from './buddies/pack'
import { addModels, hasModel } from './buddies/painter'
import cast from './buddies/buddies.bin?url&inline'
import { MinesDrawn } from './minesDrawn'
import file from './minesGarden.bin?url&inline'
import { MinesGarden } from './minesGarden'
import { ASPECT, rectOf, type Heard, type MinesShow } from './minesShow'
import { shapeOf } from './show/solid3d'
import { generate, nbrs, numberAt } from '../lib/mines'
import { DIG_MAX, FUSE, HUSH, partyAt, QUIET, zip } from '../lib/minesDig'
import { MINES_HOWTO } from '../lib/minesHowto'
import { play, see, start, type Round } from '../lib/minesRound'
import { seeded } from '../lib/rng'
import { moment, streakOf } from '../test/minesMoments'

/** A canvas that writes down everything it is asked to paint. */
function paper() {
  const log: string[] = [], say = (x: unknown) => (typeof x === 'number' ? x.toFixed(4) : typeof x === 'string' ? x : Array.isArray(x) ? x.join() : '*'), own: Record<string | symbol, unknown> = { canvas: { width: 360, height: Math.round(360 / ASPECT) } }
  const c = new Proxy(own, { get: (t, k) => t[k] ?? ((...a: unknown[]) => { log.push(`${String(k)}(${a.map(say).join()})`); return { width: 10 } }), set: (t, k, v) => { t[k] = v; log.push(`${String(k)}=${say(v)}`); return true } })
  return { c: c as unknown as CanvasRenderingContext2D, log }
}
beforeAll(() => { vi.stubGlobal('document', { createElement: () => { const p = paper(); return { width: 0, height: 0, getContext: () => p.c } } }) })
afterAll(() => { vi.unstubAllGlobals() })

/** Everything one frame shows: each solid and where it is, or each stroke of the flat one. */
function frame(s: MinesShow): string[] {
  if (!(s instanceof MinesGarden)) { const p = paper(); s.draw(p.c, 360, 360 / ASPECT); return p.log }
  const out: string[] = []
  s.solids({ draw: (name, m, c, f) => { out.push(`${name} ${Array.from(m, x => x.toFixed(4)).join()} ${String(c)} ${JSON.stringify(f)}`) } })
  return [...out, JSON.stringify(s['mood']())]
}
const LOOKS: [string, (r: Round) => MinesShow][] = [['in 3D', r => new MinesGarden(see(r))], ['flat', r => new MinesDrawn(see(r))]]
const run = (s: MinesShow, secs: number) => { for (let i = 0; i < Math.round(secs * 60); i++) s.update(1 / 60) }

/** The same board to the eye, with its bombs somewhere else. */
function moved(r: Round, seed: number): Round | null {
  const { b } = r, dice = seeded(seed), hidden = [...r.k.keys()].filter(i => r.k[i] === -1), open = [...r.k.keys()].filter(i => r.k[i] === 0)
  for (let t = 0; t < 4000; t++) {
    const mines = b.mines.slice()
    for (let n = 0; n < 1 + Math.floor(dice() * 4); n++) { const x = hidden[Math.floor(dice() * hidden.length)], y = hidden[Math.floor(dice() * hidden.length)]; if (mines[x] && !mines[y]) { mines[x] = false; mines[y] = true } }
    if (mines.some((m, i) => m !== b.mines[i]) && open.every(i => numberAt(b.w, b.h, mines, i) === r.nums[i])) return { ...r, b: { ...b, mines }, nums: mines.map((_, i) => numberAt(b.w, b.h, mines, i)) }
  }
  return null
}

describe.each(LOOKS)('the mole’s garden, %s', (_, make) => {
  it('does the same near a bomb as anywhere else: the same touches on a board with its bombs moved paint the same pictures', { timeout: 60_000 }, () => {
    let pairs = 0, changed = new Set<string>()
    for (let n = 0; n < 12 && pairs < 4; n++) {
      const a = start(generate(n % 2 ? 'Hard' : 'Medium', 'classic', seeded(n + 1))), b = moved(a, n + 1)
      if (!b) continue
      pairs++; a.b.mines.forEach((m, i) => { if (m !== b.b.mines[i]) changed.add(`${n}:${i}`) })
      const shows = [a, b].map(make), heard: string[][] = [[], []]; shows.forEach((s, k) => { s.on(h => { heard[k].push(JSON.stringify(h)) }) })
      let rounds = [a, b]
      const both = (go: (s: MinesShow) => void) => { shows.forEach(go) }, same = (frames: number) => { for (let f = 0; f < frames; f++) { both(s => { s.update(1 / 60) }); if (f % 3 === 0) expect(frame(shows[1])).toEqual(frame(shows[0])) } }
      same(50)
      for (let i = 0; i < a.k.length; i++) {
        // A finger that rests on a cell, a pointer over it, and a flag planted and pulled out again.
        both(s => { s.point(i); s.touch(i) }); same(7); both(s => { s.touch(-1) }); same(3)
        if (i % 3 === 0 && a.k[i] === -1) for (let k = 0; k < 2; k++) { const d = rounds.map(r => play(r, { do: 'flag', i })); rounds = d.map(x => x.r); shows.forEach((s, j) => { s.play(see(d[j].r), d[j].tell) }); same(9) }
      }
      both(s => { s.point(-1) }); same(60)
      expect(heard[1]).toEqual(heard[0]); expect(heard[0].length).toBeGreaterThan(5)
    }
    expect(pairs).toBeGreaterThan(2); expect(changed.size).toBeGreaterThan(5)
  })

  it('opens eight at once, a whole zip, and the biggest pool there is, in half a second', () => {
    const big = (() => { for (let s = 1; ; s++) { const r = start(generate('Hard', 'classic', seeded(s))); const i = [...r.k.keys()].find(j => r.k[j] === -1 && !r.b.mines[j] && play(r, { do: 'dig', i: j }).tell.k === 'open' && (play(r, { do: 'dig', i: j }).tell as { cells: readonly number[] }).cells.length >= 9); if (i !== undefined) return { round: r, move: { do: 'dig' as const, i } } } })()
    for (const m of [moment('eight'), moment('zip'), big]) {
      const s = make(m.round); run(s, 1.5)
      const d = play(m.round, m.move); expect(d.tell.k).toBe('open'); s.play(see(d.r), d.tell)
      s.update(1 / 60); expect(s.clear).toBe(false)
      for (let f = 1; f < DIG_MAX * 60; f++) s.update(1 / 60)
      expect(s.clear).toBe(true)
      // Nothing is left in the air over the board: no piece of a lid and no crumb.
      if (s instanceof MinesGarden) expect(frame(s).filter(x => /^mSod\d\d /.test(x))).toEqual([])
      expect(s.crumbs).toEqual([])
      d.r.k.forEach((k, i) => { if (k === 0) { expect(s.lid(s.tiles[i])).toBeNull(); expect(s.num(s.tiles[i])).toBeGreaterThan(0.95) } })
    }
  })

  it.each([false, true])('ends where the rules say, however fast you tap (less motion: %s)', calm => {
    const dice = seeded(4)
    for (let n = 0; n < 6; n++) {
      let r = start(generate((['Easy', 'Medium', 'Hard'] as const)[n % 3], 'classic', seeded(n + 20))); const s = make(r), heard: Heard[] = []; s.calm = calm; s.on(h => { heard.push(h) })
      let opened = 0, booms = 0
      for (let t = 0; t < 160; t++) {
        const i = Math.floor(dice() * r.k.length), d = play(r, { do: (['dig', 'flag', 'chord', 'dig'] as const)[Math.floor(dice() * 4)], i })
        if (d.tell.k === 'open') opened += d.tell.cells.length; if (d.tell.k === 'boom') booms++
        r = d.r; s.touch(i); s.play(see(r), d.tell); run(s, dice() * 0.08)
      }
      run(s, 6); const seen = see(r)
      seen.cells.forEach((c, i) => {
        const q = s.tiles[i]
        expect(s.num(q)).toBeCloseTo(c.s === 'open' ? 1 : 0); expect(s.lid(q) !== null).toBe(c.s === 'closed' || c.s === 'flag' || c.s === 'mine'); expect(s.pieces(q, [[0, 0, 0]])).toEqual([])
        expect(s.flagOf(q) !== null).toBe(c.s === 'flag'); expect(s.bombOf(q)?.mood).toBe(c.s === 'boom' ? 'dizzy' : c.s === 'mine' ? 'sleep' : undefined); expect(s.sweetOf(q)?.way).toBe(c.s === 'candy' ? 1 : undefined)
      })
      const count = (...k: string[]) => heard.filter(h => k.includes(h.k)).length
      expect(count('crack', 'pop')).toBe(opened); expect(count('boom')).toBe(booms); expect(count('fuse')).toBe(booms); expect(count('party')).toBe(r.phase === 'won' ? 1 : 0); expect(s.crumbs).toEqual([]); expect(s.busy).toBe(false)
    }
  })

  it('holds everything still for a moment before a bomb goes off, then knocks the lids around it by distance alone', () => {
    const m = moment('bomb'), s = make(m.round), heard: string[] = []; s.on(h => { heard.push(h.k) }); run(s, 1.5)
    const d = play(m.round, m.move); s.play(see(d.r), d.tell); run(s, FUSE - 0.05); expect(heard).toEqual(['fuse'])
    while (!heard.includes('hush')) s.update(1 / 60)
    const was = s.now; let still = 0; while (!heard.includes('boom')) { expect(s.now).toBe(was); s.update(1 / 60); still += 1 / 60 }
    expect(still).toBeGreaterThan(HUSH - 0.02); expect(still).toBeLessThan(HUSH + 0.05)
    const { w } = m.round.b, at = m.move.i, near = new Set(nbrs(w, m.round.b.h)[at]), push = s.tiles.filter(q => near.has(q.i)).map(q => Math.hypot(...q.knockBy))
    expect(push.every(k => Math.abs(k - 1) < 1e-9)).toBe(true)
  })
  it('does not make anyone wait for a fuse', () => {
    const wait = (tap: boolean) => { const m = moment('bomb'), s = make(m.round); let gone = false, t = 0; s.on(h => { if (h.k === 'boom') gone = true }); run(s, 1.5); const d = play(m.round, m.move); s.play(see(d.r), d.tell); if (tap) { const i = d.r.k.findIndex((k, j) => k === -1 && !d.r.flags[j]), e = play(d.r, { do: 'flag', i }); s.play(see(e.r), e.tell) } while (!gone) { s.update(1 / 60); t += 1 / 60 } return t }
    expect(wait(true)).toBeLessThan(wait(false) * 0.6)
  })
  it('is quiet for half a beat after the last safe cell, and then every bomb turns into a sweet', () => {
    const m = moment('last'), s = make(m.round), heard: [string, number][] = []; run(s, 1.5); const t0 = s.now; s.on(h => { heard.push([h.k, s.now - t0]) })
    const d = play(m.round, m.move); expect(d.r.phase).toBe('won'); s.play(see(d.r), d.tell); run(s, 5)
    const when = (k: string) => heard.filter(h => h[0] === k).map(h => h[1]), quiet = when('quiet')[0]
    expect(when('sweet')).toHaveLength(d.r.b.total); expect(when('drop')).toHaveLength(d.r.b.total)
    expect(when('sweet')[0] - quiet).toBeGreaterThan(QUIET - 0.02); expect(heard.filter(h => h[1] > quiet && h[1] < when('sweet')[0] - 0.001)).toEqual([])
  })
  it('throws nothing and never freezes when the player asks for less motion', () => {
    for (const name of ['eight', 'bomb', 'last'] as const) { const m = moment(name), s = make(m.round); s.calm = true; run(s, 0.2); const d = play(m.round, m.move); s.play(see(d.r), d.tell); for (let f = 0; f < 200; f++) { s.update(1 / 60); expect(s.crumbs).toEqual([]); expect(s.shake).toBe(0); expect(s.now).toBeCloseTo(0.2 + (f + 1) / 60, 5) } }
  })
})

it('a streak throws bigger crumbs, and a lucky guess none at all', () => {
  const { round, moves } = streakOf(), s = new MinesGarden(see(round)); let r = round; const sizes: number[] = []; run(s, 1)
  for (const m of moves) { const d = play(r, m); r = d.r; s.play(see(r), d.tell); if (d.tell.k === 'open' && !d.tell.won) sizes.push(s.tiles[d.tell.from].size); run(s, 0.4) }
  expect(sizes).toEqual([...sizes].sort((a, b) => a - b)); expect(sizes[sizes.length - 1]).toBeGreaterThan(0.5)
  const l = moment('lucky'), t = new MinesGarden(see(l.round)), d = play(l.round, l.move); t.play(see(d.r), d.tell); expect(d.r.streak).toBe(0)
  for (let f = 0; f < 30; f++) { t.update(1 / 60); expect(t.crumbs).toEqual([]) }
})

it('draws only models that are there, and they stay small to download', async () => {
  for (const f of [cast, file]) { const z = await (await fetch(f)).arrayBuffer(); addModels(unpack(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())); if (f === file) expect(z.byteLength).toBeLessThan(150 * 1024) }
  const used = new Set<string>()
  for (const name of ['one', 'eight', 'zip', 'flag', 'bomb', 'lucky', 'last'] as const) { const m = moment(name), s = new MinesGarden(see(m.round)), d = play(m.round, m.move); run(s, 1); s.play(see(d.r), d.tell); for (let f = 0; f < 60; f++) { run(s, 0.06); s.solids({ draw: n => { used.add(n) } }) } }
  expect([...used].filter(n => !hasModel(n) && !shapeOf(n))).toEqual([])
})

it('lays every cell under its own button, on a board of any shape, and keeps it there when the phone tilts', () => {
  for (const b of [...MINES_HOWTO.map(x => x.board), generate('Medium', 'classic', seeded(1)), generate('Hard', 'classic', seeded(1))]) {
    const s = new MinesGarden(see(start(b))), r = rectOf(b.w, b.h), pane = s['pane']
    expect((r.width / b.w / 100) * ASPECT).toBeCloseTo(r.height / b.h / 100, 6)
    for (const [x, y] of [[0, 0], [2.6, -1.8]]) { pane.look(x, y); for (const q of s.tiles) { const p = pane.see([q.x, q.y, 0]); expect(p.x * 100).toBeCloseTo(r.left + ((q.i % b.w) + 0.5) * (r.width / b.w), 3); expect(p.y * 100).toBeCloseTo(r.top + (Math.floor(q.i / b.w) + 0.5) * (r.height / b.h), 3) } }
  }
})
it.each([false, true])('has its party when the page expects it (less motion: %s)', calm => {
  for (const make of [MinesGarden, MinesDrawn]) { const m = moment('last'), s = new make(see(m.round)); s.calm = calm; run(s, 1.5); let t = 0, at = -1; s.on(h => { if (h.k === 'party') at = t }); const d = play(m.round, m.move); if (d.tell.k !== 'open') throw new Error('not a dig'); s.play(see(d.r), d.tell); while (at < 0 && t < 9) { t += 1 / 60; s.update(1 / 60) } expect(Math.abs(at - partyAt(zip(d.r.b.w, d.tell.from, d.tell.cells), d.r.b.total - d.r.booms.length, calm))).toBeLessThan(0.05) }
})
