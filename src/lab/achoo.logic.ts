/**
 * Prototype rules for Achoo. Throwaway: the real game gets its own tested
 * src/lib/achoo.ts once a look is approved.
 *
 * Creatures sneeze in order (creature 0 first). A sneeze flies straight from
 * the nose and stops at the first thing it meets: a block stops it, a cake is
 * splatted, and a creature is blown one square further on, still facing the
 * same way. It stays put when something is behind it.
 */
export type Board = { name: string; n: number; pos: readonly number[]; dir: readonly number[]; cakes: readonly number[]; blocks: readonly number[]; par: number }
/** `cells`: the empty squares the sneeze crosses. `at`: the square it hits, or null when it leaves the board. `to`: where a creature it hits ends up. */
export type Sneeze = { who: number; from: number; dir: number; cells: number[]; hit: 'none' | 'block' | 'cake' | 'creature'; at: number | null; target: number | null; to: number | null }
/** Up, right, down, left. */
export const STEP = [[-1, 0], [0, 1], [1, 0], [0, -1]] as const

export function next(n: number, cell: number, d: number): number | null {
  const r = Math.floor(cell / n) + STEP[d][0], c = (cell % n) + STEP[d][1]
  return r < 0 || c < 0 || r >= n || c >= n ? null : r * n + c
}
type Rules = Pick<Board, 'n' | 'dir' | 'cakes' | 'blocks'>
export const free = (b: Rules, pos: readonly number[], c: number | null) => c !== null && !b.blocks.includes(c) && !b.cakes.includes(c) && !pos.includes(c)

/** Where creature `who`'s sneeze goes with everyone standing at `pos`. */
export function aim(b: Rules, pos: readonly number[], who: number): Sneeze {
  const dir = b.dir[who], from = pos[who], cells: number[] = []
  const end = (hit: Sneeze['hit'], at: number | null, target: number | null = null, to: number | null = null): Sneeze => ({ who, from, dir, cells, hit, at, target, to })
  for (let c = next(b.n, from, dir); ; c = next(b.n, c, dir)) {
    if (c === null) return end('none', null)
    if (b.blocks.includes(c)) return end('block', c)
    if (b.cakes.includes(c)) return end('cake', c)
    const t = pos.indexOf(c)
    if (t >= 0) { const back = next(b.n, c, dir); return end('creature', c, t, free(b, pos, back) ? back : c) }
    cells.push(c)
  }
}

/** The whole chain: every sneeze, and where everyone stands before each one (and after the last). `push: false` leaves out the blow-back. */
export function run(b: Rules, start: readonly number[], push = true) {
  const at = [[...start]], sneezes: Sneeze[] = []
  for (let i = 0; i < start.length; i++) {
    const s = aim(b, at[i], i), then = [...at[i]]
    if (push && s.target !== null) then[s.target] = s.to!
    sneezes.push(s); at.push(then)
  }
  return { at, sneezes, wet: sneezes.flatMap((s, i) => (s.hit === 'cake' ? [i] : [])) }
}
export const dry = (b: Rules, pos: readonly number[], push = true) => run(b, pos, push).wet.length === 0

/** Every fewest-nudge answer, or null past `max` nudges. BFS over where everyone stands. */
export function solve(b: Rules, start: readonly number[], max = 6, push = true): { par: number; ends: { pos: number[]; path: number[][] }[] } | null {
  let layer: { pos: number[]; path: number[][] }[] = [{ pos: [...start], path: [[...start]] }]
  const seen = new Set([start.join()])
  for (let par = 0; par <= max; par++) {
    const ends = layer.filter(s => dry(b, s.pos, push))
    if (ends.length) return { par, ends }
    const then: typeof layer = []
    for (const s of layer) for (let i = 0; i < start.length; i++) for (let d = 0; d < 4; d++) {
      const c = next(b.n, s.pos[i], d)
      if (!free(b, s.pos, c)) continue
      const pos = s.pos.map((p, k) => (k === i ? c! : p)), key = pos.join()
      if (!seen.has(key)) { seen.add(key); then.push({ pos, path: [...s.path, pos] }) }
    }
    layer = then
  }
  return null
}

/** The blow-back that saved the picnic: the first sneeze that moved somebody and, had it not, would have left a cake wet. Null when no single one mattered. */
export function saver(b: Rules, start: readonly number[]): Sneeze | null {
  for (const s of run(b, start).sneezes) {
    if (s.target === null || s.to === s.at) continue
    let pos = [...start], wet = false
    for (let i = 0; i < start.length; i++) {
      const x = aim(b, pos, i)
      if (x.hit === 'cake') wet = true
      if (x.target !== null && i !== s.who) pos = pos.map((p, k) => (k === x.target ? x.to! : p))
    }
    if (wet) return s
  }
  return null
}
