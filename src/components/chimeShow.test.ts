import { describe, expect, it } from 'vitest'
import { Beat } from '../lib/beat'
import { generate, LEVELS, stepMs, STEPS, windowMs, type Groove, type Slip } from '../lib/chime'
import { CHIME_HOWTO } from '../lib/chimeHowto'
import { PLAY_AT, Round, type Voice } from '../lib/chimeRound'
import { replay, stillShot } from '../lib/howto'
import { seeded } from '../lib/rng'
import { DemoTower } from './ChimeHowTo'
import { ChimeShow, swingAt, type Strike } from './chimeShow'

// The tower swings its bells but decides nothing, and must not know more than
// you may. These tests play whole rounds on it with no canvas.

const quiet = new Proxy({}, { get: () => () => {} }) as Voice
function rig(g: Groove, calm = false) {
  let page = 100
  const beat = new Beat({ audio: () => null, page: () => page }), show = new ChimeShow({ bells: g.bells, now: () => beat.now(), calm }), round = new Round(g, beat, show, quiet, () => {})
  const run = (sec: number) => { for (let i = 0; i < Math.round(sec * 60); i++) { page += 1 / 60; round.frame(); show.update(1 / 60) } }
  const to = (step: number) => { while (beat.now() / round.step < step) run(1 / 60) }
  round.start()
  return { g, beat, show, round, run, to }
}
const groove = (level: (typeof LEVELS)[number], seed: number) => generate(level, seeded(seed))

describe('Chime: the bell tower', () => {
  it('every bell is right over at the moment its note is heard, and no other bell is', () => {
    for (const level of LEVELS) for (let seed = 1; seed <= 60; seed++) {
      const g = groove(level, seed), step = stepMs(g.bpm) / 1000
      const strikes: Strike[] = [0, 1, 2].flatMap(l => g.notes.map(n => ({ bell: n.bell, at: (l * STEPS + n.step) * step, kind: 'auto' as const, amp: 1, from: 0 })))
      for (const s of strikes) {
        const top = swingAt(strikes, s.bell, s.at - 1e-6)
        expect(top).toBeGreaterThan(0.6)
        expect(swingAt(strikes, s.bell, s.at - 0.03)).toBeLessThan(top); expect(swingAt(strikes, s.bell, s.at + 0.05)).toBeLessThan(top)
        for (let b = 0; b < g.bells; b++) if (b !== s.bell) expect(swingAt(strikes, b, s.at)).toBeLessThan(0.3)
      }
    }
  })

  it('reads by eye through a whole round, moving or with reduced motion: on each of Pi’s notes its bell is over', () => {
    for (const calm of [false, true]) for (const level of LEVELS) for (let seed = 1; seed <= 6; seed++) {
      const g = groove(level, seed), r = rig(g, calm)
      for (const at of [8, 16]) for (let k = 0; k < STEPS; k++) {
        r.to(at + k + 0.04 / r.round.step)
        const over = Array.from({ length: g.bells }, (_, b) => r.show.pose(b).phi), n = g.notes.find(x => x.step === k)
        over.forEach((phi, b) => { if (b === n?.bell) expect(phi).toBeGreaterThan(0.4); else expect(phi).toBeLessThan(0.3) })
      }
    }
  })

  it('gives nothing away: two grooves that share the notes you locked look the same until you tap', () => {
    for (let seed = 1; seed <= 8; seed++) {
      const g = groove('Easy', seed), keep = g.notes.slice(0, 2), free = Array.from({ length: STEPS }, (_, s) => s).filter(s => !keep.some(n => n.step === s))
      const other: Groove = { ...g, notes: [...keep, ...free.slice(0, 3).map((step, i) => ({ step, bell: (i + seed) % g.bells }))] }
      const [x, y] = [g, other].map(q => {
        const r = rig(q)
        for (const n of keep) { r.to(PLAY_AT + n.step); r.round.tap(n.bell) }
        expect(r.round.locked).toHaveLength(2)
        // Pi's last notes ring out first.
        r.run(2)
        return r
      })
      const looks = (r: typeof x) => JSON.stringify([Array.from({ length: g.bells }, (_, b) => r.show.pose(b)), r.show.pegs, r.show.hand, r.show.hub, r.show.birds, r.show.sun], (_, v) => (typeof v === 'number' ? Math.round(v * 500) / 500 : v))
      for (let f = 0; f < 60; f++) { x.run(1 / 20); y.run(1 / 20); expect(looks(y)).toBe(looks(x)) }
    }
  })

  it('early and late look different, and so do the other slips', () => {
    for (const calm of [false, true]) {
      const g = groove('Easy', 4), n = g.notes[0], off = (windowMs(g.bpm) / 1000 + stepMs(g.bpm) / 2000) / 2
      const seen = ([['early', -off, n.bell], ['late', off, n.bell], ['bell', 0, (n.bell + 1) % g.bells]] as [Slip, number, number][]).map(([why, by, bell]) => {
        const r = rig(g, calm); const at = (PLAY_AT + STEPS + n.step) * r.round.step + by; r.to(at / r.round.step); r.round.tap(bell, r.beat.now() - at)
        expect(r.round.said!.why).toBe(why); expect(r.show.misses.at(-1)!.why).toBe(why)
        r.run(0.35)
        return r.show.pose(bell)
      })
      expect(new Set(seen.map(p => p.face)).size).toBe(3)
      if (!calm) { expect(seen[0].roll).toBeGreaterThan(0.08); expect(seen[1].roll).toBeLessThan(-0.15) }
    }
  })

  it('puts a button over every bell, side by side and big enough for a thumb at 360 pixels', () => {
    for (const { bells } of LEVELS.map(l => groove(l, 1))) {
      const spots = ChimeShow.spots(bells).map(s => Object.fromEntries(Object.entries(s).map(([k, v]) => [k, parseFloat(v)])))
      expect(spots).toHaveLength(bells)
      spots.forEach((s, i) => { expect(s.left).toBeGreaterThanOrEqual(0); expect(s.left + s.width).toBeLessThanOrEqual(100.001); if (i) expect(s.left).toBeCloseTo(spots[i - 1].left + spots[i - 1].width); expect(s.width * 2.5).toBeGreaterThanOrEqual(44); expect(s.height * 3).toBeGreaterThanOrEqual(44) })
    }
  })

  it('comes to rest with reduced motion, and wakes, sinks and sleeps with the round', () => {
    const g = groove('Learn', 1), r = rig(g, true)
    expect(r.show.mood).toBe('listen'); r.to(PLAY_AT); r.run(0.1); expect(r.show.mood).toBe('play')
    r.to(PLAY_AT + 3 * STEPS + 0.2); expect(r.show.mood).toBe('out'); expect(r.show.pegs).toHaveLength(g.notes.length)
    r.run(3); for (let b = 0; b < g.bells; b++) expect(r.show.pose(b).face).toBe('sleep')
    expect(r.show.resting).toBe(true)
  })

  it('How to play follows its script on the real tower', () => {
    for (const step of CHIME_HOWTO) {
      const t = new DemoTower(step.start, false, false)
      let was = step.start
      replay(step).forEach((x, i) => {
        if (i) t.go(x.demo)
        const { step: s, ring, slip, locked, groove: g } = x.demo
        if (s !== null && s !== was.step) {
          t.update(0.045)
          if (ring !== null) expect(t.show.pose(ring).phi).toBeGreaterThan(0.45)
          if (slip !== null) expect(t.show.misses).toHaveLength(1)
          for (let b = 0; b < g.bells; b++) if (b !== ring && b !== slip) expect(t.show.pose(b).phi).toBeLessThan(0.36)
          expect(t.show.hand).toBeCloseTo(s, 0)
        }
        expect(t.show.pegs.filter(p => p.mine)).toHaveLength(locked.length)
        was = x.demo
        const ms = i ? step.frames[i - 1].ms : 500, used = s !== null && s !== replay(step)[i - 1]?.demo.step ? 45 : 0
        for (let k = used; k < ms; k += 5) t.update(0.005)
      })
      const still = new DemoTower(stillShot(step).demo, true, true); still.update(0.1); expect(still.show.pegs.length).toBeGreaterThan(0)
    }
  })
})
