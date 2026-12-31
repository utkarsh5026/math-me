import { evaluate, usesExactly, type Frac } from './target'

/**
 * A hand of Make 24, played by joining two numbers at a time until one is
 * left. A lump keeps the sum it was made from, and Make 24's own evaluator
 * (target.ts) says what that sum is worth, so nothing is worked out twice.
 * No picture and no clock in here: the table (targetShow.ts) and the flat
 * board (TargetTable.tsx) both show one of these.
 */
export type Op = '+' | '−' | '×' | '÷'
export interface Lump { readonly id: number; readonly expr: string; readonly value: Frac; /** Whose place on the board it has, 0 to 3. */ readonly slot: number; /** Which of the hand's numbers are in it, by place. */ readonly from: readonly number[] }
export interface Choice { op: Op; first: Lump; second: Lump; label: string; value: Frac }
export interface Pair { a: Lump; b: Lump }
export interface Joined extends Pair { made: Lump }
export type HandEvent =
  | { kind: 'pick' } | { kind: 'never' } | { kind: 'wrong' }
  | ({ kind: 'ask' } & Pair) | ({ kind: 'join' | 'undo' } & Joined) | { kind: 'proved'; value: Frac }

/** A value as the lumps show it, with a real minus sign: "24", "−5", "8/3". */
export const lumpText = ([n, d]: Frac) => `${n < 0 ? '−' : ''}${Math.abs(n)}${d === 1 ? '' : `/${d}`}`
/** Pi's scale, in degrees from straight up: 20 for the first 1 away from 24, and 20 more each time that doubles, up to 120. */
export const needleAt = ([n, d]: Frac) => { const off = n / d - 24, a = Math.abs(off); return Math.sign(off) * Math.min(120, a <= 1 ? a * 20 : 20 + 20 * Math.log2(a)) }

export class TargetHand {
  lumps: readonly Lump[]; readonly past: Joined[] = []
  /** Two lumps held together, waiting for a sign: the one you carried, then the one it's on. */
  ask: Pair | null = null
  /** The lump you tapped, waiting for another; and the one the keyboard is on. */
  picked: number | null = null; focus: number | null = null
  /** The nearest these four can get, once it's settled that they can't make 24. */
  proved: Frac | null = null
  /** Pi is showing how it's done, so no bell and no party. */
  watching = false
  private next = 0; private readonly ears = new Set<(e: HandEvent) => void>()
  constructor(readonly nums: readonly number[]) { this.lumps = nums.map((n, slot) => ({ id: this.next++, expr: String(n), value: [n, 1], slot, from: [slot] })) }
  on(f: (e: HandEvent) => void) { this.ears.add(f); return () => { this.ears.delete(f) } }
  private tell(e: HandEvent) { for (const f of [...this.ears]) f(e) }
  find(id: number | null) { return this.lumps.find(l => l.id === id) }
  /** All four in one, or null. */
  get last() { return this.lumps.length === 1 ? this.lumps[0] : null }
  /** All four make 24, each used once. */
  get hit() { const l = this.last, r = l && evaluate(l.expr); return !!r && r.ok && r.value[0] === 24 && r.value[1] === 1 && usesExactly(r.used, [...this.nums]) }
  /** Nothing more to do with this one. */
  get over() { return this.hit || this.proved !== null }
  private get still() { return this.last !== null || this.proved !== null }

  /** Tap one, then another: the same as carrying the first to the second. */
  tap(id: number) {
    if (this.still || !this.find(id)) return
    if (this.ask) this.never()
    if (this.picked === null || this.picked === id) { this.pick(this.picked === id ? null : id); return }
    this.touch(this.picked, id)
  }
  pick(id: number | null) { if (this.still || this.picked === id) return; this.picked = id; this.tell({ kind: 'pick' }) }
  /** The keyboard moves to a lump, or off them. */
  look(id: number | null) { if (this.focus !== id) { this.focus = id; this.tell({ kind: 'pick' }) } }
  /** Puts one lump against another. */
  touch(a: number, b: number) {
    const p = this.find(a), q = this.find(b)
    if (!p || !q || p === q || this.still) return
    this.picked = null; this.ask = { a: p, b: q }; this.tell({ kind: 'ask', a: p, b: q })
  }
  /** Lets go of everything. */
  never() { if (this.ask || this.picked !== null) { this.ask = this.picked = null; this.tell({ kind: 'never' }) } }
  /** What two lumps can become: both ways round where it matters, and nothing divided by 0. */
  choices({ a, b }: Pair): Choice[] {
    const ways: [Op, Lump, Lump][] = [['+', a, b], ['−', a, b], ['÷', a, b], ['×', a, b]]
    if (lumpText(a.value) !== lumpText(b.value)) ways.push(['−', b, a], ['÷', b, a])
    return ways.flatMap(([op, first, second]) => { const r = evaluate(`(${first.expr} ${op} ${second.expr})`); return r.ok ? [{ op, first, second, label: `${lumpText(first.value)} ${op} ${lumpText(second.value)}`, value: r.value }] : [] })
  }
  /** Joins the two that are held together, one of the ways in `choices`. The lump takes the place of the one that was waiting. */
  join(op: Op, first: number) {
    if (!this.ask) return false
    const { a, b } = this.ask, c = this.choices(this.ask).find(q => q.op === op && q.first.id === first); if (!c) return false
    const made: Lump = { id: this.next++, expr: `(${c.first.expr} ${op} ${c.second.expr})`, value: c.value, slot: b.slot, from: [...a.from, ...b.from] }
    this.ask = this.picked = null; this.lumps = [...this.lumps.filter(l => l !== a && l !== b), made]; this.past.push({ a, b, made }); this.tell({ kind: 'join', a, b, made }); return true
  }
  /** Lets go of a pair, or splits the last lump that was made. A hand that is over stays over. */
  undo() {
    if (this.ask) { this.never(); return }
    if (this.over) return
    const p = this.past.pop(); if (!p) return
    this.picked = null; this.lumps = [...this.lumps.filter(l => l !== p.made), p.a, p.b]; this.tell({ kind: 'undo', ...p })
  }
  reset() { this.never(); while (this.past.length && !this.over) this.undo() }
  /** It can't be done, and this is the nearest they get. */
  prove(value: Frac) { this.reset(); this.proved = value; this.tell({ kind: 'proved', value }) }
  /** "Can't be done", but it can. */
  wrong() { this.tell({ kind: 'wrong' }) }
}

/** One join, by the lumps' ids: the hand's numbers are 0 to 3, what the first join makes is 4, and so on. */
export interface Step { op: Op; first: number; second: number }
/** Does a step at once. */
export const doStep = (h: TargetHand, s: Step) => { h.touch(s.first, s.second); return h.join(s.op, s.first) }

/** The joins a written sum is made of, in the order you'd do them. For the solver's answers: a sum it can't read gives nonsense. */
export function stepsOf(expr: string, nums: readonly number[]): Step[] {
  const toks = expr.match(/\d+|[-+−×÷()]/g) ?? [], left = [...nums] as (number | null)[], out: Step[] = []
  let i = 0
  const join = (op: string, first: number, second: number) => { out.push({ op: op as Op, first, second }); return nums.length + out.length - 1 }
  const sum = (): number => { let v = part(); while (toks[i] === '+' || toks[i] === '−') { const op = toks[i++]; v = join(op, v, part()) } return v }
  const part = (): number => { let v = one(); while (toks[i] === '×' || toks[i] === '÷') { const op = toks[i++]; v = join(op, v, one()) } return v }
  const one = (): number => { const t = toks[i++]; if (t === '(') { const v = sum(); i++; return v } const k = left.indexOf(Number(t)); left[k] = null; return k }
  sum(); return out
}

/** The same sum with only the brackets it needs, as you'd write it down. */
export function tidy(expr: string, nums: readonly number[]): string {
  const parts: { s: string; op: Op | null }[] = nums.map(n => ({ s: String(n), op: null })), low = (op: Op | null) => op === '+' || op === '−'
  for (const { op, first, second } of stepsOf(expr, nums)) {
    const a = parts[first], b = parts[second], strong = !low(op)
    parts.push({ op, s: `${strong && low(a.op) ? `(${a.s})` : a.s} ${op} ${(strong && low(b.op)) || (op === '−' && low(b.op)) || (op === '÷' && b.op) ? `(${b.s})` : b.s}` })
  }
  return parts[parts.length - 1].s
}
/** One join, written down: "8 ÷ 3 = 8/3". */
export function said({ a, b, made }: Joined) { const first = made.expr.startsWith(`(${a.expr} `) ? a : b; return `${lumpText(first.value)} ${made.expr[first.expr.length + 2]} ${lumpText((first === a ? b : a).value)} = ${lumpText(made.value)}` }

const SIGN: Partial<Record<string, Op>> = { '+': '+', '-': '−', '−': '−', '*': '×', x: '×', '×': '×', '/': '÷', '÷': '÷' }
/**
 * Playing by typing: 8, /, 3 joins them. A number is taken as soon as it can
 * only mean one thing: with a 1 and a 13 on the board, 1 waits for the next
 * key. Enter settles it. A lump of −5 or 8/3 is typed the way it is written,
 * where that can't mean taking away or dividing.
 */
export class TypedSum {
  typed = ''; private op: Op | null = null; private first: number | null = null
  constructor(private readonly hand: TargetHand) { hand.on(e => { if (e.kind === 'ask' || (this.op && hand.picked !== this.first)) this.clear(); else if (e.kind === 'pick') this.typed = '' }) }
  private clear() { this.typed = ''; this.op = null; this.first = null }
  /** What has been typed so far, to show. */
  get text() { const f = this.hand.find(this.first); return `${f && this.op ? `${lumpText(f.value)} ${this.op} ` : ''}${this.typed}` }
  /** Takes one key. False if it isn't one of ours. */
  press(key: string): boolean {
    const { hand } = this, op = SIGN[key]
    if (/^\d$/.test(key)) { if (hand.ask) hand.never(); this.typed += key; this.settle(false); return true }
    const start = op === '−' && !this.typed && (this.op || hand.picked === null) && !hand.ask ? '−' : op === '÷' && this.typed && (this.op || !this.match(this.typed).length) ? `${this.typed}/` : ''
    if (start && this.others(start)) { this.typed = start; return true }
    if (op) {
      if (hand.ask) { hand.join(op, hand.ask.a.id); this.clear(); return true }
      if (this.op) return true
      const id = this.typed ? this.match(this.typed)[0]?.id ?? null : hand.picked
      this.clear(); if (id !== null) { this.op = op; this.first = id; hand.pick(id) }
      return true
    }
    if (key === 'Enter' && this.typed) { this.settle(true); return true }
    if (key === 'Backspace') { if (this.typed) this.typed = this.typed.slice(0, -1); else if (this.op) { this.clear(); hand.pick(null) } else hand.undo(); return true }
    if (key === 'Escape') { this.clear(); hand.pick(null); hand.never(); return true }
    return false
  }
  private match(s: string) { return this.hand.lumps.filter(l => l.id !== this.first && lumpText(l.value) === s) }
  /** Another lump that begins like this. */
  private others(s: string) { return this.hand.lumps.some(l => l.id !== this.first && lumpText(l.value) !== s && lumpText(l.value).startsWith(s)) }
  private settle(sure: boolean) {
    const { hand } = this, is = this.match(this.typed)[0], more = this.others(this.typed)
    if (!is && !more) { this.typed = ''; return }
    if (!is || (more && !sure)) return
    if (this.op && this.first !== null) { doStep(hand, { op: this.op, first: this.first, second: is.id }); this.clear() } else { this.typed = ''; hand.pick(is.id) }
  }
}
