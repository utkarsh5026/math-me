import { boom, hiss, tone } from '../../lib/audio'
import { buzz, on, sfx } from '../../lib/sound'
import type { Look, Noise } from './slideShow'

/** Lab: the sounds proposed for Slide's three looks. */

// Ode to Joy, one note a tile in reading order: put the tiles in order and the tune is in order.
const E = 659, F = 698, G = 784, D = 587, C = 523
const TUNE = [E, E, F, G, G, F, E, D, C, C, D, E, E, D, D, E, E, F, G, G, F, E, D, C]
/** The note of tile `v` on a board of `n`; the star's last note is always home, C. */
export const noteOf = (v: number, n: number) => (v >= n * n ? C : TUNE[(v - 1) % TUNE.length])
const tine = (f: number, vol = 1, at = 0, dur = 0.9) => { tone(f, at, dur, 'sine', 0.12 * vol); tone(f * 2, at, dur * 0.4, 'sine', 0.035 * vol); tone(f * 5.4, at, 0.04, 'sine', 0.02 * vol) }
/** Wood on wood: a dry click and the block's own hollow note, lower for a big block. */
const tock = (f: number, vol: number) => { hiss(0, 0.025, 0.11 * vol, 4800, 900); tone(f, 0, 0.08, 'triangle', 0.15 * vol, f * 0.84); tone(f * 2.7, 0, 0.03, 'sine', 0.045 * vol) }
const puff = (vol: number, f = 210) => { tone(f, 0, 0.1, 'sine', 0.13 * vol, f * 0.62); hiss(0, 0.06, 0.05 * vol, 900, 200) }

let drops = 0
export function noise(look: Look, n: number, what: Noise, v: number, k: number, moved = true) {
  if (what === 'knock' && k > 0.25) buzz(6)
  if (what === 'no') buzz(20); if (what === 'home') buzz(10); if (what === 'solved') buzz(60)
  if (!on()) return
  const f = 300 + ((v * 5) % 9) * 14 + (5 - n) * -20, loud = 0.35 + 0.65 * k
  // Dealing the board drops a lot of blocks at once: one sound for every few is plenty.
  if (what === 'drop') { const now = performance.now(); if (now - drops < 40) return; drops = now }
  if (look === 'wood') switch (what) {
    case 'slide': hiss(0, 0.09, 0.045, 1500, 500); return
    case 'knock': return tock(f, loud)
    case 'drop': return tock(f * 0.8, 0.5 * k)
    case 'home': return tock(f * 0.62, 0.9)
    case 'hop': boom(170, 0, 0.12, 0.2, 80); return tock(f * 0.7, 0.8)
    case 'duck': return tone(620, 0, 0.09, 'sine', 0.05, 380)
    case 'pop': return tone(420, 0, 0.1, 'sine', 0.06, 760)
  }
  if (look === 'bake') switch (what) {
    case 'slide': return hiss(0, 0.12, 0.05, 1100, 350)
    case 'knock': return puff(loud, 230 + v * 3)
    case 'drop': return puff(0.7 * k, 170)
    case 'home': return sfx.plink(3)
    case 'hop': tone(880 + (v % n) * 110, 0, 0.12, 'sine', 0.08, 1500); return
  }
  if (look === 'music') switch (what) {
    case 'slide': if (moved) tine(noteOf(v, n), 0.8); return
    case 'knock': return tine(noteOf(v, n), 0.45 * loud)
    case 'drop': return tine(noteOf(v, n), 0.22 * k, 0, 0.3)
    case 'home': return tine(noteOf(v, n) * 2, 0.5)
    case 'hop': return tine(noteOf(v, n), 1.2)
    case 'solved': if (k) return
  }
  if (what === 'no') sfx.bump(); if (what === 'solved') sfx.win()
}
