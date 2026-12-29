import { getData } from '../lib/storage'
import { buzz } from '../lib/sound'
import { mayPlay } from '../components/show/stage'
import type { Tell } from './deckrun-show'

/** The lab's own sounds, made like the ones in src/lib/sound.ts: cards and chips. They move into `sfx` with the look that is picked. */
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
function hiss(start: number, dur: number, vol: number, from: number, to: number) {
  const c = (ctx ??= new AudioContext()), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + start
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t)
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}
/** A chip on a chip: two tiny clicks, one just after the other. */
const click = (at = 0, up = 0, vol = 0.05) => { const f = 2300 * 2 ** (up / 12); tone(f, at, 0.03, 'triangle', vol); tone(f * 1.5, at + 0.018, 0.03, 'triangle', vol * 0.7) }
/** C major's five-note steps, so a line of any length climbs and still sounds like a tune. */
const step = (i: number) => 523 * 2 ** ([0, 2, 4, 7, 9][i % 5] / 12 + Math.floor(i / 5))

export function play(e: Tell) {
  // Browsers keep sound off until the page has been touched.
  if (!getData().sound || !mayPlay()) return
  switch (e.k) {
    case 'flick': hiss(0, 0.07, 0.06, 5200, 1500); tone(900 + e.i * 45, 0.03, 0.03, 'triangle', 0.03); break
    case 'lay': hiss(0, 0.05, 0.05, 4200, 1400); break
    case 'land': if (e.kind === 'num') { tone(420, 0, 0.06, 'triangle', 0.12, 210); hiss(0, 0.045, 0.12, 2600, 500) } else click(0, 0, 0.08); buzz(8); break
    case 'order': tone(330, 0, 0.06, 'triangle', 0.07, 280); tone(300, 0.08, 0.07, 'triangle', 0.06, 250); break
    case 'no': tone(300, 0.15, 0.1, 'triangle', 0.11, 190); hiss(0.15, 0.05, 0.08, 1600, 400); buzz(25); break
    case 'back': tone(360, 0, 0.05, 'triangle', 0.07, 240); hiss(0, 0.04, 0.05, 2200, 600); break
    case 'exact': [523, 659, 784].forEach((f, i) => tone(f, i * 0.04, 0.32, 'sine', 0.06)); buzz(12); break
    // Each card a note higher than the last, with its chips. A perk rings on top.
    case 'score': tone(step(e.i), 0, 0.13, 'triangle', 0.13); click(0.03, e.i, 0.045); if (e.perks.length) { tone(step(e.i) * 2, 0.03, 0.2, 'sine', 0.07); tone(step(e.i) * 3, 0.05, 0.16, 'sine', 0.035) } buzz(10); break
    case 'bonus': [784, 988, 1175].forEach(f => tone(f, 0, 0.26, 'triangle', 0.08)); break
    // The last card slams and a stack of chips lands.
    case 'par': tone(150, 0, 0.16, 'sine', 0.26, 60); tone(420, 0, 0.07, 'triangle', 0.14, 200); hiss(0, 0.1, 0.18, 2400, 300); [784, 1046, 1318, 1568].forEach((f, i) => tone(f, 0.1 + i * 0.07, i === 3 ? 0.45 : 0.16, 'triangle', 0.12)); for (let i = 0; i < 6; i++) click(0.12 + i * 0.045, i, 0.04); buzz(60); break
    case 'bell': [2093, 4186, 5600].forEach((f, i) => tone(f, 0, 0.9 - i * 0.25, 'sine', 0.09 / (i + 1))); break
    case 'hat': tone(500, 0.05, 0.3, 'sine', 0.04, 1300); break
    case 'short': tone(440, 0, 0.16, 'triangle', 0.08, 415); tone(349, 0.16, 0.26, 'triangle', 0.08, 330); break
    case 'pass': hiss(0, 0.16, 0.07, 2600, 700); break
    case 'slide': hiss(0, 0.28, 0.07, 1500, 3800); break
    case 'turn': hiss(0, 0.04, 0.06, 5000, 1800); tone(step(e.i), 0.01, 0.08, 'triangle', 0.06); break
    case 'yawn': tone(300, 0, 0.35, 'sine', 0.04, 420); tone(420, 0.35, 0.4, 'sine', 0.035, 220); break
    case 'bank': case 'done': break
  }
}
