import { boom, hiss, tone } from './audio'
import { comboMult } from './game'
import { on } from './sound'

/**
 * The drills' sounds: each strip sounds like what it is made of. The track has
 * a toy trumpet, the cliff pebbles, the garden water, the lake wet stones and
 * the review box wood and card. All five say the same things, so a player
 * learns the meaning once: a right answer climbs, a miss sags, and an ending
 * comes to rest on the home note, C.
 *
 * What was answered sounds at once, from the play screen (`right`, `miss`).
 * What the strip does with it sounds as it happens, from the strip (`cue`).
 */
export type Place = 'track' | 'cliff' | 'garden' | 'lake' | 'box'
/** Something that has just happened in a strip, on the frame it happens. */
export type Cue =
  /** Pi comes down, or a card drops into the box. */
  | 'land'
  /** Pi comes down after a miss. */
  | 'thud'
  | 'level'
  /** Sprint: past your ghost, and the other way round. */
  | 'passed' | 'overtaken'
  /** Survival: a balloon bursts, and the parachute opens after the last one. */
  | 'pop' | 'chute'
  /** Daily Mix: the flag goes up, and the rainbow of a flawless set. */
  | 'flag' | 'rainbow'
  /** Review: a card mastered, one put by for another day, the lid shut, and Pi asleep on it. */
  | 'gold' | 'floor' | 'shut' | 'nap'

/** The cues that end a run, so the results screen doesn't end it a second time. */
export const RINGS: readonly Cue[] = ['chute', 'flag', 'shut']

export interface DrillSound {
  /** The `run`-th right answer in a row; `fast` if it earned the speed bonus. */
  right(run: number, fast: boolean): void
  /** A miss or a skip. `broken` when it ended a streak of 3 or more, which had a multiplier to lose. */
  miss(broken: boolean): void
  /** What the strip has just done. `run` is the streak, which makes a landing heavier. */
  cue(c: Cue, run?: number): void
}

const FIVE = [0, 2, 4, 7, 9]
/** So many semitones above home, C5. */
const hz = (semis: number) => 523.25 * 2 ** (semis / 12)
/** The note for the n-th right answer in a row: five-note steps from G4, up to a ceiling at the 12th. */
export function climb(run: number): number {
  const i = Math.min(Math.max(run, 1), 12) + 2
  return hz(FIVE[i % 5] + 12 * Math.floor(i / 5) - 12)
}

/** One note of an instrument. */
type Play = (f: number, at?: number, vol?: number) => void
/** Brings an instrument to the loudness of `sfx.correct`, so that no strip is louder than another (measured offline). */
const level = (k: number, play: (f: number, at: number, v: number) => void): Play => (f, at = 0, v = 1) => play(f, at, v * k)
const phrase = (play: Play, semis: readonly number[], gap: number, at = 0, vol = 1) => semis.forEach((s, i) => play(hz(s), at + i * gap, vol))

const trumpet = level(1.15, (f, at, v) => { tone(f, at, 0.13, 'square', 0.028 * v); tone(f, at, 0.16, 'triangle', 0.09 * v); tone(f * 2, at + 0.01, 0.08, 'triangle', 0.025 * v) })
/** Two pebbles knocked together. */
const pebble = level(1.35, (f, at, v) => { hiss(at, 0.03, 0.11 * v, 6000, 1500); tone(f, at, 0.08, 'triangle', 0.13 * v, f * 0.96); tone(f * 2.4, at, 0.035, 'sine', 0.05 * v) })
/** A drop of water. */
const drop = level(1.1, (f, at, v) => { tone(f * 0.62, at, 0.085, 'sine', 0.15 * v, f * 1.25); tone(f, at + 0.07, 0.16, 'sine', 0.06 * v) })
/** A wet stone that rings a little, like a steel pan. */
const pan = level(0.72, (f, at, v) => { tone(f, at, 0.34, 'sine', 0.12 * v); tone(f * 2, at, 0.22, 'sine', 0.045 * v); tone(f * 3.02, at, 0.09, 'triangle', 0.022 * v) })
/** A wooden box, tapped. */
const clop = level(1.2, (f, at, v) => { tone(f, at, 0.1, 'triangle', 0.13 * v, f * 0.88); tone(f * 1.52, at, 0.05, 'sine', 0.06 * v); hiss(at, 0.02, 0.05 * v, 3200, 900) })

const paper = (at = 0, v = 1) => hiss(at, 0.05, 0.09 * v, 7000, 2400)
/** The edge of a ledge breaking off. */
const crumble = () => [0, 0.05, 0.11, 0.18].forEach((d, i) => { hiss(d, 0.05, 0.1 - i * 0.018, 2800 - i * 400, 500); tone(520 - i * 60, d, 0.04, 'triangle', 0.06, 300) })
const splash = (at = 0) => { hiss(at, 0.22, 0.17, 3600, 500); tone(620, at, 0.09, 'sine', 0.08, 330); tone(420, at + 0.1, 0.07, 'sine', 0.06, 800) }

interface Make {
  play: Play
  /** What Pi, or the card, comes down on. */
  ground: (v: number) => void
  /** Under a right answer: the push-off, the pour, the throw. */
  start: () => void
  /** Under a miss: what went wrong. */
  slip: () => void
  /** Down after a miss, if it isn't only a heavier landing. */
  thud?: () => void
}
const MADE: Record<Place, Make> = {
  track: { play: trumpet, ground: v => { tone(340, 0, 0.05, 'triangle', 0.09 * v, 210); hiss(0, 0.03, 0.08 * v, 2400, 500) }, start: () => hiss(0, 0.12, 0.05, 1200, 3600), slip: () => { clop(300); hiss(0, 0.1, 0.12, 2000, 400) } },
  cliff: { play: pebble, ground: v => { tone(420, 0, 0.05, 'triangle', 0.11 * v, 260); hiss(0, 0.07, 0.1 * v, 3800, 900) }, start: () => hiss(0, 0.06, 0.06, 3000, 900), slip: crumble },
  // The watering can comes down on Pi's head, and then the water does.
  garden: { play: drop, ground: v => { tone(330, 0, 0.05, 'sine', 0.063 * v, 220); hiss(0, 0.06, 0.035 * v, 1500, 400) }, start: () => hiss(0, 0.16, 0.05, 5200, 2200), slip: () => { clop(392, 0, 0.8); splash(0.04) } },
  lake: { play: pan, ground: v => { tone(500, 0, 0.07, 'sine', 0.08 * v, 760); hiss(0, 0.1, 0.07 * v, 2600, 700) }, start: () => hiss(0, 0.05, 0.05, 2400, 900), slip: () => {}, thud: () => splash() },
  box: { play: clop, ground: v => { tone(330, 0, 0.07, 'triangle', 0.1 * v, 200); hiss(0, 0.04, 0.05 * v, 1300, 400) }, start: paper, slip: () => { paper(0, 1.2); paper(0.12, 0.7) } },
}

export function drillSound(place: Place): DrillSound {
  const { play, ground, start, slip, thud = () => ground(1.4) } = MADE[place]
  const cues: Record<Cue, (run: number) => void> = {
    land: run => ground(0.8 + comboMult(run) * 0.1),
    thud,
    level: place === 'garden' ? () => { phrase(play, [0, 4, 7, 12], 0.07); tone(hz(24), 0.32, 0.2, 'sine', 0.03) } : () => phrase(play, [0, 4, 7], 0.07, 0, 0.85),
    passed: () => phrase(play, [0, 4, 7, 9], 0.06, 0.12),
    overtaken: () => phrase(play, [4, 0], 0.12, 0.12, 0.6),
    pop: () => { hiss(0.02, 0.05, 0.3, 7000, 700); tone(880, 0.02, 0.05, 'triangle', 0.12, 300) },
    chute: () => { hiss(0, 0.28, 0.12, 900, 2600); phrase(play, [4, 2, 0], 0.2, 0.22, 0.6) },
    flag: () => { hiss(0, 0.3, 0.05, 900, 3000); phrase(play, [7, 9, 12], 0.12); play(hz(0), 0.24, 0.7) },
    rainbow: () => { phrase(play, [0, 4, 7, 12, 16, 19, 24], 0.06, 0, 0.8); play(hz(12), 0.45, 0.9) },
    // After the card has landed.
    gold: () => { phrase(play, [7, 12, 16], 0.06, 0, 0.9); tone(hz(24), 0.18, 0.35, 'sine', 0.035) },
    floor: () => { paper(0, 0.8); tone(330, 0, 0.06, 'triangle', 0.05, 240) },
    // The lid, its catch, and three knocks down to home.
    shut: () => { boom(150, 0, 0.16, 0.22, 70); hiss(0, 0.06, 0.12, 1800, 400); tone(1500, 0.14, 0.03, 'triangle', 0.06); phrase(play, [7, 4, 0], 0.13, 0.18, 0.9) },
    nap: () => { tone(420, 0, 0.32, 'sine', 0.035, 560); tone(560, 0.36, 0.4, 'sine', 0.035, 380) },
  }
  return {
    right(run, fast) {
      if (!on()) return
      const f = climb(run)
      start(); play(f, 0, 0.95)
      // The step up to a new multiplier rolls through three notes.
      if (comboMult(run) > comboMult(run - 1)) { play(f * 1.26, 0.07, 0.8); play(f * 1.5, 0.14, 0.9) } else play(f * 1.5, 0.06, 0.4)
      if (fast) tone(f * 4, 0.05, 0.09, 'sine', 0.03)
    },
    miss(broken) {
      if (!on()) return
      slip(); play(hz(-8), 0, 0.8); play(hz(-9), 0.13, 0.8)
      if (broken) play(hz(-12), 0.28, 0.7)
    },
    cue(c, run = 0) { if (on()) cues[c](run) },
  }
}

/** A key of the drills' keypad: a third as loud as any other button, so that the answer is what you hear. */
export const digit = () => { if (on()) tone(760 * (0.975 + Math.random() * 0.05), 0, 0.025, 'sine', 0.018) }
