import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Param = { value: number; at: [string, number, number][] }
type Node = { kind: string; to: unknown; [k: string]: unknown }

/** A pretend audio context that writes down what is built and where it goes. */
class FakeAudio {
  static made: FakeAudio[] = []
  static refuse = false
  currentTime = 0
  sampleRate = 8000
  state = 'suspended'
  destination = { kind: 'speaker' }
  nodes: Node[] = []
  resumed = 0
  constructor() { if (FakeAudio.refuse) throw new Error('no audio'); FakeAudio.made.push(this) }
  private node = (kind: string) => {
    const n: Node = { kind, to: null, connect(to: unknown) { n.to = to; return to }, start() {}, stop() {} }
    for (const k of ['gain', 'frequency', 'threshold', 'knee', 'ratio', 'attack', 'release']) {
      const p: Param = { value: 0, at: [] }, note = (how: string) => (v: number, t: number) => { p.at.push([how, v, t]) }
      n[k] = Object.assign(p, { setValueAtTime: note('set'), linearRampToValueAtTime: note('line'), exponentialRampToValueAtTime: note('curve') })
    }
    this.nodes.push(n)
    return n
  }
  createGain() { return this.node('gain') }
  createOscillator() { return this.node('osc') }
  createBufferSource() { return this.node('noise') }
  createBiquadFilter() { return this.node('filter') }
  createDynamicsCompressor() { return this.node('cap') }
  createBuffer(_: number, n: number) { const d = new Float32Array(n); return { getChannelData: () => d } }
  async resume() { this.resumed++; this.state = 'running' }
  of(kind: string) { return this.nodes.filter(n => n.kind === kind) }
}

let audio: typeof import('./audio')
let clock = 1000
const page = () => {
  const on: Record<string, () => void> = {}
  return { fire: (e: string) => on[e](), names: () => Object.keys(on), addEventListener: ((e: string, f: () => void) => { on[e] = f }) as unknown as Window['addEventListener'] }
}
/** Follows a node to the end of its chain, listing the kinds it passes. */
const route = (n: unknown) => { const kinds: string[] = []; for (let x = n as Node | null; x; x = x.to as Node | null) kinds.push(x.kind); return kinds }

beforeEach(async () => {
  FakeAudio.made = []; FakeAudio.refuse = false; clock = 1000
  vi.stubGlobal('window', { AudioContext: FakeAudio })
  vi.spyOn(performance, 'now').mockImplementation(() => clock)
  vi.resetModules()
  audio = await import('./audio')
})
afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
const running = () => { const c = audio.ac() as unknown as FakeAudio; c.state = 'running'; return c }

describe('the way out', () => {
  it('sends every sound through one compressor to the speaker', () => {
    const c = running()
    audio.tone(440, 0, 0.1); audio.tone(440, 0, 0.1, 'square', 0.1, 220); audio.hiss(0, 0.1, 0.2, 900, 100)
    expect(c.of('cap')).toHaveLength(1)
    for (const o of c.of('osc')) expect(route(o)).toEqual(['osc', 'gain', 'cap', 'gain', 'speaker'])
    expect(route(c.of('noise')[0])).toEqual(['noise', 'filter', 'gain', 'cap', 'gain', 'speaker'])
    expect(FakeAudio.made).toHaveLength(1)
  })
  it('falls back to the old name Safari used', () => {
    vi.stubGlobal('window', { webkitAudioContext: FakeAudio })
    expect(audio.ac()).toBeInstanceOf(FakeAudio)
  })
  it('fades a puff of noise in over 4 ms instead of starting at full volume', () => {
    const c = running()
    audio.hiss(0.5, 0.1, 0.2, 900, 100)
    const g = c.of('noise')[0].to as { to: { gain: Param } }
    expect(g.to.gain.at).toEqual([['set', 0, 0.5], ['line', 0.2, 0.504]])
  })
})

describe('waking up', () => {
  it('drops sounds asked for before any touch, so they cannot all play at once later', () => {
    const c = audio.ac() as unknown as FakeAudio
    audio.tone(440, 0, 0.1); audio.hiss(0, 0.1, 0.2, 900, 100)
    expect(c.nodes).toHaveLength(0)
  })
  it('starts the audio on a touch and keeps that touch\'s own sound', () => {
    const p = page(), c = audio.ac() as unknown as FakeAudio
    c.resume = async () => { c.resumed++ } // a phone that only allows it once the touch has ended
    audio.wakeOnTouch(() => true, p)
    p.fire('pointerdown')
    expect(c.resumed).toBe(1)
    audio.tone(440, 0, 0.1)
    expect(c.of('osc')).toHaveLength(1)
    clock += 301
    audio.tone(440, 0, 0.1)
    expect(c.of('osc')).toHaveLength(1)
    p.fire('pointerup')
    expect(c.resumed).toBe(2)
  })
  it('listens to both ends of a touch and to keys, and leaves running audio alone', () => {
    const p = page(), c = running()
    audio.wakeOnTouch(() => true, p)
    expect(p.names()).toEqual(['pointerdown', 'pointerup', 'touchend', 'keydown'])
    p.fire('keydown')
    expect(c.resumed).toBe(0)
  })
  it('wakes nothing while the sound is off', () => {
    const p = page()
    audio.wakeOnTouch(() => false, p)
    p.fire('pointerup')
    expect(FakeAudio.made).toHaveLength(0)
  })
  it('never breaks the page where there is no audio, or where it is refused', async () => {
    const p = page()
    audio.wakeOnTouch(() => true, p)
    FakeAudio.refuse = true
    expect(() => p.fire('pointerup')).not.toThrow()
    FakeAudio.refuse = false
    const c = audio.ac() as unknown as FakeAudio
    c.resume = () => Promise.reject(new Error('not allowed'))
    p.fire('pointerup')
    await Promise.resolve()
  })
})

describe('low notes', () => {
  it('stands in for any low note with two neighbouring multiples a phone can play', () => {
    for (let f = 30; f < 320; f++) {
      const [a, b] = audio.overtones(f)
      expect(a).toBeGreaterThanOrEqual(320)
      expect(a / f).toBe(Math.round(a / f))
      expect(b - a).toBeCloseTo(f)
    }
  })
  it('plays the low note with a quieter, shorter upper part that stays above 250 Hz', () => {
    const c = running()
    audio.boom(90, 0, 0.32, 0.4, 34)
    const [low, ...up] = c.of('osc').map(o => (o.frequency as Param).at.map(x => x[1]))
    expect(low).toEqual([90, 34])
    expect(up).toHaveLength(2)
    expect(Math.min(...up.flat())).toBeGreaterThan(250)
  })
})
