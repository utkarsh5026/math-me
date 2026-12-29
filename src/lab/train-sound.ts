import { mayPlay } from '../components/show/stage'
import { buzz } from '../lib/sound'
import { getData } from '../lib/storage'
import type { Tell } from './train-show'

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
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.004)
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}
/** Wheels over a joint in the rails. */
const clack = (at = 0, k = 1) => { tone(430, at, 0.045, 'triangle', 0.09 * k, 250); hiss(at, 0.025, 0.05 * k, 2600, 700) }
const chuff = (at: number, k = 1) => hiss(at, 0.11, 0.07 * k, 1500, 380)
/** C D E G A and up. */
const note = (i: number) => [523, 587, 659, 784, 880][i % 5] * 2 ** Math.min(2, Math.floor(i / 5))
/** A two-voiced train whistle. */
const whistle = (at: number, dur: number, vol = 0.07) => { for (const f of [698, 880, 1047]) tone(f * 0.97, at, dur, 'triangle', vol, f); hiss(at, dur * 0.7, vol * 0.5, 4200, 2200) }

/**
 * Nothing here may help or hurt the memory: every digit that comes up makes the
 * same sound whatever it is, and a wagon called back plays the note of its
 * place in the row, right or wrong.
 */
export function play(e: Tell) {
  if (!getData().sound || !mayPlay()) return
  switch (e.k) {
    case 'arrive': [0, 0.2, 0.37, 0.52].forEach((t, i) => chuff(t, 0.9 - i * 0.18)); break
    case 'digit': tone(880, 0, 0.04, 'sine', 0.05); break
    case 'joint': clack(0.03); clack(0.1, 0.8); break
    case 'tunnel': hiss(0, 0.3, 0.05, 900, 240); tone(220, 0, 0.25, 'sine', 0.05, 130); break
    case 'roll': clack(0, 0.9); tone(note(e.no - 1), 0.02, 0.16, 'triangle', 0.09); break
    case 'back': clack(0, 0.6); tone(440, 0, 0.08, 'sine', 0.05, 330); break
    case 'none': tone(233, 0, 0.09, 'triangle', 0.08, 220); tone(233, 0.12, 0.12, 'triangle', 0.08, 196); break
    case 'full': clack(0.12, 0.7); break
    case 'right': whistle(0.02, 0.12); whistle(0.18, 0.26 + Math.min(0.2, e.n * 0.02)); if (e.best) { tone(784, 0.42, 0.12, 'triangle', 0.12); tone(1568, 0.53, 0.4, 'triangle', 0.12) } buzz(e.best ? 60 : 30); break
    case 'ride': tone(520 + e.i * 60, 0, 0.06, 'sine', 0.045, 760 + e.i * 70); break
    case 'leave': [0, 0.13, 0.24, 0.33, 0.41, 0.48].forEach((t, i) => chuff(t, 1 - i * 0.12)); break
    case 'brake': tone(1500, 0, 0.16, 'sawtooth', 0.018, 900); tone(300, 0, 0.12, 'triangle', 0.13, 150); hiss(0, 0.08, 0.1, 1400, 300); buzz(70); break
    case 'bump': tone(360 - e.i * 14, 0, 0.07, 'triangle', 0.1, 190); hiss(0, 0.03, 0.06, 1800, 500); break
    case 'truth': tone(392, 0.05, 0.16, 'triangle', 0.08, 370); tone(311, 0.22, 0.28, 'triangle', 0.08, 294); break
  }
}
