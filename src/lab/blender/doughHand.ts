import { evaluate, usesExactly, type Frac } from '../../lib/target'

/**
 * Make 24 played by joining two numbers at a time, for the lab. A lump keeps
 * the sum it was made from, and the game's own evaluator (src/lib/target.ts)
 * says what that sum is worth, so nothing is worked out twice. No picture in here.
 */
export type Op = '+' | '−' | '×' | '÷'
export interface Lump { id: number; expr: string; value: Frac; /** How many of the four numbers are in it. */ size: number; /** Whose place on the board it has. */ slot: number; /** The hand's numbers in it, by place. */ from: readonly number[] }
export interface Choice { op: Op; first: Lump; second: Lump; label: string; value: Frac }
export type HandEvent = { kind: 'deal' } | { kind: 'ask'; a: Lump; b: Lump } | { kind: 'never' } | { kind: 'join' | 'undo'; a: Lump; b: Lump; made: Lump } | { kind: 'proved'; value: Frac } | { kind: 'wrong' }

export const text = ([n, d]: Frac) => `${n < 0 ? '−' : ''}${Math.abs(n)}${d === 1 ? '' : `/${d}`}`

export class DoughHand {
  lumps: Lump[] = []; past: { a: Lump; b: Lump; made: Lump }[] = []
  /** Two lumps held together, waiting for a sign: the one you carried, then the one it's on. */
  ask: { a: Lump; b: Lump } | null = null
  /** A right "Can't be done", with the nearest these four can get. */
  proved: Frac | null = null
  private next = 0; private readonly ears = new Set<(e: HandEvent) => void>()
  constructor(readonly nums: readonly number[]) { this.lumps = nums.map((n, slot) => ({ id: this.next++, expr: String(n), value: [n, 1], size: 1, slot, from: [slot] })) }
  on(f: (e: HandEvent) => void) { this.ears.add(f); return () => { this.ears.delete(f) } }
  private tell(e: HandEvent) { for (const f of [...this.ears]) f(e) }
  get last() { return this.lumps.length === 1 ? this.lumps[0] : null }
  get hit() { const l = this.last; if (!l) return false; const r = evaluate(l.expr); return r.ok && r.value[0] === 24 && r.value[1] === 1 && usesExactly(r.used, [...this.nums]) }
  /** Puts one lump against another. */
  touch(a: number, b: number) {
    const p = this.lumps.find(l => l.id === a), q = this.lumps.find(l => l.id === b)
    if (!p || !q || p === q || this.proved) return
    this.ask = { a: p, b: q }; this.tell({ kind: 'ask', a: p, b: q })
  }
  never() { if (this.ask) { this.ask = null; this.tell({ kind: 'never' }) } }
  /** What two lumps can become: both ways round where it matters, and nothing divided by 0. */
  choices(a: Lump, b: Lump): Choice[] {
    const same = text(a.value) === text(b.value), all: [Op, Lump, Lump][] = [['+', a, b], ['×', a, b], ['−', a, b], ['÷', a, b], ...(same ? [] : [['−', b, a], ['÷', b, a]] as [Op, Lump, Lump][])]
    return all.flatMap(([op, first, second]) => { const r = evaluate(`(${first.expr} ${op} ${second.expr})`); return r.ok ? [{ op, first, second, label: `${text(first.value)} ${op} ${text(second.value)}`, value: r.value }] : [] })
  }
  join(c: Choice) {
    const a = this.ask?.a.id === c.second.id ? c.second : c.first, b = a === c.first ? c.second : c.first
    const made: Lump = { id: this.next++, expr: `(${c.first.expr} ${c.op} ${c.second.expr})`, value: c.value, size: a.size + b.size, slot: b.slot, from: [...a.from, ...b.from] }
    this.ask = null; this.lumps = [...this.lumps.filter(l => l !== a && l !== b), made]; this.past.push({ a, b, made }); this.tell({ kind: 'join', a, b, made })
  }
  undo() {
    if (this.ask) { this.never(); return }
    const p = this.past.pop(); if (!p) return
    this.lumps = [...this.lumps.filter(l => l !== p.made), p.a, p.b]; this.tell({ kind: 'undo', ...p })
  }
  /** Right: all four go up together, as the nearest they can get. */
  prove(v: Frac) { while (this.past.length || this.ask) this.undo(); this.proved = v; this.tell({ kind: 'proved', value: v }) }
  wrong() { this.tell({ kind: 'wrong' }) }
}

/** The joins a written sum is made of, in the order you'd do them. Each names two parts: a number's place in `nums`, or an earlier join as 4, 5 or 6 (which is also the lump's id). */
export function stepsOf(expr: string, nums: readonly number[]): { op: Op; first: number; second: number }[] {
  const toks = expr.match(/\d+|[-+−×÷()]/g) ?? [], left = [...nums] as (number | null)[], out: { op: Op; first: number; second: number }[] = []
  let i = 0
  const join = (op: string, first: number, second: number) => { out.push({ op: op as Op, first, second }); return nums.length + out.length - 1 }
  const sum = (): number => { let v = part(); while (toks[i] === '+' || toks[i] === '−') { const op = toks[i++]; v = join(op, v, part()) } return v }
  const part = (): number => { let v = one(); while (toks[i] === '×' || toks[i] === '÷') { const op = toks[i++]; v = join(op, v, one()) } return v }
  const one = (): number => { const t = toks[i++]; if (t === '(') { const v = sum(); i++; return v } const k = left.indexOf(Number(t)); left[k] = null; return k }
  sum(); return out
}
