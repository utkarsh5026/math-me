import type { Frame, HowToStep } from './howto'
import { moveDot, type Edge, type Pt } from './untangle'

/**
 * Untangle's How to play: three self-playing steps (drag a dot, clear every
 * crossing, and a network that can't be done, counted). Plain data, so
 * untangleHowto.test.ts can replay every demo against Untangle's real rules.
 * The board that draws it is src/components/UntangleHowTo.tsx.
 */

export type UntangleTarget = `d${number}` | 'goal' | 'cant'

export type UntangleDemo = {
  pos: Pt[]
  /** The dot the hand is holding. */
  held: number | null
  /** Where the held dot is going, for the hand to follow. */
  goal: Pt | null
  /** Lines counted so far in the proof (0 before it starts). */
  counted: number
  /** Every crossing is gone: the faces cheer and the bands go mint. */
  won: boolean
  pi: 'think' | 'party' | 'aha' | 'proud'
}

export type UntangleStep = HowToStep<UntangleDemo, UntangleTarget> & {
  edges: Edge[]
  /** The step shows the "Can't be done" button and the count. */
  cant?: true
}

const GLIDE = 650

const base = (pos: Pt[], extra: Partial<UntangleDemo> = {}): UntangleDemo => ({ pos, held: null, goal: null, counted: 0, won: false, pi: 'think', ...extra })

/** Writes a demo the way a player plays it: point at a dot, press, carry it to a new spot, let go. */
function script(start: Pt[]) {
  const frames: Frame<UntangleDemo, UntangleTarget>[] = []
  let pos = start
  const b = {
    drag(v: number, p: Pt) {
      pos = moveDot(pos, v, p)
      frames.push(
        { hand: `d${v}`, ms: GLIDE },
        { tap: true, set: { held: v }, ms: 300 },
        { hand: 'goal', set: { goal: p, pos }, ms: 900 },
        { set: { held: null, goal: null }, ms: 450 },
      )
      return b
    },
    win() { frames.push({ hand: null, set: { won: true, pi: 'party' }, ms: 2200 }); return b },
    claim(lines: number) {
      frames.push({ hand: 'cant', ms: GLIDE }, { tap: true, set: { pi: 'aha' }, ms: 600 }, { hand: null, ms: 200 })
      for (let k = 1; k <= lines; k++) frames.push({ set: { counted: k, ...(k === lines ? { pi: 'proud' as const } : {}) }, ms: k === lines ? 2400 : 260 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

// Step 1: a ring of four drawn as a bow tie. One drag opens it out.
const BOW: Pt[] = [{ x: 250, y: 250 }, { x: 750, y: 750 }, { x: 750, y: 250 }, { x: 250, y: 750 }]
const BOW_EDGES: Edge[] = [[0, 1], [1, 2], [2, 3], [0, 3]]
const BOW_GOAL: Pt = { x: 500, y: 150 }

// Step 2: a house of five (a ring and two lines from the top), with two dots out of place.
const HOUSE: Pt[] = [{ x: 500, y: 180 }, { x: 820, y: 420 }, { x: 250, y: 250 }, { x: 300, y: 820 }, { x: 760, y: 220 }]
const HOUSE_EDGES: Edge[] = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 4], [0, 2], [0, 3]]
const HOUSE_MOVES: [number, Pt][] = [[2, { x: 700, y: 820 }], [4, { x: 180, y: 420 }]]

// Step 3: five dots all joined. Every drag leaves a crossing, so count the lines instead.
const FIVE: Pt[] = Array.from({ length: 5 }, (_, k) => {
  const a = (k / 5) * 2 * Math.PI - Math.PI / 2
  return { x: Math.round(500 + 340 * Math.cos(a)), y: Math.round(520 + 340 * Math.sin(a)) }
})
const FIVE_EDGES: Edge[] = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 4], [0, 2], [0, 3], [1, 3], [1, 4], [2, 4]]

const house = HOUSE_MOVES.reduce((s, [v, p]) => s.drag(v, p), script(HOUSE).rest(300))

export const UNTANGLE_HOWTO: UntangleStep[] = [
  {
    edges: BOW_EDGES,
    caption: 'Drag a dot to uncross its lines',
    sub: 'Crossed lines glow **coral**, and their dots look worried.',
    start: base(BOW),
    frames: script(BOW).rest(400).drag(1, BOW_GOAL).rest(1600).frames,
    still: { pos: moveDot(BOW, 1, BOW_GOAL), hand: 'd1' },
  },
  {
    edges: HOUSE_EDGES,
    caption: 'Clear every crossing to win',
    sub: 'A dot sitting on a line counts too. Faster is better: your **best time** is kept.',
    start: base(HOUSE),
    frames: house.win().frames,
    still: { pos: HOUSE_MOVES.reduce((p, [v, q]) => moveDot(p, v, q), HOUSE), won: true, pi: 'party' },
  },
  {
    edges: FIVE_EDGES, cant: true,
    caption: "Some can't be done: count the lines",
    sub: 'Five dots all joined have **10** lines. Flat, there is only room for **9**.',
    start: base(FIVE),
    frames: script(FIVE).rest(300).drag(0, { x: 500, y: 520 }).claim(FIVE_EDGES.length).frames,
    still: { pos: moveDot(FIVE, 0, { x: 500, y: 520 }), counted: 10, pi: 'proud', hand: 'cant' },
  },
]
