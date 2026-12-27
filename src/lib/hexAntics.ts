import type { Rng } from './rng'
import { nbrs, type Cell } from './hex'
import { alone } from './hexThink'

/**
 * What Hex's friends get up to while nobody is playing a hex: two who hold
 * hands chat, rivals side by side tease each other, a lonely one calls for
 * company, and anyone may wink, yawn, giggle or look about. Only for show: the
 * pond (src/components/HexPond.tsx) asks for a little scene now and then.
 */

export type Antic = 'glance' | 'talk' | 'giggle' | 'wink' | 'yawn' | 'blep' | 'huff' | 'wiggle' | 'hop'
/** One friend's part: which hex, what they do, the hex they look at, when it starts and how long it lasts. */
export type Part = { at: number; act: Antic; to: number; wait: number; ms: number }

const SOLO: readonly (readonly [Antic, number])[] = [['glance', 700], ['wink', 800], ['yawn', 1500], ['giggle', 900], ['wiggle', 1100], ['blep', 900], ['hop', 700]]

/** How far apart two hexes are, in steps. */
export const steps = (n: number, a: number, b: number) => {
  const r = Math.floor(a / n) - Math.floor(b / n), c = (a % n) - (b % n)
  return (Math.abs(r) + Math.abs(c) + Math.abs(r + c)) / 2
}

/** A little scene for somebody on the board, picked at random. Nobody is asked twice at once; no scene if the board is empty. */
export function scene(n: number, cells: readonly Cell[], rng: Rng): Part[] {
  const any = <T,>(xs: readonly T[]) => xs[Math.floor(rng() * xs.length)]
  const folk = cells.flatMap((v, i) => (v ? [i] : []))
  if (!folk.length) return []
  const at = any(folk), near = nbrs(n, at)
  const friends = near.filter(j => cells[j] === cells[at]), foes = near.filter(j => cells[j] && cells[j] !== cells[at])
  const roll = rng()
  if (friends.length && roll < 0.35) {
    const to = any(friends)
    return [{ at, act: 'talk', to, wait: 0, ms: 1200 }, { at: to, act: 'glance', to: at, wait: 150, ms: 1000 }, { at: to, act: 'giggle', to: at, wait: 1200, ms: 800 }]
  }
  if (foes.length && roll < 0.6) {
    const to = any(foes)
    return [{ at, act: 'blep', to, wait: 0, ms: 1100 }, { at: to, act: 'huff', to: at, wait: 450, ms: 900 }]
  }
  const mates = folk.filter(j => j !== at && cells[j] === cells[at])
  if (mates.length && roll < 0.8 && alone(n, cells, at)) {
    const to = mates.reduce((a, j) => (steps(n, at, j) < steps(n, at, a) ? j : a))
    return [{ at, act: 'hop', to, wait: 0, ms: 700 }, { at: to, act: 'wink', to: at, wait: 500, ms: 800 }]
  }
  const [act, ms] = any(SOLO), others = folk.filter(j => j !== at)
  return [{ at, act, to: others.length ? any(others) : any(near), wait: 0, ms }]
}
