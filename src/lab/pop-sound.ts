import { boom, hiss, tone } from '../lib/audio'
import { sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/** Pop's voice, tried out in the lab: water and bubbles. A right pop climbs a five-note scale as the streak grows, so it always sounds like a tune on its way somewhere. Nothing sounds before a tap has been judged, so no sound gives an answer away. */
const on = () => { try { return getData().sound } catch { return false } }
const FIVE = [0, 2, 4, 7, 9]
/** Step `i` of the scale, up to three octaves and no further. */
const step = (i: number) => { const n = Math.min(i, 14); return 392 * 2 ** ((FIVE[n % 5] + 12 * Math.floor(n / 5)) / 12) }
export const water = {
  pop(run: number, golden: boolean) { if (!on()) return; const f = step(run - 1); tone(f * 0.62, 0, 0.075, 'sine', 0.17, f * 1.25); tone(f, 0.05, 0.13, 'triangle', 0.07); hiss(0, 0.05, 0.05, 5200, 2200); if (golden) [2, 3, 4].forEach((k, i) => tone(f * k, 0.1 + i * 0.05, 0.12, 'sine', 0.045)) },
  whizz() { if (!on()) return; for (let i = 0; i < 9; i++) tone(980 - i * 74 + (i % 2) * 90, i * 0.055, 0.05, 'triangle', 0.045 - i * 0.003); hiss(0, 0.5, 0.035, 3400, 700) },
  join() { if (!on()) return; tone(1180, 0, 0.035, 'sine', 0.025, 1500) },
  thud() { if (!on()) return; boom(150, 0, 0.2, 0.24, 62); hiss(0, 0.07, 0.08, 900, 260); tone(294, 0.1, 0.24, 'triangle', 0.09, 233) },
  huff() { if (!on()) return; hiss(0, 0.16, 0.05, 1500, 500); tone(240, 0, 0.12, 'triangle', 0.04, 190) },
  /** Rubber on glass. */
  press() { if (!on()) return; tone(1050, 0, 0.09, 'triangle', 0.05, 1320); tone(1320, 0.09, 0.22, 'triangle', 0.06, 620) },
  fizz() { if (!on()) return; [0, 0.05, 0.09].forEach((t, i) => tone(700 - i * 90, t, 0.04, 'sine', 0.035, 900 - i * 90)) },
  loop() { if (!on()) return; hiss(0, 0.9, 0.05, 700, 3000); [0, 2, 4, 5, 7, 9].forEach((n, i) => tone(step(n), 0.05 + i * 0.075, 0.22, 'triangle', 0.075)) },
  combo() { sfx.combo() },
  /** The last bubble goes down: three glugs, each lower. */
  sink() { if (!on()) return; [330, 262, 196].forEach((f, i) => { tone(f, 0.15 + i * 0.26, 0.2, 'sine', 0.15, f * 0.72); tone(f * 2.4, 0.13 + i * 0.26, 0.05, 'sine', 0.05, f * 3.4) }) },
}
