import { apply, inverse, isSolved, shift, solvedBoard, type Axis, type Move } from '../../lib/wrap'

/**
 * Wrap in time, with nothing drawn. The rules answer first: a push changes
 * `tiles` at once, and `line` only says how far behind the picture still is.
 * So a push in the middle of another is never lost and never waits.
 */
export interface Deal { n: number; tiles: readonly number[]; /** Null when it can't be done. */ par: number | null }
/** The line that is moving: everybody on it is drawn `off` squares further along than they really are. */
export interface Line { axis: Axis; index: number; off: number; held: boolean }
export type Heard =
  | { k: 'grab' } | { k: 'push' } | { k: 'ride'; tile: number } | { k: 'dud' }
  | { k: 'land'; /** Who got home. */ home: number[]; /** Rows and columns finished for the first time. */ lines: { axis: Axis; index: number }[]; won: boolean }
  | { k: 'claim'; right: boolean }
const mod = (a: number, m: number) => ((a % m) + m) % m
/** Where somebody in place `i` of a line of `n` is drawn: a place along it from 0 to n − 1 and, past that, how far round the back they are (0 to 1). */
export function seat(i: number, off: number, n: number): { at: number; back: number } {
  const u = mod(i + off, n), x = u > n - 1e-6 ? 0 : u
  return x <= n - 1 + 1e-6 ? { at: Math.min(x, n - 1), back: 0 } : { at: n - 1, back: x - (n - 1) }
}
/** How stiffly a line is pulled into place. It never swings past, or the next one would dip over the edge. */
const PULL = 190

export class WrapRun {
  tiles: number[]; hist: Move[] = []; line: Line | null = null; end: null | 'won' | 'cant' = null; claimed = false
  /** How far each line's belt has run in all, in squares. */
  readonly rolled: Record<Axis, number[]>
  private v = 0; private rider = -1; private due: number[] = []; private readonly seen = new Set<string>(); private readonly ears = new Set<(e: Heard) => void>()
  constructor(readonly deal: Deal, calm = false) {
    this.tiles = [...deal.tiles]; this.calm = calm; this.rolled = { row: Array<number>(deal.n).fill(0), col: Array<number>(deal.n).fill(0) }; for (const l of this.done()) this.seen.add(l.axis + l.index)
  }
  calm: boolean
  get n() { return this.deal.n }
  get moves() { return this.hist.length }
  on(f: (e: Heard) => void) { this.ears.add(f); return () => { this.ears.delete(f) } }
  private tell(e: Heard) { for (const f of [...this.ears]) f(e) }
  /** The tiles of a line, in order. */
  of(axis: Axis, index: number) { return Array.from({ length: this.n }, (_, i) => this.tiles[axis === 'row' ? index * this.n + i : i * this.n + index]) }
  home(t: number) { return this.tiles[t] === t }
  private done() { const out: { axis: Axis; index: number }[] = []; for (const axis of ['row', 'col'] as const) for (let index = 0; index < this.n; index++) if (this.of(axis, index).every((t, i) => t === (axis === 'row' ? index * this.n + i : i * this.n + index))) out.push({ axis, index }); return out }

  /** Changes the board by k squares along a line, and leaves the picture where it was. */
  private turn(axis: Axis, index: number, k: number) {
    const was = this.tiles, next = shift(was, this.n, axis, index, k); this.tiles = next
    for (const t of this.of(axis, index)) { const i = this.due.indexOf(t); if (next[t] === t && was[t] !== t) { if (i < 0) this.due.push(t) } else if (next[t] !== t && i >= 0) this.due.splice(i, 1) }
    this.line!.off -= k
    if (isSolved(next)) this.end = 'won'
  }
  private take(axis: Axis, index: number) { if (this.line && (this.line.axis !== axis || this.line.index !== index)) this.land(); if (!this.line) { this.line = { axis, index, off: 0, held: false }; this.v = 0; this.rider = -1 } }
  /** One square along: an arrow was tapped. */
  push(axis: Axis, index: number, k: 1 | -1) {
    if (this.end) { this.tell({ k: 'dud' }); return }
    if (this.line?.held) return
    this.take(axis, index); this.hist.push({ axis, index, k }); this.turn(axis, index, k); this.tell({ k: 'push' }); if (this.calm) this.land()
  }
  /** A finger has hold of a line, and has pulled it this far. */
  drag(axis: Axis, index: number, off: number) {
    if (this.end) return
    if (!this.line?.held) { this.land(); this.take(axis, index); this.line!.held = true; this.tell({ k: 'grab' }) }
    const l = this.line!; this.rolled[l.axis][l.index] += off - l.off; l.off = off; this.riders()
  }
  /** It lets go: the line goes to the nearest square, and counts as the shorter way round. */
  drop() {
    const l = this.line; if (!l?.held) return
    l.held = false; const k = Math.round(l.off), steps = mod(k, this.n), back = this.n - steps
    if (steps) { const unit: Move = { axis: l.axis, index: l.index, k: steps <= back ? 1 : -1 }; for (let i = 0; i < Math.min(steps, back); i++) this.hist.push(unit); this.turn(l.axis, l.index, k) }
    this.tell({ k: 'push' }); if (this.calm) this.land()
  }
  undo() {
    const m = this.hist[this.hist.length - 1]; if (!m || this.end || this.line?.held) { this.tell({ k: 'dud' }); return }
    const b = inverse(m); this.take(m.axis, m.index); this.hist.pop(); this.turn(b.axis, b.index, b.k); this.tell({ k: 'push' }); if (this.calm) this.land()
  }
  claim() {
    if (this.end) return
    this.land(); const right = this.deal.par === null; if (right) this.end = 'cant'; else this.claimed = true; this.tell({ k: 'claim', right })
  }
  /** Puts the moving line where it belongs, now. */
  private land() {
    const l = this.line; if (!l) return
    this.rolled[l.axis][l.index] -= l.off; this.line = null
    const home = this.due, lines = this.done().filter(x => !this.seen.has(x.axis + x.index)); this.due = []; for (const x of lines) this.seen.add(x.axis + x.index)
    this.tell({ k: 'land', home, lines, won: this.end === 'won' })
  }
  /** Who is going round the back just now: told once for each. */
  private riders() { const l = this.line!; const i = Array.from({ length: this.n }, (_, k) => k).find(k => seat(k, l.off, this.n).back > 0.04), t = i === undefined ? -1 : this.of(l.axis, l.index)[i]; if (t >= 0 && t !== this.rider) this.tell({ k: 'ride', tile: t }); if (t >= 0) this.rider = t }
  update(dt: number) {
    const l = this.line; if (!l || l.held) return
    const was = l.off; for (let left = dt; left > 0; left -= 1 / 120) { const h = Math.min(left, 1 / 120); this.v += (-l.off * PULL - this.v * 2 * Math.sqrt(PULL)) * h; l.off += this.v * h }
    if (was * l.off < 0) l.off = 0
    this.rolled[l.axis][l.index] += l.off - was; this.riders()
    if (Math.abs(l.off) < 0.012) this.land()
  }
}

/** One move from a finished row, with another row still to do. */
export const almostRow = (): Deal => ({ n: 3, tiles: shift(shift(solvedBoard(3), 3, 'row', 1, 1), 3, 'row', 2, 1), par: 2 })
/** `par` moves from solved: rows pushed one square each. */
export const almostWon = (n: number): Deal => ({ n, tiles: apply(solvedBoard(n), n, { axis: 'row', index: 1, k: 1 }), par: 1 })
