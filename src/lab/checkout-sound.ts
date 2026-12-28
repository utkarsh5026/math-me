import { getData } from '../lib/storage'
import { buzz } from '../lib/sound'
import { mayPlay } from '../components/show/stage'
import type { Tell } from './checkout-show'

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

export function play(e: Tell) {
  if (!getData().sound || !mayPlay()) return
  switch (e.k) {
    case 'aim': tone(880, 0, 0.03, 'sine', 0.03); break
    case 'off': tone(240, 0, 0.06, 'triangle', 0.08, 200); tone(220, 0.09, 0.06, 'triangle', 0.07, 180); buzz(15); break
    case 'throw': hiss(0, 0.2, 0.09, 700, 3200); break
    // A thock: a low body, a wooden knock and the ring's own click.
    case 'stick': tone(190, 0, 0.09, 'sine', 0.3, 80); tone(520, 0, 0.03, 'triangle', 0.1, 300); hiss(0, 0.05, 0.16, 2400, 300); if (e.ring !== 'S') tone(e.ring === 'T' ? 2400 : 2000, 0.01, 0.06, 'triangle', 0.05); buzz(18); break
    case 'clink': tone(3100, 0, 0.09, 'triangle', 0.05); tone(4200, 0.03, 0.12, 'sine', 0.04); break
    // Heavier points land lower.
    case 'weigh': tone(260 - e.v * 2.2, 0, 0.12, 'sine', 0.22, 70); tone(900 - e.v * 6, 0, 0.03, 'square', 0.03); buzz(8 + Math.round(e.v / 4)); break
    case 'sink': tone(420, 0, e.dur, 'triangle', 0.05, 210); break
    case 'stop': tone(110, 0, 0.12, 'sine', 0.2, 55); tone(1318, 0.03, 0.25, 'sine', 0.05); break
    case 'key': [2093, 2637, 2349].forEach((f, i) => tone(f, i * 0.045, 0.07, 'triangle', 0.05)); break
    case 'unlock': tone(1200, 0, 0.03, 'square', 0.06, 700); tone(500, 0.05, 0.05, 'square', 0.06, 260); hiss(0.05, 0.06, 0.12, 3000, 600); buzz(35); break
    case 'cheer': {
      const n = e.par ? [523, 659, 784, 1046, 1318] : [523, 659]
      n.forEach((f, i) => tone(f, i * 0.07, i === n.length - 1 ? 0.5 : 0.14, 'triangle', 0.12)); if (e.par) hiss(0.05, 0.7, 0.05, 2600, 900); break
    }
    case 'under': tone(95, 0, 0.2, 'sine', 0.4, 38); hiss(0, 0.12, 0.2, 900, 150); buzz(60); break
    // A slide whistle over a wobbling spring.
    case 'boing': tone(260, 0, 0.42, 'sine', 0.13, 1300); for (let i = 0; i < 5; i++) tone(170 + i * 45, i * 0.07, 0.07, 'triangle', 0.09, 240 + i * 55); break
    case 'locked': for (let i = 0; i < 4; i++) tone(i % 2 ? 900 : 700, i * 0.045, 0.03, 'square', 0.05, 420); tone(130, 0, 0.1, 'sine', 0.2, 80); buzz(35); break
    case 'short': tone(330, 0, 0.12, 'triangle', 0.1, 300); tone(300, 0.16, 0.3, 'triangle', 0.1, 210); buzz(40); break
    case 'spill': tone(420 - e.nth * 60, 0.12, 0.05, 'triangle', 0.07, 200); break
    case 'empty': tone(330, 0, 0.2, 'triangle', 0.1, 290); tone(262, 0.2, 0.36, 'triangle', 0.1, 190); buzz(40); break
    case 'slam': tone(210, 0, 0.1, 'square', 0.07, 90); tone(1500, 0, 0.12, 'triangle', 0.05, 1200); hiss(0, 0.07, 0.18, 2600, 300); buzz(20); break
    case 'up': tone(210, 0, e.dur, 'triangle', 0.045, 520); break
    case 'nope': for (let i = 0; i < 3; i++) tone(260 - i * 25, i * 0.12, 0.09, 'triangle', 0.1, 210 - i * 25); buzz(60); break
    case 'proved': tone(110, 0, 0.24, 'sine', 0.3, 45); [523, 659, 880].forEach((f, i) => tone(f, 0.08 + i * 0.08, 0.26, 'triangle', 0.11)); buzz(40); break
    case 'yawn': tone(300, 0, 0.3, 'sine', 0.025, 460); tone(460, 0.3, 0.6, 'sine', 0.025, 180); break
    case 'glint': break
  }
}
