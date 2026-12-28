import { getData } from '../lib/storage'
import { buzz } from '../lib/sound'
import { mayPlay } from '../components/show/stage'
import type { Tell } from './pancakes-show'

/** The lab's own sounds, made like the ones in src/lib/sound.ts. They move into `sfx` with the look that is picked. */
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
function hiss(start: number, dur: number, vol: number, from: number, to: number) {
  const c = (ctx ??= new AudioContext()), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + start
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t)
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}
/** A wet pat, lower and longer the heavier it is (0 to 1). */
const pat = (w: number, at = 0) => { tone(230 - 120 * w, at, 0.1 + 0.16 * w, 'sine', 0.14 + 0.2 * w, 90 - 48 * w); hiss(at, 0.05 + 0.08 * w, 0.07 + 0.16 * w, 1500 - 700 * w, 180) }

export function play(e: Tell) {
  // Browsers keep sound off until the page has been touched.
  if (!getData().sound || !mayPlay()) return
  switch (e.k) {
    case 'deal': pat(0.15 + e.i * 0.03); tone(330 * 2 ** (e.i / 6), 0, 0.08, 'triangle', 0.05); break
    case 'slide': hiss(0, 0.09, 0.07, 1400, 3400); break
    case 'slap': hiss(0, 0.05, 0.1, 3000, 700); tone(300, 0.02, 0.04, 'triangle', 0.06, 180); break
    // A whoosh: short and high for a flick, long and low for the lot.
    case 'throw': hiss(0.05, 0.2 + 0.3 * e.load, 0.1 + 0.1 * e.load, 2600 - 1700 * e.load, 500); tone(420 - 240 * e.load, 0.05, 0.22 + 0.2 * e.load, 'sine', 0.06, 900 - 380 * e.load); break
    // Each lands a note higher than the last, as before, now over a thud of its own size.
    case 'land': pat(e.heavy * 0.8); tone(392 * 2 ** ((e.i * 2) / 12), 0, 0.09, 'triangle', 0.08); if (e.heavy > 0.4) buzz(Math.round(6 + 14 * e.heavy)); break
    case 'slam': pat(0.35 + 0.65 * e.load); if (e.load > 0.5) tone(70, 0, 0.3, 'sine', 0.3, 32); buzz(Math.round(10 + 40 * e.load)); break
    case 'plop': pat(0.3 + 0.4 * e.load); tone(520, 0.03, 0.08, 'sine', 0.07, 780); break
    case 'home': tone(82, 0, 0.36, 'sine', 0.36, 34); tone(1180, 0.02, 0.2, 'sine', 0.05); tone(1760, 0.02, 0.12, 'sine', 0.025); buzz(35); break
    case 'silly': tone(280, 0, 0.3, 'sine', 0.08, 620); pat(0.1, 0.42); tone(240, 0.55, 0.12, 'triangle', 0.06, 200); tone(200, 0.7, 0.18, 'triangle', 0.06, 150); break
    case 'catch': tone(784, 0, 0.07, 'triangle', 0.09); tone(1175, 0.06, 0.1, 'triangle', 0.08); break
    case 'spent': tone(330, 0, 0.12, 'triangle', 0.07, 300); tone(262, 0.13, 0.2, 'triangle', 0.07, 230); break
    case 'sorted': if (!e.par) [523, 659, 784].forEach((f, i) => tone(f, i * 0.08, 0.2, 'triangle', 0.11)); break
    case 'fall': tone(1500, 0, 0.93, 'sine', 0.05, 340); break
    case 'butter': pat(0.45); [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.08 + i * 0.075, i === 4 ? 0.5 : 0.16, 'triangle', 0.13)); buzz(60); break
    case 'syrup': tone(210, 0, 0.9, 'sine', 0.07, 95); for (let i = 0; i < 4; i++) tone(300 - i * 25, 0.12 + i * 0.17, 0.09, 'sine', 0.05, 200 - i * 15); break
    case 'yawn': tone(300, 0, 0.35, 'sine', 0.035, 480); tone(480, 0.35, 0.8, 'sine', 0.035, 170); break
  }
}
