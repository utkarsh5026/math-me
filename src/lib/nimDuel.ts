import { deal, heapOf, isCold, isEmpty, LEVEL, piMove, winningMoves, type Level } from './nim'
import type { Rng } from './rng'

/**
 * One duel of Nim as it plays out in time, with no UI: whose turn it is, what
 * Ip is up to and says, and when each thing happens. The rules and Ip's play
 * are in nim.ts; this only puts them in order. The page
 * (src/pages/Nim.tsx) moves it on with `update`, and whatever draws it (the 3D
 * table, or the flat one where 3D can't run) listens for what happens, so
 * neither can disagree with the rules.
 *
 * Ip's face never fibs: it panics or frets only when it really can't win.
 */
export type Phase = /** A tricky start: you choose who goes first. */ 'ask' | 'you' | 'ip' | /** The last macaron is on its way to somebody's mouth. */ 'end' | 'won' | 'lost'
/** 0 is you, 1 is Ip. */
export type Side = 0 | 1
/** Take macaron `from` and everything above it, so `from` is how many stay. */
export interface Pick { heap: number; from: number }
export type DuelEvent =
  | { kind: 'point' | 'say' | 'gulp' | 'nope' | 'hint' | 'over' }
  /** Ip goes and stands by a heap, or back to its seat. */
  | { kind: 'go'; to: Pick | null }
  /** Ip takes hold of what it is about to take. */
  | ({ kind: 'grip' } & Pick)
  | ({ kind: 'take'; who: Side; n: number; last: boolean } & Pick)
  /** The last one gets eaten. */
  | { kind: 'eat'; who: Side }

/** Seconds from one macaron of a take to the next, and how long the last one flies. */
export const GAP = 0.085
export const SAVOUR = 1.5

export class NimDuel {
  heaps: number[]; phase: Phase; readonly dealt: readonly number[]
  /** What Ip says, what Pi says when you ask for help, and the last moves in full, for a screen reader. */
  say = ''; tip = ''; note = ''
  /** How the two of them feel. */
  ip: 'hello' | 'wait' | 'shock' | 'plot' | 'think' | 'oops' | 'cheeky' | 'star' | 'giggle' | 'gloat' | 'fume' | 'sulk' = 'hello'
  pi: 'hello' | 'wait' | 'happy' | 'oops' | 'think' | 'aha' | 'star' | 'shock' | 'giggle' | 'party' | 'sad' | 'love' | 'point' = 'hello'
  /** What is lifted just now, and by whom. */
  aim: (Pick & { who: Side }) | null = null
  /** The macarons Pi's coaching points at. */
  hint: Pick | null = null
  coached = false; moves = 0; winner: Side | null = null
  /** Every macaron taken so far, as `heap-place`, and the ones that went last. */
  readonly bowls: readonly [string[], string[]] = [[], []]; batch: string[] = []
  /** Reduced motion: Ip doesn't dither. */
  calm = false
  private t = 0; private jobs: { at: number; run: () => void }[] = []; private readonly heard = new Set<(e: DuelEvent) => void>()

  constructor(readonly level: Level, readonly tricky: boolean, private readonly rng: Rng = Math.random, heaps?: readonly number[]) {
    this.dealt = heaps ?? deal(level, tricky, rng); this.heaps = [...this.dealt]
    this.phase = tricky ? 'ask' : 'you'; this.say = tricky ? 'Who goes first? You choose!' : 'Your move. If you dare!'
    this.later(2, () => { if (this.phase === 'you' || this.phase === 'ask') this.settle() })
  }
  /** Hear everything that happens. Returns a way to stop. */
  on(fn: (e: DuelEvent) => void) { this.heard.add(fn); return () => { this.heard.delete(fn) } }
  private tell(e: DuelEvent) { for (const fn of this.heard) fn(e) }
  private speak(s: string) { this.say = s; this.tell({ kind: 'say' }) }
  private later(secs: number, run: () => void) { this.jobs.push({ at: this.t + secs, run }) }
  private settle() { this.ip = 'wait'; this.pi = 'wait'; this.tell({ kind: 'say' }) }
  /** Moves time on: whatever is due happens, in order. */
  update(dt: number) {
    this.t += dt
    for (;;) {
      const next = this.jobs.filter(j => j.at <= this.t).sort((a, b) => a.at - b.at)[0]
      if (!next) return
      this.jobs.splice(this.jobs.indexOf(next), 1); next.run()
    }
  }

  /** A tricky start: you've chosen. */
  begin(ipFirst: boolean) {
    if (this.phase !== 'ask') return
    this.phase = ipFirst ? 'ip' : 'you'; this.speak(ipFirst ? 'Me first? Hehe!' : 'Your move. If you dare!')
    if (ipFirst) this.later(0.6, () => { this.think() })
  }
  private fits({ heap, from }: Pick) { return this.phase === 'you' && from >= 0 && from < (this.heaps[heap] ?? 0) }
  /** You're thinking of taking these, or nothing. */
  point(p: Pick | null) {
    if (this.phase !== 'you' || (p && !this.fits(p)) || (p?.heap === this.aim?.heap && p?.from === this.aim?.from)) return
    this.aim = p && { heap: p.heap, from: p.from, who: 0 }; this.tell({ kind: 'point' })
  }
  /** Your move. False if it isn't one. */
  play(p: Pick): boolean {
    if (!this.fits(p)) return false
    this.moves++; this.hint = null; this.tip = ''; this.take(p, 0)
    return true
  }
  private take({ heap, from }: Pick, who: Side) {
    const n = this.heaps[heap] - from, last = isEmpty(this.heaps.map((h, i) => (i === heap ? from : h)))
    this.heaps = this.heaps.map((h, i) => (i === heap ? from : h)); this.aim = null
    this.batch = Array.from({ length: n }, (_, k) => `${heap}-${from + k}`); this.bowls[who].push(...this.batch)
    this.note = `${who ? 'Ip takes' : 'You take'} ${n} from heap ${heap + 1}, leaving ${from}.${last ? (who ? ' Ip took the last one and wins.' : ' You took the last one. You win!') : who ? ' Your move.' : ''}`
    const lost = isCold(this.heaps)
    if (last) { this.end(who, n) } else if (who === 0) {
      this.phase = 'ip'; this.ip = lost ? 'shock' : 'plot'; this.pi = lost ? 'happy' : 'oops'; this.say = lost ? 'Gulp!' : 'Ooh, thank you…'
      this.later(lost ? 0.95 : 0.65, () => { this.think() })
    } else {
      this.phase = 'you'; this.ip = lost ? 'cheeky' : 'oops'; this.pi = lost ? 'think' : 'aha'; this.say = lost ? 'Your move. Hehehe.' : 'Er… your move.'
      const was = this.moves
      // A worried Ip stays worried until you've moved.
      this.later(1.8, () => { if (this.phase === 'you' && this.moves === was) { if (this.ip === 'cheeky') this.ip = 'wait'; if (!this.hint && !this.tip) this.pi = 'wait'; this.tell({ kind: 'say' }) } })
    }
    this.tell({ kind: 'take', who, n, last, heap, from })
    if (!who && !last && lost) this.tell({ kind: 'gulp' })
  }
  private think() {
    const h = this.heaps, stuck = isCold(h), to = piMove(h, LEVEL[this.level].slip, this.rng) as number[], heap = heapOf(h, to), from = to[heap], p: Pick = { heap, from }
    this.ip = stuck ? 'oops' : 'think'; this.speak(stuck ? 'Hmm… hmmmm…' : 'Hmm…')
    // Stuck, it goes to the wrong heap first.
    const other = h.findIndex((v, i) => i !== heap && v > 0), wait = stuck && other >= 0 && !this.calm ? 0.85 : 0
    if (wait) this.later(0.25, () => { this.tell({ kind: 'go', to: { heap: other, from: Math.max(0, h[other] - 2) } }) })
    this.later(0.3 + wait, () => { this.tell({ kind: 'go', to: p }) })
    this.later(0.8 + wait, () => { this.aim = { ...p, who: 1 }; this.say = `I’ll take ${h[heap] - from}!`; this.tell({ kind: 'grip', ...p }) })
    this.later(1.35 + wait, () => { this.take(p, 1); this.later(0.45, () => { this.tell({ kind: 'go', to: null }) }) })
  }
  private end(who: Side, n: number) {
    this.phase = 'end'; this.winner = who; this.ip = who ? 'star' : 'shock'; this.pi = who ? 'shock' : 'star'; this.say = who ? 'The last one…' : 'No no no no!'
    this.later(this.calm ? 0.4 : n * GAP + SAVOUR, () => {
      if (who) this.ip = 'giggle'; else this.pi = 'giggle'
      this.tell({ kind: 'eat', who })
      this.later(this.calm ? 0.2 : 0.7, () => {
        this.phase = who ? 'lost' : 'won'; this.ip = who ? 'gloat' : 'fume'; this.pi = who ? 'sad' : 'party'; this.say = who ? 'Yum! I win!' : 'I LET you win!'
        this.tell({ kind: 'over' })
        this.later(3.4, () => { if (who) this.pi = 'love'; else this.ip = 'sulk'; this.tell({ kind: 'say' }) })
      })
    })
  }
  /** Pi's coaching: lights up a move that wins, or says there isn't one. */
  coach() {
    if (this.phase !== 'you') return
    this.coached = true; const to = winningMoves(this.heaps)[0]
    if (!to) { this.pi = 'oops'; this.hint = null; this.tip = 'Nothing wins from here. Take one and hope Ip slips!'; this.tell({ kind: 'nope' }); return }
    const heap = heapOf(this.heaps, to); this.aim = null; this.hint = { heap, from: to[heap] }; this.pi = 'point'; const n = this.heaps[heap] - to[heap]; this.tip = n > 1 ? `Take the ${n} glowing ones!` : 'Take the glowing one!'; this.tell({ kind: 'hint' })
  }
}
