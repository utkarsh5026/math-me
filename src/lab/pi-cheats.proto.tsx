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
 * Where Pi goes if you guess `g` while it may hold any word in `live`: the
 * other words grouped by the answer Pi would give, and the pile Pi keeps (the
 * one that takes longest to finish; ties: the bigger pile, then the higher
 * answer). No pile to keep means `g` was the last word: caught. Pi is
 * deterministic, so the preview before a guess is exactly what happens.
 * The kept pile is never empty and every word in it fits every answer so far,
 * so Pi never lies.
 */
function pick(s: Solver, live: number, g: number): { piles: Pile[]; keep: Pile | null } {
  const piles = s.piles(live, g)
  if (piles.length === 0) return { piles, keep: null }
  const rank = (p: Pile) => s.f(p.mask) * 1000 + bits(p.mask) * 10 + p.score
  const keep = piles.reduce((a, b) => (rank(b) > rank(a) ? b : a))
  if (!keep.mask || (keep.mask & ~live)) throw new Error('Pi would lie') // can't happen; guards the rule
  return { piles, keep }
}

// ---------- boards ----------

type Level = 'easy' | 'normal' | 'hard'
const LEVELS: Record<Level, { label: string; size: number }> = {
  easy: { label: 'Easy', size: 6 },
  normal: { label: 'Normal', size: 9 },
  hard: { label: 'Hard', size: 12 },
}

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

type ChipState = 'live' | 'dead' | 'sel' | 'keep' | 'drop' | 'caught'

/** A board word: four letters on a chunky card. Lit letters are the ones that count toward Pi's answer. */
function WordChip({ word, state, lit, onClick, layoutId, size = 'md' }: {
  word: string; state: ChipState; lit?: boolean[]; onClick?: () => void; layoutId?: string; size?: 'xs' | 'sm' | 'md'
}) {
  const dim = state === 'dead' || state === 'drop'
  const face = state === 'sel' ? 'var(--color-violet)' : state === 'keep' ? '#ffc83d' : state === 'caught' ? '#22c493' : 'var(--color-card)'
  const side = state === 'sel' ? '#4a2fc4' : state === 'keep' ? '#d99a00' : state === 'caught' ? '#138a66' : 'var(--color-side)'
  const text = state === 'sel' ? '#ffffff' : state === 'keep' ? '#4a2c00' : state === 'caught' ? '#0b3d2e' : 'var(--color-ink)'
  const h = size === 'xs' ? 'h-7 text-xs rounded-xl' : size === 'sm' ? 'h-8 text-sm rounded-2xl' : 'h-[clamp(40px,6.4dvh,52px)] text-[clamp(17px,2.6dvh,22px)] rounded-2xl'
  const body = (
    <motion.div layout={layoutId ? 'position' : undefined} layoutId={layoutId}
      animate={{ opacity: dim ? (size === 'xs' ? 0.6 : 0.38) : 1, scale: state === 'caught' ? [1.15, 1] : 1 }}
      transition={{ type: 'spring', stiffness: 600, damping: 32 }}
      className={`relative flex w-full items-center justify-center gap-[2px] px-1 font-display font-bold uppercase ${h}`}
      style={{ background: face, color: text, boxShadow: `0 ${dim ? 2 : 4}px 0 ${side}`, border: state === 'live' || dim ? '2px solid var(--color-line)' : undefined }}>
      {[...word].map((ch, i) => (
        <span key={i} className={`grid ${size === 'md' ? 'w-[1.15em]' : 'w-[1.05em]'} place-items-center rounded-md leading-[1.35] ${lit?.[i] && !dim ? (state === 'sel' ? 'bg-white/25' : 'bg-mint text-[#0b3d2e]') : ''}`}>{ch}</span>
      ))}
      {dim && <span className="pointer-events-none absolute inset-x-2 top-1/2 h-[2px] -translate-y-1/2 rounded-full bg-muted" />}
    </motion.div>
  )
  return onClick
    ? <button type="button" onClick={onClick} aria-pressed={state === 'sel'} aria-label={`${word}${dim ? ', ruled out' : ''}`} className="block w-full">{body}</button>
    : body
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

/** Guesses against par, the way Ladder shows steps: a sun pip per guess up to par, lilac past it. */
function GuessPips({ n, par }: { n: number; par: number }) {
  const total = Math.max(par, n)
  return (
    <div className="flex items-center gap-2">
      <span className="num text-sm font-extrabold text-muted">Guesses <b className="font-display text-lg text-ink">{n}</b> · par <b className="font-display text-lg text-ink">{par}</b></span>
      <div className="flex gap-1" aria-hidden>
        {Array.from({ length: total }, (_, i) => (
          <motion.span key={i} initial={false} animate={{ scale: i === n - 1 ? [1.5, 1] : 1, backgroundColor: i < n ? (i < par ? '#ffc83d' : '#c9b8ff') : 'rgba(0,0,0,0)' }}
            className="size-3 rounded-full border-2" style={{ borderColor: i < par ? '#d99a00' : '#9a85e6' }} />
        ))}
      </div>
    </div>
  )
}

const Stars = ({ n, size = 28 }: { n: number; size?: number }) => (
  <div className="flex justify-center gap-1">{[0, 1, 2].map(i => <Icon key={i} name="star" size={size} weight={2} style={{ fill: i < n ? '#ffc83d' : 'transparent', color: i < n ? '#d99a00' : 'var(--color-line)' }} />)}</div>
)
const starsFor = (n: number, par: number) => (n <= par ? 3 : n === par + 1 ? 2 : 1)

/**
 * What a guess would do, shown before you make it: Pi's other words grouped by
 * the answer Pi would give, with the letters that count lit up, and the pile
 * Pi would hide in marked. Pi is deterministic, so this is exactly what happens.
 */
function Split({ words, rule, live, g, piles, keep, phase, onPick }: {
  words: string[]; rule: Rule; live: number; g: number; piles: Pile[]; keep: Pile | null; phase: 'preview' | 'reveal'; onPick: (i: number) => void
}) {
  const reveal = phase === 'reveal'
  if (!keep) {
    return (
      <div className="grid h-full place-items-center text-center">
        <div className="font-bold text-muted">It’s the only word left. Guess it to catch Pi!</div>
      </div>
    )
  }
  return (
    <div className="flex h-full flex-col justify-center gap-2">
      <div className="text-center text-xs font-extrabold tracking-wide text-muted">PI WOULD SAY…</div>
      <div className="flex items-start justify-center gap-1.5">
        {piles.map(p => {
          const kept = p.mask === keep.mask
          return (
            <div key={p.score} className="flex min-w-0 max-w-24 flex-1 flex-col items-center gap-1.5">
              <motion.div animate={{ scale: kept && reveal ? [1, 1.3, 1.1] : 1 }} transition={{ duration: 0.35 }}
                className={`num grid size-9 place-items-center rounded-xl font-display text-xl font-bold ${kept ? 'bg-sun text-[#4a2c00] shadow-[0_3px_0_#d99a00]' : 'bg-soft text-muted'}`}>{p.score}</motion.div>
              {words.map((w, i) => (has(p.mask, i)
                ? <WordChip key={w} word={w} size="sm" layoutId={`w-${w}`} lit={marks(rule, words[g], w)} state={kept ? 'keep' : reveal ? 'drop' : 'live'} onClick={reveal ? undefined : () => onPick(i)} />
                : null))}
              {kept && <div className="text-center text-[11px] font-extrabold leading-tight text-[light-dark(#8a5a00,#ffd36b)]">PI HIDES HERE</div>}
            </div>
          )
        })}
      </div>
      <div className="text-center text-sm font-bold text-body">
        {bits(keep.mask) === bits(live) && !has(live, g)
          ? <>This guess wouldn’t rule anything out.</>
          : <>Pi would keep <b className="num font-display text-lg text-ink">{bits(keep.mask)}</b> {bits(keep.mask) === 1 ? 'word' : 'words'}. Try others to leave fewer!</>}
      </div>
    </div>
  )
}

// ---------- play ----------

type Turn = { g: number; score: number; before: number; after: number }

const REVEAL_MS = 900

/**
 * One board. Tap a word to preview how it would split Pi's words, then guess.
 * No guess limit: you always catch Pi in the end, and par is the score to beat.
 */
function Play({ board, rule, onNext, onSame, onQuit, onHelp }: {
  board: Board; rule: Rule; onNext: (stars: number) => void; onSame: (stars: number) => void; onQuit: () => void; onHelp: () => void
}) {
  const { words, solver, par } = board
  const full = (1 << words.length) - 1
  const reduced = !!useReducedMotion()
  const [live, setLive] = useState(full)
  const [turns, setTurns] = useState<Turn[]>([])
  const [sel, setSel] = useState<number | null>(null)
  const [reveal, setReveal] = useState(false)
  const [caught, setCaught] = useState<number | null>(null)
  const [pi, react] = usePi(caught !== null ? 'dizzy' : turns.length && bits(live) <= 2 ? 'nervous' : sel !== null ? 'think' : 'smug')
  const timer = useRef(0)
  useImmersive(true)
  useEffect(() => () => clearTimeout(timer.current), [])

  const last = turns[turns.length - 1]
  const nLive = bits(live)
  const preview = useMemo(() => (sel === null ? null : pick(solver, live, sel)), [solver, live, sel])

  const commit = useCallback(() => {
    clearTimeout(timer.current)
    if (sel === null || !preview?.keep) return
    const keep = preview.keep
    setReveal(false)
    setSel(null)
    setLive(keep.mask)
    setTurns(t => [...t, { g: sel, score: keep.score, before: live, after: keep.mask }])
    proto.drop(nLive - bits(keep.mask))
    if (bits(keep.mask) <= 2) { proto.cornered(); react('oops') } else react('giggle')
  }, [sel, preview, live, nLive, react])

  const choose = (i: number) => { if (reveal || caught !== null) return; sfx.tap(); setSel(s => (s === i ? null : i)) }

  const guess = () => {
    if (sel === null || reveal || caught !== null || !preview) return
    if (!preview.keep) {
      setTurns(t => [...t, { g: sel, score: words[sel].length, before: live, after: live }])
      setCaught(sel)
      setSel(null)
      sfx.win(); blast(0.9); buzz(40)
      react('deflated')
      return
    }
    proto.dodge()
    if (reduced) { commit(); return }
    setReveal(true)
    sfx.ripple(preview.piles.length)
    timer.current = window.setTimeout(commit, REVEAL_MS)
  }

  const n = turns.length
  const stars = caught !== null ? starsFor(n, par) : 0
  const probe = sel !== null && !has(live, sel)
  // First guess that let Pi need more guesses than the best guess right then; shown when over par.
  const slip = useMemo(() => {
    if (caught === null || n <= par) return null
    const at = turns.find(t => solver.val(t.before, t.g) > solver.f(t.before))
    if (!at) return null
    const bestV = solver.f(at.before)
    const g = words.findIndex((_, k) => has(at.before, k) && solver.val(at.before, k) === bestV)
    return { t: at, g: g >= 0 ? g : words.findIndex((_, k) => solver.val(at.before, k) === bestV) }
  }, [caught, n, par, turns, solver, words])

  const bubble: ReactNode = caught !== null
    ? <span>You caught me! It was <b className="font-display uppercase text-ink">{words[caught]}</b>.</span>
    : reveal && sel !== null && preview?.keep
      ? <span>I’ll say <b className="num font-display text-xl text-violet-d">{preview.keep.score}</b> and hide in the gold pile.</span>
      : sel !== null
        ? <span>Here’s how <b className="font-display uppercase text-ink">{words[sel]}</b> would split my words. Pick the guess that leaves me the fewest.</span>
        : last
          ? <span><b className="font-display uppercase text-ink">{words[last.g]}</b> has <b className="num font-display text-xl text-violet-d">{last.score}</b> {RULE_TEXT[rule].long} with my word. Lit letters show which.</span>
          : <span>I picked one of these, and I’ll switch to dodge you. Tap a word to see how a guess would split them.</span>

  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-bg">
      <div className="relative flex h-dvh w-full max-w-md select-none flex-col gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="flex items-center gap-2">
          <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-10 place-items-center rounded-2xl bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={18} /></button>
          <div className="flex flex-1 justify-center"><GuessPips n={n} par={par} /></div>
          <HowToBtn onClick={onHelp} />
        </div>

        <PiSays mood={pi.mood} play={pi.play} rest={pi.rest} size={54}>{bubble}</PiSays>

        {turns.length > 0 && caught === null && (
          <div className="flex flex-wrap items-center justify-center gap-1.5">
            <span className="text-[11px] font-extrabold tracking-wide text-muted">CLUES</span>
            {turns.map((t, i) => (
              <span key={i} className="flex items-center gap-1 rounded-full bg-card py-0.5 pl-2.5 pr-1 text-sm font-bold shadow-[0_2px_0_var(--color-side)]">
                <span className="font-display uppercase text-ink">{words[t.g]}</span>
                <span className="num grid size-6 place-items-center rounded-full bg-violet font-display text-white">{t.score}</span>
              </span>
            ))}
          </div>
        )}

        <LayoutGroup>
          <div className="relative min-h-0 flex-1" onClick={() => reveal && commit()}>
            {sel !== null && preview && caught === null
              ? (
                <div className="flex h-full flex-col gap-1">
                  <div className="flex items-center justify-center gap-2 text-sm font-bold text-muted">
                    {probe ? 'Test with' : 'If you guess'}
                    <div className="w-24"><WordChip word={words[sel]} size="sm" layoutId={`w-${words[sel]}`} state="sel" onClick={reveal ? undefined : () => choose(sel)} /></div>
                  </div>
                  <div className="min-h-0 flex-1"><Split words={words} rule={rule} live={live} g={sel} piles={preview.piles} keep={preview.keep} phase={reveal ? 'reveal' : 'preview'} onPick={choose} /></div>
                </div>
              )
              : (
                <div className="flex h-full flex-col justify-center gap-2">
                  <div className="text-center text-xs font-extrabold tracking-wide text-muted">
                    {caught !== null ? 'CAUGHT' : <>PI COULD STILL BE ANY OF THESE <b className="num font-display text-base text-ink">{nLive}</b></>}
                  </div>
                  <div className="grid gap-x-2 gap-y-2.5" style={{ gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
                    {words.map((w, i) => ((caught === null ? has(live, i) : caught === i)
                      ? <WordChip key={w} word={w} layoutId={`w-${w}`} state={caught === i ? 'caught' : 'live'}
                          lit={last && caught === null ? marks(rule, words[last.g], w) : undefined}
                          onClick={caught === null ? () => choose(i) : undefined} />
                      : null))}
                  </div>
                </div>
              )}
          </div>

          {caught === null && nLive < words.length && (
            <div className="rounded-2xl bg-soft/60 p-2">
              <div className="mb-1 text-[11px] font-extrabold tracking-wide text-muted">RULED OUT <span className="font-bold normal-case tracking-normal">· they don’t fit Pi’s answers</span></div>
              <div className="grid grid-cols-5 gap-1">
                {words.map((w, i) => (!has(live, i) && i !== sel
                  ? <WordChip key={w} word={w} size="xs" layoutId={`w-${w}`} state="dead" onClick={reveal ? undefined : () => choose(i)} />
                  : null))}
              </div>
            </div>
          )}
        </LayoutGroup>

        {caught !== null
          ? (
            <motion.div initial={reduced ? false : { y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 26, delay: 0.5 }}
              className="rounded-3xl bg-card p-3 text-center shadow-[0_4px_0_var(--color-side)]">
              <Stars n={stars} />
              <div className="font-display text-2xl font-bold text-violet-d">{n <= par ? 'On par!' : `Caught in ${n}`}</div>
              <p className="text-sm font-semibold text-muted">
                {n <= par
                  ? `${n} guesses is the fewest that always works on this board.`
                  : slip
                    ? <>Par is {par}. Instead of <b className="font-display uppercase text-ink">{words[slip.t.g]}</b>, <b className="font-display uppercase text-ink">{words[slip.g]}</b> would have left Pi fewer places to hide.</>
                    : `Par is ${par}.`}
              </p>
              <div className="mt-2 grid grid-cols-[2fr_1fr] gap-2">
                <Btn tone="mint" onClick={() => onNext(stars)} className="text-xl">Next board</Btn>
                <Btn tone="white" onClick={() => onSame(stars)}>Retry</Btn>
              </div>
            </motion.div>
          )
          : (
            <>
              <div className="min-h-5 text-center text-xs font-bold text-muted">
                {probe ? 'A ruled-out word can’t catch Pi, but it can still split the others.' : sel === null && n === 0 ? 'Tap any word to preview it. Nothing happens until you press Guess.' : ''}
              </div>
              <Btn tone={probe ? 'lilac' : 'mint'} onClick={guess} disabled={sel === null || reveal} silent className="w-full text-xl">
                {sel === null ? 'Tap a word to preview' : <>{probe ? 'Test with' : 'Guess'} <span className="uppercase">{words[sel]}</span></>}
              </Btn>
            </>
          )}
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
const D_PAR = DS.f(D_FULL)
const KEEP_1 = pick(DS, D_FULL, ix('bark')).keep!
const KEEP_2 = pick(DS, KEEP_1.mask, ix('card')).keep!
const LAST = DW.findIndex((_, i) => has(KEEP_2.mask, i))

type Demo = { used: number; live: number; sel: number | null; reveal: boolean; caught: number | null; pi: Mood }
type Target = 'w0' | 'w1' | 'w2' | 'w3' | 'w4' | 'w5' | 'go'
type Step = HowToStep<Demo, Target>
const tgt = (w: string) => `w${ix(w)}` as Target

const D0: Demo = { used: 0, live: D_FULL, sel: null, reveal: false, caught: null, pi: 'smug' }

const HOWTO: Step[] = [
  {
    caption: 'Tap a word to preview your guess',
    sub: 'Pi’s words split into piles by the **number** Pi would answer: letters in common. Pi would hide in the **gold** pile.',
    start: D0,
    frames: [{ hand: tgt('bark'), ms: 700 }, { tap: true, set: { sel: ix('bark'), pi: 'think' }, ms: 2600 }, { hand: null, ms: 400 }],
    still: { sel: ix('bark'), pi: 'think' },
  },
  {
    caption: 'Guess, and Pi hides in that pile',
    sub: 'Pi can switch to any word that fits **every** answer. It never lies, so the other words are ruled out.',
    start: { ...D0, sel: ix('bark'), pi: 'think' },
    frames: [
      { hand: 'go', ms: 650 }, { tap: true, set: { reveal: true, used: 1, pi: 'smug' }, ms: 1000 },
      { hand: null, set: { sel: null, reveal: false, live: KEEP_1.mask, pi: 'giggle' }, ms: 1900 },
    ],
    still: { live: KEEP_1.mask, used: 1, hand: 'go' },
  },
  {
    caption: 'Catch Pi in par guesses for three stars',
    sub: 'Compare previews and pick the guess that leaves Pi the **fewest** words. Every board can be caught.',
    start: { ...D0, used: 1, live: KEEP_1.mask },
    frames: [
      { hand: tgt('card'), ms: 650 }, { tap: true, set: { sel: ix('card'), pi: 'think' }, ms: 1300 }, { hand: 'go', ms: 450 },
      { tap: true, set: { reveal: true, used: 2 }, ms: 800 },
      { set: { sel: null, reveal: false, live: KEEP_2.mask, pi: 'nervous' }, ms: 900 },
      { hand: `w${LAST}` as Target, ms: 600 }, { tap: true, set: { sel: LAST }, ms: 700 }, { hand: 'go', ms: 450 },
      { tap: true, set: { sel: null, used: 3, caught: LAST, pi: 'dizzy' }, ms: 1700 },
      { hand: null, ms: 500 },
    ],
    still: { used: 3, live: KEEP_2.mask, caught: LAST, pi: 'dizzy' },
  },
]

function DemoBoard(_s: Step, { demo: d }: Shot<Demo, Target>, aim: Aim<Target>) {
  const pv = d.sel !== null && d.caught === null ? pick(DS, d.live, d.sel) : null
  const bubble = d.caught !== null ? 'You got me!' : pv?.keep ? `${DW[d.sel!].toUpperCase()} would split them like this` : pv ? 'Only one word left!' : 'Guess my word!'
  return (
    <div style={{ minHeight: 330 }} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Mascot mood={d.pi} size={44} />
        <div className="rounded-2xl bg-card px-3 py-1.5 font-display text-base font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{bubble}</div>
      </div>
      <div className="flex justify-center"><GuessPips n={d.used} par={D_PAR} /></div>
      <div className="min-h-[150px]">
        {pv?.keep
          ? <div className="flex items-start justify-center gap-2">
              {pv.piles.map(p => {
                const kept = p.mask === pv.keep!.mask
                return (
                  <div key={p.score} className="flex w-20 flex-col items-center gap-1">
                    <div className={`num grid size-8 place-items-center rounded-xl font-display text-lg font-bold ${kept ? 'bg-sun text-[#4a2c00]' : 'bg-soft text-muted'}`}>{p.score}</div>
                    {DW.map((w, i) => (has(p.mask, i) ? <WordChip key={w} word={w} size="sm" lit={marks('common', DW[d.sel!], w)} state={kept ? 'keep' : d.reveal ? 'drop' : 'live'} /> : null))}
                  </div>
                )
              })}
            </div>
          : <div className="grid grid-cols-3 gap-2">
              {DW.map((w, i) => (
                <div key={w} ref={aim(`w${i}` as Target)} className={has(d.live, i) ? '' : 'opacity-0'}>
                  <WordChip word={w} size="sm" state={d.caught === i ? 'caught' : d.sel === i ? 'sel' : 'live'} />
                </div>
              ))}
            </div>}
      </div>
      <div className="flex min-h-7 flex-wrap justify-center gap-1">
        {DW.map((w, i) => (!has(d.live, i) && !pv ? <div key={w} className="w-16"><WordChip word={w} size="xs" state="dead" /></div> : null))}
      </div>
      <div ref={aim('go')} className="rounded-2xl bg-mint py-2 text-center font-display text-lg font-bold text-[#0b3d2e] shadow-[0_4px_0_#138a66]">
        {d.sel !== null ? `Guess ${DW[d.sel].toUpperCase()}` : 'Guess'}
      </div>
    </div>
  )
}

// ---------- the page ----------

export default function PiCheatsProto() {
  const [level, setLevel] = useState<Level>('normal')
  const [rule, setRule] = useState<Rule>('common')
  const [dict, setDict] = useState<Dict | null>(null)
  const [board, setBoard] = useState<Board | null>(null)
  const [game, setGame] = useState(0)
  const [tally, setTally] = useState({ boards: 0, stars: 0 })
  const [help, setHelp] = useState(true)
  useEffect(() => { loadWords().then(d => setDict(d[4])) }, [])

  const deal = (same = false) => {
    if (!dict) return
    if (!same || !board) setBoard(makeBoard(dict, LEVELS[level].size, rule, seeded((Date.now() ^ (Math.random() * 1e9)) >>> 0)))
    setGame(g => g + 1)
  }
  const score = (stars: number) => setTally(t => ({ boards: t.boards + 1, stars: t.stars + stars }))

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Pi cheats" back="/lab" sub="Guess Pi's word. Pi keeps switching to dodge you, but it never lies." action={<HowToBtn onClick={() => setHelp(true)} />} />
      <div className="mb-4 rounded-3xl bg-card p-4 text-sm font-semibold text-body shadow-[0_4px_0_var(--color-side)]">
        Tap any word to <b>preview</b> how a guess would split Pi’s words before you make it. Pi always hides in the pile that’s worst for you. Catch Pi in <b>par</b> guesses for three stars.
      </div>
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        {(Object.keys(LEVELS) as Level[]).map(l => <Chip key={l} on={level === l} onClick={() => setLevel(l)}>{LEVELS[l].label} · {LEVELS[l].size} words</Chip>)}
      </div>
      <div className="mb-5 flex flex-col items-center gap-1">
        <span className="text-xs font-extrabold tracking-widest text-muted">PI COUNTS</span>
        <Segmented value={rule} onChange={setRule} options={[{ v: 'common', label: 'Letters in common' }, { v: 'spot', label: 'Same spot' }]} />
      </div>
      <Btn tone="mint" onClick={() => deal()} disabled={!dict} className="w-full text-2xl">{dict ? 'Play' : 'Loading words…'}</Btn>
      {tally.boards > 0 && <p className="mt-2 text-center text-sm font-bold text-muted">This visit: {tally.boards} caught, {tally.stars} of {tally.boards * 3} stars</p>}
      <div className="mt-6 rounded-3xl bg-card p-4 shadow-[0_4px_0_var(--color-side)]">
        <div className="mb-2 text-xs font-extrabold tracking-widest text-muted">PROPOSED NEW SOUNDS</div>
        <div className="flex flex-wrap gap-2">
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.dodge()}>Pi dodges</Btn>
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.drop(5)}>Words drop out</Btn>
          <Btn tone="lilac" depth={4} className="!px-3 !py-2 text-base" silent onClick={() => proto.cornered()}>Pi cornered</Btn>
        </div>
      </div>
      {board && game > 0 && (
        <Play key={game} board={board} rule={rule} onHelp={() => setHelp(true)} onQuit={() => setGame(0)}
          onNext={s => { score(s); deal() }} onSame={s => { score(s); deal(true) }} />
      )}
      <AnimatePresence>{help && <HowTo<Demo, Target, Step> title="Pi cheats" steps={HOWTO} board={DemoBoard} onClose={() => setHelp(false)} />}</AnimatePresence>
    </div>
  )
}
