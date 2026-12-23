/**
 * Prototype rules for Past Me. Throwaway: the real `src/lib/pastme.ts` (with a
 * generator and tests) is written once a look is approved.
 *
 * Every self starts on `start` at turn 0. Each turn all of them step or wait
 * at once. A door's cell can be entered only if an EARLIER self stood on its
 * pad when the turn began (later selves didn't exist yet). When a walk is over
 * its self stays where it is, so it can hold a pad for good. The room is won
 * the first turn a self stands on `exit`.
 */
export interface Room {
  name: string
  n: number
  start: number
  exit: number
  walls: readonly number[]
  /** gates[i]: the pad that holds door i open, and the door's cell. */
  gates: readonly { pad: number; door: number }[]
  /** How many selves the player gets: the fewest that can do it. */
  selves: number
  /** Fewest turns, or null when it can't be done. */
  par: number | null
  /** Whether "Can't be done" is offered here. */
  cant: boolean
}

/** Moves: 0 up, 1 right, 2 down, 3 left, 4 wait. */
export const WAIT = 4
const DR = [-1, 0, 1, 0, 0], DC = [0, 1, 0, -1, 0]

/** The cell a move leads to, or null off the board or into a wall. Doors are not looked at. */
export function dest(r: Room, from: number, m: number): number | null {
  const y = Math.floor(from / r.n) + DR[m], x = (from % r.n) + DC[m]
  if (y < 0 || x < 0 || y >= r.n || x >= r.n) return null
  const to = y * r.n + x
  return r.walls.includes(to) ? null : to
}

/** The door that stops a step from `from` to `to`, or -1. `earlier` is where the earlier selves stand as the turn begins. */
export function shutDoor(r: Room, from: number, to: number, earlier: readonly number[]): number {
  if (from === to) return -1
  const g = r.gates.findIndex(x => x.door === to)
  return g < 0 || earlier.includes(r.gates[g].pad) ? -1 : g
}

export interface Replay {
  /** at[self][t] for t = 0..turns. */
  at: number[][]
  /** The turn a self walked into a shut door and gave up, or null. */
  jam: (number | null)[]
}

/** Play every walk together for `turns` turns. */
export function replay(r: Room, walks: readonly (readonly number[])[], turns: number): Replay {
  const at = walks.map(() => [r.start]), jam: (number | null)[] = walks.map(() => null)
  for (let t = 0; t < turns; t++) {
    const now = at.map(a => a[t])
    walks.forEach((w, i) => {
      let to = now[i]
      if (t < w.length && jam[i] === null) {
        const d = dest(r, to, w[t])
        if (d === null || shutDoor(r, to, d, now.slice(0, i)) >= 0) jam[i] = t
        else to = d
      }
      at[i].push(to)
    })
  }
  return { at, jam }
}

/** Fewest turns with `k` selves and one best set of walks. Breadth-first over all the selves at once, so it is exact. */
export function solve(r: Room, k: number): { par: number; walks: number[][] } | null {
  const N = r.n * r.n, key = (a: readonly number[]) => a.reduce((x, y) => x * N + y, 0)
  const first = Array<number>(k).fill(r.start)
  const prev = new Map<number, { from: number; moves: number[] } | null>([[key(first), null]])
  let q = [first]
  while (q.length) {
    const next: number[][] = []
    for (const a of q) {
      const opts = a.map((c, i) => [0, 1, 2, 3, WAIT].flatMap(m => {
        const to = dest(r, c, m)
        return to === null || shutDoor(r, c, to, a.slice(0, i)) >= 0 ? [] : [[m, to]]
      }))
      const from = key(a)
      let found: number | null = null
      const go = (i: number, moves: number[], b: number[]) => {
        if (found !== null) return
        if (i < k) { for (const [m, to] of opts[i]) go(i + 1, [...moves, m], [...b, to]); return }
        const id = key(b)
        if (prev.has(id)) return
        prev.set(id, { from, moves })
        if (b.includes(r.exit)) found = id
        else next.push(b)
      }
      go(0, [], [])
      if (found !== null) {
        const steps: number[][] = []
        for (let e = prev.get(found); e; e = prev.get(e.from)) steps.unshift(e.moves)
        return { par: steps.length, walks: first.map((_, i) => steps.map(s => s[i])) }
      }
    }
    q = next
  }
  return null
}

/**
 * Everywhere you could ever get with as many selves as you like, in rounds:
 * colour what you can reach, open each door whose pad is coloured (an earlier
 * self can wait there), colour again. If the exit is never coloured, no number
 * of selves can do it.
 */
export function flood(r: Room): number[][] {
  const seen = new Set<number>([r.start]), open = new Set<number>(), rounds: number[][] = []
  let fresh = [r.start]
  for (;;) {
    const round = [...fresh], q = [...seen]
    while (q.length) {
      const c = q.pop()!
      for (let m = 0; m < 4; m++) {
        const to = dest(r, c, m)
        if (to === null || seen.has(to)) continue
        const g = r.gates.findIndex(x => x.door === to)
        if (g >= 0 && !open.has(g)) continue
        seen.add(to); q.push(to); round.push(to)
      }
    }
    rounds.push(round)
    const more = r.gates.flatMap((g, i) => (!open.has(i) && seen.has(g.pad) ? [i] : []))
    if (!more.length) return rounds
    more.forEach(i => open.add(i))
    fresh = []
  }
}
