import { hiss, tone } from '../lib/audio'
import { buzz } from '../lib/sound'
import { getData } from '../lib/storage'
import type { Tell } from './dotsGem'
import type { Look } from './dotsGemArt'

/**
 * Lab: Dots in glass and light (docs/sound, Dots). A colour has its own note,
 * so a card is a little chord. None of it says anything about a card that is
 * still on the table. These move into sfx with the look that gets picked.
 */
const NOTES = [523, 587, 659, 784, 880, 1047]
/** Glass touched lightly: a clear note, a crooked overtone and a tick. */
const glass = (f: number, at = 0, v = 1, dur = 0.32) => { tone(f, at, dur, 'sine', 0.075 * v); tone(f * 2.76, at, dur * 0.35, 'sine', 0.022 * v); tone(f * 5.4, at, 0.025, 'sine', 0.012 * v) }
const chirp = (f: number, at = 0, v = 1) => { tone(f, at, 0.06, 'triangle', 0.06 * v, f * 1.32); tone(f * 1.5, at + 0.05, 0.05, 'sine', 0.035 * v, f * 1.8) }

export function hear(e: Tell, look: Look, full: boolean) {
  if (!getData().sound) return
  switch (e.k) {
    case 'odd': if (look === 'bugs') chirp(NOTES[e.c]); else glass(NOTES[e.c], 0, 0.75, 0.2); if (!e.run) buzz(8); break
    case 'cancel':
      glass(NOTES[e.c] * 2, 0, 1, 0.42); hiss(0, 0.03, 0.05, 7500, 3000); if (!e.run) buzz(14)
      if (look === 'face' && !e.run) { tone(620, 0.07, 0.06, 'triangle', 0.05, 780); tone(700, 0.15, 0.06, 'triangle', 0.05, 900) }
      if (look === 'bugs') { chirp(NOTES[e.c], 0.03, 0.8); chirp(NOTES[e.c] * 1.25, 0.09, 0.8) }
      break
    // Two notes that almost agree, so the sound itself trembles.
    case 'hum': for (const f of [330, 336]) tone(f, 0.02, 0.6, 'sine', 0.05); tone(660, 0.02, 0.45, 'triangle', 0.014); break
    case 'clear': { const up = 2 ** ([0, 2, 4, 7, 9, 12, 14, 16][Math.min(e.combo - 1, 7)] / 12); [523, 784, 1047].forEach((f, i) => glass(f * up, i * 0.05, 1.1, 0.5)); if (e.size >= 4) glass(1568 * up, 0.16, 0.8, 0.6); buzz(30); break }
    case 'deal': for (let i = 0; i < Math.min(e.n, 4); i++) { hiss(0.24 + i * 0.05, 0.02, 0.05, 3600, 1200); tone(620 + i * 60, 0.24 + i * 0.05, 0.03, 'triangle', 0.035, 420) } break
    case 'back': tone(784, 0, 0.14, 'sine', 0.06, 440); break
    case 'lost': [1047, 880, 698, 587].forEach((f, i) => glass(f, 0.06 + i * 0.055, 0.5, 0.14)); buzz(20); break
    case 'dusk': glass(659, 0, 0.9, 0.5); glass(494, 0.18, 0.9, 0.8); break
    // The deck is clear and the gem rings. Without a hint it rings higher and longer.
    case 'end': [523, 784, 1047, 1319, ...(full ? [1568, 2093] : [])].forEach((f, i) => glass(f, i * 0.09, 1.2, full ? 1.5 : 0.8)); buzz(full ? 60 : 35); break
  }
}
