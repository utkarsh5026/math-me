import { boom, hiss, tone } from '../lib/audio'
import { comboMult } from '../lib/game'
import { sfx } from '../lib/sound'

/**
 * Lab only: three voices for the Drill scene's six strips, and today's sounds.
 * They differ in what they're made of. Every voice says the same things, so a
 * player learns the meaning once: a right answer climbs, a miss sags, an
 * ending comes to rest on the home note.
 */
export type StripId = 'sprint' | 'survival' | 'zen' | 'daily' | 'review' | 'trick'
export type VoiceId = 'today' | 'shoes' | 'marimba' | 'place'
export interface Voice {
  /** A right answer, at once: `run` in a row, `fast` if it took under 1.5 s. */
  right(run: number, fast: boolean): void
  /** Pi comes down, or the card drops into the box. */
  land(run: number): void
  /** A miss. `broken` when it ended a streak of 3 or more. */
  miss(broken: boolean): void
  /** Pi comes down after a miss. */
  thud(): void
  /** The strip's own moments. */
  own: Partial<Record<Own, (at?: number) => void>>
}
export type Own = 'pass' | 'passed' | 'level' | 'pop' | 'chute' | 'flag' | 'rainbow' | 'gold' | 'floor' | 'shut' | 'nap'

/** Home is C5. */
const C = 523.25
const FIVE = [0, 2, 4, 7, 9]
const hz = (semis: number) => C * 2 ** (semis / 12)
/** The note for the n-th right answer in a row: five-note steps from G4, up to a ceiling. */
export const climb = (run: number) => { const i = Math.min(Math.max(run, 1), 12) - 1 + 3; return hz(FIVE[i % 5] + 12 * Math.floor(i / 5) - 12) }

/** One note of an instrument. */
type Play = (f: number, at?: number, vol?: number) => void
/** Brings an instrument to the loudness of today's right answer, so that no voice wins by being louder (measured offline). */
const level = (k: number, play: Play): Play => (f, at = 0, v = 1) => play(f, at, v * k)
const phrase = (play: Play, semis: readonly number[], gap: number, at = 0, vol = 1) => semis.forEach((s, i) => play(hz(s), at + i * gap, vol))

// ---------- instruments ----------
/** Pi hops: a soft whistle that slides up into its note. */
const hop = level(1.55, (f, at = 0, v = 1) => { tone(f * 0.72, at, 0.11, 'triangle', 0.1 * v, f); tone(f, at + 0.09, 0.12, 'sine', 0.07 * v) })
/** A marimba bar: warm, with a short knock of the stick. */
const bar = level(0.64, (f, at = 0, v = 1) => { tone(f, at, 0.3, 'sine', 0.15 * v); tone(f * 3.93, at, 0.06, 'sine', 0.035 * v); tone(f * 9.2, at, 0.02, 'sine', 0.012 * v) })
/** A toy trumpet on the race track. */
const trumpet = level(1.15, (f, at = 0, v = 1) => { tone(f, at, 0.13, 'square', 0.028 * v); tone(f, at, 0.16, 'triangle', 0.09 * v); tone(f * 2, at + 0.01, 0.08, 'triangle', 0.025 * v) })
/** Two pebbles knocked together. */
const pebble = level(1.35, (f, at = 0, v = 1) => { hiss(at, 0.03, 0.11 * v, 6000, 1500); tone(f, at, 0.08, 'triangle', 0.13 * v, f * 0.96); tone(f * 2.4, at, 0.035, 'sine', 0.05 * v) })
/** A drop of water. */
const drop = level(1.1, (f, at = 0, v = 1) => { tone(f * 0.62, at, 0.085, 'sine', 0.15 * v, f * 1.25); tone(f, at + 0.07, 0.16, 'sine', 0.06 * v) })
/** A wet stone that rings a little, like a steel pan. */
const pan = level(0.72, (f, at = 0, v = 1) => { tone(f, at, 0.34, 'sine', 0.12 * v); tone(f * 2, at, 0.22, 'sine', 0.045 * v); tone(f * 3.02, at, 0.09, 'triangle', 0.022 * v) })
/** A wooden box, tapped. */
const clop = level(1.2, (f, at = 0, v = 1) => { tone(f, at, 0.1, 'triangle', 0.13 * v, f * 0.88); tone(f * 1.52, at, 0.05, 'sine', 0.06 * v); hiss(at, 0.02, 0.05 * v, 3200, 900) })

// ---------- what a strip is made of ----------
/** Grass and track, rock, lawn, wet stone, a rug. */
const GROUND: Record<StripId, (at: number, v: number) => void> = {
  sprint: (at, v) => { tone(340, at, 0.05, 'triangle', 0.09 * v, 210); hiss(at, 0.03, 0.08 * v, 2400, 500) },
  trick: (at, v) => { tone(340, at, 0.05, 'triangle', 0.09 * v, 210); hiss(at, 0.03, 0.08 * v, 2400, 500) },
  survival: (at, v) => { tone(420, at, 0.05, 'triangle', 0.1 * v, 260); hiss(at, 0.07, 0.09 * v, 3800, 900) },
  zen: (at, v) => { tone(330, at, 0.05, 'sine', 0.09 * v, 220); hiss(at, 0.06, 0.05 * v, 1500, 400) },
  daily: (at, v) => { tone(500, at, 0.07, 'sine', 0.08 * v, 760); hiss(at, 0.1, 0.07 * v, 2600, 700) },
  review: (at, v) => { tone(330, at, 0.07, 'triangle', 0.1 * v, 200); hiss(at, 0.04, 0.05 * v, 1300, 400) },
}
const paper = (at = 0, v = 1) => hiss(at, 0.05, 0.09 * v, 7000, 2400)
const pop = (at = 0) => { hiss(at, 0.05, 0.3, 7000, 700); tone(880, at, 0.05, 'triangle', 0.12, 300) }
const crumble = (at = 0) => [0, 0.05, 0.11, 0.18].forEach((d, i) => { hiss(at + d, 0.05, 0.1 - i * 0.018, 2800 - i * 400, 500); tone(520 - i * 60, at + d, 0.04, 'triangle', 0.06, 300) })
const splash = (at = 0) => { hiss(at, 0.22, 0.17, 3600, 500); tone(620, at, 0.09, 'sine', 0.08, 330); tone(420, at + 0.1, 0.07, 'sine', 0.06, 800) }

/** Two notes that sag: a miss, softer than any right answer. A broken streak sags once more. */
const sag = (play: Play, broken: boolean) => { play(hz(-8), 0, 0.8); play(hz(-9), 0.13, 0.8); if (broken) play(hz(-12), 0.28, 0.7) }

/** A voice from one instrument: its moments are phrases, so they can be told apart by shape in every voice. */
function voice(id: StripId, play: Play, start: (run: number) => void, wrong: () => void, landing: number): Voice {
  const ground = GROUND[id]
  return {
    right(run, fast) {
      const f = climb(run)
      start(run); play(f, 0, 0.95)
      // The step up to a new multiplier rolls through three notes.
      if (comboMult(run) > comboMult(run - 1)) { play(f * 1.26, 0.07, 0.8); play(f * 1.5, 0.14, 0.9) } else play(f * 1.5, 0.06, 0.4)
      if (fast) tone(climb(run) * 4, 0.05, 0.09, 'sine', 0.03)
    },
    land: run => ground(0, landing * (0.8 + comboMult(run) * 0.1)),
    miss(broken) { wrong(); sag(play, broken) },
    thud: () => ground(0, landing * 1.4),
    own: {
      ...(id === 'sprint' && { pass: at => phrase(play, [0, 4, 7, 9], 0.06, at), passed: at => phrase(play, [4, 0], 0.12, at, 0.6), level: at => phrase(play, [0, 4, 7], 0.07, at, 0.8) }),
      ...(id === 'survival' && { pop, level: at => phrase(play, [0, 4, 7], 0.07, at, 0.9), chute: at => { hiss(at ?? 0, 0.28, 0.12, 900, 2600); phrase(play, [4, 2, 0], 0.2, (at ?? 0) + 0.22, 0.6) } }),
      ...(id === 'zen' && { level: at => { phrase(play, [0, 4, 7, 12], 0.07, at); tone(hz(24), (at ?? 0) + 0.32, 0.2, 'sine', 0.03) } }),
      ...(id === 'daily' && { flag: at => { hiss(at ?? 0, 0.3, 0.05, 900, 3000); phrase(play, [7, 9, 12], 0.12, at); play(hz(0), (at ?? 0) + 0.24, 0.7) }, rainbow: at => { phrase(play, [0, 4, 7, 12, 16, 19, 24], 0.06, at, 0.8); play(hz(12), (at ?? 0) + 0.45, 0.9) } }),
      ...(id === 'review' && {
        gold: at => { phrase(play, [7, 12, 16], 0.06, at, 0.9); tone(hz(24), (at ?? 0) + 0.18, 0.35, 'sine', 0.035) },
        floor: at => { paper(at, 0.8); tone(330, at ?? 0, 0.06, 'triangle', 0.05, 240) },
        shut: at => { boom(150, at ?? 0, 0.16, 0.22, 70); hiss(at ?? 0, 0.06, 0.12, 1800, 400); tone(1500, (at ?? 0) + 0.14, 0.03, 'triangle', 0.06); phrase(play, [7, 4, 0], 0.13, (at ?? 0) + 0.18, 0.9) },
        nap: at => { tone(420, at ?? 0, 0.32, 'sine', 0.035, 560); tone(560, (at ?? 0) + 0.36, 0.4, 'sine', 0.035, 380) },
      }),
    },
  }
}

const PLACE: Record<StripId, () => Voice> = {
  sprint: () => voice('sprint', trumpet, () => hiss(0, 0.12, 0.05, 1200, 3600), () => { clop(300, 0, 1); hiss(0, 0.1, 0.12, 2000, 400) }, 1),
  trick: () => voice('trick', trumpet, () => hiss(0, 0.12, 0.05, 1200, 3600), () => { clop(300, 0, 1); hiss(0, 0.1, 0.12, 2000, 400) }, 1),
  survival: () => voice('survival', pebble, () => hiss(0, 0.06, 0.06, 3000, 900), () => crumble(), 1.1),
  zen: () => voice('zen', drop, () => hiss(0, 0.16, 0.05, 5200, 2200), () => { clop(392, 0, 0.8); splash(0.04) }, 0.7),
  daily: () => voice('daily', pan, () => hiss(0, 0.05, 0.05, 2400, 900), () => {}, 1),
  review: () => voice('review', clop, () => paper(), () => { paper(0, 1.2); paper(0.12, 0.7) }, 1),
}

/** What plays now. The strips' own moments are silent, except a new level in Sprint. */
const TODAY: Voice = {
  right: run => (comboMult(run) > comboMult(run - 1) ? sfx.combo() : sfx.correct(run)),
  land: () => {}, miss: () => sfx.wrong(), thud: () => {},
  own: { level: () => sfx.stepUp() },
}

export const VOICES: readonly { id: VoiceId; name: string; made: string }[] = [
  { id: 'today', name: 'Today', made: 'What plays now. Most of the new moments are silent.' },
  { id: 'shoes', name: 'Trainers', made: 'Pi’s shoes and a little hop. The same Pi in every game, on different ground.' },
  { id: 'marimba', name: 'Marimba', made: 'Warm wooden bars, one step up for every right answer. The most musical.' },
  { id: 'place', name: 'Place', made: 'Whatever the strip is made of: a toy trumpet, pebbles, water, wet stone, cards. Six games, six sounds.' },
]
export function voiceOf(id: StripId, v: VoiceId): Voice {
  if (v === 'today') return id === 'sprint' ? TODAY : { ...TODAY, own: {} }
  if (v === 'place') return PLACE[id]()
  const squeak = () => { tone(1150, 0, 0.045, 'sine', 0.03, 1500); GROUND[id](0, 0.6) }
  // Daily Mix's miss is a splash in every voice: its landing makes it.
  const wrong = () => { if (id === 'survival') crumble(); else if (id === 'review') paper(); else if (id === 'zen') splash(0.04) }
  const made = v === 'shoes' ? voice(id, hop, squeak, () => { tone(700, 0, 0.12, 'sine', 0.05, 420); wrong() }, 1.15) : voice(id, bar, () => {}, wrong, 0.5)
  return made
}
/** Falling in the lake sounds the same in every voice. */
export const splashDown = splash

/** The keypad's tick, sounded by every digit. */
export const TICKS: readonly { name: string; play: () => void }[] = [
  { name: 'Today', play: sfx.tap },
  { name: 'Quiet', play: () => tone(760 * (0.975 + Math.random() * 0.05), 0, 0.025, 'sine', 0.018) },
  { name: 'Soft key', play: () => { hiss(0, 0.018, 0.035, 2600, 1200); tone(420, 0, 0.02, 'sine', 0.02) } },
]
