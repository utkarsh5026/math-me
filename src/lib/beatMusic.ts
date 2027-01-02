import { ac, boom, hiss, overtones, tone } from './audio'
import { on } from './sound'
import { COUNT_IN } from './beatTables'
import { PLAYERS, type BeatRun } from './beatRun'

/**
 * What the band plays. Each player's part of a beat is a plain list of sounds,
 * so a test can check that it's in tune and on the beat, and only `play` makes
 * any noise. Everything is made from tone, hiss and boom (src/lib/audio.ts):
 * an instrument is which overtones it has and how fast each of them fades.
 * A right answer's own note (sfx.xylo) stays on top of it all. The instruments
 * are heard from Beat Tables' page, and nobody plays before they're on stage.
 */
export type Sound =
  | { k: 'tone'; f: number; at: number; dur: number; type: OscillatorType; vol: number; to?: number }
  | { k: 'hiss'; at: number; dur: number; vol: number; from: number; to: number }
  | { k: 'boom'; f: number; at: number; dur: number; vol: number; to: number }
/** The players in the order they come on. */
export const PARTS = ['Drums', 'Bass', 'Horn', 'Maracas'] as const

/** C, A minor, F and G, a bar each. The tune has only C D E G A, and G comes with a C in place of its B, so no note of the tune rubs against any bar. */
const midi = (n: number) => 440 * 2 ** ((n - 69) / 12)
export const BARS = [{ bass: [48, 55, 60, 55], horn: [64, 67, 72] }, { bass: [45, 52, 57, 52], horn: [64, 69, 72] }, { bass: [41, 48, 53, 48], horn: [65, 69, 72] }, { bass: [43, 50, 55, 50], horn: [67, 72, 74] }] as const

const t = (f: number, at: number, dur: number, vol: number, type: OscillatorType = 'sine', to?: number): Sound => ({ k: 'tone', f, at, dur, type, vol, to })
const h = (at: number, dur: number, vol: number, from: number, to: number): Sound => ({ k: 'hiss', at, dur, vol, from, to })

// ---------- the instruments ----------
const kick = (at: number, v = 1): Sound[] => [{ k: 'boom', f: 150, at, dur: 0.17, vol: 0.17 * v, to: 50 }, h(at, 0.015, 0.06 * v, 3000, 900)]
/** Wires under the drum rattle for longer than its skin rings. */
const snare = (at: number, v = 1): Sound[] => [h(at, 0.13, 0.11 * v, 7000, 1600), t(330, at, 0.06, 0.06 * v, 'triangle', 220)]
const hat = (at: number, v = 1): Sound[] => [h(at, 0.03, 0.035 * v, 11000, 7000)]
const tom = (f: number, at: number): Sound[] => [t(f, at, 0.14, 0.12, 'triangle', f * 0.7), t(f * 2.2, at, 0.05, 0.035, 'sine', f * 1.7)]
const crash = (at: number, v = 1): Sound[] => [h(at, 0.9, 0.09 * v, 12000, 3500), t(3170, at, 0.4, 0.007 * v), t(4630, at, 0.3, 0.006 * v)]
/** A plucked string: the higher the overtone, the sooner it's gone. A phone can't play the note itself, so two overtones it can play carry it. */
const pluck = (n: number, at: number, dur = 0.42, v = 1): Sound[] => {
  const f = midi(n), [a, b] = overtones(f)
  return [t(f, at, dur, 0.11 * v, 'triangle'), t(f * 2, at, dur * 0.8, 0.055 * v), t(a, at, dur * 0.65, 0.05 * v, 'triangle'), t(b, at, dur * 0.4, 0.03 * v), h(at, 0.02, 0.05 * v, 1800, 500)]
}
/** Brass: a bright edge that goes first, over a rounder middle, and a little breath. */
const toot = (n: number, at: number, dur: number, v = 1): Sound[] => {
  const f = midi(n); return [t(f, at, dur, 0.034 * v, 'triangle'), t(f, at, dur * 0.7, 0.02 * v, 'sawtooth'), t(f * 2, at, dur * 0.75, 0.018 * v), t(f * 3, at, dur * 0.5, 0.013 * v), t(f * 4, at, dur * 0.3, 0.008 * v)]
}
const breath = (at: number): Sound => h(at, 0.05, 0.025, 4000, 1500)
/** Seeds: one thud of them against the shell, and a few that land late. */
const shake = (at: number, v = 1): Sound[] => [h(at, 0.045, 0.085 * v, 12000, 6500), h(at + 0.014, 0.012, 0.05 * v, 10000, 8000), h(at + 0.027, 0.012, 0.035 * v, 10000, 8000)]

// ---------- what they play ----------
/** One player's part of beat `b` (0 is the first after the count-in); `half` is half a beat, in seconds. The moves in beatBand.ts land on the same strokes. */
export function part(who: number, b: number, half: number): Sound[] {
  const bar = BARS[Math.floor(b / 4) % 4], q = b % 4, turn = b % 16 === 15
  if (who === 0) return [...(q % 2 ? snare(0) : kick(0, q ? 0.8 : 1)), ...hat(half, 0.9), ...(turn ? [...tom(300, half), ...tom(220, half * 1.5)] : q === 2 ? kick(half, 0.5) : [])]
  if (who === 1) return pluck(bar.bass[q], 0, Math.min(0.5, half * 1.5), q ? 0.85 : 1)
  if (who === 2) return q % 2 ? [] : [breath(0), ...bar.horn.flatMap(n => toot(n, 0, q ? 0.17 : 0.32))]
  return [...shake(0, q % 2 ? 1 : 0.8), ...shake(half, 0.6)]
}
/** The beat after a player comes on is theirs alone to show off. */
export function solo(who: number, half: number): Sound[] {
  const s = half / 2, four = [0, 1, 2, 3]
  if (who === 0) return [...kick(0), ...crash(0, 0.8), ...tom(360, s), ...tom(300, s * 2), ...tom(220, s * 3)]
  if (who === 1) return four.flatMap(i => pluck([48, 52, 55, 60][i], s * i, s * 1.7, 1.1))
  if (who === 2) return [breath(0), ...four.flatMap(i => toot([67, 72, 76, 79][i], s * i, i === 3 ? 0.4 : s * 1.1, 1.7))]
  return four.flatMap(i => shake(s * i, i % 2 ? 0.8 : 1.3))
}
/** The last chord: the tune's keys run up it, and whoever is there holds it. */
export function finish(here: number, gap: number): Sound[] {
  const s = gap / 4, keys = [60, 64, 67, 72, 76, 79, 84].slice(0, 3 + here).flatMap((n, i) => [t(midi(n), i * 0.02, 1.3, 0.05, 'triangle')])
  return [...keys, ...[[...kick(0), ...crash(0, 1.2), ...snare(s * 2, 0.7), ...snare(s * 3, 0.8), ...kick(s * 4, 1.1), ...crash(s * 4, 1.2)], [...pluck(48, 0, 0.5), ...pluck(55, s * 2, 0.4), ...pluck(48, s * 4, 1.4, 1.2)],
    [breath(0), ...[64, 67, 72].flatMap(n => [...toot(n, 0, s * 1.6), ...toot(n, s * 2, s * 0.9), ...toot(n, s * 3, s * 0.9), ...toot(n, s * 4, 1.3, 1.3)])], [0, 1, 2, 3, 4, 5, 6, 7].flatMap(i => shake((s / 2) * i, 0.4 + i * 0.09)).concat(shake(s * 4, 1.4))].slice(0, here).flat()]
}
/** Everybody's part of a beat. `fresh` came on since the last one, `lost` has lost the beat. */
export const together = (b: number, half: number, here: number, lost = -1, fresh = -1): Sound[] => Array.from({ length: Math.min(here, PLAYERS) }, (_, k) => (k === fresh ? solo(k, half) : k === lost ? [] : part(k, b, half))).flat()

/** Plays them, `at` seconds from now. */
export function play(list: readonly Sound[], at = 0) {
  if (!on()) return
  for (const s of list) {
    if (s.k === 'tone') tone(s.f, at + s.at, s.dur, s.type, s.vol, s.to); else if (s.k === 'hiss') hiss(at + s.at, s.dur, s.vol, s.from, s.to); else boom(s.f, at + s.at, s.dur, s.vol, s.to)
  }
}
/** Everybody's part of beat `i` of a run, at an exact time on the audio clock. `seen` is how many were there at the last beat, so a new one gets this beat to show off; give back what it returns. */
export function bandBeat(run: BeatRun, i: number, when: number, seen: number): number {
  const b = i - COUNT_IN, { here, lost } = run.band
  if (b < 0 || run.over || run.beats[i] > run.hits[run.hits.length - 1]) return seen
  play(together(b, (run.beats[i + 1] - run.beats[i]) / 2000, here, lost, here > seen ? here - 1 : -1), until(when))
  return here
}
/** How long from now an exact time on the audio clock is. */
export const until = (when: number) => Math.max(0, when - ac().currentTime)
