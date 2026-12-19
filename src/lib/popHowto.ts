import type { Frame, HowToStep } from './howto'
import { popPoints, RULES, show, type Expr, type Rule } from './pop'

/**
 * Pop's How to play: three self-playing steps in a small tank (pop the
 * bubbles that fit the rule, and a golden one scores double; a wrong pop
 * costs a heart and shows why it misses; sums count by their answer, and a
 * right one that floats away resets the combo). Plain data, so
 * popHowto.test.ts can replay every pop against the game's own rules. The
 * board that draws it is src/components/PopHowTo.tsx.
 */

/** Where a bubble is, as in the game: waiting under the banner, floating, popped, popped by mistake, fizzled, or gone off the top. */
export type BubbleSt = 'wait' | 'live' | 'pop' | 'bad' | 'fizz' | 'gone'

export type DemoBubble = {
  /** A number, or a small sum. */
  v: number | Expr
  golden?: true
  /** Across the tank, in percent. */
  x: number
  /** How far it has floated: 0 just above the banner, 1 at the top, more is off the top. */
  y: number
  st: BubbleSt
  /** The points a right pop scored. */
  gain?: number
}

export type PopDemo = {
  /** The wave's rule, by its id in RULES. */
  rule: string
  bubbles: DemoBubble[]
  hearts: number
  /** Right pops in a row, as the combo counts them. */
  run: number
  score: number
  /** The note a right bubble leaves as it floats away. */
  escaped: string | null
  pi: 'focus' | 'correct' | 'impressed' | 'oops' | 'nervous'
}

/** The hand points at bubble i. */
export type PopTarget = `b${number}`

export type PopStep = HowToStep<PopDemo, PopTarget>

export const ruleById = (id: string): Rule => {
  const r = RULES.find(x => x.id === id)
  if (!r) throw new Error(`no rule ${id}`)
  return r
}

/** What a bubble says, whether it fits, and its note (why it fits, or why it misses), exactly as the game makes them. */
export function judge(rule: Rule, v: number | Expr): { text: string; hit: boolean; note: string } {
  if (rule.kind === 'num') {
    if (typeof v !== 'number') throw new Error('a number rule needs number bubbles')
    const hit = rule.test(v)
    return { text: String(v), hit, note: hit ? rule.fit(v) : rule.why(v) }
  }
  if (typeof v === 'number') throw new Error('a sum rule needs sum bubbles')
  const hit = rule.test(v)
  return { text: show(v), hit, note: hit ? rule.fit(v) : rule.why(v) }
}

const GLIDE = 420, TAP = 520, RISE = 320

/**
 * Writes a demo the way a player plays: bubbles float up, the hand points at
 * one and taps it. Whether a tap pops or costs a heart comes from the rule's
 * own test, and the points from the game's `popPoints`, so a demo can't show a
 * pop the game wouldn't score. The wave ends the game's way: misses fizzle
 * only once no right bubble is left.
 */
export function script(start: PopDemo) {
  const frames: Frame<PopDemo, PopTarget>[] = []
  let d = start
  const rule = ruleById(start.rule)
  const set = (s: Partial<PopDemo>) => { d = { ...d, ...s }; return s }
  const move = (i: number, p: Partial<DemoBubble>) => d.bubbles.map((b, k) => (k === i ? { ...b, ...p } : b))
  const b = {
    /** Bubble i floats up to height y (from under the banner, or higher if it is already up). */
    up(i: number, y: number, ms = RISE) {
      const bub = d.bubbles[i]
      if (bub.st !== 'wait' && bub.st !== 'live') throw new Error(`demo floats bubble ${i}, which is ${bub.st}`)
      frames.push({ set: set({ bubbles: move(i, { st: 'live', y }) }), ms })
      return b
    },
    tap(i: number) {
      const bub = d.bubbles[i]
      if (bub.st !== 'live') throw new Error(`demo taps bubble ${i}, which is ${bub.st}`)
      frames.push({ hand: `b${i}`, ms: GLIDE })
      if (judge(rule, bub.v).hit) {
        const run = d.run + 1, gain = popPoints(run, !!bub.golden)
        frames.push({ tap: true, set: set({ bubbles: move(i, { st: 'pop', gain }), run, score: d.score + gain, pi: bub.golden ? 'impressed' : 'correct' }), ms: TAP })
      } else {
        const hearts = d.hearts - 1
        frames.push({ tap: true, set: set({ bubbles: move(i, { st: 'bad' }), run: 0, hearts, pi: 'oops' }), ms: 1500 })
      }
      return b
    },
    /** Bubble i floats off the top. A right one that gets away breaks the combo, with its note. */
    away(i: number) {
      const bub = d.bubbles[i]
      if (bub.st !== 'live') throw new Error(`demo lets bubble ${i} go, which is ${bub.st}`)
      frames.push({ hand: null, set: set({ bubbles: move(i, { y: 1.3 }) }), ms: 900 })
      const { hit, note } = judge(rule, bub.v)
      frames.push({ set: set({ bubbles: move(i, { st: 'gone' }), ...(hit ? { run: 0, escaped: `${note} · combo lost`, pi: 'nervous' as const } : {}) }), ms: hit ? 1400 : 300 })
      return b
    },
    /** The wave ends once no right bubble is left: the misses still up fizzle out. */
    end() {
      const left = d.bubbles.filter(x => (x.st === 'live' || x.st === 'wait') && judge(rule, x.v).hit)
      if (left.length) throw new Error('demo ends a wave with right bubbles still to pop')
      frames.push({ hand: null, set: set({ bubbles: d.bubbles.map(x => (x.st === 'live' ? { ...x, st: 'fizz' as const } : x.st === 'wait' ? { ...x, st: 'gone' as const } : x)) }), ms: 900 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
    /** The demo as it stands after the frames so far. */
    get now() { return d },
  }
  return b
}

const bub = (v: number | Expr, x: number, golden?: true): DemoBubble => ({ v, x, y: 0, st: 'wait', ...(golden ? { golden } : {}) })
export const demo = (rule: string, bubbles: DemoBubble[]): PopDemo => ({ rule, bubbles, hearts: 3, run: 0, score: 0, escaped: null, pi: 'focus' })

const sum = (a: number, op: Expr['op'], b: number): Expr => ({ a, op, b })

/** Multiples of 7, as on Pop's start screen: 21 and a golden 49 fit, 24 and 50 are traps. */
export const S1 = demo('x7', [bub(21, 15), bub(24, 38), bub(49, 62, true), bub(50, 85)])
/** Primes: 91 looks prime but is 7 × 13; 89 is prime; 93 is 3 × 31. */
export const S2 = demo('pr100', [bub(91, 20), bub(89, 50), bub(93, 80)])
/** Equals 10: 4 + 6 and 7 + 3 fit, 13 − 2 is one off. */
export const S3 = demo('e10', [bub(sum(4, '+', 6), 20), bub(sum(13, '−', 2), 50), bub(sum(7, '+', 3), 80)])

const one = script(S1).up(0, 0.55).up(2, 0.5).up(1, 0.6).up(3, 0.45, 700).tap(0)
const oneStill = one.now
one.tap(2).end().rest(1300)

const two = script(S2).up(0, 0.55).up(1, 0.5).up(2, 0.6, 700).tap(0)
const twoStill = two.now
two.tap(1).end().rest(1300)

const three = script(S3).up(0, 0.5).up(2, 0.6).up(1, 0.45, 700).tap(0).away(2)
const threeStill = three.now
three.end().rest(1200)

export const POP_HOWTO: PopStep[] = [
  {
    caption: 'Pop the bubbles that fit the rule',
    sub: 'The rule is on Pi’s banner. **Golden** bubbles score double if they fit.',
    start: S1,
    frames: one.frames,
    still: { ...oneStill, hand: 'b2' },
  },
  {
    caption: 'A wrong pop costs a heart',
    sub: 'You have **3** hearts. A wrong bubble shows _why_ it doesn’t fit.',
    start: S2,
    frames: two.frames,
    still: { ...twoStill, hand: 'b0' },
  },
  {
    caption: 'Sums count by their answer',
    sub: 'Let a right one float away and your **combo** resets.',
    start: S3,
    frames: three.frames,
    still: { ...threeStill },
  },
]
