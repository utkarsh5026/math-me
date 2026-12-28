import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Loop } from './patternLoop'
import { SLOT } from './untangleMusic'

/** A pretend audio context that plays nothing, but refuses the numbers a real one refuses and counts what was started. */
class FakeAudio {
  static last: FakeAudio | null = null
  static allowed = true
  currentTime = 0
  sampleRate = 8000
  state = 'suspended'
  started = 0
  destination = {}
  constructor() { FakeAudio.last = this }
  private node() {
    const ok = (v: number, t: number) => { if (!Number.isFinite(v) || !Number.isFinite(t) || t < 0) throw new Error(`bad automation ${v} at ${t}`) }
    const ramp = (v: number, t: number) => { ok(v, t); if (v <= 0) throw new Error('an exponential ramp needs a number above 0') }
    const param = () => ({ value: 0, automationRate: 'a-rate', setValueAtTime: ok, linearRampToValueAtTime: ok, exponentialRampToValueAtTime: ramp, setTargetAtTime: ok, cancelScheduledValues() {} })
    const n: Record<string, unknown> = { connect: (to: unknown) => to, start: () => { this.started++ }, stop() {} }
    for (const k of ['gain', 'pan', 'frequency', 'detune', 'Q', 'delayTime', 'playbackRate', 'threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = param()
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
  async resume() { if (FakeAudio.allowed) this.state = 'running' }
  async suspend() { this.state = 'suspended' }
  async close() { this.state = 'closed' }
}
const KICK = { part: 'drums', hit: 'kick', pitches: [], len: 1, loud: 1 } as const

describe("Pattern's loop", () => {
  let now = 0
  beforeEach(() => {
    now = 5000; FakeAudio.last = null; FakeAudio.allowed = true
    vi.stubGlobal('AudioContext', FakeAudio)
    vi.stubGlobal('window', { setInterval: () => 1 })
    vi.spyOn(performance, 'now').mockImplementation(() => now)
  })
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('keeps time with the sound off, and opens no audio', () => {
    const l = new Loop(() => false, () => [KICK])
    l.start()
    const a = l.slot()
    now += SLOT * 1000 * 16
    expect(l.slot() - a).toBeCloseTo(16)
    expect(FakeAudio.last).toBeNull()
    expect(l.heard).toBe(false)
    l.play(KICK); l.wake(); l.sleep(); l.close()
  })

  it('plays its sheet from slot 0 once the phone allows sound, and follows the audio clock from there', async () => {
    const asked: number[] = [], l = new Loop(() => true, s => { asked.push(s); return s % 4 ? [] : [KICK] })
    l.start()
    await Promise.resolve(); await Promise.resolve()
    const c = FakeAudio.last!
    expect(l.heard).toBe(true)
    expect(asked[0]).toBe(0)
    expect(c.started).toBeGreaterThan(0)
    expect(l.slot()).toBeLessThan(0)
    c.currentTime += 0.12 + SLOT * 8
    expect(l.slot()).toBeCloseTo(8)
    const before = c.started
    l.play(KICK)
    expect(c.started).toBeGreaterThan(before)
    l.sleep(); await Promise.resolve()
    expect(l.heard).toBe(false)
    l.wake(); await Promise.resolve()
    expect(l.heard).toBe(true)
    l.stop()
    expect(l.heard).toBe(false)
    // and it starts again from the top
    l.start()
    expect(l.heard).toBe(true)
    expect(l.slot()).toBeLessThan(0)
    l.close()
  })

  it('does not start playing after it was stopped while waiting for the phone', async () => {
    const l = new Loop(() => true, () => [KICK])
    l.start(); l.stop()
    await Promise.resolve(); await Promise.resolve()
    expect(l.heard).toBe(false)
    expect(FakeAudio.last!.started).toBe(0)
  })

  it('carries on silently where there is no audio at all', () => {
    vi.stubGlobal('AudioContext', class { constructor() { throw new Error('no audio') } })
    const l = new Loop(() => true, () => [KICK])
    expect(() => l.start()).not.toThrow()
    now += SLOT * 1000 * 4
    expect(l.slot()).toBeGreaterThan(2)
    expect(l.heard).toBe(false)
  })
})
