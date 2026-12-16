import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { Btn, Chip, PageTitle, Segmented } from '../components/ui'
import { blast } from '../components/Celebrate'
import HowTo, { HowToBtn, type Aim } from '../components/HowTo'
import Mascot, { usePi, type Base, type Mood } from '../components/Mascot'
import { Icon } from '../components/icons'
import { loadWords, type Dict } from '../lib/words'
import { seeded, shuffle, type Rng } from '../lib/rng'
import type { HowToStep, Shot } from '../lib/howto'
import { useImmersive } from '../lib/immersive'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Pi cheats (prototype): guess Pi's secret word from a board of words. After
 * each guess Pi says how many letters your guess has in common with its word.
 * The twist: Pi never holds one word. It keeps every board word that still fits
 * all its answers, and after each guess it answers so that the words it keeps
 * take you the longest to pin down. So it never lies (some word always fits
 * every answer), it just dodges, and the game always ends: guessing a word Pi
 * could still hold always rules that word out.
 *
 * Par is exact minimax: the fewest guesses that catch Pi however it dodges,
 * worked out over every subset of the board (a bitmask, memoized). Checked out
 * of tree against a plain game-tree search on 300 small boards: no mismatches.
 *
 * When this becomes a real mode, the solver, scoring and board generator move
 * to src/lib/piCheats.ts with tests (including that brute-force check), and the
 * How to play below moves to src/lib/piCheatsHowto.ts with a replay test.
 */

// ---------- rules ----------

type Rule = 'common' | 'spot'

/** Letters in common, counting repeats once each side (BOOK and KNOB share 3: B, O, K). */
function inCommon(a: string, b: string): number {
  const left = new Map<string, number>()
  for (const ch of a) left.set(ch, (left.get(ch) ?? 0) + 1)
  let n = 0
  for (const ch of b) { const k = left.get(ch) ?? 0; if (k > 0) { left.set(ch, k - 1); n++ } }
  return n
}
const sameSpot = (a: string, b: string) => { let n = 0; for (let i = 0; i < a.length; i++) if (a[i] === b[i]) n++; return n }
const score = (rule: Rule, guess: string, word: string) => (rule === 'common' ? inCommon(guess, word) : sameSpot(guess, word))

/** Which letters of `word` count toward its score against `guess`, for lighting them up. */
function marks(rule: Rule, guess: string, word: string): boolean[] {
  if (rule === 'spot') return [...word].map((ch, i) => guess[i] === ch)
  const left = new Map<string, number>()
  for (const ch of guess) left.set(ch, (left.get(ch) ?? 0) + 1)
  return [...word].map(ch => { const k = left.get(ch) ?? 0; if (k > 0) { left.set(ch, k - 1); return true } return false })
}

const RULE_TEXT: Record<Rule, { short: string; long: string }> = {
  common: { short: 'In common', long: 'letters in common' },
  spot: { short: 'Same spot', long: 'letters in the same spot' },
}

// ---------- exact solver ----------

const bits = (m: number) => { let n = 0; while (m) { m &= m - 1; n++ } return n }
const has = (m: number, i: number) => ((m >> i) & 1) === 1

type Pile = { score: number; mask: number }
type Solver = {
  words: string[]
  /** Fewest guesses that surely catch Pi when it may hold any word in `mask`. */
  f(mask: number): number
  /** Guesses needed if you guess word `g` now and Pi dodges as well as it can. Infinity if the guess can't narrow anything. */
  val(mask: number, g: number): number
  /** The words Pi could hold besides `g`, grouped by the answer Pi would give. */
  piles(mask: number, g: number): Pile[]
}

function makeSolver(words: string[], rule: Rule): Solver {
  const n = words.length
  const sc = words.map(a => words.map(b => score(rule, a, b)))
  const memo = new Map<number, number>()
  const piles = (mask: number, g: number): Pile[] => {
    const by = new Map<number, number>()
    for (let w = 0; w < n; w++) if (has(mask, w) && w !== g) by.set(sc[g][w], (by.get(sc[g][w]) ?? 0) | (1 << w))
    return [...by].map(([score, mask]) => ({ score, mask })).sort((a, b) => a.score - b.score)
  }
  const f = (mask: number): number => {
    if ((mask & (mask - 1)) === 0) return 1 // one word left: guess it
    const hit = memo.get(mask)
    if (hit !== undefined) return hit
    let best = Infinity
    for (let g = 0; g < n; g++) {
      let worst = 0
      for (const p of piles(mask, g)) {
        if (p.mask === mask) { worst = Infinity; break } // no progress
        worst = Math.max(worst, f(p.mask))
        if (1 + worst >= best) break
      }
      best = Math.min(best, 1 + worst)
    }
    memo.set(mask, best)
    return best
  }
  const val = (mask: number, g: number) => {
    const ps = piles(mask, g)
    if (ps.length === 0) return 1 // it was the last word: caught
    let worst = 0
    for (const p of ps) { if (p.mask === mask) return Infinity; worst = Math.max(worst, f(p.mask)) }
    return 1 + worst
  }
  return { words, f, val, piles }
}

/**
 * Pi's answer to guess `g` while it may hold any word in `live`. Caught if `g`
 * was the only word left. Otherwise Pi keeps the pile that takes longest to
 * finish (ties: the bigger pile, then at random). The pile is never empty and
 * every word in it fits every answer so far, so Pi never lies.
 */
function dodge(s: Solver, live: number, g: number, rng: Rng): { caught: true } | { caught: false; score: number; keep: number; piles: Pile[] } {
  const ps = s.piles(live, g)
  if (ps.length === 0) return { caught: true }
  const rank = (p: Pile) => s.f(p.mask) * 100 + bits(p.mask)
  const top = Math.max(...ps.map(rank))
  const choice = shuffle(rng, ps.filter(p => rank(p) === top))[0]
  if (!choice.mask || (choice.mask & ~live)) throw new Error('Pi would lie') // can't happen; guards the rule
  return { caught: false, score: choice.score, keep: choice.mask, piles: ps }
}

// ---------- boards ----------

type Level = 'easy' | 'normal' | 'hard'
/** A run's first board size; boards grow one word every two catches, up to MAX_SIZE. */
const LEVELS: Record<Level, { label: string; start: number }> = {
  easy: { label: 'Easy', start: 6 },
  normal: { label: 'Normal', start: 8 },
  hard: { label: 'Hard', start: 10 },
}
const MAX_SIZE = 13
const HEARTS = 3
const sizeFor = (level: Level, caught: number) => Math.min(MAX_SIZE, LEVELS[level].start + Math.floor(caught / 2))

type Board = { words: string[]; par: number; solver: Solver }

/**
 * A board of related four-letter everyday words (each shares at least two
 * letters with a seed word, no two are anagrams) with par of at least 3, where
 * at most half the opening guesses are best, so the first choice matters.
 * Keeps the closest board if none fits in 60 tries.
 */
function makeBoard(dict: Dict, size: number, rule: Rule, rng: Rng): Board {
  const sorted = (w: string) => [...w].sort().join('')
  let best: { board: Board; miss: number } | null = null
  for (let t = 0; t < 60; t++) {
    const seed = dict.common[Math.floor(rng() * dict.common.length)]
    const pool = shuffle(rng, dict.common.filter(w => w !== seed && inCommon(seed, w) >= 2 && (rule === 'common' || sameSpot(seed, w) >= 1)))
    const words = [seed], keys = new Set([sorted(seed)])
    for (const w of pool) { if (words.length === size) break; if (!keys.has(sorted(w))) { keys.add(sorted(w)); words.push(w) } }
    if (words.length < size) continue
    words.sort()
    const solver = makeSolver(words, rule)
    const full = (1 << size) - 1
    const par = solver.f(full)
    const openers = words.filter((_, g) => solver.val(full, g) === par).length / size
    const miss = Math.max(0, 3 - par) * 10 + Math.max(0, openers - 0.5)
    if (!best || miss < best.miss) best = { board: { words, par, solver }, miss }
    if (miss === 0) break
  }
  if (!best) throw new Error('no board')
  return best.board
}

// ---------- proposed sounds (move into sfx when built) ----------

let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const proto = {
  /** Pi slips away: a sly two-note slide up then down, like a cheeky whistle. Sine, 600→950 Hz then 950→720 Hz, 0.09 s each. */
  dodge() { tone(600, 0, 0.09, 'sine', 0.1, 950); tone(950, 0.1, 0.09, 'sine', 0.09, 720) },
  /** Words that can't be Pi's drop away: short soft clicks falling in pitch, one per word (up to 6). */
  drop(n = 1) { for (let i = 0; i < Math.min(n, 6); i++) tone(700 - i * 60, i * 0.035, 0.04, 'triangle', 0.05) },
  /** Pi is cornered (one or two words left): a nervous little wobble. Triangle 520↔560 Hz, three quick notes. */
  cornered() { [520, 560, 520].forEach((f, i) => tone(f, i * 0.07, 0.06, 'triangle', 0.06)) },
}

// ---------- pieces ----------

type ChipState = 'live' | 'dead' | 'sel' | 'crossed' | 'keep' | 'drop' | 'caught'

/** A board word: four letters on a chunky card. Lit letters are the ones that count toward Pi's last answer. */
function WordChip({ word, state, lit, onClick, onCross, crossed, layoutId, size = 'md' }: {
  word: string; state: ChipState; lit?: boolean[]; onClick?: () => void; onCross?: () => void; crossed?: boolean; layoutId?: string; size?: 'sm' | 'md'
}) {
  const dim = state === 'dead' || state === 'drop' || state === 'crossed'
  const face = state === 'sel' ? 'var(--color-violet)' : state === 'keep' ? '#ffc83d' : state === 'caught' ? '#22c493' : 'var(--color-card)'
  const side = state === 'sel' ? '#4a2fc4' : state === 'keep' ? '#d99a00' : state === 'caught' ? '#138a66' : 'var(--color-side)'
  const text = state === 'sel' ? '#ffffff' : state === 'keep' ? '#4a2c00' : state === 'caught' ? '#0b3d2e' : 'var(--color-ink)'
  const h = size === 'sm' ? 'h-8 text-sm' : 'h-[clamp(40px,6.4dvh,52px)] text-[clamp(17px,2.6dvh,22px)]'
  const body = (
    <motion.div layout={layoutId ? 'position' : undefined} layoutId={layoutId}
      animate={{ y: state === 'sel' ? -4 : 0, opacity: dim ? 0.38 : 1, scale: state === 'caught' ? [1.15, 1] : 1 }}
      transition={{ type: 'spring', stiffness: 600, damping: 32 }}
      className={`relative flex w-full items-center justify-center gap-[2px] rounded-2xl font-display font-bold uppercase ${h}`}
      style={{ background: face, color: text, boxShadow: `0 ${dim ? 2 : 4}px 0 ${side}`, border: state === 'live' || dim ? '2px solid var(--color-line)' : undefined }}>
      {[...word].map((ch, i) => (
        <span key={i} className={`grid ${size === 'sm' ? 'w-[1.05em]' : 'w-[1.15em]'} place-items-center rounded-md leading-[1.35] ${lit?.[i] && !dim ? 'bg-mint text-[#0b3d2e]' : ''}`}>{ch}</span>
      ))}
      {(state === 'dead' || state === 'drop' || crossed) && <span className="pointer-events-none absolute inset-x-3 top-1/2 h-[3px] -translate-y-1/2 rounded-full bg-muted" />}
    </motion.div>
  )
  return (
    <div className="relative">
      {onClick ? <button type="button" onClick={onClick} aria-pressed={state === 'sel'} aria-label={`${word}${dim ? ', ruled out' : ''}`} className="block w-full">{body}</button> : body}
      {onCross && (
        <button type="button" onClick={onCross} aria-label={crossed ? `Un-cross ${word}` : `Cross out ${word}`}
          className={`absolute -right-1.5 -top-1.5 grid size-6 place-items-center rounded-full text-xs font-black shadow-[0_2px_0_var(--color-side)] ${crossed ? 'bg-coral text-white' : 'bg-soft text-muted'}`}>
          <Icon name="x" size={12} weight={3.4} />
        </button>
      )}
    </div>
  )
}

/** Pi with a speech bubble. */
function PiSays({ mood, play, rest, size, children }: { mood: Mood; play?: number; rest?: Base; size: number; children: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <Mascot mood={mood} play={play} rest={rest} size={size} />
      <div className="relative min-h-12 flex-1 rounded-2xl bg-card px-3 py-2 font-semibold text-body shadow-[0_3px_0_var(--color-side)]">
        <span className="absolute -left-1.5 top-1/2 size-3 -translate-y-1/2 rotate-45 bg-card" />
        <div className="relative">{children}</div>
      </div>
    </div>
  )
}

/** Guesses left this board: a sun pip per guess you still have. Pi escapes when they run out. */
function GuessesLeft({ used, par }: { used: number; par: number }) {
  const left = par - used
  return (
    <div className="flex items-center gap-2">
      <span className="num text-sm font-extrabold text-muted">Guesses left <b className={`font-display text-lg ${left <= 1 ? 'text-coral' : 'text-ink'}`}>{left}</b></span>
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: par }, (_, i) => (
          <motion.span key={i} initial={false} animate={{ scale: i === left ? [1.5, 1] : 1, backgroundColor: i < left ? '#ffc83d' : 'rgba(0,0,0,0)' }}
            className="size-3 rounded-full border-2" style={{ borderColor: i < left ? '#d99a00' : 'var(--color-line)' }} />
        ))}
      </div>
    </div>
  )
}

function Hearts({ n }: { n: number }) {
  return (
    <div className="flex gap-0.5" aria-label={`${n} hearts left`}>
      {Array.from({ length: HEARTS }, (_, i) => (
        <motion.span key={i} initial={false} animate={{ scale: i === n ? [1.4, 0.8, 1] : 1 }} transition={{ duration: 0.4 }}>
          <Icon name="heart" size={18} className={i < n ? 'text-coral' : 'text-muted'} fill={i < n ? 'currentColor' : 'none'} />
        </motion.span>
      ))}
    </div>
  )
}

// ---------- play ----------

type Dir = 'piles' | 'notebook'
type Turn = { g: number; score: number; before: number; after: number }
/** How one board of a run ended. */
type Outcome = { caught: boolean; size: number; par: number }
type End = { caught: true } | { caught: false; out: boolean; slip: { t: Turn; g: number; sizes: number[] } | null }

const SPLIT_MS = 1100

/**
 * One board. You get exactly par guesses: the fewest that always corner Pi
 * with smart splits. Pi escapes when you run out, or as soon as it can dodge
 * past the guesses you have left (then the result is already settled).
 */
function Play({ board, rule, dir, hearts, no, onNext, onQuit, onHelp }: {
  board: Board; rule: Rule; dir: Dir; hearts: number; no: number; onNext: (o: Outcome) => void; onQuit: () => void; onHelp: () => void
}) {
  const { words, solver, par } = board
  const full = (1 << words.length) - 1
  const reduced = !!useReducedMotion()
  const rng = useMemo(() => seeded(Date.now() & 0xffffffff), [])
  const [live, setLive] = useState(full)
  const [turns, setTurns] = useState<Turn[]>([])
  const [sel, setSel] = useState<number | null>(null)
  const [crossed, setCrossed] = useState(0)
  const [split, setSplit] = useState<{ g: number; piles: Pile[]; keep: number; score: number; before: number } | null>(null)
  const [caught, setCaught] = useState<number | null>(null)
  const [end, setEnd] = useState<End | null>(null)
  const left = par - turns.length
  const [pi, react] = usePi(end ? (end.caught ? 'dizzy' : 'smug') : turns.length && (left <= 1 || bits(live) <= 2) ? 'nervous' : 'smug')
  const timer = useRef(0)
  useImmersive(true)
  useEffect(() => () => clearTimeout(timer.current), [])

  const last = turns[turns.length - 1]
  const showPiles = dir === 'piles'

  const commit = useCallback((s: { g: number; keep: number; score: number; before: number }) => {
    clearTimeout(timer.current)
    setSplit(null)
    setLive(s.keep)
    const t: Turn = { g: s.g, score: s.score, before: s.before, after: s.keep }
    setTurns(ts => [...ts, t])
    if (showPiles) proto.drop(bits(s.before) - bits(s.keep))
    const leftNow = par - (turns.length + 1)
    if (solver.f(s.keep) > leftNow) {
      // Pi can dodge past every guess you have left, so it's away. Find where it slipped.
      const all = [...turns, t]
      const at = all.find(x => solver.val(x.before, x.g) > solver.f(x.before))
      let slip = null
      if (at) {
        const bestV = solver.f(at.before)
        const okLive = words.findIndex((_, k) => has(at.before, k) && solver.val(at.before, k) === bestV)
        const g = okLive >= 0 ? okLive : words.findIndex((_, k) => solver.val(at.before, k) === bestV)
        slip = { t: at, g, sizes: solver.piles(at.before, g).map(p => bits(p.mask)).sort((a, b) => b - a) }
      }
      setEnd({ caught: false, out: leftNow === 0, slip })
      sfx.piWins(); react('giggle'); buzz(25)
      return
    }
    proto.dodge()
    if (bits(s.keep) <= 2 || leftNow === 1) { proto.cornered(); react('oops') } else react('giggle')
  }, [react, showPiles, par, turns, solver, words])

  const guess = () => {
    if (sel === null || split || end) return
    const g = sel
    setSel(null)
    const res = dodge(solver, live, g, rng)
    if (res.caught) {
      setTurns(t => [...t, { g, score: words[g].length, before: live, after: live }])
      setCaught(g)
      setEnd({ caught: true })
      sfx.win(); blast(0.9); buzz(40)
      react('deflated')
      return
    }
    const s = { g, keep: res.keep, score: res.score, before: live }
    if (showPiles && !reduced) {
      setSplit({ ...s, piles: res.piles })
      sfx.ripple(res.piles.length)
      timer.current = window.setTimeout(() => commit(s), SPLIT_MS)
    } else commit(s)
  }

  const escaped = end !== null && !end.caught
  const lit = (w: number) => (showPiles && last && !end ? marks(rule, words[last.g], words[w]) : undefined)
  const chipState = (w: number): ChipState => {
    if (caught === w) return 'caught'
    if (escaped && has(live, w)) return 'keep'
    if (sel === w) return 'sel'
    if ((showPiles || escaped) && !has(live, w)) return 'dead'
    if (!showPiles && has(crossed, w)) return 'crossed'
    return 'live'
  }
  const nLive = bits(live)
  const probe = sel !== null && showPiles && !has(live, sel)
  const s1 = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 'es'}`

  const bubble: ReactNode = caught !== null
    ? <span>You caught me! It was <b className="font-display uppercase text-ink">{words[caught]}</b>.</span>
    : end && !end.caught
      ? end.out
        ? <span>Out of guesses! I got away. I could still be any gold word, and every answer fits them.</span>
        : <span>Ha! With {s1(left, 'guess')} left you can’t corner me any more. I could be any gold word.</span>
      : split
        ? <span>Hmm, which pile shall I hide in…</span>
        : last
          ? <span className="flex items-baseline gap-2">
              <motion.b key={turns.length} initial={reduced ? false : { scale: 1.8, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }}
                className="num font-display text-3xl text-violet-d">{last.score}</motion.b>
              <span><span className="font-display uppercase text-ink">{words[last.g]}</span> has {last.score} {RULE_TEXT[rule].long} with my word. It isn’t my word.</span>
            </span>
          : <span>I picked one of these. You have {s1(par, 'guess')} to catch me. I’ll say how many {RULE_TEXT[rule].long}.</span>

  const next = () => onNext({ caught: !!end?.caught, size: words.length, par })
  const heartsAfter = escaped ? hearts - 1 : hearts

  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-bg">
      <div className="relative flex h-dvh w-full max-w-md select-none flex-col gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-10 place-items-center rounded-2xl bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={18} /></button>
          <div className="flex flex-1 flex-col items-center gap-0.5">
            <div className="flex items-center gap-2"><Hearts n={heartsAfter} /><span className="text-xs font-extrabold tracking-wide text-muted">BOARD {no} · {words.length} WORDS</span></div>
            <GuessesLeft used={turns.length} par={par} />
          </div>
          <HowToBtn onClick={onHelp} />
        </div>

        <PiSays mood={pi.mood} play={pi.play} rest={pi.rest} size={58}>{bubble}</PiSays>

        {showPiles && !end && (
          <div className="text-center text-xs font-extrabold tracking-wide text-muted">
            PI COULD STILL BE HIDING IN <b className="num font-display text-base text-ink">{split ? bits(split.before) - (has(split.before, split.g) ? 1 : 0) : nLive}</b> {nLive === 1 && !split ? 'WORD' : 'WORDS'}
          </div>
        )}

        <LayoutGroup>
          <div className="relative min-h-0 flex-1" onClick={() => split && commit(split)}>
            {split
              ? <Piles words={words} split={split} rule={rule} />
              : (
                <div className="grid content-center gap-x-2 gap-y-2.5 py-1" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                  {words.map((w, i) => (
                    <WordChip key={w} word={w} layoutId={showPiles ? `w-${w}` : undefined} state={chipState(i)} lit={lit(i)}
                      onClick={!end ? () => { sfx.tap(); setSel(s => (s === i ? null : i)) } : undefined}
                      onCross={!showPiles && !end ? () => setCrossed(c => c ^ (1 << i)) : undefined} crossed={!showPiles && !end && has(crossed, i)} />
                  ))}
                </div>
              )}
          </div>
        </LayoutGroup>

        {turns.length > 0 && (
          <div className="flex flex-wrap justify-center gap-1.5">
            {turns.map((t, i) => (
              <span key={i} className="flex items-center gap-1 rounded-full bg-card py-0.5 pl-2.5 pr-1 text-sm font-bold shadow-[0_2px_0_var(--color-side)]">
                <span className="font-display uppercase text-ink">{words[t.g]}</span>
                <span className={`num grid size-6 place-items-center rounded-full font-display ${i === turns.length - 1 && caught !== null ? 'bg-mint text-[#0b3d2e]' : 'bg-violet text-white'}`}>
                  {i === turns.length - 1 && caught !== null ? <Icon name="check" size={13} weight={3.4} /> : t.score}
                </span>
              </span>
            ))}
          </div>
        )}

        {end
          ? (
            <motion.div initial={reduced ? false : { y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 26, delay: end.caught ? 0.5 : 0.2 }}
              className="rounded-3xl bg-card p-3 shadow-[0_4px_0_var(--color-side)]">
              <div className="flex items-baseline justify-between gap-2">
                <span className={`font-display text-2xl font-bold ${end.caught ? 'text-mint-d' : 'text-coral'}`}>{end.caught ? 'Caught!' : 'Pi got away'}</span>
                <span className="text-sm font-bold text-muted">{end.caught ? `${s1(par, 'guess')}, the fewest possible` : heartsAfter > 0 ? `You lose a heart. ${heartsAfter} left.` : 'No hearts left.'}</span>
              </div>
              {!end.caught && end.slip && (
                <p className="mt-1 text-sm font-semibold text-body">
                  Pi slipped away on <b className="font-display uppercase text-ink">{words[end.slip.t.g]}</b>. <b className="font-display uppercase text-ink">{words[end.slip.g]}</b>{!has(end.slip.t.before, end.slip.g) && ' (a ruled-out word)'} would split its {bits(end.slip.t.before)} words into piles of {end.slip.sizes.join(', ')}.
                </p>
              )}
              <Btn tone={end.caught ? 'mint' : heartsAfter > 0 ? 'lilac' : 'coral'} onClick={next} className="mt-2 w-full text-xl">{heartsAfter > 0 ? 'Next board' : 'See your run'}</Btn>
            </motion.div>
          )
          : (
            <>
              <div className="min-h-5 text-center text-xs font-bold text-muted">
                {probe ? 'That word is ruled out, so it can’t catch Pi. It can still split the others.' : !showPiles && turns.length === 0 ? 'Tap a word to pick it. Tap its ✕ to cross it off in your notes.' : left === 1 && nLive > 1 ? 'Last guess!' : ''}
              </div>
              <Btn tone={probe ? 'lilac' : 'mint'} onClick={guess} disabled={sel === null || !!split} silent className="w-full text-xl">
                {sel === null ? 'Pick a word' : <>{probe ? 'Test with' : 'Guess'} <span className="uppercase">{words[sel]}</span></>}
              </Btn>
            </>
          )}
      </div>
    </div>
  )
}

/** The split after a guess: Pi's words grouped by the answer each would give; Pi keeps the pile that's hardest to finish. */
function Piles({ words, split, rule }: { words: string[]; split: { g: number; piles: Pile[]; keep: number }; rule: Rule }) {
  return (
    <div className="flex h-full flex-col justify-center gap-2">
      <div className="text-center text-sm font-bold text-muted">If my word shares this many {RULE_TEXT[rule].long} with <b className="font-display uppercase text-ink">{words[split.g]}</b>…</div>
      <div className="flex items-start justify-center gap-1.5">
        {split.piles.map(p => {
          const kept = p.mask === split.keep
          return (
            <div key={p.score} className="flex min-w-0 max-w-24 flex-1 flex-col items-center gap-1.5">
              <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: kept ? [1, 1.25, 1.1] : 1, opacity: 1 }} transition={{ delay: kept ? 0.55 : 0.1, duration: 0.3 }}
                className={`num grid size-9 place-items-center rounded-xl font-display text-xl font-bold ${kept ? 'bg-sun text-[#4a2c00] shadow-[0_3px_0_#d99a00]' : 'bg-soft text-muted'}`}>{p.score}</motion.div>
              {words.map((w, i) => (has(p.mask, i) ? <WordChip key={w} word={w} size="sm" layoutId={`w-${w}`} state={kept ? 'keep' : 'drop'} /> : null))}
              {kept && <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} className="text-[11px] font-extrabold text-[light-dark(#8a5a00,#ffd36b)]">PI HIDES HERE</motion.div>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ---------- run results ----------

function RunResults({ boards, best, onAgain, onSetup }: { boards: Outcome[]; best: number; onAgain: () => void; onSetup: () => void }) {
  const caught = boards.filter(b => b.caught)
  let streak = 0, run = 0
  for (const b of boards) { run = b.caught ? run + 1 : 0; streak = Math.max(streak, run) }
  const biggest = caught.reduce((m, b) => Math.max(m, b.size), 0)
  const record = caught.length > 0 && caught.length >= best
  return (
    <div className="mx-auto max-w-md pb-6">
      <div className="text-center">
        <motion.div initial={{ scale: 0.3, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="inline-block">
          <Mascot mood="smug" loop size={110} />
        </motion.div>
        <div className="mt-1 text-sm font-extrabold tracking-widest text-lilac-d">PI ESCAPED {HEARTS} TIMES</div>
        <div className="font-display text-5xl font-bold leading-tight text-violet-d">{caught.length === 0 ? 'Pi wins this time' : `${caught.length} caught!`}</div>
        <div className="mt-1 font-bold text-muted">{record ? 'Your best run this visit.' : `Best run this visit: ${best} caught.`}</div>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2.5">
        <div className="rounded-3xl bg-mint p-3 text-center text-[#0b3d2e] shadow-[0_4px_0_#138a66]"><div className="text-xs font-extrabold tracking-widest">CAUGHT</div><div className="num font-display text-4xl font-bold">{caught.length}</div></div>
        <div className="rounded-3xl bg-sun p-3 text-center text-[#4a2c00] shadow-[0_4px_0_#d99a00]"><div className="text-xs font-extrabold tracking-widest">STREAK</div><div className="num font-display text-4xl font-bold">{streak}</div></div>
        <div className="rounded-3xl bg-sky p-3 text-center text-[#063a52] shadow-[0_4px_0_#2a9fd6]"><div className="text-xs font-extrabold tracking-widest">BIGGEST</div><div className="num font-display text-4xl font-bold">{biggest || '–'}</div></div>
      </div>
      <div className="mt-4 rounded-3xl bg-card p-4 shadow-[0_4px_0_var(--color-side)]">
        <div className="mb-2 font-display text-lg font-bold">Your boards</div>
        <div className="flex flex-wrap gap-1.5">
          {boards.map((b, i) => (
            <span key={i} className={`flex items-center gap-1 rounded-full py-1 pl-2.5 pr-2 text-sm font-bold ${b.caught ? 'bg-mint text-[#0b3d2e]' : 'bg-coral-l text-coral'}`}>
              <Icon name={b.caught ? 'check' : 'x'} size={13} weight={3.4} />{b.size} words
            </span>
          ))}
        </div>
        <p className="mt-2 text-sm font-semibold text-muted">Boards grow one word every two catches. Bigger boards need sharper splits.</p>
      </div>
      <div className="mt-5 flex flex-col gap-3">
        <Btn tone="mint" onClick={onAgain} className="w-full text-xl">New run</Btn>
        <Btn tone="white" onClick={onSetup}>Change setup</Btn>
      </div>
    </div>
  )
}

// ---------- How to play (moves to src/lib/piCheatsHowto.ts + a component, with a replay test) ----------

/** The demo board, scored by the real rule; every answer and pile below is computed from it, not typed in. */
const DW = ['bark', 'bird', 'card', 'dark', 'dirt', 'hard']
const DS = makeSolver(DW, 'common')
const ix = (w: string) => DW.indexOf(w)
const D_FULL = (1 << DW.length) - 1
const PILES_1 = DS.piles(D_FULL, ix('bark'))
const KEEP_1 = PILES_1.reduce((a, b) => (DS.f(b.mask) * 100 + bits(b.mask) > DS.f(a.mask) * 100 + bits(a.mask) ? b : a))
const PILES_2 = DS.piles(KEEP_1.mask, ix('card'))
const KEEP_2 = PILES_2[0] // both piles are single words; Pi takes either
const LAST = DW.findIndex((_, i) => has(KEEP_2.mask, i))
const D_PAR = DS.f(D_FULL)

type Demo = { used: number; live: number; sel: number | null; said: number | null; litBy: number | null; piles: Pile[] | null; keep: number | null; caught: number | null; pi: Mood }
type Target = 'w0' | 'w1' | 'w2' | 'w3' | 'w4' | 'w5' | 'go'
type Step = HowToStep<Demo, Target>
const tgt = (w: string) => `w${ix(w)}` as Target

const D0: Demo = { used: 0, live: D_FULL, sel: null, said: null, litBy: null, piles: null, keep: null, caught: null, pi: 'smug' }

const HOWTO: Step[] = [
  {
    caption: 'Guess a word from the board',
    sub: 'Pi says how many **letters** your guess has in common with its secret word.',
    start: D0,
    frames: [
      { hand: tgt('bark'), ms: 700 }, { tap: true, set: { sel: ix('bark') }, ms: 450 }, { hand: 'go', ms: 500 },
      { tap: true, set: { sel: null, used: 1, said: KEEP_1.score, litBy: ix('bark'), pi: 'giggle' }, ms: 1800 },
      { hand: null, ms: 600 },
    ],
    still: { used: 1, said: KEEP_1.score, litBy: ix('bark'), hand: 'go' },
  },
  {
    caption: 'Pi switches words to dodge you',
    sub: 'Pi can hop to any word that fits **every** answer so far. It never lies, so the rest drop out.',
    start: { ...D0, sel: ix('bark') },
    frames: [
      { hand: 'go', ms: 600 }, { tap: true, set: { sel: null, used: 1, piles: PILES_1, pi: 'think' }, ms: 1000 },
      { set: { keep: KEEP_1.mask, said: KEEP_1.score, pi: 'smug' }, ms: 1300 },
      { hand: null, set: { piles: null, keep: null, live: KEEP_1.mask, pi: 'giggle' }, ms: 1600 },
    ],
    still: { sel: null, used: 1, piles: PILES_1, keep: KEEP_1.mask, said: KEEP_1.score, hand: 'go' },
  },
  {
    caption: 'Catch Pi before your guesses run out',
    sub: 'You get **par** guesses: just enough if you split Pi’s words into **small piles**. If Pi escapes, you lose a heart.',
    start: { ...D0, used: 1, live: KEEP_1.mask, said: KEEP_1.score },
    frames: [
      { hand: tgt('card'), ms: 650 }, { tap: true, set: { sel: ix('card') }, ms: 400 }, { hand: 'go', ms: 450 },
      { tap: true, set: { sel: null, used: 2, live: KEEP_2.mask, said: KEEP_2.score, litBy: ix('card'), pi: 'nervous' }, ms: 1300 },
      { hand: `w${LAST}` as Target, ms: 600 }, { tap: true, set: { sel: LAST }, ms: 400 }, { hand: 'go', ms: 450 },
      { tap: true, set: { sel: null, used: 3, caught: LAST, litBy: null, pi: 'dizzy' }, ms: 1700 },
      { hand: null, ms: 500 },
    ],
    still: { used: 3, live: KEEP_2.mask, caught: LAST, pi: 'dizzy' },
  },
]

function DemoBoard(_s: Step, { demo: d }: Shot<Demo, Target>, aim: Aim<Target>) {
  const bubble = d.caught !== null ? 'You got me!' : d.said !== null ? `${d.said} letters in common` : 'Guess my word!'
  return (
    <div style={{ minHeight: 324 }} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Mascot mood={d.pi} size={44} />
        <div className="rounded-2xl bg-card px-3 py-1.5 font-display text-lg font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{bubble}</div>
      </div>
      <div className="flex justify-center"><GuessesLeft used={d.used} par={D_PAR} /></div>
      <div className="min-h-[148px]">
        {d.piles
          ? <div className="flex items-start justify-center gap-2">
              {d.piles.map(p => (
                <div key={p.score} className="flex w-20 flex-col items-center gap-1">
                  <div className={`num grid size-8 place-items-center rounded-xl font-display text-lg font-bold ${d.keep === p.mask ? 'bg-sun text-[#4a2c00]' : 'bg-soft text-muted'}`}>{p.score}</div>
                  {DW.map((w, i) => (has(p.mask, i) ? <WordChip key={w} word={w} size="sm" state={d.keep === null ? 'live' : d.keep === p.mask ? 'keep' : 'drop'} /> : null))}
                </div>
              ))}
            </div>
          : <div className="grid grid-cols-3 gap-2">
              {DW.map((w, i) => (
                <div key={w} ref={aim(`w${i}` as Target)}>
                  <WordChip word={w} size="sm" state={d.caught === i ? 'caught' : d.sel === i ? 'sel' : has(d.live, i) ? 'live' : 'dead'}
                    lit={d.litBy !== null && has(d.live, i) ? marks('common', DW[d.litBy], w) : undefined} />
                </div>
              ))}
            </div>}
      </div>
      <div ref={aim('go')} className="rounded-2xl bg-mint py-2 text-center font-display text-lg font-bold text-[#0b3d2e] shadow-[0_4px_0_#138a66]">
        {d.sel !== null ? `Guess ${DW[d.sel].toUpperCase()}` : 'Guess'}
      </div>
    </div>
  )
}

// ---------- the page ----------

const DIRS: { v: Dir; label: string }[] = [{ v: 'piles', label: 'Piles' }, { v: 'notebook', label: 'Notebook' }]
const NOTE: Record<Dir, ReactNode> = {
  piles: <>After each guess you see Pi's words split into piles by its answer. Pi hides in the worst pile for you, and the rest drop out.</>,
  notebook: <>Pi only says the number. Working out which words are still possible is up to you: cross them off with ✕. Harder, more like real deduction.</>,
}

export default function PiCheatsProto() {
  const [dir, setDir] = useState<Dir>('piles')
  const [level, setLevel] = useState<Level>('normal')
  const [rule, setRule] = useState<Rule>('common')
  const [dict, setDict] = useState<Dict | null>(null)
  const [board, setBoard] = useState<Board | null>(null)
  const [game, setGame] = useState(0)
  const [run, setRun] = useState<{ hearts: number; boards: Outcome[]; over: boolean } | null>(null)
  const [best, setBest] = useState(0)
  const [help, setHelp] = useState(true)
  useEffect(() => { loadWords().then(d => setDict(d[4])) }, [])

  const deal = (caught: number) => {
    if (!dict) return
    setBoard(makeBoard(dict, sizeFor(level, caught), rule, seeded((Date.now() ^ (Math.random() * 1e9)) >>> 0)))
    setGame(g => g + 1)
  }
  const startRun = () => { setRun({ hearts: HEARTS, boards: [], over: false }); deal(0) }
  const next = (o: Outcome) => {
    if (!run) return
    const boards = [...run.boards, o]
    const hearts = o.caught ? run.hearts : run.hearts - 1
    const caught = boards.filter(b => b.caught).length
    if (hearts <= 0) { setBest(b => Math.max(b, caught)); setRun({ hearts, boards, over: true }); return }
    setRun({ hearts, boards, over: false })
    deal(caught)
  }
  const toSetup = () => { setRun(null); setGame(0) }
  const playing = board && run && !run.over

  return (
    <div className="mx-auto max-w-2xl">
      {run?.over
        ? <RunResults boards={run.boards} best={best} onAgain={startRun} onSetup={toSetup} />
        : (
          <>
            <PageTitle title="Pi cheats" back="/lab" sub="Catch Pi's word before your guesses run out. Pi keeps switching to dodge you, but it never lies." action={<HowToBtn onClick={() => setHelp(true)} />} />
            <div className="mb-4 flex items-center justify-center gap-3 rounded-3xl bg-card px-4 py-3 text-sm font-bold text-body shadow-[0_4px_0_var(--color-side)]">
              <Hearts n={HEARTS} />
              <span>Each board gives you <b>par</b> guesses. Pi escapes and you lose a heart if they run out. Boards grow as you go.</span>
            </div>
            <div className="mb-2 flex justify-center"><Segmented value={dir} onChange={setDir} options={DIRS} /></div>
            <p className="mb-4 text-center text-sm font-semibold text-muted">{NOTE[dir]}</p>
            <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
              {(Object.keys(LEVELS) as Level[]).map(l => <Chip key={l} on={level === l} onClick={() => setLevel(l)}>{LEVELS[l].label} · starts at {LEVELS[l].start}</Chip>)}
            </div>
            <div className="mb-5 flex flex-col items-center gap-1">
              <span className="text-xs font-extrabold tracking-widest text-muted">PI COUNTS</span>
              <Segmented value={rule} onChange={setRule} options={[{ v: 'common', label: 'Letters in common' }, { v: 'spot', label: 'Same spot' }]} />
            </div>
            <Btn tone="mint" onClick={startRun} disabled={!dict} className="w-full text-2xl">{dict ? 'Start a run' : 'Loading words…'}</Btn>
            {best > 0 && <p className="mt-2 text-center text-sm font-bold text-muted">Best run this visit: {best} caught</p>}
            <div className="mt-6 rounded-3xl bg-card p-4 shadow-[0_4px_0_var(--color-side)]">
              <div className="mb-2 text-xs font-extrabold tracking-widest text-muted">PROPOSED NEW SOUNDS</div>
              <div className="flex flex-wrap gap-2">
                <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.dodge()}>Pi dodges</Btn>
                <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.drop(5)}>Words drop out</Btn>
                <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.cornered()}>Pi cornered</Btn>
              </div>
            </div>
          </>
        )}
      {playing && <Play key={game} board={board} rule={rule} dir={dir} hearts={run.hearts} no={run.boards.length + 1} onNext={next} onQuit={toSetup} onHelp={() => setHelp(true)} />}
      <AnimatePresence>{help && <HowTo<Demo, Target, Step> title="Pi cheats" steps={HOWTO} board={DemoBoard} onClose={() => setHelp(false)} />}</AnimatePresence>
    </div>
  )
}
