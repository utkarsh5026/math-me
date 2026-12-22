import type { Frame, HowToStep } from './howto'
import { judge, toggle, type Cell, type Sky } from './compass'

/**
 * Compass's How to play: four self-playing steps (plant the pin, the sky
 * turns, tap where the buddies went, and sometimes it's a mirror). Plain data,
 * so compassHowto.test.ts can replay every demo against Compass's real rules.
 * The board that draws it is src/components/CompassHowTo.tsx.
 */

export type CompassTarget = 'turn' | 'check' | `c${number}-${number}`

export type CompassDemo = {
  sky: Sky
  /** Buddies on show: awake (studying), sleepy (lights going out), none (dark), reveal (after Light them up). */
  show: 'awake' | 'sleepy' | 'none' | 'reveal'
  pin: Cell | null
  /** Squares tapped after the move, in the sky's own cells (as the real game keeps them). */
  taps: Cell[]
  turned: boolean
  /** Every buddy found: they jump. */
  party: boolean
  pi: 'idle' | 'memorize' | 'focus' | 'party'
}

/** The button under the dome is Turn the sky until the move, then Light them up. */
export type CompassStep = HowToStep<CompassDemo, CompassTarget>

export const cellTarget = ([r, c]: Cell): CompassTarget => `c${r}-${c}`

const GLIDE = 600, TAP = 550

export const base = (sky: Sky, extra: Partial<CompassDemo> = {}): CompassDemo =>
  ({ sky, show: 'awake', pin: null, taps: [], turned: false, party: false, pi: 'memorize', ...extra })

/** Writes a demo the way a player plays: plant the pin, turn the sky, tap squares, light them up. */
function script(sky: Sky) {
  const frames: Frame<CompassDemo, CompassTarget>[] = []
  let taps: Cell[] = []
  const b = {
    plant(c: Cell) { frames.push({ hand: cellTarget(c), ms: GLIDE }, { tap: true, set: { pin: c }, ms: TAP }); return b },
    turn() {
      frames.push({ hand: 'turn', ms: GLIDE }, { tap: true, set: { show: 'sleepy', pi: 'focus' }, ms: 650 },
        { hand: null, set: { show: 'none' }, ms: 350 }, { set: { turned: true }, ms: 1400 })
      return b
    },
    tap(c: Cell) {
      taps = toggle(taps, c, sky.buddies.length)
      frames.push({ hand: cellTarget(c), ms: GLIDE }, { tap: true, set: { taps }, ms: TAP })
      return b
    },
    check() {
      const all = judge(sky, taps).placed === sky.buddies.length
      frames.push({ hand: 'check', ms: GLIDE }, { tap: true, set: { show: 'reveal', party: all, pi: all ? 'party' : 'focus' }, ms: 700 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, ms }); return b },
    frames,
  }
  return b
}

/** An L of three buddies on a 3×3 patch of sky; it makes a quarter turn right. */
export const TURN_SKY: Sky = { n: 3, buddies: [[0, 0], [0, 1], [1, 0]], move: 'cw' }
/** Another three; this sky is mirrored left to right. */
export const MIRROR_SKY: Sky = { n: 3, buddies: [[0, 0], [1, 0], [1, 1]], move: 'flipLR' }

export const COMPASS_HOWTO: CompassStep[] = [
  {
    caption: 'Plant your pin by the buddies',
    sub: 'Inside the group is best: the **pin** moves with the sky.',
    start: base(TURN_SKY),
    frames: script(TURN_SKY).rest(700).plant([0, 0]).rest(1500).frames,
    still: { pin: [0, 0], hand: 'c0-0' },
  },
  {
    caption: 'The lights go out, the sky turns',
    sub: 'Your pin rides along, so it shows _where they went_.',
    start: base(TURN_SKY, { pin: [0, 0] }),
    frames: script(TURN_SKY).rest(600).turn().rest(1200).frames,
    still: { show: 'none', turned: true, pi: 'focus' },
  },
  {
    caption: 'Tap where the buddies are now',
    sub: 'Carry the shape around your pin, not the dots. Then **Light them up**.',
    start: base(TURN_SKY, { pin: [0, 0], show: 'none', turned: true, pi: 'focus' }),
    frames: script(TURN_SKY).rest(500).tap([0, 0]).tap([0, 1]).tap([1, 0]).check().rest(2200).frames,
    still: { show: 'reveal', taps: [[0, 0], [0, 1], [1, 0]], party: true, pi: 'party' },
  },
  {
    caption: "Sometimes it's a mirror",
    sub: 'From **Normal** up, left and right can swap sides.',
    start: base(MIRROR_SKY, { pin: [1, 0] }),
    frames: script(MIRROR_SKY).rest(500).turn().tap([1, 0]).tap([1, 1]).tap([0, 0]).check().rest(2200).frames,
    still: { show: 'none', turned: true, pi: 'focus', taps: [[1, 0], [1, 1]] },
  },
]
