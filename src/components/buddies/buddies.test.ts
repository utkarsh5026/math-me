import { describe, expect, it } from 'vitest'
import { shapeOf } from '../show/solid3d'
import { ACTS, PiBody, type Feel, type Pen } from './body'
import { COLS, FACES, feelOf } from './faces'
import { LOOK, Pace, SLOW, STEPS } from './pace'
import { unpack, type Model } from './pack'
import { addModels, hasModel } from './painter'
import { SCENES } from './scenes'
import file from './buddies.bin?url&inline'
import { HomeShow, MeetShow, RivalShow, SiteShow, SoloShow, WinShow } from './shows'

const packed = await (await fetch(file)).arrayBuffer()
const whole = unpack(await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())
addModels(whole)

describe('the models', () => {
  const size = new DataView(whole).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(whole, 4, size))) as Model[]
  it('stay small to download', () => { expect(packed.byteLength).toBeLessThan(200 * 1024) })
  it('unpack to triangles between corners that exist, inside each model’s own box', () => {
    let at = 4 + size
    expect(at % 4).toBe(0)
    for (const m of list) {
      const i = new Uint16Array(whole, at + m.verts * 16, m.tris * 3), v = new Int16Array(whole, at, m.verts * 8), used = new Set(i)
      expect(Math.max(...used), m.name).toBe(m.verts - 1); expect(used.size, m.name).toBe(m.verts)
      let far = 0; for (let k = 0; k < m.verts; k++) for (const c of [0, 1, 2]) far = Math.max(far, Math.abs(v[k * 8 + c]))
      // The longest side of a model reaches the edge of its box.
      expect(far, m.name).toBeGreaterThan(32700)
      at += m.verts * 16 + Math.ceil((m.tris * 6) / 4) * 4
    }
    expect(at).toBe(whole.byteLength)
  })
})

/** Acts a show out and notes everything it draws. */
const drawn = (s: { update(dt: number): void }, secs: number) => {
  const names = new Set<string>(), pen: Pen = { draw: x => { if (typeof x === 'string') names.add(x) } }
  for (let t = 0; t < secs; t += 1 / 30) { s.update(1 / 30); (s as unknown as { solids(P: Pen): void }).solids(pen) }
  return names
}
const known = (names: Set<string>) => { for (const n of names) expect(hasModel(n) || shapeOf(n as never) !== undefined, n).toBe(true) }

describe('the shows only draw what the app ships', () => {
  it('for every feeling of both of them, crowned or not', () => {
    for (const who of ['pi', 'ip'] as const) for (const f of Object.keys(ACTS) as Feel[]) { const s = new SoloShow(who, '#ffffff'); s.feel(f); s.crown(true); known(drawn(s, 1.5)) }
  })
  it('for the opening, step by step', () => { const s = new MeetShow(); for (const k of [0, 1, 2]) { s.go(k); known(drawn(s, 12)) } })
  it('for Home’s card, and Home from day to night with every scene', () => {
    known(drawn(new RivalShow(), 12))
    for (const x of SCENES) { const s = new HomeShow(); s.dark = x.when === 'night'; drawn(s, 1); s.play(x.name); known(drawn(s, x.secs + 1)); s.dark = !s.dark; known(drawn(s, 4)) }
  })
})

const KINDS = ['duel', 'best', 'beaten', 'perfect', 'solved', 'cheer', 'over'] as const
describe('the end of a game', () => {
  it('lights the stars you earned one by one, then starts the party, once', () => {
    for (const kind of KINDS) for (const stars of [0, 1, 2, 3]) {
      const s = new WinShow(kind, stars), got: number[] = []; let done = 0; s.onStar = i => { expect(done).toBe(0); got.push(i) }; s.onDone = () => { done++ }
      known(drawn(s, 16)); expect(got).toEqual([0, 1, 2].slice(0, stars)); expect(done).toBe(1); expect(s.caught).toBe(stars)
      expect(s.quiet || kind === 'duel').toBe(true)
    }
  })
  it('takes under four seconds even for three stars', () => { const s = new WinShow('perfect', 3); let done = false; s.onDone = () => { done = true }; drawn(s, 3.8); expect(done).toBe(true) })
  it('gives only the third star a lap of honour: the party waits until it is home', () => {
    const gap = (stars: number) => { const s = new WinShow('perfect', stars); let t = 0, hit = 0, done = 0; s.onStar = () => { hit = t }; s.onDone = () => { done = t }; for (; t < 5; t += 1 / 60) s.update(1 / 60); return done - hit }
    expect(gap(3)).toBeCloseTo(0.85, 1); expect(gap(2)).toBeLessThan(0.75); expect(gap(1)).toBeCloseTo(gap(2), 1)
  })
  it('has everything in place at once with reduced motion', () => { const s = new WinShow('best', 2); let done = 0; s.onDone = () => { done++ }; s.pi.calm = true; drawn(s, 2); expect([s.caught, done, s.pi.crown, s.resting]).toEqual([2, 1, true, true]) })
  it('gives the crown only for a record, and Ip only in a duel', () => { for (const kind of KINDS) { const s = new WinShow(kind, 0); drawn(s, 3); expect(s.pi.crown).toBe(kind === 'best'); expect(s.duo).toBe(kind === 'duel') } })
})

describe('Ip on the building site', () => {
  it('walks to its beam in the time it is given, and stands still there', () => {
    const s = new SiteShow(); drawn(s, 1); s.walk(100, 0.45); expect(s.walking).toBe(true); expect(s.quiet).toBe(false); drawn(s, 0.55); expect(s.walking).toBe(false); expect(s.spot).toBeCloseTo(100, 0)
  })
  it('has everything it draws, whatever it feels or does, hat or crown', () => {
    for (const f of Object.keys(ACTS) as Feel[]) { const s = new SiteShow(); s.feel(f); s.aimSaw(true); s.saw(); s.hop(); const n = drawn(s, 1.2); known(n); expect(n.has('hardhat') && n.has('saw')).toBe(true); s.crown(true); expect(drawn(s, 1).has('hardhat')).toBe(false) }
  })
  it('is gone once the crane has it', () => { const s = new SiteShow(); s.lift(); drawn(s, 1.3); expect(drawn(s, 0.1).size).toBe(0) })
  it('changes at once with reduced motion, and is painted again when it does', () => { const s = new SiteShow(); s.pi.calm = true; drawn(s, 2); expect(s.resting).toBe(true); s.walk(80, 0.45); expect(s.resting).toBe(false); drawn(s, 0.04); expect(s.spot).toBe(80) })
})

describe('the idle scenes', () => {
  it('run in order, start and end with Pi in its place, and Ip gone', () => {
    for (const s of SCENES) {
      for (const cues of [s.pi, s.ip]) { expect(cues[0][0], s.name).toBe(0); for (let i = 1; i < cues.length; i++) expect(cues[i][0], s.name).toBeGreaterThan(cues[i - 1][0]); expect(cues[cues.length - 1][0], s.name).toBeLessThanOrEqual(s.secs) }
      const last = s.pi[s.pi.length - 1]
      expect([last[1], last[2]], s.name).toEqual([s.pi[0][1], s.pi[0][2]])
      if (s.up) expect(s.up(s.secs), s.name).toBeCloseTo(0, 1); else expect(Math.abs(s.ip[s.ip.length - 1][1]), s.name).toBeGreaterThan(3)
    }
  })
  it('stop at once when the player does something', () => { const s = new HomeShow(); let busy: unknown = 0; s.onBusy = b => { busy = b }; drawn(s, 1); s.play('steal'); expect(busy).toBe('scene'); drawn(s, 4); s.say('happy'); expect(busy).toBe(false); expect(s.pi.bare).toBe(false) })
  it('play by themselves, but never with reduced motion, nor while everybody naps', () => {
    const count = (set: (s: HomeShow) => void) => { const s = new HomeShow(); let n = 0; s.onBusy = b => { if (b) n++ }; set(s); drawn(s, 40); return n }
    expect(count(() => {})).toBeGreaterThan(1)
    expect(count(s => { s.pi.calm = true })).toBe(0)
    expect(count(s => { s.doze(true) })).toBe(0)
  })
})

describe('the camera on Home', () => {
  it('is close while Pi talks, and back for a scene or a sunset', () => {
    const s = new HomeShow(); drawn(s, 2); expect(s.zoom).toBeGreaterThan(0.95)
    s.play('steal'); drawn(s, 2.5); expect(s.zoom).toBeLessThan(0.05)
    s.say('happy'); drawn(s, 2); expect(s.zoom).toBeGreaterThan(0.9)
    s.dark = true; drawn(s, 2.5); expect(s.zoom).toBeLessThan(0.05)
  })
  it('stays put with reduced motion', () => { const s = new HomeShow(); s.pi.calm = true; drawn(s, 1); expect(s.zoom).toBe(0); s.say('happy'); drawn(s, 1); expect(s.zoom).toBe(0) })
})

describe('resting', () => {
  it('a still player’s Home draws each sky once and then stops', () => {
    const s = new HomeShow(); s.pi.calm = true
    drawn(s, 5); expect(s.resting).toBe(true)
    s.dark = true; s.update(1 / 30); expect(s.resting).toBe(false)
    drawn(s, 1); expect(s.resting).toBe(true)
  })
  it('bodies keep still with reduced motion', () => { const b = new PiBody(); b.calm = true; b.set('party'); b.update(0.03); const at = b.at; for (let k = 0; k < 60; k++) b.update(0.03); expect(b.at).toEqual(at) })
})

describe('the pace', () => {
  const run = (p: Pace, ms: number, n: number) => { let down = 0; for (let k = 0; k < n; k++) if (p.frame(ms)) down++; return down }
  it('leaves a fast phone alone, and a hiccup or a pause doesn’t count', () => { const p = new Pace(); expect(run(p, 16.7, LOOK * 5)).toBe(0); for (let k = 0; k < LOOK * 3; k++) p.frame(k % 5 ? 16.7 : 90); run(p, 4000, LOOK * 3); expect(p.now).toBe(STEPS[0]) })
  it('takes one step for a slow one, two for a very slow one, and stops at the last', () => { const a = new Pace(); expect(run(a, SLOW + 3, LOOK)).toBe(1); expect(a.step).toBe(1); const b = new Pace(); run(b, 90, LOOK); expect(b.step).toBe(2); expect(run(b, 90, LOOK * 6)).toBe(1); expect(b.step).toBe(STEPS.length - 1) })
})

describe('the still faces', () => {
  it('are all feelings, fill their sheet, and cover the moods the games use', () => {
    for (const f of FACES) expect(f in ACTS).toBe(true)
    expect(FACES.length % COLS).toBe(0)
    expect(feelOf('dizzy')).toBe('dizzy'); expect(feelOf('idle')).toBe('wait'); expect(FACES).toContain(feelOf('worried'))
  })
})
