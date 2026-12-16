import type { Frame, HowToStep } from './howto'
import { damage, HEARTS, matchOf, WINDUP_AT, type BossOp, type BossTone, type Match, type Shape, type Speed } from './bossBattle'

/**
 * Boss Battle's How to play: three self-playing steps on a small fight (pick a
 * card and type its answer; the weak spot hits ×2; the boss strikes when its
 * red bar fills). Plain data, so bossHowto.test.ts can check every hit against
 * the game's own damage rule. The board that draws it is src/components/BossHowTo.tsx.
 */

export type DemoCard = { op: BossOp; text: string; answer: number }

export type BossDemo = {
  shape: Shape
  tone: BossTone
  weak: BossOp | null
  shield: BossOp | null
  hp: number
  max: number
  hearts: number
  charge: number
  cards: DemoCard[]
  sel: number | null
  typed: string
  /** The damage floater, while it shows. */
  hit: string | null
  mood: 'idle' | 'wind' | 'hurt' | 'ko'
  pi: 'focus' | 'correct' | 'impressed' | 'nervous' | 'oops' | 'cheer'
}

/** The hand points at card i, or at the answer box. */
export type BossTarget = 'c0' | 'c1' | 'c2' | 'box'

export type BossStep = HowToStep<BossDemo, BossTarget>

const GLIDE = 550, TAP = 450
const SPEED_WORD: Record<Speed, string> = { fast2: 'Very fast!', fast: 'Fast!', plain: '' }

/** The floater a hit shows: the damage, then why (the weak spot, a shield or the speed). */
export function hitText(d: number, speed: Speed, match: Match) {
  const why = match === 'weak' ? 'Weak spot ×2' : match === 'shield' ? 'Shielded ½' : SPEED_WORD[speed]
  return `−${d}${why ? ` ${why}` : ''}`
}

/**
 * Writes a demo the way a player plays: point at a card, tap it, type its
 * answer digit by digit. The hit lands only when what's typed is the card's
 * answer, for the damage the game's own rule gives (no combo yet), so a demo
 * can't show a hit the game wouldn't deal.
 */
export function script(start: BossDemo) {
  const frames: Frame<BossDemo, BossTarget>[] = []
  let d = start
  const set = (s: Partial<BossDemo>) => { d = { ...d, ...s }; return s }
  const b = {
    pick(i: number) {
      frames.push({ hand: `c${i}` as BossTarget, ms: GLIDE }, { tap: true, set: set({ sel: i, pi: 'focus' }), ms: TAP }, { hand: 'box', ms: TAP })
      return b
    },
    /** Types `typed` into the picked card; the last digit lands the hit, and `next` takes the card's place. */
    type(typed: string, speed: Speed, next?: DemoCard) {
      if (d.sel === null) throw new Error('demo types with no card picked')
      const c = d.cards[d.sel]
      if (Number(typed) !== c.answer) throw new Error(`demo types ${typed} for ${c.text}, whose answer is ${c.answer}`)
      for (let k = 1; k < typed.length; k++) frames.push({ tap: true, set: set({ typed: typed.slice(0, k) }), ms: 300 })
      frames.push({ tap: true, set: set({ typed }), ms: 220 })
      const match: Match = d.weak ? matchOf(c.op, { weak: d.weak, shield: d.shield }) : 'plain'
      const dmg = damage(speed, match)
      const hp = Math.max(0, d.hp - dmg)
      const cards = next ? d.cards.map((x, k) => (k === d.sel ? next : x)) : d.cards
      frames.push({
        set: set({ typed: '', sel: null, hp, cards, hit: hitText(dmg, speed, match), mood: hp === 0 ? 'ko' : 'hurt', pi: hp === 0 ? 'cheer' : match === 'weak' ? 'impressed' : 'correct' }),
        ms: hp === 0 ? 1500 : 1050,
      })
      return b
    },
    /** The red bar fills: the boss winds up, then strikes, and a heart goes. */
    strike() {
      frames.push({ set: set({ charge: WINDUP_AT, mood: 'wind', pi: 'nervous' }), ms: 600 }, { set: set({ charge: 1 }), ms: 350 })
      frames.push({ set: set({ charge: 0, hearts: d.hearts - 1, mood: 'idle', pi: 'oops' }), ms: 800 })
      return b
    },
    rest(ms: number) { frames.push({ hand: null, set: set({ hit: null, mood: d.mood === 'ko' ? 'ko' : 'idle' }), ms }); return b },
    frames,
  }
  return b
}

const card = (op: BossOp, a: number, b: number): DemoCard => {
  const [text, answer] = op === 'add' ? [`${a} + ${b}`, a + b] : op === 'sub' ? [`${a} − ${b}`, a - b] : op === 'mul' ? [`${a} × ${b}`, a * b] : [`${a} ÷ ${b}`, a / b]
  return { op, text, answer }
}

const base = { hearts: HEARTS, charge: 0.15, sel: null, typed: '', hit: null, mood: 'idle', pi: 'focus' } as const

/** Gloop-like: no weak spot yet, just pick and type. */
export const D1: BossDemo = { ...base, shape: 'blob', tone: 'lime', weak: null, shield: null, hp: 100, max: 100, cards: [card('add', 12, 9), card('mul', 7, 8), card('sub', 45, 18)] }
/** Pinch-like: weak to ×, shielded against +. */
export const D2: BossDemo = { ...base, shape: 'crab', tone: 'coral', weak: 'mul', shield: 'add', hp: 140, max: 140, cards: [card('add', 24, 15), card('mul', 6, 7), card('sub', 30, 12)] }
/** Hoot-like, nearly beaten: weak to ÷. */
export const D3: BossDemo = { ...base, shape: 'owl', tone: 'sky', weak: 'div', shield: null, hp: 20, max: 180, charge: 0.55, cards: [card('div', 56, 8), card('add', 17, 6), card('sub', 40, 25)] }

export const BOSS_HOWTO: BossStep[] = [
  {
    caption: 'Pick a card, then type its answer',
    sub: 'A right answer hits the boss. **Faster** answers hit harder, and fast ones in a row build a **combo**.',
    start: D1,
    frames: script(D1).pick(1).type('56', 'fast', card('mul', 9, 6)).rest(1300).frames,
    still: { sel: 1, typed: '56', hand: 'box' },
  },
  {
    caption: 'Hit its weak spot for double damage',
    sub: 'Cards the boss is **weak to** hit ×2. **Shielded** ones hit half.',
    start: D2,
    frames: script(D2).pick(1).type('42', 'fast', card('mul', 8, 4)).rest(1300).frames,
    still: { sel: 1, typed: '42', hand: 'box' },
  },
  {
    caption: 'Beat it before its red bar fills',
    sub: 'A full bar costs a **heart**. Answer the **parry** sum that pops up to block it.',
    start: D3,
    frames: script(D3).strike().pick(0).type('7', 'fast').rest(800).frames,
    still: { charge: WINDUP_AT, mood: 'wind', pi: 'nervous', hand: 'c0' },
  },
]

