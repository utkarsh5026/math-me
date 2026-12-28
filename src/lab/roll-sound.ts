import { getData } from '../lib/storage'
import { buzz } from '../lib/sound'
import type { Tell } from './roll-show'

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

let lastBead = 0
export function play(e: Tell) {
  // Browsers keep sound off until the page has been touched.
  if (!getData().sound || (navigator.userActivation && !navigator.userActivation.hasBeenActive)) return
  switch (e.k) {
    case 'toss': tone(300, 0, 0.4, 'sine', 0.06, 900); break
    case 'thud': tone(130, 0, 0.22, 'sine', 0.3, 45); hiss(0, 0.12, 0.18, 900, 150); buzz(30); break
    case 'lean': tone(330, 0, 0.09, 'triangle', 0.04, 390); break
    case 'drop': tone(240, 0, 0.07, 'sine', 0.12, 130); break
    // Up onto the edge: a dry creak, longer for the heavy one.
    case 'roll': if (e.heavy) { for (let i = 0; i < 5; i++) tone(150 + i * 14, i * 0.035, 0.03, 'sawtooth', 0.025) } else hiss(0, 0.1, 0.05, 900, 1600); break
    case 'land': if (e.heavy) { tone(105, 0, 0.26, 'sine', 0.36, 36); hiss(0, 0.13, 0.2, 800, 130); tone(420, 0, 0.04, 'triangle', 0.08); buzz(28) } else { tone(200, 0, 0.12, 'sine', 0.22, 85); tone(1200, 0, 0.025, 'triangle', 0.05); hiss(0, 0.05, 0.09, 1400, 400); buzz(12) } break
    case 'blocked': tone(170, 0.08, 0.1, 'sine', 0.2, 90); tone(560, 0.08, 0.05, 'square', 0.04, 380); tone(190, 0.24, 0.08, 'sine', 0.12, 110); buzz(18); break
    case 'tick': tone([523, 659, 784][Math.max(0, e.now - 1)], 0.06, 0.14, 'triangle', 0.1); break
    case 'misfit': tone(310, 0, 0.06, 'square', 0.06, 240); tone(290, 0.11, 0.06, 'square', 0.05, 220); tone(270, 0.22, 0.08, 'square', 0.04, 200); buzz(25); break
    case 'leap': tone(260, 0, 0.4, 'sine', 0.09, 1040); break
    case 'home': {
      tone(90, 0, 0.32, 'sine', 0.42, 34); hiss(0, 0.12, 0.3, 2600, 200); tone(1500, 0, 0.05, 'square', 0.05, 900); buzz(60)
      const notes = [[392], [392, 523], [523, 659, 784], [523, 659, 784, 1046, 1318]][e.stars]
      notes.forEach((f, i) => tone(f, 0.12 + i * 0.075, i === notes.length - 1 ? 0.5 : 0.16, 'triangle', 0.13)); break
    }
    case 'nope': for (let i = 0; i < 3; i++) tone(260 - i * 25, i * 0.14, 0.1, 'triangle', 0.09, 210 - i * 25); break
    case 'chess': for (let i = 0; i < 8; i++) tone(500 + (i % 2) * 180, i * 0.045, 0.035, 'triangle', 0.05); break
    case 'turn': tone(440 * 2 ** (e.nth / 6), 0, 0.12, 'triangle', 0.12); break
    case 'proved': tone(110, 0, 0.24, 'sine', 0.3, 45); [523, 659, 880].forEach((f, i) => tone(f, 0.08 + i * 0.08, 0.26, 'triangle', 0.11)); buzz(40); break
    case 'undo': tone(420, 0, 0.14, 'sine', 0.08, 240); break
    case 'yawn': tone(300, 0, 0.35, 'sine', 0.035, 480); tone(480, 0.35, 0.8, 'sine', 0.035, 170); break
    case 'shuffle': for (let i = 0; i < 4; i++) tone(620 - (i % 2) * 120, i * 0.13, 0.025, 'triangle', 0.025); break
    case 'bead': { const t = performance.now(); if (t - lastBead < 60) return; lastBead = t; tone(1900 + Math.random() * 900, 0, 0.03, 'sine', 0.035) }
  }
}
