import { dropRows, N } from './sumtrail'

/**
 * How Sum Trail's board feels, with no UI: how far and how long each number
 * falls after a clear, which numbers get knocked by the one landing on them,
 * how hard the board jumps for a trail of a given length, and how a snapped
 * line splits in two. Times are in seconds from the moment the board changes.
 */

/** Seconds a number takes to fall `rows` cells. A real fall takes time in proportion to the square root of the height. */
export const fallTime = (rows: number) => (rows <= 0 ? 0 : 0.06 + 0.16 * Math.sqrt(rows))

/** Lower rows let go first: each row up waits this much longer. */
export const ROW_LAG = 0.045

/** How far above the board a new number starts, in rows on top of the new numbers below it in its column. */
export const NEW_GAP = 0.2

/** After a landing: the bounce, from touching down to settling. */
export const SETTLE = 0.24

export interface Drop {
  /** Rows fallen; 0 for a number that stays put. */
  rows: number
  /** When it lets go. */
  start: number
  /** When it touches down. */
  land: number
}

/**
 * For each cell after gravity (`src` from `fall` in sumtrail.ts): how many
 * rows its number fell, when it let go and when it landed. Lower rows go
 * first, and in every column a number never lands before the one under it,
 * so nothing passes through anything on the way down.
 */
export function fallPlan(src: readonly number[], n = N): Drop[] {
  return src.map((s, i) => {
    const row = Math.floor(i / n)
    const rows = s < 0 ? dropRows(src, i, n) + NEW_GAP : row - Math.floor(s / n)
    if (rows <= 0) return { rows: 0, start: 0, land: 0 }
    const start = (n - 1 - row) * ROW_LAG
    return { rows, start, land: start + fallTime(rows) }
  })
}

/** When each cell is knocked by a number landing on it from above, or null. A number that fell itself is not knocked again: its own bounce shows it. */
export function knocks(plan: readonly Drop[], n = N): (number | null)[] {
  return plan.map((d, i) => {
    const above = plan[i - n]
    return i >= n && d.rows === 0 && above && above.rows > 0 ? above.land : null
  })
}

/** The landings to hear, in order: the cell and when. Two within `merge` seconds make one tock, and there are at most `cap`. */
export function landings(plan: readonly Drop[], merge = 0.03, cap = 12): { cell: number; at: number }[] {
  const all = plan.flatMap((d, i) => (d.rows > 0 ? [{ cell: i, at: d.land }] : [])).sort((a, b) => a.at - b.at || a.cell - b.cell)
  const out: { cell: number; at: number }[] = []
  for (const l of all) if (!out.length || l.at - out[out.length - 1].at >= merge) out.push(l)
  return out.slice(0, cap)
}

/** How high the board jumps (in px) when a trail of `len` numbers clears: barely for 2 or 3, hard for 7 or more. */
export const jumpPx = (len: number) => (len <= 2 ? 3 : Math.min(32, (len - 2) * 5.5))

/** How thick the line is (in board units, one bubble is 100) with `len` numbers in it: a long trail reads as heavy. */
export const lineWidth = (len: number) => Math.min(34, 18 + 2 * Math.max(len, 1))

/** The running total by the finger: small at the start, swelling as it nears the target. */
export const totalScale = (sum: number, target: number) => {
  const f = target > 0 ? Math.min(Math.max(sum / target, 0), 1) : 0
  return 0.7 + 0.5 * f * f
}

type Pt = { x: number; y: number }

/**
 * A snapped line, split halfway along its length. Each half starts at its own
 * end of the line and runs to the break, so both can whip back towards where
 * they started.
 */
export function halves(pts: readonly Pt[]): [Pt[], Pt[]] {
  if (pts.length < 2) return [[...pts], [...pts]]
  const seg = pts.slice(1).map((p, k) => Math.hypot(p.x - pts[k].x, p.y - pts[k].y))
  const total = seg.reduce((a, b) => a + b, 0)
  let k = 0, run = 0
  while (k < seg.length - 1 && run + seg[k] < total / 2) run += seg[k++]
  const f = seg[k] ? (total / 2 - run) / seg[k] : 0
  const mid = { x: pts[k].x + (pts[k + 1].x - pts[k].x) * f, y: pts[k].y + (pts[k + 1].y - pts[k].y) * f }
  return [[...pts.slice(0, k + 1), mid], [...pts.slice(k + 1).reverse(), mid]]
}
