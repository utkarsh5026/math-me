import { boom, hiss, tone } from '../lib/audio'
import { buzz } from '../lib/sound'
import { getData } from '../lib/storage'
import type { LookName } from './loop-art'
import type { Tell } from './loop-show'

/**
 * Lab: Loop's voice (docs/sound, Loop): strawberry rubber. A pluck when a
 * piece goes down, plucks running up as the pull goes round, and a soft thump
 * when it holds. Nothing here says anything about a loose end. These move into
 * sfx with the look that gets picked.
 */
const SCALE = [0, 2, 4, 7, 9]
const note = (i: number, base = 392) => base * 2 ** ((SCALE[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5)) / 12)
/** Rubber: a note that starts sharp and settles, with a small snap in front. */
const pluck = (f: number, at = 0, v = 1, dur = 0.12) => { hiss(at, 0.012, 0.05 * v, 5200, 1800); tone(f * 1.22, at, 0.03, 'triangle', 0.07 * v, f); tone(f, at + 0.012, dur, 'triangle', 0.1 * v, f * 0.985); tone(f * 2, at + 0.012, dur * 0.5, 'sine', 0.03 * v) }

export function hear(e: Tell, look: LookName) {
  if (!getData().sound) return
  switch (e.k) {
    case 'lay': pluck(note(Math.min(9, Math.floor(e.n / 3)), 330)); buzz(8); break
    case 'up': tone(560, 0, 0.09, 'triangle', 0.07, 250); break
    case 'cross': tone(1500, 0, 0.03, 'triangle', 0.05); tone(1900, 0.03, 0.03, 'triangle', 0.04); break
    case 'met': { const k = 2 ** ((Math.min(e.streak, 6) * 2) / 12); tone(700, 0, 0.05, 'sine', 0.12, 1400); tone(784 * k, 0.05, 0.1, 'sine', 0.09); tone(1175 * k, 0.1, 0.18, 'sine', 0.08); break }
    case 'over': tone(300, 0, 0.2, 'sine', 0.13, 150); buzz(20); break
    case 'chomp': boom(150, 0, 0.12, 0.2, 80); hiss(0, 0.05, 0.12, 1600, 500); break
    // The pull runs round: plucks up the scale, a step for each part of the way. The second time round starts where the first ended.
    case 'zip': { const n = 9; for (let i = 0; i < n; i++) pluck(note(i + e.lap * 4, 440), (e.dur * i) / n, 0.6, 0.07); if (look === 'worm') tone(150, 0, e.dur, 'sine', 0.08, 320); break }
    case 'hit':
      if (look === 'scoop') { tone(260, 0, 0.3, 'triangle', 0.09, 620); hiss(0.02, 0.28, 0.07, 700, 2600); buzz(25); break }
      boom(140, 0, 0.2, 0.26, 70); chord(e.stars, 0.03); buzz(e.stars >= 3 ? 55 : 30); break
    case 'thud': boom(120, 0, 0.26, 0.32, 48); hiss(0, 0.1, 0.16, 1500, 200); chord(e.stars, 0.04); buzz(e.stars >= 3 ? 60 : 35); break
    case 'ring': tone(note(e.i * 2, 620), 0, 0.08, 'sine', 0.09, note(e.i * 2, 620) * 1.6); break
    case 'candy': tone(500, 0, 0.06, 'sine', 0.11, 1100); break
    // Tight first, then it slides down and wobbles.
    case 'sour': tone(300, 0.08, 0.12, 'triangle', 0.09, 420); tone(420, 0.22, 0.42, 'triangle', 0.11, 196); tone(428, 0.22, 0.42, 'triangle', 0.07, 190); buzz(60); break
    case 'spit': hiss(0, 0.05, 0.1, 3800, 900); tone(520 - (e.i % 4) * 40, 0, 0.06, 'sine', 0.08, 240); break
    case 'done': break
  }
}
/** It holds. With full marks the chord is wider, ends higher and rings on. */
function chord(stars: number, at: number) {
  const full = stars >= 3;
  (full ? [523, 659, 784, 1047, 1319, 1568] : stars === 2 ? [523, 659, 784] : [392, 523]).forEach((f, i) => tone(f, at + i * 0.045, full ? 0.75 : 0.35, 'triangle', full ? 0.11 : 0.09))
}
