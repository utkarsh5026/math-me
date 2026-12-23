import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Band, Player } from './untangleMusic'
import { PARTS } from './untangleGroove'

/** A pretend audio context: it plays nothing, but counts what is started and refuses the numbers a real one refuses. */
class FakeAudio {
  currentTime = 0
  sampleRate = 8000
  state = 'suspended'
  allowed = true
  started: number[] = []
  destination = {}
  private param() {
    const ok = (v: number, t: number) => { if (!Number.isFinite(v) || !Number.isFinite(t) || t < 0) throw new Error(`bad automation ${v} at ${t}`) }
    const ramp = (v: number, t: number) => { ok(v, t); if (v <= 0) throw new Error('an exponential ramp needs a number above 0') }
    return { value: 0, automationRate: 'a-rate', setValueAtTime: ok, linearRampToValueAtTime: ok, exponentialRampToValueAtTime: ramp, setTargetAtTime: ok, cancelScheduledValues() {} }
  }
  private node() {
    const names = ['gain', 'pan', 'frequency', 'detune', 'Q', 'delayTime', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']
    const n: Record<string, unknown> = { connect: (to: unknown) => to, start: (t = 0) => { if (t < this.currentTime - 0.001) throw new Error('started in the past'); this.started.push(t) }, stop() {} }
    for (const k of names) n[k] = this.param()
    return n
  }
  createGain() { return this.node() }
  createOscillator() { return this.node() }
  createBufferSource() { return this.node() }
  createBiquadFilter() { return this.node() }
  createStereoPanner() { return this.node() }
  createDynamicsCompressor() { return this.node() }
  createConvolver() { return this.node() }
  createDelay() { return this.node() }
  createBuffer(_: number, len: number) { const d = new Float32Array(len); return { getChannelData: () => d, copyToChannel() {} } }
  async resume() { if (this.allowed) this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() { this.state = 'closed' }
}
const all = PARTS.map((_, part) => ({ part, x: part / 7 - 1, loud: 1 }))
const band = (up = all) => { const c = new FakeAudio(), b = new Band(c as unknown as BaseAudioContext, {} as AudioNode, () => 0.5); b.line(up); return { c, b } }

describe('untangle free play: the band', () => {
  it('plays the whole song, every part, with a cue for each ball to mouth along to', () => {
    const { c, b } = band(), heard = new Set<number>()
    b.begin(0.1)
    for (; c.currentTime < 44; c.currentTime += 0.1) { b.fill(c.currentTime + 0.22); for (const q of b.cues) heard.add(q.part) }
    expect([...heard].sort((x, y) => x - y)).toEqual(PARTS.map((_, i) => i))
  })
  it('plays only the parts on the board', () => {
    const { c, b } = band([{ part: 2, x: 0, loud: 1 }])
    b.begin(0.1)
    for (; c.currentTime < 6; c.currentTime += 0.1) { b.fill(c.currentTime + 0.22); for (const q of b.cues) expect(q.part).toBe(2) }
  })
  it('skips what it missed when the page was busy, instead of playing it all at once', () => {
    const { c, b } = band()
    b.begin(0.1); b.fill(0.3)
    c.currentTime = 9; c.started = []
    b.fill(9.2)
    expect(c.started.length).toBeGreaterThan(0)
    expect(Math.min(...c.started)).toBeGreaterThanOrEqual(9)
    expect(c.started.length).toBeLessThan(90)
  })
  it('answers every touch with a sound', () => {
    const { c, b } = band([])
    for (const f of [() => b.hold(1, 13, 1, 1), () => b.strum([0, 5, 13], 1, 0), () => b.bonk(13, 9000, -1), () => b.giggle(13, 40, 0), () => b.arrive(13, 0), () => b.pop(0)]) { c.started = []; f(); expect(c.started.length).toBeGreaterThan(0) }
    // Pulled balls play along in time, until they are let go.
    b.begin(0.1); c.started = []
    b.hold(1, 4, 1, 0); b.fill(0.3)
    const pulling = c.started.length
    b.free(1); c.started = []; c.currentTime = 0.3; b.fill(0.5)
    expect(pulling).toBeGreaterThan(0)
    expect(c.started.length).toBe(0)
  })
})

describe('untangle free play: starting the music on a phone', () => {
  let made: FakeAudio[], allowed: boolean
  const soon = async () => { for (let k = 0; k < 9; k++) await Promise.resolve() }
  const g = globalThis as unknown as Record<string, unknown>, before = { window: g.window, AudioContext: g.AudioContext }
  beforeEach(() => {
    vi.useFakeTimers(); made = []; allowed = true
    g.window = globalThis
    g.AudioContext = function () { const c = new FakeAudio(); c.allowed = allowed; made.push(c); return c }
  })
  afterEach(() => { vi.useRealTimers(); Object.assign(g, before) })

  it('begins a moment after the phone allows it, without another touch', async () => {
    const p = new Player(() => true)
    p.line(all); p.start()
    expect(p.hear()).toBe(null)
    await soon()
    expect(p.hear()).not.toBe(null)
    expect(made[0].started.length).toBeGreaterThan(0)
    p.start(); p.start()
    expect(made.length).toBe(1)
    p.close()
  })
  it('waits for the end of the first touch when its start is not enough', async () => {
    allowed = false
    const p = new Player(() => true)
    p.start(); await soon()
    expect(p.hear()).toBe(null)
    made[0].allowed = true
    p.start(); await soon()
    expect(p.hear()).not.toBe(null)
    p.close()
  })
  it('makes no sound at all with the sound off, and stops when it is switched off', async () => {
    let on = false
    const p = new Player(() => on), touched = vi.fn()
    p.start(); p.play(touched); await soon()
    expect(made.length).toBe(0)
    expect(touched).not.toHaveBeenCalled()
    on = true; p.start(); await soon()
    p.play(touched)
    expect(touched).toHaveBeenCalledTimes(1)
    on = false; p.start()
    expect(p.hear()).toBe(null)
    p.close()
  })
  it('goes quiet when the page is hidden or left, and comes back with a touch', async () => {
    const p = new Player(() => true)
    p.start(); await soon()
    p.pause(); await soon()
    expect(made[0].state).toBe('suspended')
    p.start(); await soon()
    expect(p.hear()).not.toBe(null)
    // Left before the phone answered: nothing starts later.
    p.close()
    p.start(); p.close(); await soon()
    expect(p.hear()).toBe(null)
    expect(vi.getTimerCount()).toBe(0)
  })
})
