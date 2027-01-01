import { fodder, gaps, hiddenAt, runOrder, type Clue } from './cryptic'

/**
 * The geometry and timing of Cryptic's machine (drawn by Machine in
 * src/components/CrypticPieces.tsx). Once a clue is solved, the working part
 * the signal picked runs the wordplay on the fodder's letters and carries each
 * one to its answer box: the drum spins and lets them out in the answer's
 * order (Mix), the train rides round a loop and comes back reversed (Flip),
 * or the belt closes its gaps and a window slides to where the answer starts
 * (Hidden). Each letter's way is a list of moments: where its centre is, how
 * big it is, its tilt and how solid, `t` seconds into the run.
 * crypticMachine.test.ts checks every clue lands the right letter in every box
 * and stays inside the machine.
 */

/** The answer boxes' full size; the letters in the working parts are the same tiles, shrunk. */
export const BW = 44, BH = 48
/** The gap between the working part and the answer boxes, where the chute is. */
export const CHUTE = 16

/** The run's timings in seconds, by kind: Mix spins, then lets a letter out every `step`; Flip rides round, then drops them; Hidden closes the gaps, then slides one letter a `step`. */
export const RUN = {
  mix: { spin: 0.95, out: 0.12, step: 0.17, fly: 0.5 },
  flip: { ride: 1.35, out: 0.12, step: 0.08, fly: 0.38 },
  hide: { close: 0.45, step: 0.22, settle: 0.25, gap: 0.07, fly: 0.38 },
} as const

/** How long the machine's run takes for this clue, in ms, from the solve to the last letter in its box. */
export function runMs(clue: Clue): number {
  const n = clue.answer.length
  const s = clue.kind === 'mix' ? RUN.mix.spin + RUN.mix.out + (n - 1) * RUN.mix.step + RUN.mix.fly
    : clue.kind === 'flip' ? RUN.flip.ride + RUN.flip.out + (n - 1) * RUN.flip.step + RUN.flip.fly
      : RUN.hide.close + hiddenAt(clue) * RUN.hide.step + RUN.hide.settle + (n - 1) * RUN.hide.gap + RUN.hide.fly
  return Math.round(s * 1000)
}

/** One moment on a letter's way: where its centre is, how big (1 = an answer box), its tilt and how solid, `t` seconds into the run. */
export type Way = { t: number; x: number; y: number; s: number; r?: number; o?: number }
export const pose = (w: Way) => ({ x: w.x - BW / 2, y: w.y - BH / 2, scale: w.s, rotate: w.r ?? 0, opacity: w.o ?? 1 })

/** The geometry of one working part at a given width: its height, where each fodder letter sits once loaded, and each letter's way through the run. */
export interface Works { h: number; ways: Way[][] }

/** Where the answer boxes sit, and how big they are. */
export function boxRow(w: number, n: number, top: number) {
  const pitch = Math.min(50, Math.floor((w - 4) / n))
  const s = Math.min(1, (pitch - 6) / BW)
  return { s, y: top + (BH * s) / 2, x: (k: number) => w / 2 + (k - (n - 1) / 2) * pitch }
}

export function mixWorks(clue: Clue, built: readonly number[], w: number): Works & { cx: number; cy: number; r: number } {
  const h = 92, cx = w / 2, cy = 44, r = 38, ring = 20, s0 = 0.46
  const f = fodder(clue), m = f.length, order = runOrder(clue, built), box = boxRow(w, clue.answer.length, h + CHUTE)
  const { spin, out, step, fly } = RUN.mix
  const ways = [...f].map((_, j) => {
    const a = -Math.PI / 2 + (2 * Math.PI * j) / m, x = cx + ring * Math.cos(a), y = cy + ring * Math.sin(a)
    const k = order.indexOf(j), go = spin + out + k * step
    // Inside the spinning drum the letters knock about and turn over; they come out upright, one at a time, in the answer's order.
    const jx = 7 * Math.cos(a * 3 + 1), jy = 7 * Math.sin(a * 2 + 2)
    return [
      { t: 0, x, y, s: s0 },
      { t: spin * 0.33, x: x + jx, y: y + jy, s: s0, r: 160 },
      { t: spin * 0.66, x: x - jx, y: y - jy, s: s0, r: -140 },
      { t: spin, x, y, s: s0, r: 0 },
      { t: go, x, y, s: s0 },
      { t: go + fly * 0.35, x: cx, y: cy + r + 6, s: 0.62 },
      { t: go + fly, x: box.x(k), y: box.y, s: box.s },
    ]
  })
  return { h, ways, cx, cy, r }
}

export function flipWorks(clue: Clue, w: number): Works & { a: number; b: number; y1: number; y2: number; rr: number } {
  const h = 84, y1 = 20, y2 = 64, rr = (y2 - y1) / 2, yc = (y1 + y2) / 2
  const f = fodder(clue), n = f.length, box = boxRow(w, n, h + CHUTE)
  const p = Math.min(40, Math.floor((w - 2 * rr - 48) / Math.max(1, n - 1)))
  const s0 = Math.min(0.66, (p - 4) / BW)
  const L1 = (n - 1) * p, a = (w - L1 - rr) / 2 + 6, b = a + L1
  // Along the top to the right, round the loop, back along the bottom: the train moves L1 + the half circle, so the first letter ends up last.
  const at = (u: number) => u <= L1 ? { x: a + u, y: y1 }
    : u <= L1 + Math.PI * rr ? { x: b + rr * Math.cos(-Math.PI / 2 + (u - L1) / rr), y: yc + rr * Math.sin(-Math.PI / 2 + (u - L1) / rr) }
      : { x: b - (u - L1 - Math.PI * rr), y: y2 }
  const D = L1 + Math.PI * rr, { ride, out, step, fly } = RUN.flip, N = 24
  const ease = (q: number) => (q < 0.5 ? 2 * q * q : 1 - 2 * (1 - q) * (1 - q))
  const ways = [...f].map((_, i) => {
    const k = n - 1 - i, go = ride + out + k * step
    const path: Way[] = Array.from({ length: N + 1 }, (_, q) => ({ t: (ride * q) / N, ...at(i * p + D * ease(q / N)), s: s0 }))
    const end = path[N]
    return [...path, { ...end, t: go }, { t: go + fly, x: box.x(k), y: box.y, s: box.s }]
  })
  return { h, ways, a, b, y1, y2, rr }
}

export function hideWorks(clue: Clue, w: number): Works & { winX: number[]; winW: number; winH: number; y: number; belt: [number, number] } {
  const h = 64, y = 28
  const f = fodder(clue), m = f.length, g = gaps(clue), n = clue.answer.length, at = hiddenAt(clue), box = boxRow(w, n, h + CHUTE)
  const p = Math.min(32, Math.floor((w - 28) / (m + 0.6 * g.length)))
  const gw = Math.round(0.6 * p), s0 = Math.min(0.66, (p - 3) / BW)
  const open0 = (w - (m * p + g.length * gw)) / 2 + p / 2, shut0 = (w - m * p) / 2 + p / 2
  const open = (i: number) => open0 + i * p + gw * g.filter(x => x <= i).length, shut = (i: number) => shut0 + i * p
  const { close, step, settle, gap, fly } = RUN.hide, stop = close + at * step + settle
  const ways = [...f].map((_, i) => {
    const k = i - at, inside = k >= 0 && k < n
    const base: Way[] = [{ t: 0, x: open(i), y, s: s0 }, { t: close, x: shut(i), y, s: s0 }]
    return inside
      ? [...base, { t: stop + k * gap, x: shut(i), y, s: s0 }, { t: stop + k * gap + fly, x: box.x(k), y: box.y, s: box.s }]
      : [...base, { t: stop, x: shut(i), y, s: s0 }, { t: stop + 0.3, x: shut(i), y, s: s0, o: 0.25 }]
  })
  return {
    h, ways, y, winW: n * p + 6, winH: BH * s0 + 10,
    winX: Array.from({ length: at + 1 }, (_, j) => shut0 - p / 2 - 3 + j * p),
    belt: [shut0 - p / 2 - 12, shut0 + m * p - p / 2 + 12],
  }
}

