import { boom, hiss, tone } from '../lib/audio'
import { sfx } from '../lib/sound'

/**
 * Three voices for the Dollar Game, for choosing by ear. They differ in what
 * is making the sound. The one picked moves into `sfx`.
 */
export interface Voice {
  name: string; made: string
  /** Villager `v` gives $1 down each of `lines` lines. */
  give: (v: number, lines: number) => void
  /** The `i`th coin of a tap lands on villager `u`. The same whoever needed it most. */
  land: (u: number, i: number) => void
  /** Somebody's number turned red (`into`) or stopped being red. Two small facts of the same size: neither one is praise or a telling-off. */
  debt: (v: number, into: boolean) => void
  /** Nobody is in debt: what each villager adds as they hop, then what they all do together. */
  hop: (v: number, full: boolean) => void
  solved: () => void
  perfect: () => void
  /** "Can't be done", and right: a tick for each amount as it is added up, then the total. */
  count: (i: number) => void
  proved: () => void
}

/** Each villager's own note. All of them sound well together, in any order and in any village size. */
const NOTES = [523, 392, 659, 784, 440, 1046, 330]
/** C major, spread out, for everyone at once. */
const CHORD = [262, 392, 523, 659, 784, 1046]

/** A small sung "la": it scoops up into its note, with a brighter part that closes like a mouth. */
const la = (f: number, at = 0, vol = 1, dur = 0.16) => {
  tone(f * 0.86, at, 0.06, 'triangle', 0.05 * vol, f)
  tone(f, at + 0.045, dur, 'triangle', 0.1 * vol); tone(f * 3, at + 0.045, dur * 0.5, 'sine', 0.025 * vol, f * 2)
}
/** One voice going "hey!": up and away. */
const hey = (f: number, at = 0, vol = 1) => { tone(f, at, 0.2, 'triangle', 0.07 * vol, f * 1.5); tone(f * 2, at, 0.1, 'sine', 0.025 * vol, f * 3) }
/** Small hands clapping, thinning out. */
const claps = (at: number, n: number, vol = 1) => { for (let i = 0; i < n; i++) hiss(at + i * 0.055 + ((i * 7) % 5) * 0.009, 0.035, 0.05 * vol * (1 - i / (n + 2)), 3600, 1300) }

/** A coin on a table: two bright notes that don't quite agree. */
const clink = (at = 0, vol = 1, up = 1, dur = 0.12) => { tone(2350 * up, at, dur, 'sine', 0.045 * vol); tone(3170 * up, at, dur * 0.7, 'sine', 0.03 * vol); hiss(at, 0.012, 0.03 * vol, 5000, 2500) }
/** The bell on a shop till. */
const till = (at = 0, vol = 1) => { hiss(at, 0.05, 0.06 * vol, 2600, 700); [1568, 2093, 3136].forEach((f, i) => tone(f, at + 0.07, 1.1 - i * 0.25, 'sine', (0.09 - i * 0.025) * vol)) }

/** The band: Ada's glockenspiel, Bo's drum, Cy's clarinet, Dee's flute, Eli's ukulele, Fay's triangle and Gus's tuba. */
const band = (v: number, at = 0, vol = 1, long = 1) => {
  const f = NOTES[v]
  switch (v) {
    case 0: tone(f * 2, at, 0.4 * long, 'sine', 0.1 * vol); tone(f * 5.5, at, 0.05, 'sine', 0.02 * vol); break
    case 1: boom(130, at, 0.2, 0.2 * vol, 80); hiss(at, 0.04, 0.05 * vol, 1500, 400); break
    case 2: tone(f, at, 0.24 * long, 'triangle', 0.09 * vol); tone(f * 3, at, 0.22 * long, 'sine', 0.035 * vol); break
    case 3: tone(f, at, 0.26 * long, 'sine', 0.1 * vol, f * 1.006); hiss(at, 0.07, 0.025 * vol, 3000, 1200); break
    case 4: tone(f, at, 0.22 * long, 'triangle', 0.11 * vol); tone(f * 2, at, 0.1, 'triangle', 0.04 * vol); break
    case 5: tone(f * 2, at, 0.6 * long, 'sine', 0.05 * vol); tone(f * 2.76, at, 0.4 * long, 'sine', 0.025 * vol); break
    default: boom(f / 2, at, 0.26 * long, 0.14 * vol, f / 2.04)
  }
}

export const VOICES: Voice[] = [
  {
    name: 'Little voices', made: 'The villagers sing. Everyone has their own note, and at the end the whole village cheers.',
    give: v => la(NOTES[v], 0, 0.75, 0.11),
    land: (_, i) => clink(0, 0.6, 1 + i * 0.04, 0.07),
    debt: (v, into) => { const f = NOTES[v]; tone(f, 0, 0.12, 'triangle', 0.045, into ? f * 0.84 : f * 1.19) },
    hop: (v, full) => (full ? la(NOTES[v], 0, 1, 0.18) : hey(NOTES[v], 0, 0.8)),
    solved: () => { [262, 392, 523].forEach(f => la(f, 0, 0.8, 0.6)); claps(0.1, 8, 0.7) },
    perfect: () => { CHORD.forEach((f, i) => la(f, i * 0.012, 0.7, 1.3)); claps(0.15, 20); [523, 659, 784].forEach((f, i) => hey(f, 0.75 + i * 0.09, 0.6)) },
    count: () => la(392, 0, 0.45, 0.07),
    proved: () => { la(330, 0, 0.8, 0.5); la(523, 0, 0.7, 0.6); tone(262, 0.05, 0.6, 'triangle', 0.06) },
  },
  {
    name: 'Coins', made: 'Nothing but money: coins on a table, and a shop till for the endings.',
    give: (_, lines) => { hiss(0, 0.05, 0.05, 2600, 900); for (let i = 0; i < Math.min(lines, 4); i++) clink(0.015 + i * 0.03, 0.35, 0.8, 0.05) },
    land: (_, i) => clink(0, 0.8, 1 + i * 0.05, 0.12),
    debt: (_, into) => { tone(into ? 990 : 880, 0, 0.06, 'sine', 0.04); tone(into ? 880 : 990, 0.06, 0.09, 'sine', 0.04) },
    hop: (_, full) => clink(0, full ? 1.1 : 0.8, full ? 1.12 : 0.95, 0.18),
    solved: () => { clink(0, 0.8, 0.9, 0.2); [784, 1046].forEach((f, i) => tone(f, 0.08 + i * 0.1, 0.5, 'sine', 0.08)) },
    perfect: () => { till(); for (let i = 0; i < 16; i++) clink(0.35 + i * 0.05, 0.75 - i * 0.03, 0.85 + ((i * 5) % 7) * 0.05, 0.1); [1046, 1318, 1568].forEach(f => tone(f, 1.2, 0.9, 'sine', 0.045)) },
    count: () => clink(0, 0.5, 0.75, 0.06),
    proved: () => { hiss(0, 0.05, 0.05, 1600, 500); tone(784, 0.04, 0.5, 'sine', 0.08); tone(1046, 0.04, 0.6, 'sine', 0.06) },
  },
  {
    name: 'Village band', made: "Everyone plays something: Ada's glockenspiel, Bo's drum, Gus's tuba. At the end they play together.",
    give: v => band(v, 0, 0.8),
    land: u => band(u, 0, 0.3, 0.5),
    debt: (_, into) => { tone(into ? 494 : 440, 0, 0.06, 'triangle', 0.04); tone(into ? 440 : 494, 0.06, 0.08, 'triangle', 0.04) },
    hop: (v, full) => band(v, 0, full ? 1 : 0.75),
    solved: () => { band(1, 0, 0.8); [523, 659].forEach(f => tone(f, 0, 0.5, 'triangle', 0.08)); boom(131, 0, 0.5, 0.14, 129) },
    perfect: () => {
      [0, 0.09, 0.18].forEach((at, i) => band(1, at, 0.5 + i * 0.15)); band(1, 0.32, 1); boom(131, 0.32, 0.9, 0.16, 129)
      ;[523, 659, 784].forEach(f => tone(f, 0.32, 1.1, 'triangle', 0.06)); band(0, 0.32, 0.8, 3); band(5, 0.34, 1, 2.2); hiss(0.32, 0.6, 0.05, 7000, 2500)
    },
    count: () => band(4, 0, 0.45, 0.5),
    proved: () => { band(4, 0, 0.8, 2); tone(523, 0.03, 0.5, 'triangle', 0.07); boom(131, 0, 0.4, 0.1, 129) },
  },
]

/** Today: a cheer for leaving debt, a sad slide for going in, chatter on four taps in ten, and the shared win tune. */
export const TODAY = {
  name: 'Today', made: 'What the game plays now: soft coins, a sound for good and bad, and the win tune every game has.',
  give: sfx.give, land: sfx.coinLand, chat: sfx.villager,
  debt: (v: number, into: boolean) => { if (into) sfx.intoDebt(); else sfx.outOfDebt(); sfx.villager(v, !into) },
  solved: sfx.win, perfect: sfx.perfect, proved: sfx.correct,
}
