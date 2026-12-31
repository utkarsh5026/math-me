import { describe, expect, it } from 'vitest'
import { Beat } from './beat'
import { generate, judge, LEVELS, noteAt, STEPS, type Groove, type Level } from './chime'
import { END_AT, PLAY_AT, Round, type Tower, type Voice } from './chimeRound'
import { seeded } from './rng'

// The round books the sounds and moves the tower, but the rules stay chime.ts's.
// These tests play it on a clock they move themselves, and write down all it said.

const FPS = 1 / 60
/** Remembers every call as `name(args)`. */
function spy<T extends object>(own: Partial<T>, log: string[]): T {
  return new Proxy(own as T, { get: (o, k) => k in o ? o[k as keyof T] : (...a: unknown[]) => { log.push(`${String(k)}(${a.map(x => (typeof x === 'number' ? Math.round(x * 100) / 100 : String(x))).join()})`) } })
}
function play(g: Groove) {
  let page = 5, changes = 0
  const tower: string[] = [], voice: string[] = [], sounds: { step: number; bell: number; late: number }[] = []
  const beat = new Beat({ audio: () => null, page: () => page })
  const T = spy<Tower>({ hand: null, hub: '', sun: 0 }, tower)
  const V = spy<Voice>({ bell: (bell, at) => { const t = (beat.now() + at) / R.step; sounds.push({ step: Math.round(t), bell, late: t - Math.round(t) }) } }, voice)
  const R: Round = new Round(g, beat, T, V, () => { changes++ })
  const run = (until: () => boolean) => { for (let i = 0; !until(); i++) { if (i > 60 * 60) throw new Error('it never gets there'); page += FPS; beat.pump(); R.frame() } }
  const pos = () => beat.now() / R.step
  return { R, T, tower, voice, sounds, beat, pos, run, away: (sec: number) => { page += sec; R.frame() }, to: (step: number) => run(() => pos() >= step), changes: () => changes }
}
const groove = (level: Level, seed: number) => generate(level, seeded(seed))

describe('Chime: a round', () => {
  it('Pi plays its groove twice, each note booked right on its step, and nobody else rings', () => {
    for (const level of LEVELS) for (let seed = 1; seed <= 10; seed++) {
      const g = groove(level, seed), p = play(g)
      expect(p.R.phase).toBe('ready'); expect(p.R.loop).toBe(0)
      p.R.frame(); expect(p.T.hand).toBeNull()
      p.R.start(); expect(p.R.phase).toBe('count'); p.R.start()
      p.to(1); expect(p.T.hub).toBe('4')
      p.to(8.1); expect(p.R.phase).toBe('listen')
      p.to(PLAY_AT + 0.1); expect(p.R.phase).toBe('play'); expect(p.R.loop).toBe(1)
      const want = [8, 16].flatMap(at => g.notes.map(n => [at + n.step, n.bell]))
      expect(p.sounds.map(s => [s.step, s.bell])).toEqual(want)
      for (const s of p.sounds) expect(Math.abs(s.late)).toBeLessThan(0.02)
      // The tower was told of each of them before it rang, and took Pi's notes off again.
      for (const [step, bell] of want) expect(p.tower.some(c => c.startsWith(`plan(${step},${bell},`))).toBe(true)
      expect(p.tower).toContain('turn()'); expect(p.voice.filter(c => c.startsWith('tick'))).toHaveLength(4 + 4 + 1)
    }
  })

  it('judges every tap as chime.ts does, and only the locked notes ring by themselves', () => {
    let taps = 0, wins = 0, outs = 0
    for (const level of LEVELS) for (let seed = 1; seed <= 25; seed++) {
      const g = groove(level, seed), rnd = seeded(900 + seed), p = play(g), often = seed % 2 ? 0.09 : 0.03, ms = p.R.step * 1000
      let locked: number[] = [], slips = 0
      const since: number[] = []
      p.R.start()
      p.run(() => {
        if (p.R.phase === 'play' && rnd() < often) {
          const t = p.beat.now() * 1000 - PLAY_AT * ms, i = noteAt(g, ((Math.round(t / ms) % STEPS) + STEPS) % STEPS), bell = i >= 0 && rnd() < 0.8 ? g.notes[i].bell : Math.floor(rnd() * g.bells), r = judge(g, locked, bell, t)
          if (r.k === 'lock') { locked = [...locked, r.note]; since[r.note] = p.pos() }
          if (r.k === 'slip') slips++
          p.R.tap(bell); taps++
          expect(p.R.locked).toEqual(locked); expect(p.R.slips).toBe(slips)
          if (r.k === 'slip') expect(p.R.said).toMatchObject({ good: false, why: r.why })
          else if (r.k === 'lock') expect(p.R.said!.good).toBe(true)
        }
        return p.R.phase === 'done'
      })
      for (const s of p.sounds.filter(x => x.step >= PLAY_AT)) { const i = noteAt(g, s.step % STEPS); expect(g.notes[i].bell).toBe(s.bell); expect(since[i]).toBeLessThan(s.step) }
      if (p.R.won === null) { outs++; expect(p.R.stars).toBe(0); expect(p.tower.filter(c => c.startsWith('peg(') && c.endsWith('false)')).length).toBe(g.notes.length * 3 - locked.length); expect(p.tower.at(-1)).toBe('out()') }
      else { wins++; expect(p.R.stars).toBeGreaterThan(0); expect(p.tower.some(c => c.startsWith(`party(${p.R.stars === 3}`))).toBe(true); expect(p.tower.at(-1)).toBe(`rest(${p.R.stars === 3})`) }
      expect(p.T.hand).toBeNull()
    }
    expect(taps).toBeGreaterThan(500); expect(wins).toBeGreaterThan(10); expect(outs).toBeGreaterThan(5)
  })

  it('a clean first loop is three stars, and the finished groove plays one whole lap more', () => {
    const g = groove('Easy', 4), p = play(g)
    p.R.start()
    for (const n of g.notes) { p.to(PLAY_AT + n.step + 0.01); p.R.tap(n.bell, 0.004) }
    expect(p.R.phase).toBe('win'); expect(p.R.won).toBe(0); expect(p.R.stars).toBe(3); expect(p.R.said!.text).toBe('Spot on!')
    p.run(() => p.R.phase === 'done')
    expect(p.pos()).toBeCloseTo(PLAY_AT + 2 * STEPS, 0)
    expect(p.sounds.filter(s => s.step >= PLAY_AT + STEPS).map(s => s.step - PLAY_AT - STEPS)).toEqual(g.notes.map(n => n.step))
    expect(p.voice).toContain('birds()'); expect(p.voice.filter(c => c.startsWith('top('))).toHaveLength(2)
    const n = p.sounds.length; p.R.stop(); p.R.tap(0); expect(p.R.slips).toBe(0); expect(p.sounds).toHaveLength(n)
  })

  it('a first tap a hair before your turn locks if it is right, and costs nothing if it is wrong', () => {
    const g = groove('Learn', 2), first = g.notes[0]
    expect(first.step).toBe(0)
    const p = play(g); p.R.start(); p.to(PLAY_AT - 0.2)
    expect(p.R.phase).toBe('listen')
    p.R.tap((first.bell + 1) % g.bells); expect(p.R.slips).toBe(0); expect(p.R.said).toBeNull(); expect(p.tower.at(-1)).toBe(`strike(${(first.bell + 1) % g.bells},ring)`)
    p.R.tap(first.bell); expect(p.R.locked).toEqual([0])
    // Any earlier, and it is only a bell.
    const q = play(g); q.R.start(); q.to(PLAY_AT - 1); q.R.tap(first.bell); expect(q.R.locked).toEqual([]); expect(q.R.slips).toBe(0)
    q.R.tap(99); expect(q.voice.filter(c => c.startsWith('strike'))).toHaveLength(1)
  })

  it('the sun sinks over your three loops and no further', () => {
    const p = play(groove('Learn', 3)); p.R.start(); p.to(PLAY_AT + 0.05); expect(p.T.sun).toBeLessThan(0.01)
    p.to((PLAY_AT + END_AT) / 2); expect(p.T.sun).toBeCloseTo(0.5, 1)
    p.run(() => p.R.phase === 'done'); expect(p.T.sun).toBeGreaterThan(0.98); expect(p.T.sun).toBeLessThanOrEqual(1); expect(p.changes()).toBeGreaterThan(4)
  })

  it('ends once, and only once, when the page was away for the end', () => {
    const g = groove('Learn', 5), p = play(g)
    p.R.start(); p.to(END_AT - 2); p.away(8 * p.R.step)
    expect(p.R.phase).toBe('done'); expect(p.T.hand).toBeNull(); expect(p.tower.filter(c => c === 'out()')).toHaveLength(1)
    expect(p.tower.at(-1)).toBe('out()'); expect(p.voice.filter(c => c === 'out()')).toHaveLength(1)
  })
})
