import { hiss, tone } from '../lib/audio'
import { pentatonic } from '../lib/pattern'
import { sfx } from '../lib/sound'

/**
 * Three bedtime voices for Glow, for choosing by ear. They differ in what is
 * making the sound. The one picked moves into `sfx`.
 */
export interface Voice {
  name: string; made: string
  /** A light is tapped: its own note `f`, going up if it wakes and down if it falls asleep. */
  tap: (f: number, wakes: boolean) => void
  /** The sparks land on its neighbours. */
  land: () => void
  /** Round in a circle: this board has been here before. */
  circle: () => void
  /** One light's own note in the slow goodnight at the end; `left` is how much of it is still to come, 1 to 0. */
  night: (f: number, left: number) => void
  /** The goodnight comes to rest. */
  solved: () => void
  perfect: () => void
  /** "Can't be done", and right. */
  proved: () => void
}

/** Every light's own note, the same as in the game today. */
export const lightHz = (pos: number, n: number) => 262 * 2 ** (pentatonic(Math.floor(pos / n), pos % n, n) / 12)

/** A steel tine of a music box: a clear note with a tiny bright pluck. */
const tine = (f: number, at = 0, vol = 1, dur = 0.7) => { tone(f, at, dur, 'sine', 0.11 * vol); tone(f * 2, at, dur * 0.4, 'sine', 0.03 * vol); tone(f * 5.4, at, 0.04, 'sine', 0.018 * vol) }
/** A small voice humming: it slides up into its note and wavers against itself. */
const hum = (f: number, at = 0, vol = 1, dur = 0.4) => {
  tone(f * 0.94, at, 0.09, 'triangle', 0.05 * vol, f)
  tone(f, at + 0.05, dur, 'triangle', 0.085 * vol); tone(f * 1.006, at + 0.05, dur, 'sine', 0.06 * vol)
}
/** A glass bowl, struck softly: a long ring that beats slowly, with a higher one inside it. */
const bowl = (f: number, at = 0, vol = 1, dur = 1.1) => { tone(f, at, dur, 'sine', 0.09 * vol); tone(f * 1.004, at, dur, 'sine', 0.05 * vol); tone(f * 2.71, at, dur * 0.4, 'sine', 0.022 * vol) }

export const VOICES: Voice[] = [
  {
    name: 'Music box', made: 'A music box by the bed. At the end it winds down, slower and slower.',
    tap: (f, wakes) => { tine(f * 2, 0, 0.8, 0.45); tine(f * (wakes ? 3 : 1.5), 0.07, 0.35, 0.3) },
    land: () => tone(2093, 0, 0.03, 'sine', 0.012),
    circle: () => { tine(659, 0, 0.6, 0.3); tine(587, 0.13, 0.6, 0.3); tine(659, 0.26, 0.6, 0.4) },
    night: (f, left) => tine(f * 2, 0, 0.7 + 0.3 * left, 0.9),
    solved: () => { tine(784, 0, 0.7, 0.9); tine(523, 0.42, 0.9, 1.6) },
    // A line of its own: a rocking three-in-a-bar that walks down to C and stops.
    perfect: () => ([[784, 0], [1046, 0.24], [880, 0.48], [784, 0.74], [659, 1], [587, 1.3], [523, 1.72]] as const).forEach(([f, at], i) => { tine(f * 2, at, 0.8, i === 6 ? 1.6 : 0.8); if (i % 3 === 0) tine(i === 6 ? 523 : 392, at, 0.7, i === 6 ? 1.8 : 1) }),
    proved: () => { tine(1175, 0, 0.7); tine(1046, 0.2, 0.7); tine(784, 0.4, 0.8, 1); tine(523, 0.4, 0.7, 1.2) },
  },
  {
    name: 'Humming', made: 'The lights hum to themselves. At the end each one hums goodnight.',
    tap: (f, wakes) => hum(wakes ? f * 1.122 : f, 0, 0.9, 0.24),
    land: () => hiss(0, 0.05, 0.012, 1600, 500),
    circle: () => { hum(330, 0, 0.7, 0.16); hum(294, 0.17, 0.7, 0.16); hum(330, 0.34, 0.7, 0.22) },
    night: (f, left) => hum(f, 0, 0.8 + 0.2 * left, 0.55),
    solved: () => { hum(330, 0, 0.9, 0.5); hum(262, 0.45, 1, 1.1); hiss(1.1, 0.7, 0.02, 900, 300) },
    perfect: () => {
      ([[392, 262], [440, 294], [392, 262]] as const).forEach(([a, b], i) => { hum(a, i * 0.4, 0.8, 0.42); hum(b, i * 0.4, 0.6, 0.42) })
      ;[262, 330, 392, 523].forEach((f, i) => hum(f, 1.25 + i * 0.03, 0.6, 1.5)); hiss(2.2, 0.8, 0.02, 900, 300)
    },
    proved: () => { hum(392, 0, 0.8, 0.2); hum(440, 0.24, 0.8, 0.2); [330, 523].forEach(f => hum(f, 0.48, 0.7, 0.8)) },
  },
  {
    name: 'Glass bowls', made: 'Glass bowls struck softly, ringing into the dark. The quietest and the slowest.',
    tap: (f, wakes) => { bowl(f, 0, 0.8, 0.6); tone(f * (wakes ? 2 : 1.5), 0.03, 0.14, 'sine', 0.03, f * (wakes ? 2.24 : 1.33)) },
    land: () => {},
    circle: () => { bowl(392, 0, 0.6, 0.4); bowl(370, 0.18, 0.6, 0.6) },
    night: (f, left) => bowl(f, 0, 0.7 + 0.3 * left, 1.5),
    solved: () => { bowl(262, 0, 1.1, 2.2); bowl(523, 0.02, 0.6, 1.8) },
    perfect: () => { bowl(262, 0, 1, 2.8); [392, 523, 659, 784, 1046].forEach((f, i) => bowl(f, 0.28 + i * 0.28, 0.75 - i * 0.07, 2.4 - i * 0.2)) },
    proved: () => { bowl(392, 0, 0.8, 0.9); bowl(523, 0.3, 0.9, 1.5); bowl(262, 0.3, 0.7, 1.5) },
  },
]

/** Today: a chime that climbs as the board gets darker, and the shared win tune over the goodnight. */
export const TODAY = {
  name: 'Today', made: 'What the game plays now: a win tune at once, with the lights singing under it.',
  chime: sfx.glowChime, solved: sfx.win, perfect: sfx.perfect, last: sfx.clink, circle: sfx.retract, right: sfx.correct,
}
