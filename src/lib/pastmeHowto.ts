import type { Frame, HowToStep } from './howto'
import { dest, play, shutDoor, type Room } from './pastme'

/**
 * Past Me's How to play: four self-playing steps on 3 × 3 rooms. A pad opens
 * its door only while it is held; you park on it and rewind; your earlier self
 * holds the door while you walk out; and a pad behind its own door can't be
 * done. Plain data, so pastmeHowto.test.ts can replay every tap against the
 * real rules in src/lib/pastme.ts. The board that draws it is
 * src/components/PastMeHowTo.tsx.
 */

/** The hand points at a cell next to you to step there (or your own to wait), or at a button. */
export type PastMeTarget = `c${number}` | 'rewind' | 'cant'

export type PastMeDemo = {
  walks: readonly (readonly number[])[]
  cur: number
  t: number
  /** How many times a shut door has been tried. */
  rattles: number
  won: boolean
  /** "Can't be done" was tapped, and the colour is spreading. */
  proved: boolean
}
export type PastMeStep = HowToStep<PastMeDemo, PastMeTarget> & { room: Room; par: number | null; button: 'rewind' | 'cant' | null; score: boolean }

/**
 *  o # #      o the pad, # walls, S start, D the door.
 *  S # E      Self 1 goes up. Self 2 goes down, through the door and round.
 *  . D .
 */
export const ROOM: Room = { n: 3, start: 3, exit: 5, walls: [1, 2, 4], gates: [{ pad: 0, door: 7 }], selves: 2 }
/** The same room with the pad moved behind its own door. */
export const TRAP: Room = { ...ROOM, exit: 2, walls: [1, 4], gates: [{ pad: 8, door: 7 }] }

const GLIDE = 600, ACT = 700

/** Where the current self stands. */
export const standing = (room: Room, d: PastMeDemo) => play(room, d.walks, d.t).at[d.cur][d.t]

/** Writes a demo the way a player plays it. Every move goes through the real rules, and an illegal one throws. */
export function pastmeScript(room: Room, start: PastMeDemo) {
  let d = start
  const frames: Frame<PastMeDemo, PastMeTarget>[] = []
  const push = (f: Frame<PastMeDemo, PastMeTarget>) => { frames.push(f); if (f.set) d = { ...d, ...f.set } }
  const s = {
    /** Step (0 up, 1 right, 2 down, 3 left) or 4 to wait. */
    move(m: number) {
      const now = play(room, d.walks, d.t).at.map(a => a[d.t]), to = dest(room, now[d.cur], m)
      if (d.won || to === null || shutDoor(room, now[d.cur], to, now.slice(0, d.cur)) >= 0) throw new Error(`move ${m} isn't allowed here`)
      push({ hand: `c${to}`, ms: GLIDE })
      push({ tap: true, set: { walks: d.walks.map((w, i) => (i === d.cur ? [...w, m] : w)), t: d.t + 1, won: to === room.exit }, ms: ACT })
      return s
    },
    /** Tap a door that is shut: it rattles, and nothing else happens. */
    rattle(m: number) {
      const now = play(room, d.walks, d.t).at.map(a => a[d.t]), to = dest(room, now[d.cur], m)
      if (to === null || shutDoor(room, now[d.cur], to, now.slice(0, d.cur)) < 0) throw new Error(`move ${m} isn't into a shut door`)
      push({ hand: `c${to}`, ms: GLIDE })
      push({ tap: true, set: { rattles: d.rattles + 1 }, ms: ACT })
      return s
    },
    rewind() {
      if (d.cur + 1 >= room.selves) throw new Error('no selves left')
      push({ hand: 'rewind', ms: GLIDE })
      push({ tap: true, set: { walks: [...d.walks, []], cur: d.cur + 1, t: 0 }, ms: ACT + 300 })
      return s
    },
    cant() {
      push({ hand: 'cant', ms: GLIDE + 200 })
      push({ tap: true, set: { proved: true }, ms: ACT })
      return s
    },
    rest(ms: number) { push({ hand: null, ms }); return s },
    start, frames,
  }
  return s
}

const from = (walks: PastMeDemo['walks'], cur: number, t: number): PastMeDemo => ({ walks, cur, t, rattles: 0, won: false, proved: false })

const step1 = pastmeScript(ROOM, from([[]], 0, 0)).move(0).move(2).move(2).rattle(1).rest(1000)
const step2 = pastmeScript(ROOM, from([[]], 0, 0)).move(0).rewind().rest(1400)
const step3 = pastmeScript(ROOM, from([[0], []], 1, 0)).move(2).move(1).move(1).move(0).rest(2200)
const step4 = pastmeScript(TRAP, from([[]], 0, 0)).move(2).rattle(1).cant().rest(2200)

export const PASTME_HOWTO: PastMeStep[] = [
  {
    room: ROOM, par: 4, button: null, score: false,
    caption: 'Step off and the door shuts',
    sub: 'A pad only works **while someone is on it**, so alone you never get through.',
    start: step1.start, frames: step1.frames,
    still: { walks: [[0]], t: 1, hand: 'c0' },
  },
  {
    room: ROOM, par: 4, button: 'rewind', score: false,
    caption: 'Stay on the pad, then rewind',
    sub: '**Next take** sends you back to the start as a new self.',
    start: step2.start, frames: step2.frames,
    still: { walks: [[0]], t: 1, hand: 'rewind' },
  },
  {
    room: ROOM, par: 4, button: null, score: true,
    caption: 'Your past self holds it',
    sub: 'Everyone moves at once. Fewest turns is **par**: match it for 3 stars.',
    start: step3.start, frames: step3.frames,
    still: { walks: [[0], [2, 1]], t: 2, hand: 'c7' },
  },
  {
    room: TRAP, par: null, button: 'cant', score: false,
    caption: "Some rooms can't be done",
    sub: 'This pad is behind **its own door**. A wrong claim caps your stars at 2.',
    start: step4.start, frames: step4.frames,
    still: { walks: [[2]], t: 1, rattles: 1, proved: true, hand: 'cant' },
  },
]

