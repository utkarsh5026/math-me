import { boom, hiss, tone } from '../lib/audio'
import { sfx } from '../lib/sound'

/**
 * Three voices for Dominoes, and today's, for choosing by ear. They differ in
 * what the dominoes are made of. The one picked moves into `sfx`.
 */
export interface Voice {
  name: string; made: string
  /** A domino is laid; `n` are on the board. */
  place: (n: number) => void
  lift: () => void
  stuck: () => void
  /** Domino `k` of `of` knocks the next. `back` is the second run, for a perfect. */
  tip: (k: number, of: number, back: boolean) => void
  /** The last domino has fallen. */
  solved: () => void
  perfect: () => void
  /** On the results screen, only for a record. */
  best: () => void
}

/** Five-note steps from C4, so any run of them sounds right and every fifth one is home. */
const step = (k: number) => [262, 294, 330, 392, 440][k % 5] * 2 ** Math.floor(k / 5)
/** The climb of a chain that ends on the C two octaves up, however many fall. */
const climb = (k: number, of: number, back: boolean) => step(back ? k + 1 : Math.max(0, 10 - of + k))

/** Wood on a table: a dry click, the block's own note, and a short breath of table. */
const clack = (f: number, vol = 1, at = 0) => {
  hiss(at, 0.03, 0.12 * vol, 5200, 900)
  tone(f, at, 0.07, 'triangle', 0.13 * vol, f * 0.86); tone(f * 2.76, at, 0.03, 'sine', 0.05 * vol)
}
/** A xylophone bar: its note, and the quick high ring two octaves up that makes it wood. */
const bar = (f: number, vol = 1, at = 0, dur = 0.3) => { tone(f, at, dur, 'sine', 0.16 * vol); tone(f * 4, at, 0.06, 'sine', 0.05 * vol) }
/** Boiled sweets in a glass jar: high, thin, and not quite in tune with itself. */
const clink = (f: number, vol = 1, at = 0, dur = 0.16) => { tone(f, at, dur, 'sine', 0.08 * vol); tone(f * 2.32, at, dur * 0.6, 'sine', 0.04 * vol); tone(f * 4.25, at, 0.03, 'sine', 0.02 * vol) }

export const VOICES: Voice[] = [
  {
    name: 'Wood', made: 'Real dominoes on a wooden table. Mostly knocks, hardly a tune.',
    place: n => clack(480 * 2 ** (Math.min(n, 12) / 36)),
    lift: () => { hiss(0, 0.06, 0.05, 1600, 4200); tone(520, 0.02, 0.05, 'triangle', 0.05, 640) },
    stuck: () => { clack(360, 0.7); clack(310, 0.7, 0.13) },
    tip: (k, of, back) => clack(420 * 2 ** ((back ? of - k : k) / 24), 0.65 + 0.35 * (k / of)),
    solved: () => { boom(130, 0, 0.2, 0.26, 60); clack(523, 1.2); tone(523, 0.03, 0.5, 'triangle', 0.12); tone(784, 0.03, 0.35, 'sine', 0.05) },
    perfect: () => { boom(130, 0, 0.24, 0.3, 60); clack(523, 1.2); [523, 659, 784, 1046].forEach(f => tone(f, 0.03, 0.8, 'triangle', 0.075)); tone(2093, 0.12, 0.6, 'sine', 0.04) },
    best: () => { clack(523); clack(1046, 1, 0.14); tone(1046, 0.14, 0.2, 'triangle', 0.1); clack(1568, 1, 0.3); tone(1568, 0.3, 0.7, 'triangle', 0.1) },
  },
  {
    name: 'Xylophone', made: 'Every domino is a bar. Laying them plays a little tune, and the chain plays the scale.',
    place: n => bar(step((n * 2) % 10), 0.7, 0, 0.2),
    lift: () => tone(392, 0, 0.09, 'sine', 0.07, 587),
    stuck: () => { bar(349, 0.7); bar(311, 0.7, 0.13) },
    tip: (k, of, back) => bar(climb(k, of, back), 0.75, 0, 0.18),
    solved: () => { bar(523, 1, 0, 0.6); bar(1046, 1, 0.09, 0.7) },
    perfect: () => { [523, 659, 784, 1046].forEach((f, i) => bar(f, 0.75, i * 0.03, 1)); bar(1568, 0.6, 0.24, 0.9); bar(2093, 0.6, 0.36, 0.9) },
    best: () => { bar(523, 1); bar(1046, 1, 0.14); [0, 0.07, 0.14, 0.21, 0.28].forEach((t, i) => bar(i % 2 ? 1568 : 2093, 0.5 + i * 0.08, 0.3 + t, 0.4)) },
  },
  {
    name: 'Candy', made: 'Boiled sweets and a glass jar, to match the candy colours. Light and high.',
    place: n => clink(1175 * 2 ** (Math.min(n, 12) / 24)),
    lift: () => tone(1318, 0, 0.07, 'sine', 0.05, 1760),
    stuck: () => { clink(784, 0.8); clink(659, 0.8, 0.13) },
    tip: (k, of, back) => clink(climb(k, of, back) * 2, 0.8, 0, 0.12),
    solved: () => { clink(1046, 1.3, 0, 0.7); tone(523, 0, 0.5, 'sine', 0.1) },
    perfect: () => { [1046, 1318, 1568, 2093].forEach((f, i) => tone(f, i * 0.05, 1.1 - i * 0.05, 'sine', 0.07)); tone(523, 0, 0.9, 'sine', 0.1); clink(2093, 0.7, 0.28, 0.8) },
    best: () => { clink(1046, 1.2); clink(2093, 1.2, 0.15, 0.3); tone(2093, 0.3, 0.8, 'sine', 0.07); tone(3136, 0.3, 0.6, 'sine', 0.03) },
  },
]

/** Today: the shared endings, and the chain ticking under the win tune. */
export const TODAY: Voice = {
  name: 'Today', made: 'What the game plays now: the win tune starts at once and the chain ticks under it.',
  place: sfx.dominoPlace, lift: sfx.dominoLift, stuck: sfx.dominoStuck, tip: sfx.dominoTip, solved: sfx.win, perfect: sfx.perfect, best: sfx.newBest,
}
