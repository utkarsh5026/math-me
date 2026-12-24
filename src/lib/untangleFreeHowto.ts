import type { Frame, HowToStep } from './howto'
import type { Edge, Pt } from './untangle'
import { addBall, dropBall, world, type World } from './untangleFree'
import type { Mood } from './untangleFaces'

/**
 * Free play's How to play: add a ball, put one anywhere, pop one. Plain data,
 * made with the toy's own `addBall` and `dropBall`, and checked against them in
 * untangleFreeHowto.test.ts. It never opens by itself (there are no rules to
 * get wrong), only from the "?" button.
 */

export type FreeTarget = `b${number}` | 'spot'

export type FreeDemo = {
  /** Each ball's id, with where it is and how it feels. */
  balls: readonly { id: number; at: Pt; mood: Mood }[]
  edges: readonly Edge[]
  /** The ball (by place in the list) the hand is holding. */
  held: number | null
}

export type FreeStep = HowToStep<FreeDemo, FreeTarget> & {
  /** Where the hand goes: the empty spot it taps, or where it carries a ball. */
  spot: Pt
}

const START = { home: [{ x: 260, y: 300 }, { x: 700, y: 220 }, { x: 470, y: 640 }], edges: [[0, 1], [1, 2], [0, 2]] as const }
const IDLE: Mood[] = ['sunny', 'shy', 'cheeky', 'dreamy', 'curious']

/** A picture of a world, with a mood for each ball that isn't in its usual one. */
const shot = (w: World, moods: Partial<Record<number, Mood>> = {}, held: number | null = null): FreeDemo => ({
  balls: w.balls.map((b, i) => ({ id: b.id, at: { x: b.x, y: b.y }, mood: moods[i] ?? IDLE[b.id % IDLE.length] })), edges: w.bands.map((s): Edge => [s.a, s.b]), held,
})
const after = (...moves: ((w: World) => void)[]) => { const w = world(START); for (const m of moves) m(w); return w }
const put = (i: number, p: Pt) => (w: World) => { w.balls[i].x = p.x; w.balls[i].y = p.y }

const SPOT: Pt = { x: 820, y: 720 }, FAR: Pt = { x: 180, y: 800 }, EDGE: Pt = { x: 500, y: 930 }, OFF: Pt = { x: 500, y: 1070 }
const add = (w: World) => { addBall(w, SPOT) }
const first = after(), added = after(add), moved = after(put(0, FAR)), edge = after(add, put(2, EDGE)), popped = after(add, w => dropBall(w, 2))
const wait = (ms: number): Frame<FreeDemo, FreeTarget> => ({ hand: null, ms })

export const UNTANGLE_FREE_HOWTO: FreeStep[] = [
  {
    spot: SPOT,
    caption: 'Tap an empty spot to add a ball',
    sub: 'Every ball plays its own **instrument**, so the band grows.',
    start: shot(first),
    frames: [wait(300), { hand: 'spot', ms: 700 }, { tap: true, set: shot(added, { 3: 'whee' }), ms: 700 }, { hand: null, set: shot(added, { 3: 'hum' }), ms: 1500 }],
    still: { ...shot(added, { 3: 'whee' }), hand: 'spot' },
  },
  {
    spot: FAR,
    caption: 'Put balls anywhere: they stay',
    sub: 'Or _throw_ one. The further you pull, the higher it plays.',
    start: shot(first),
    frames: [wait(300), { hand: 'b0', ms: 700 }, { tap: true, set: shot(first, { 0: 'held', 1: 'watch', 2: 'watch' }, 0), ms: 300 }, { hand: 'spot', set: shot(moved, { 0: 'sing', 1: 'tugged', 2: 'watch' }, 0), ms: 1000 }, { set: shot(moved), ms: 400 }, wait(1500)],
    still: { ...shot(moved, { 0: 'sing', 1: 'tugged', 2: 'watch' }, 0), hand: 'spot' },
  },
  {
    spot: OFF,
    caption: 'Drag one off the board to pop it',
    sub: 'Its instrument goes with it. Swipe across the bands to **strum** them.',
    start: shot(added),
    frames: [wait(300), { hand: 'b2', ms: 700 }, { tap: true, set: shot(added, { 2: 'held' }, 2), ms: 300 }, { hand: 'spot', set: shot(edge, { 2: 'scared', 0: 'tugged', 3: 'watch' }, 2), ms: 1100 }, { hand: null, set: shot(popped), ms: 1700 }],
    still: { ...shot(edge, { 2: 'scared', 0: 'tugged', 3: 'watch' }, 2), hand: 'spot' },
  },
]
