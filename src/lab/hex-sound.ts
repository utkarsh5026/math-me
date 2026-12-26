import { getData } from '../lib/storage'

/** Sounds for the Hex versions in the lab, made the way src/lib/sound.ts makes its own: short notes, no files. */
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
const on = () => { try { return getData().sound && typeof window !== 'undefined' } catch { return false } }
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.16, to?: number) {
  const c = ac(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
/** C major pentatonic, so any run of notes sounds right. */
const PENTA = [262, 294, 330, 392, 440]
const note = (k: number) => PENTA[((k % 5) + 5) % 5] * 2 ** Math.floor(k / 5)
/** Every rival has a voice of their own. */
const VOICE: Record<string, number> = { pip: 620, dash: 520, swipe: 440, twins: 560, hoot: 300, pi: 380 }

const make = {
  /** Yours lands: a drop of water, higher the longer the chain it joins. */
  plop: (size: number) => { tone(260 + 30 * Math.min(size, 9), 0, 0.09, 'sine', 0.2, 620 + 60 * Math.min(size, 9)); tone(1500, 0.03, 0.04, 'triangle', 0.035) },
  /** Hands join along a chain: one note a friend, climbing. */
  join: (size: number) => { for (let k = 0; k < Math.min(size, 9); k++) tone(note(4 + k), 0.055 * k, 0.16, 'triangle', 0.1) },
  whoosh: () => tone(300, 0, 0.3, 'triangle', 0.05, 900),
  /** A rival lands: heavy, with their voice on top. */
  thud: (who: string) => { tone(150, 0, 0.13, 'sine', 0.26, 60); tone(VOICE[who] ?? 400, 0.05, 0.09, 'square', 0.03, (VOICE[who] ?? 400) * 1.25) },
  /** Your way through is cut. */
  cut: () => { tone(420, 0, 0.12, 'sawtooth', 0.05, 300); tone(300, 0.1, 0.2, 'sawtooth', 0.05, 170) },
  /** You block them one step from home. */
  saved: () => { tone(120, 0, 0.16, 'sine', 0.28, 50); [7, 9, 11].forEach((k, i) => tone(note(k), 0.08 + 0.07 * i, 0.22, 'triangle', 0.13)) },
  /** One step from losing: two heartbeats. */
  heart: () => { [0, 0.18, 0.75, 0.93].forEach((t, i) => tone(i % 2 ? 62 : 78, t, 0.13, 'sine', 0.3, 45)) },
  /** One step from winning. */
  shimmer: () => { [9, 11, 12, 14].forEach((k, i) => tone(note(k), 0.06 * i, 0.2, 'sine', 0.06)) },
  bridge: () => { tone(note(5), 0, 0.14, 'triangle', 0.1); tone(note(8), 0.07, 0.2, 'triangle', 0.1) },
  /** The star goes from hand to hand. */
  pass: (k: number) => { tone(note(3 + k), 0, 0.26, 'triangle', 0.15); tone(note(3 + k) * 2, 0.01, 0.12, 'sine', 0.05) },
  /** The star goes home, theirs or yours. */
  home: (yours: boolean) => { (yours ? [523, 659, 784, 1047] : [392, 370, 349, 262]).forEach((f, i) => tone(f, 0.09 * i, 0.34, yours ? 'triangle' : 'square', yours ? 0.15 : 0.04)) },
  steal: () => { tone(900, 0, 0.22, 'triangle', 0.12, 240); tone(1200, 0.2, 0.09, 'square', 0.03, 1700) },
  shove: () => { tone(180, 0, 0.1, 'square', 0.07, 320); tone(500, 0.08, 0.22, 'sine', 0.13, 180) },
  paint: () => { tone(700, 0, 0.18, 'sine', 0.15, 230); [6, 8, 10].forEach((k, i) => tone(note(k), 0.14 + 0.05 * i, 0.16, 'triangle', 0.08)) },
  double: () => { tone(note(5), 0, 0.09, 'square', 0.05); tone(note(5), 0.11, 0.09, 'square', 0.05); tone(note(9), 0.22, 0.2, 'triangle', 0.13) },
  hello: (who: string) => { const f = VOICE[who] ?? 400; [1, 1.2, 0.95, 1.35].forEach((m, i) => tone(f * m, 0.09 * i, 0.08, 'square', 0.035, f * m * 1.12)) },
  crack: () => { tone(330, 0, 0.1, 'square', 0.07, 200); tone(180, 0.12, 0.25, 'triangle', 0.13, 90) },
  no: () => { tone(200, 0, 0.12, 'triangle', 0.12, 150) },
}
type Make = typeof make
/** The same sounds, silent when the app's sound is off. */
export const hx = Object.fromEntries(Object.entries(make).map(([k, f]) => [k, (...a: never[]) => { if (on()) (f as (...x: never[]) => void)(...a) }])) as unknown as Make
