import { boom, hiss, tone } from '../../lib/audio'
import { getData } from '../../lib/storage'

/**
 * Proposed sounds for the Dollar Game's village. They move into `sfx` when a
 * look is picked. A coin's clink climbs with the coin, never with the house,
 * so it can't point at anybody.
 */
const on = () => getData().sound
const KEY = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66]
export const villageSound = {
  /** A coin leaves the pile: a dry little tick, and the house gives. */
  leave(i: number) { if (!on()) return; tone(700 - i * 24, 0, 0.05, 'triangle', 0.05, 520 - i * 20); hiss(0, 0.03, 0.03, 3200, 1400) },
  /** It rolls down the path: a soft ratchet. */
  roll() { if (!on()) return; for (let k = 0; k < 5; k++) tone(1500 + (k % 2) * 160, 0.1 + k * 0.045, 0.018, 'triangle', 0.016) },
  /** And lands on the next one. */
  clink(i: number) { if (!on()) return; const f = 1760 + i * 110; tone(f, 0, 0.09, 'sine', 0.08); tone(f * 1.51, 0.004, 0.14, 'sine', 0.045); tone(f * 2.3, 0, 0.03, 'triangle', 0.03) },
  /** A patch is pulled off the roof. */
  rip() { if (!on()) return; hiss(0, 0.09, 0.09, 1800, 5200); tone(420, 0, 0.06, 'triangle', 0.05, 760) },
  /** The fire goes out. */
  out() { if (!on()) return; hiss(0, 0.22, 0.07, 1600, 300); tone(330, 0.02, 0.22, 'sine', 0.09, 196) },
  /** Somebody is out of debt: the latch, the door, and a warm two-note hello. */
  door() { if (!on()) return; tone(950, 0, 0.02, 'square', 0.02); hiss(0.02, 0.1, 0.035, 900, 1900); tone(659.25, 0.07, 0.14, 'triangle', 0.1); tone(987.77, 0.16, 0.24, 'triangle', 0.1) },
  /** Dusk: one long breath out. */
  dusk() { if (!on()) return; tone(261.63, 0, 1.3, 'sine', 0.07, 196); tone(392, 0.1, 1.2, 'sine', 0.05, 329.63) },
  /** House by house, a window lights, each a step higher. */
  light(i: number) { if (!on()) return; tone(KEY[i % 7], 0, 0.28, 'triangle', 0.11); tone(KEY[i % 7] * 2, 0.01, 0.16, 'sine', 0.04) },
  /** The dance. Two stars get a cheer, three get the whole band. */
  dance(stars: number) {
    if (!on()) return
    if (stars < 3) { [523.25, 659.25, 783.99].forEach((f, i) => tone(f, i * 0.07, 0.3, 'triangle', 0.1)); return }
    for (const f of [261.63, 329.63, 392, 523.25]) tone(f, 0, 0.9, 'triangle', 0.08); boom(98, 0, 0.3, 0.22, 60)
    const tune = [659, 784, 880, 784, 1047, 880, 784, 659, 587, 659, 784, 1047]; tune.forEach((f, i) => { tone(f, 0.42 + i * 0.208, 0.15, 'triangle', 0.085); if (i % 2 === 0) { tone(i % 4 ? 196 : 130.8, 0.42 + i * 0.208, 0.14, 'triangle', 0.1); hiss(0.42 + i * 0.208 + 0.104, 0.03, 0.025, 5000, 3000) } })
  },
  /** A coin and a patch cancel out. */
  pair(i: number) { if (!on()) return; tone(880 + (i % 8) * 45, 0, 0.05, 'triangle', 0.07, 660) },
  /** What is left over: it will always be there. */
  sum() { if (!on()) return; tone(392, 0, 0.2, 'triangle', 0.12, 370); tone(261.63, 0.18, 0.5, 'triangle', 0.12); boom(110, 0.18, 0.25, 0.16, 80) },
}
