import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Btn, Card, Chip, PageTitle } from '../components/ui'
import { HoldBtn, LevelBar } from '../components/PuzzleKit'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import Strategy from '../components/Strategy'
import { HowToBtn, useHowTo } from '../components/HowTo'
import MinesHowTo from '../components/MinesHowTo'
import { Cell, FUSE, Hearts, hintText, Pennant, stepText, TWIST, TwistCard, type CellView, type Hint } from '../components/MinesPieces'
import {
  flood, generate, HEARTS, isForced, levelKey, LEVELS, nbrs, nextStep, numbers, solve, starsFor, TWISTS, twistBreaks, xpForBoard,
  type Board, type Ctx, type Level, type Step, type Twist,
} from '../lib/mines'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useShared } from '../components/shared'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Mines: a Minesweeper where every board can be finished by logic alone, in
 * the Candy tiles look. The board maker, the solver and the scoring live in
 * src/lib/mines.ts; the tiles and pictures in components/MinesPieces.tsx.
 *
 * A wrong dig pops a candy bomb and costs a heart (3 per board); the board
 * carries on until they run out. Opening a cell that couldn't be proved yet is
 * a lucky guess and caps the stars at 2, as does the hint's last step.
 */

const LEVEL_KEY = 'mathme:mines:level'
const TWIST_KEY = 'mathme:mines:twist'
/** Seconds between bombs turning to candy on a win. */
const CANDY_GAP = 0.09

export default function Mines() {
  const shared = useShared('mines')
  const [run, setRun] = useState(() => {
    if (shared) return { level: shared.level, twist: shared.board.twist, board: shared.board, n: 1 }
    const level = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS), twist = loadPref<Twist>(TWIST_KEY, 'touch', TWISTS)
    return { level, twist, board: generate(level, twist), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (level: Level, twist: Twist, fresh: boolean) => {
    savePref(LEVEL_KEY, level); savePref(TWIST_KEY, twist)
    setRun(e => ({ level, twist, board: generate(level, twist, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, twist, board, n } = run
  const help = useHowTo('mines')

  return <>
    <Game key={round} board={board} level={level} kicker={shared?.kicker ?? `${level.toUpperCase()} · BOARD ${n}`} onHelp={help.show} again={!!shared && round > 0}
      onNext={shared?.leave ?? (() => deal(level, twist, false))} onRetry={() => { markTried('mines'); setRound(r => r + 1) }}
      picker={shared?.strip ?? <>
        <LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, twist, true)} tone="pink" onNew={() => deal(level, twist, false)}
          info={<span>{board.w}×{board.h} · {board.total} candy bombs · no guessing needed</span>} />
        {level !== 'Easy' && <div className="mb-3 flex flex-wrap justify-center gap-1.5">
          {TWISTS.map(t => <Chip key={t} on={twist === t} tone="pink" onClick={() => deal(level, t, true)}>{TWIST[t].name}</Chip>)}
        </div>}
      </>} />
    <AnimatePresence>{help.open && <MinesHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

interface G {
  k: Int8Array; flags: boolean[]; hearts: number; booms: number[]
  guesses: number; hint: Hint | null; hintCap: boolean; phase: 'play' | 'won' | 'lost'
  wave: Record<number, number>; streak: number; best: number; dug: number | null; lucky: number | null
}
type Moment = 'dig' | 'ripple' | 'boom' | 'guess' | 'flag' | 'unflag' | 'won' | 'lost' | 'streak' | null

function fresh(b: Board): G {
  const k = new Int8Array(b.w * b.h).fill(-1), wave: Record<number, number> = {}
  for (const [x, d] of flood(b, k, b.open)) wave[x] = d
  return { k, flags: Array(b.w * b.h).fill(false), hearts: HEARTS, booms: [], guesses: 0, hint: null, hintCap: false, phase: 'play', wave, streak: 0, best: 0, dug: null, lucky: null }
}

/** `again`: a second go at a shared board. The bombs seen the first time are known, so it is worth 2 stars at most. */
function Game({ board: b, level, kicker, again, onNext, onRetry, onHelp, picker }: {
  board: Board; level: Level; kicker: string; again: boolean; onNext: () => void; onRetry: () => void; onHelp: () => void; picker: ReactNode
}) {
  const shared = useShared('mines')
  const [nums] = useState(() => numbers(b))
  const ctx: Ctx = { w: b.w, h: b.h, nums, twist: b.twist, total: b.total }
  const N = nbrs(b.w, b.h)
  const order = b.mines.flatMap((m, i) => (m ? [i] : []))
  const totalCandy = order.length * CANDY_GAP + 0.3

  const [g, setG] = useState<G>(() => fresh(b))
  const [moment, setMoment] = useState<{ m: Moment; n: number }>({ m: null, n: 0 })
  const fire = (m: Moment) => setMoment(x => ({ m, n: x.n + 1 }))
  const [mode, setMode] = useState<'dig' | 'flag'>('dig')
  const [acted, setActed] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  const [proof, setProof] = useState<{ chain: Step[]; i: number } | null>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi(g.phase === 'play' && g.hearts === 1 ? 'nervous' : 'focus')
  const shake = useAnimationControls()
  const reduce = useReducedMotion()
  const started = useRef(Date.now())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(acted && !celebrate)

  const marked = (s: G, j: number) => s.flags[j] || s.k[j] === 1
  const leftOf = (s: G, i: number) => nums[i] - N[i].filter(j => marked(s, j)).length
  const solvedAll = (s: G) => b.mines.every((m, i) => m || s.k[i] === 0)

  function win(next: G) {
    next.phase = 'won'; next.flags = b.mines.slice()
    setG(next); sfx.win(); sfx.minesCandy(order.length, CANDY_GAP)
    later(() => blast(1), totalCandy * 1000)
    fire('won')
    const stars = starsFor(next.booms.length, next.guesses > 0 || next.hintCap || again)
    const tag = levelKey(level, b.twist)
    const newBest = setBest(tag, stars)
    const ms = Date.now() - started.current
    const reward = completeOther('mines', {
      paid: shared?.paid, correct: 1, attempted: 1, durationMs: ms, score: stars, xp: xpForBoard(level, stars),
      bestCombo: next.best, tag, stars, helped: next.guesses > 0 || next.hintCap,
    })
    shared?.finish({ stars, ms }, xpForBoard(level, stars))
    setWon({ reward, stars, newBest })
  }
  function openMany(cells: number[], kind: 'dig' | 'chord') {
    const k = new Int8Array(g.k), flags = g.flags.slice(), wave: Record<number, number> = {}
    let rings = 0
    const guess = cells.some(j => !isForced(ctx, g.k, j, false))
    for (const j of cells) for (const [x, d] of flood(b, k, j)) { wave[x] = d; flags[x] = false; rings = Math.max(rings, d) }
    const streak = guess ? 0 : g.streak + 1
    const next: G = {
      ...g, k, flags, wave, streak, best: Math.max(g.best, streak), guesses: g.guesses + (guess ? 1 : 0),
      dug: kind === 'dig' ? cells[0] : null, lucky: guess ? cells[0] : null,
      hint: g.hint && g.hint.step.cells.some(c => k[c] === -1) ? g.hint : null,
    }
    if (solvedAll(next)) { win(next); return }
    setG(next)
    if (guess) { sfx.minesHmm(); fire('guess'); return }
    if (rings > 0 || kind === 'chord') sfx.minesRipple(rings + 2); else sfx.minesDig()
    if (streak >= 3) sfx.correct(streak - 3)
    fire(streak > 0 && streak % 5 === 0 ? 'streak' : rings > 0 ? 'ripple' : 'dig')
  }
  function dig(i: number) {
    if (g.phase !== 'play' || g.k[i] !== -1 || g.flags[i]) return
    setActed(true)
    if (b.mines[i]) {
      const k = new Int8Array(g.k); k[i] = 1
      const hearts = g.hearts - 1, lost = hearts <= 0
      setG({ ...g, k, hearts, booms: [...g.booms, i], hint: null, streak: 0, phase: lost ? 'lost' : 'play', dug: null, lucky: null })
      sfx.minesBomb(); later(() => buzz(140), FUSE * 1000)
      if (lost) markTried('mines')
      fire(lost ? 'lost' : 'boom')
      return
    }
    openMany([i], 'dig')
  }
  function flag(i: number) {
    if (g.phase !== 'play' || g.k[i] !== -1) return
    setActed(true)
    const flags = g.flags.slice(); flags[i] = !flags[i]
    setG({ ...g, flags, dug: null, lucky: null })
    if (flags[i]) { sfx.minesFlag(); fire('flag') } else { sfx.minesUnflag(); fire('unflag') }
  }
  /** Tap a finished number: open every unflagged cell around it. A wrong flag there means a bomb pops. */
  function chord(i: number) {
    if (g.phase !== 'play' || g.k[i] !== 0 || leftOf(g, i) !== 0) return false
    const todo = N[i].filter(j => g.k[j] === -1 && !g.flags[j])
    if (!todo.length) return false
    const bad = todo.find(j => b.mines[j])
    if (bad !== undefined) dig(bad); else openMany(todo, 'chord')
    return true
  }
  /** Three steps on one deduction: a nudge, where to look, then the answer (which caps the stars). */
  function hint() {
    if (g.phase !== 'play') return
    markTried('mines')
    if (g.hint && g.hint.step.cells.some(c => g.k[c] === -1)) {
      const lv = Math.min(3, g.hint.level + 1) as 1 | 2 | 3
      setG({ ...g, hint: { step: g.hint.step, level: lv }, hintCap: g.hintCap || lv === 3 })
      return
    }
    const step = nextStep(ctx, g.k)
    if (step) setG({ ...g, hint: { step, level: 1 } })
  }

  useEffect(() => {
    const m = moment.m
    const boom = () => { if (!reduce) void shake.start({ x: [0, -9, 9, -6, 6, -3, 0], y: [0, 4, -4, 2, 0], transition: { delay: FUSE, duration: 0.4 } }) }
    if (m === 'boom') { boom(); later(() => react('oops'), FUSE * 1000); setNote('POP! That was a candy bomb, and logic could have found it. One heart gone; the board carries on.') }
    if (m === 'lost') { boom(); later(() => react('deflated'), FUSE * 1000); setNote('Out of hearts. Replay the proof to see how each bomb could be found.') }
    if (m === 'guess') { react('shrug'); setNote("Lucky! That one couldn't be proved yet, so this board tops out at 2 stars.") }
    if (m === 'ripple') { react('correct'); setNote(null) }
    if (m === 'streak') { react(g.streak >= 10 ? 'starstruck' : 'cheer'); setNote(null) }
    if (m === 'won') { later(() => react('party'), 300); setNote(null) }
    if (m === 'dig' || m === 'flag' || m === 'unflag') setNote(null)
  }, [moment.n]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!proof || proof.i >= proof.chain.length - 1) return
    const t = window.setTimeout(() => setProof(p => (p ? { ...p, i: p.i + 1 } : p)), reduce ? 1400 : 900)
    return () => clearTimeout(t)
  }, [proof, reduce])
  useEffect(() => { if (proof) sfx.plink(proof.i) }, [proof?.i]) // eslint-disable-line react-hooks/exhaustive-deps
  const startProof = () => { const chain = solve(b); if (chain?.length) setProof({ chain, i: 0 }) }

  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} kicker={kicker} headline="All candy!"
      sub={won.newBest ? `New best on ${level}${level === 'Easy' ? '' : `, ${TWIST[b.twist].name}`}` : g.booms.length ? 'Can you clear one without a single pop?' : 'Not a single pop'}
      onAgain={onNext} againLabel="Next board"
      tiles={<>
        <PopTile label="POPS" tone="sun">{g.booms.length}</PopTile>
        <PopTile label="STREAK" tone="sky">{g.best}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>} />
  )

  const allMarked = g.flags.map((f, i) => f || g.k[i] === 1)
  const breaks = twistBreaks(b, allMarked)
  const bombsLeft = b.total - g.flags.filter((f, i) => f && g.k[i] === -1).length - g.booms.length

  const hl = new Map<number, CellView['role']>(), pnum = new Map<number, number>()
  if (proof) {
    const s = proof.chain[proof.i]
    s.why.forEach(c => hl.set(c, 'why')); s.cells.forEach(c => hl.set(c, s.mine ? 'mine' : 'safe'))
    proof.chain.slice(0, proof.i + 1).forEach((st, n) => st.cells.forEach(c => { if (!pnum.has(c)) pnum.set(c, n + 1) }))
  } else if (g.hint) {
    if (g.hint.level >= 2) g.hint.step.why.forEach(c => hl.set(c, 'why'))
    if (g.hint.level === 3) g.hint.step.cells.forEach(c => hl.set(c, g.hint!.step.mine ? 'mine' : 'safe'))
  }
  const near = new Set(hover != null && g.k[hover] === 0 ? N[hover] : [])
  const lastBoom = g.booms.length ? g.booms[g.booms.length - 1] : null
  const tapCell = (i: number, primary: boolean) => { if ((mode === 'flag') === primary) flag(i); else dig(i) }
  const stars = starsFor(g.booms.length, g.guesses > 0 || g.hintCap || again)

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Mines" sub="Find every candy bomb. No guessing needed." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <TwistCard twist={b.twist} bad={breaks.size > 0} />

      <div className="mb-2 mt-3 flex items-center justify-between gap-2 text-sm font-bold text-muted">
        <Hearts n={g.hearts} />
        <span className="flex items-center gap-1" aria-live="polite">
          <motion.span key={bombsLeft} className="num inline-block text-ink" initial={reduce ? false : { scale: 1.6, color: '#ff6b6b' }} animate={{ scale: 1, color: 'var(--color-ink)' }}>{bombsLeft}</motion.span> bombs left
        </span>
        {!shared && <button type="button" aria-label="Restart this board" onClick={() => { sfx.tap(); onRetry() }} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>}
      </div>

      <div className="relative mx-auto w-full max-w-[400px]">
        <AnimatePresence>{g.streak >= 3 && g.phase === 'play' && <motion.span key={g.streak} className="absolute -top-4 right-0 z-40 rounded-full bg-sun px-2.5 py-0.5 font-display text-sm font-bold text-deep shadow-[0_3px_0_#d99a00]"
          initial={{ scale: 0, rotate: -15, y: 8 }} animate={{ scale: [0, 1.4, 1], rotate: 0, y: 0 }} exit={{ scale: 0, opacity: 0 }} transition={{ duration: 0.35 }}>Sweet ×{g.streak}</motion.span>}</AnimatePresence>
        <motion.div animate={shake} role="grid" aria-label={`Mines board, ${b.w} by ${b.h}`} className="relative grid gap-1.5 rounded-3xl bg-line p-2 shadow-[inset_0_3px_0_rgba(42,31,92,.08)]" style={{ gridTemplateColumns: `repeat(${b.w}, minmax(0, 1fr))` }}>
          {b.mines.map((m, i) => {
            const k = g.k[i], x = i % b.w, y = (i / b.w) | 0
            const state: CellView['state'] = k === 0 ? 'open' : k === 1 ? 'boom' : g.phase === 'won' && m ? 'candy' : g.flags[i] ? 'flag' : g.phase === 'lost' && m ? 'mine' : 'closed'
            const left = leftOf(g, i)
            let jolt: CellView['jolt'] = null
            if (lastBoom != null && i !== lastBoom) {
              const bx = lastBoom % b.w, by = (lastBoom / b.w) | 0, dist = Math.max(Math.abs(x - bx), Math.abs(y - by))
              if (dist <= 2 && !reduce) { const len = Math.hypot(x - bx, y - by), push = dist === 1 ? 9 : 4; jolt = { dx: ((x - bx) / len) * push, dy: ((y - by) / len) * push, key: g.booms.length } }
            }
            const v: CellView = {
              i, x, y, w: b.w, h: b.h, state, n: nums[i],
              delay: reduce ? 0 : Math.min(g.wave[i] ?? 0, 12) * 0.035, deal: reduce ? 0 : (x + y) * 0.03,
              reveal: reduce ? 0 : state === 'candy' ? 0.3 + order.indexOf(i) * CANDY_GAP : state === 'mine' ? FUSE + 0.3 + order.indexOf(i) * 0.08 : 0,
              hop: g.phase === 'won' && k === 0 && !reduce ? totalCandy + (x + y) * 0.04 : null,
              role: hl.get(i) ?? null, proofNum: pnum.get(i) ?? null,
              done: k === 0 && nums[i] > 0 && left === 0,
              canChord: g.phase === 'play' && k === 0 && nums[i] > 0 && left === 0 && N[i].some(j => g.k[j] === -1 && !g.flags[j]),
              bad: breaks.has(i) && state === 'flag', near: near.has(i) && (state === 'closed' || state === 'flag'), dug: g.dug === i, lucky: g.lucky === i, jolt,
            }
            return <Cell key={i} v={v} a={{ tap: () => tapCell(i, true), long: () => tapCell(i, false), flagKey: () => flag(i), hover: on => setHover(h => (on ? i : h === i ? null : h)), chord: () => chord(i) }} />
          })}
          {/* An idle shine that sweeps across the board now and then. */}
          {!reduce && g.phase === 'play' && <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl"><motion.span className="absolute inset-y-0 w-1/4 -skew-x-12 bg-gradient-to-r from-transparent via-white/25 to-transparent"
            initial={{ left: '-30%' }} animate={{ left: '120%' }} transition={{ delay: 0.8, duration: 1.1, repeat: Infinity, repeatDelay: 5, ease: 'easeInOut' }} /></span>}
        </motion.div>
      </div>

      <div className="mt-3 flex items-start gap-3">
        <Mascot {...pi} size={72} />
        <div className="min-h-[72px] flex-1" aria-live="polite">
          <AnimatePresence mode="wait">
            {proof ? <motion.p key={`p${proof.i}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl bg-card p-3 text-sm font-semibold text-body shadow-[0_3px_0_var(--color-side)]">
              <span className="font-display font-bold text-ink">Step {proof.i + 1} of {proof.chain.length}. </span>{stepText(proof.chain[proof.i], b.twist)}
            </motion.p>
              : note ? <motion.p key={note} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ delay: moment.m === 'boom' || moment.m === 'lost' ? FUSE : 0 }} className="rounded-2xl bg-card p-3 text-sm font-semibold text-body shadow-[0_3px_0_var(--color-side)]">{note}</motion.p>
              : g.hint ? <motion.p key={`h${g.hint.level}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl bg-sun/30 p-3 text-sm font-semibold text-body">{hintText(g.hint, b.twist)}</motion.p>
              : <motion.p key="tip" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="p-3 text-sm font-semibold text-muted">
                Tap to {mode === 'dig' ? 'dig' : 'flag'}; hold (or right-click, or F) for the other. Point at a number to see its cells; tap a finished one to open the rest.
              </motion.p>}
          </AnimatePresence>
        </div>
      </div>

      {g.phase === 'play' ? (
        <div className="mt-3 flex items-center gap-2">
          <div className="flex rounded-2xl bg-soft p-1" role="radiogroup" aria-label="What a tap does">
            {(['dig', 'flag'] as const).map(m => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => setMode(m)} className="relative min-h-11 px-4 font-display font-bold text-ink">
              {mode === m && <motion.span layoutId="mines-mode" className="absolute inset-0 rounded-xl bg-pink shadow-[0_3px_0_#d65a8a]" transition={{ type: 'spring', stiffness: 600, damping: 32 }} />}
              <span className="relative flex items-center gap-1.5">{m === 'dig' ? <span className="inline-block size-3.5 rounded-sm bg-current opacity-70" /> : <Pennant size={16} />}{m === 'dig' ? 'Dig' : 'Flag'}</span>
            </button>)}
          </div>
          <HoldBtn onDone={hint}>{g.hint ? (g.hint.level === 3 ? 'Hint shown' : g.hint.level === 2 ? 'Hold: answer (max 2 stars)' : 'Hold: more help') : 'Hold for a hint'}</HoldBtn>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: reduce ? 0 : g.phase === 'won' ? totalCandy + 0.3 : FUSE + 0.8, type: 'spring', stiffness: 400, damping: 26 }}>
          <Card className="mt-3 text-center">
            <p className="font-display text-2xl font-bold text-ink">{g.phase === 'won' ? 'All bombs turned to candy!' : 'Out of hearts'}</p>
            {g.phase === 'won' && <div className="my-2 flex justify-center gap-1">{[0, 1, 2].map(s => (
              <motion.span key={s} initial={reduce ? false : { scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: reduce ? 0 : totalCandy + 0.5 + s * 0.15, type: 'spring', stiffness: 500, damping: 14 }}>
                <Icon name="star" size={34} className={s < stars ? 'text-sun' : 'text-line'} fill="currentColor" />
              </motion.span>))}</div>}
            <p className="mb-3 text-sm font-semibold text-muted">
              {g.phase === 'won'
                ? `${g.booms.length} ${g.booms.length === 1 ? 'pop' : 'pops'} · ${g.guesses} lucky ${g.guesses === 1 ? 'guess' : 'guesses'} · best streak ${g.best}${g.hintCap ? ' · hint used' : ''}`
                : 'Every bomb could be found by logic. See how:'}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Btn tone="sun" onClick={startProof}>Replay the proof</Btn>
              {g.phase === 'won' ? <Btn tone="pink" onClick={() => setCelebrate(true)}>Collect stars</Btn> : <>
                <Btn tone="white" onClick={onRetry}>{shared ? 'Try again (max 2 stars)' : 'Try again'}</Btn>
                {!shared && <Btn tone="pink" onClick={onNext}>New board</Btn>}
              </>}
            </div>
          </Card>
        </motion.div>
      )}

      <Strategy mode="mines">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start where a number is already done: if a 1 touches a flag, every other cell around it is safe. Then look for two numbers side by side. The cells they share can't hold more mines than either number allows, and what's left over has to go somewhere.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">When you're stuck, pick a hidden cell and ask "what if this were a mine?" Follow it: if some number, the mine count or the twist can no longer be true, the cell is safe. On twist boards the rule card is a clue like any number, and every board needs it at least once.</p>
      </Strategy>
    </div>
  )
}
