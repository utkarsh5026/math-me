import { describe, expect, it } from 'vitest'
import { shapeOf, type V3 } from '../components/show/solid3d'
import type { Pen } from '../components/buddies/body'
import { unpack } from '../components/buddies/pack'
import { addModels, hasModel } from '../components/buddies/painter'
import { SCENES } from '../components/buddies/scenes'
import { HomeShow } from '../components/buddies/shows'
import file from '../components/buddies/buddies.bin?url&inline'
import props from './blender/scenes.bin?url&inline'
import { MORE, WHAT } from './idleScenes'

addModels(unpack(await new Response(new Blob([await (await fetch(file)).arrayBuffer()]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()))
// The new scenes' own models, which the lab fetches with them (blender/scenes.py).
addModels(await (await fetch(props)).arrayBuffer())

/** What a test can see of a HomeShow: its camera. */
type Seen = { aim(aspect: number): void; lens: { see(p: V3): { x: number; y: number; s: number } }; solids(P: Pen): void }
const DT = 1 / 30

describe('the ten new idle scenes', () => {
  it('are drafts: none of them is in Home’s rotation yet, and each has its line for the lab', () => {
    for (const s of MORE) { expect(SCENES.some(h => h.name === s.name), s.name).toBe(false); expect(WHAT[s.name], s.name).toBeTruthy() }
    expect(new Set(MORE.map(s => s.name)).size).toBe(10)
  })
  it('run in order, start and end with Pi in its place, and Ip gone', () => {
    for (const s of MORE) {
      for (const cues of [s.pi, s.ip]) { expect(cues[0][0], s.name).toBe(0); for (let i = 1; i < cues.length; i++) expect(cues[i][0], s.name).toBeGreaterThan(cues[i - 1][0]); expect(cues[cues.length - 1][0], s.name).toBeLessThanOrEqual(s.secs) }
      expect([s.pi[s.pi.length - 1][1], s.pi[s.pi.length - 1][2]], s.name).toEqual([s.pi[0][1], s.pi[0][2]])
      expect(Math.abs(s.ip[0][1]), s.name).toBeGreaterThan(3); expect(Math.abs(s.ip[s.ip.length - 1][1]), s.name).toBeGreaterThan(3)
    }
  })
  it('draw only what the app ships or scenes.bin has, by day and by night, and hand back the golden pi and both hands at the end', () => {
    for (const x of MORE) for (const dark of [false, true]) {
      if (x.when && (x.when === 'night') !== dark) continue
      const s = new HomeShow(), names = new Set<string>(), pen: Pen = { draw: n => { names.add(n) } }
      s.dark = dark; for (let t = 0; t < 1; t += DT) s.update(DT)
      s.play(x); for (let t = 0; t < x.secs + 1; t += DT) { s.update(DT); (s as unknown as Seen).solids(pen) }
      for (const n of names) expect(hasModel(n) || shapeOf(n) !== undefined, `${x.name}: ${n}`).toBe(true)
      expect([s.pi.bare, s.twin.bare, s.pi.grab, s.twin.grab], x.name).toEqual([false, false, null, null])
    }
  })
  it('keep both of them in the picture while they are on, on a phone and on a wide card', () => {
    for (const x of MORE) for (const aspect of [1, 2.2]) {
      const s = new HomeShow(), v = s as unknown as Seen; s.dark = x.when === 'night'
      for (let t = 0; t < 1; t += DT) s.update(DT)
      s.play(x)
      for (let t = 0; t < x.secs; t += DT) {
        s.update(DT)
        // Once the camera has stepped back, and only while Ip is not walking in from the wings or out to them.
        let i = 0; while (i < x.ip.length - 1 && x.ip[i + 1][0] <= t) i++
        const off = Math.abs(x.ip[i][1]) > 3 || Math.abs(x.ip[Math.min(i + 1, x.ip.length - 1)][1]) > 3
        if (t < 2) continue
        v.aim(aspect)
        for (const [who, b] of [['pi', s.pi], ['ip', s.twin]] as const) {
          if (who === 'ip' && off) continue
          const p = v.lens.see(b.at)
          expect(p.x, `${x.name} ${who} at ${t.toFixed(1)}s, ${aspect}`).toBeGreaterThan(0.04); expect(p.x, `${x.name} ${who} at ${t.toFixed(1)}s, ${aspect}`).toBeLessThan(0.96)
          expect(p.y, `${x.name} ${who} at ${t.toFixed(1)}s, ${aspect}`).toBeGreaterThan(0.1); expect(p.y, `${x.name} ${who} at ${t.toFixed(1)}s, ${aspect}`).toBeLessThan(0.95)
        }
      }
    }
  })
  it('stop at once when the player does something, and let go of everything they held', () => {
    for (const x of MORE) {
      const s = new HomeShow(); s.dark = x.when === 'night'; for (let t = 0; t < 1; t += DT) s.update(DT)
      s.play(x); for (let t = 0; t < x.secs / 2; t += DT) s.update(DT)
      s.say('happy'); expect([s.pi.bare, s.twin.bare, s.pi.grab, s.twin.grab], x.name).toEqual([false, false, null, null])
    }
  })
})
