import { awake, boom, hiss, tone } from '../../lib/audio'
import { buzz, on } from '../../lib/sound'
import type { Heard } from './show'

/**
 * Lab only: what digging sounds like in each look. Every sound comes after the
 * rules have answered and the cell is open, so none can hint. A proved dig
 * rings, and a streak climbs; a lucky guess is the same plain pop everywhere.
 */
export type Voice = 'sugar' | 'mole' | 'cave'
/** A scale without a sour note in it, in half steps. */
const STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31, 33, 36]
const BASE: Record<Voice, number> = { sugar: 880, mole: 392, cave: 587 }
const pitch = (v: Voice, n: number) => BASE[v] * 2 ** (STEPS[Math.min(n, STEPS.length - 1)] / 12)
let last = -1

function crack(v: Voice, size: number) {
  if (v === 'sugar') { hiss(0, 0.025, 0.07, 9000, 5000); tone(3100, 0, 0.02, 'square', 0.018); tone(2300, 0.018, 0.02, 'square', 0.014) }
  else if (v === 'mole') { hiss(0, 0.07, 0.11 + size * 0.05, 1500, 320); boom(150, 0, 0.07, 0.09 + size * 0.05, 90) }
  else { hiss(0, 0.045, 0.1 + size * 0.04, 4200, 1100); hiss(0.05, 0.05, 0.05, 2600, 700); tone(210, 0, 0.05, 'triangle', 0.07, 120) }
}
function ring(v: Voice, n: number, loud: number) {
  const f = pitch(v, n)
  if (v === 'sugar') { tone(f, 0, 0.16, 'sine', 0.07 * loud); tone(f * 3.01, 0, 0.05, 'sine', 0.016 * loud) }
  else if (v === 'mole') { tone(f, 0, 0.11, 'triangle', 0.1 * loud); tone(f * 2, 0, 0.04, 'sine', 0.03 * loud) }
  else { tone(f, 0, 0.2, 'sine', 0.075 * loud); tone(f * 2.76, 0, 0.07, 'sine', 0.02 * loud) }
}

export function hear(v: Voice, h: Heard) {
  if (h.k === 'boom') buzz(130); else if (h.k === 'flag') buzz(12); else if (h.k === 'crack' && !h.n) buzz(h.of > 3 ? 18 : 10); else if (h.k === 'pop') buzz(8)
  if (!on() || !awake()) return
  const now = performance.now()
  if (h.k === 'crack') {
    // Lids closer together than 45 ms would blur into a buzz, so some of them only crack.
    if (h.n && now - last < 42) return
    last = now; crack(v, h.ring?.size ?? 0); if (h.ring) ring(v, h.ring.note + h.n, h.n ? 0.8 : 1)
  }
  else if (h.k === 'pop') { if (now - last < 42) return; last = now; tone(330, 0, 0.07, 'sine', 0.13, 620) }
  else if (h.k === 'fuse') for (let i = 0; i < 9; i++) tone(1600 + (i % 3) * 350, i * 0.05, 0.04, 'sawtooth', 0.011)
  else if (h.k === 'boom') { tone(650, 0, 0.06, 'triangle', 0.1, 1700); boom(120, 0, 0.38, 0.24, 42); hiss(0, 0.22, 0.2, 2400, 200); for (let i = 0; i < 6; i++) tone(1100 + ((i * 331) % 900), 0.18 + i * 0.055, 0.04, 'triangle', 0.028) }
  else if (h.k === 'flag') { boom(v === 'sugar' ? 230 : 140, 0, 0.08, 0.16, 80); hiss(0, 0.03, 0.08, 1800, 500); tone(740, 0.03, 0.09, 'triangle', 0.04, 700) }
  else if (h.k === 'unflag') tone(520, 0, 0.1, 'sine', 0.06, 880)
  else if (h.k === 'no') tone(190, 0, 0.07, 'triangle', 0.08, 150)
  else if (h.k === 'sweet') { tone(1047 * 2 ** (STEPS[h.n % 12] / 12), 0, 0.12, 'triangle', 0.08); hiss(0, 0.05, 0.05, 7000, 3500) }
  else if (h.k === 'drop') { tone(v === 'sugar' ? 1900 : 620, 0, 0.05, v === 'sugar' ? 'sine' : 'triangle', 0.07, v === 'sugar' ? 1800 : 420) }
  else if (h.k === 'party') [0, 4, 7, 12, 16].forEach((s, i) => { tone(523 * 2 ** (s / 12), i * 0.07, 0.3, 'triangle', 0.07) })
  else if (h.k === 'lost') [0, -2, -5].forEach((s, i) => { tone(392 * 2 ** (s / 12), i * 0.16, 0.26, 'triangle', 0.07) })
}
