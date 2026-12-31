import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { CantBtn } from '../components/PuzzleKit'
import TargetTable from '../components/TargetTable'
import TargetHowTo from '../components/TargetHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { closest, deal, fracText, WAYS } from '../lib/target'
import { doStep, stepsOf, TargetHand, tidy } from '../lib/targetHand'
import { setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { formatMs } from '../lib/dates'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Make 24: four numbers of dough on a baker's table, squashed together two at a
 * time, and Pi's scale rings when they weigh 24. The sums are in
 * src/lib/target.ts, how a hand is played in src/lib/targetHand.ts, and the
 * table in src/components/TargetTable.tsx.
 */

/** Solving a puzzle earns more XP the faster you are, and more for a longer streak. */
const xpForSolve = (ms: number, streak: number) => 40 + Math.max(0, 40 - Math.floor(ms / 3000)) + 10 * Math.min(streak, 5)
/** How long the 24 dances to the bell before the results. A tap skips it. */
const PARTY_MS = 2300
/** Pi's pace when it shows you one. */
const SHOW_MS = 1250

type Puzzle = ReturnType<typeof deal>
/** What a hand came to. `sum` is how you made 24, or null for a right "Can't be done". */
interface Won { ms: number; reward: Reward; sum: string | null; streak: number }

export default function Target() {
  const d = useData(), help = useHowTo('target')
  const [max, setMax] = useState(9), [round, setRound] = useState(0), [streak, setStreak] = useState(0), [puzzle, setPuzzle] = useState<Puzzle>(() => deal(Math.random, 9)), [won, setWon] = useState<Won | null>(null)
  const fresh = (m = max) => { setPuzzle(deal(Math.random, m)); setRound(r => r + 1); setWon(null) }
  if (won) return <Results puzzle={puzzle} won={won} best={Math.max(d.best['target-streak'] ?? 0, won.streak)} onNext={() => { fresh() }} />
  return (
    <div className="mx-auto max-w-xl">
      <AnimatePresence>{help.open && <TargetHowTo onClose={help.close} />}</AnimatePresence>
      <PageTitle title="Make 24" sub="Make 24 from all four, if you can." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={max} onChange={v => { setMax(v); fresh(v) }} options={[{ v: 9, label: '1–9' }, { v: 13, label: '1–13 hard' }]} />
        <span className="flex items-center gap-1 rounded-full bg-card px-3 py-1 font-bold shadow-[0_3px_0_var(--color-side)]"><Icon name="flame" size={18} className="text-orange-d" fill="currentColor" weight={0} /> <span className="num">{streak}</span> <span className="text-muted">· best {d.best['target-streak'] ?? 0}</span></span>
      </div>
      <Hand key={round} puzzle={puzzle} streak={streak} held={help.open} onStreak={setStreak} onWon={setWon} onNext={() => { fresh() }} />
      <Strategy mode="target">
        <p className="mt-2 font-semibold leading-relaxed text-body">Work backwards from 24. It is 3 × 8, 4 × 6, 2 × 12, 25 − 1 or 48 ÷ 2. Look for two numbers that make one of those factors, then check whether the other two make its partner. With 6, 6, 2, 3: 2 + 3 = 5, and 6 × 5 = 30, which is 6 too many, so 6 × (2 + 3) − 6 = 24.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Some puzzles need a fraction on the way. 3, 3, 8, 8 has no whole-number route, but 8 ÷ 3 = 8/3, then 3 − 8/3 = 1/3, and 8 ÷ 1/3 = 24. When you're stuck, ask which division could make a small fraction.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">About one hand in four from 1–13 (fewer from 1–9) can't make 24 at all, like 1, 1, 1, 1. Tap Can't be done when you're sure: a right call keeps your streak going, a wrong one ends it. Before you call it, try a fraction: those hands are the ones that fool people.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">On a keyboard you can type a join: 8 / 3 squashes the 8 and the 3. Backspace takes it back.</p>
      </Strategy>
    </div>
  )
}

function Hand({ puzzle, streak, held, onStreak, onWon, onNext }: { puzzle: Puzzle; streak: number; held: boolean; onStreak: (n: number) => void; onWon: (w: Won) => void; onNext: () => void }) {
  const [hand] = useState(() => new TargetHand(puzzle.nums)), [, redraw] = useState(0), [begun, setBegun] = useState(false)
  const [solved, setSolved] = useState<Won | null>(null)
  // A wrong "Can't be done" spends the button and ends the streak: it costs more than a wrong sum, so it can't be guessed.
  const [wrongClaim, setWrongClaim] = useState(false), [told, setTold] = useState(false), [shown, setShown] = useState(false), [weighed, setWeighed] = useState(false)
  const startedAt = useRef(performance.now())
  useImmersive(begun)

  /** It counts the moment it's made, however soon you leave. */
  const finish = (proved: boolean) => {
    const ms = performance.now() - startedAt.current, n = streak + 1
    onStreak(n); setBest('target-streak', n)
    const reward = completeOther('target', { correct: 1, attempted: 1, durationMs: ms, score: 1, xp: xpForSolve(ms, n), bestCombo: n, tag: puzzle.nums.join(','), ...(proved ? { proved: true } : { helped: wrongClaim }) })
    setSolved({ ms, reward, sum: proved ? null : tidy(hand.lumps[0].expr, puzzle.nums), streak: n })
  }
  const hear = useRef<Parameters<TargetHand['on']>[0]>(() => {})
  useEffect(() => {
    hear.current = e => {
      redraw(n => n + 1)
      if (e.kind === 'ask') { setBegun(true); setTold(true) } else if (e.kind === 'join' || e.kind === 'undo') setWeighed(false)
      if (hand.watching || solved) return
      if (e.kind === 'proved') finish(true); else if (e.kind === 'join' && hand.hit) finish(false)
    }
  })
  useEffect(() => hand.on(e => { hear.current(e) }), [hand])

  const claimCant = () => {
    if (hand.over || shown || wrongClaim) return
    if (puzzle.kind === 'impossible') { hand.prove(closest(puzzle.nums)); return }
    sfx.wrong(); buzz(60); setWrongClaim(true); setTold(false); onStreak(0); hand.never(); hand.wrong()
  }
  const giveUp = () => {
    if (hand.over || shown) return
    setShown(true); onStreak(0); sfx.wrong(); hand.watching = true
    completeOther('target', { correct: 0, attempted: 1, durationMs: performance.now() - startedAt.current, score: 0, xp: 0 })
    if (puzzle.solution === null) hand.prove(closest(puzzle.nums)); else hand.reset()
    redraw(n => n + 1)
  }
  // Pi makes the same joins you would.
  useEffect(() => {
    if (!shown || held || puzzle.solution === null) return
    const steps = stepsOf(puzzle.solution, puzzle.nums), id = window.setInterval(() => { const s = steps[hand.past.length]; if (!s || !doStep(hand, s)) clearInterval(id) }, SHOW_MS)
    return () => { clearInterval(id) }
  }, [shown, held, hand, puzzle])
  const over = weighed ? solved : null
  useEffect(() => { if (!over) return; const t = window.setTimeout(() => { onWon(over) }, PARTY_MS); return () => { clearTimeout(t) } }, [over, onWon])

  const near = puzzle.kind === 'impossible' ? fracText(closest(puzzle.nums)) : null, trap = puzzle.kind === 'trap'
  const aside = shown && weighed ? (
    <p className="rounded-2xl bg-sun/30 p-3 text-center font-bold">
      {puzzle.solution === null ? <>This one can't be done! Pi checked all {WAYS.toLocaleString('en')} ways to write it, and the closest any gets is <span className="num text-violet-d">{near}</span>.</>
        : <>One way: <span className="num text-violet-d">{puzzle.solution} = 24</span>{trap && <> · a fraction trap: it only works through a fraction</>}</>}
    </p>
  ) : wrongClaim && !told && !shown ? (
    <motion.p initial={{ y: 6, scale: 0.96 }} animate={{ y: 0, scale: 1 }} role="status" className="rounded-2xl bg-coral-l p-3 text-center text-sm font-bold">It can be done, so your streak starts over. Keep looking: does a division make a handy fraction?</motion.p>
  ) : undefined
  return (
    <div>
      <TargetTable hand={hand} held={held} locked={shown || !!solved} aside={aside} onWeighed={() => { setWeighed(true) }} onTap={over ? () => { onWon(over) } : undefined} />
      <div className="flex gap-2.5">
        {shown ? <Btn tone="violet" onClick={onNext} className="flex-1" autoFocus>Next puzzle</Btn> : <>
          <Btn tone="white" depth={5} className="flex-1 !px-1 text-[15px]" disabled={!!solved || (!hand.past.length && !hand.ask)} onClick={() => { hand.undo() }}>Undo</Btn>
          <CantBtn className="flex-1 whitespace-nowrap !px-1 !text-[15px]" disabled={wrongClaim || !!solved} onClick={claimCant} />
          <Btn tone="white" depth={5} className="flex-1 whitespace-nowrap !px-1 text-[15px]" disabled={!!solved} onClick={giveUp}>Show me</Btn>
        </>}
      </div>
    </div>
  )
}

function Results({ puzzle, won: { ms, reward, sum, streak }, best, onNext }: { puzzle: Puzzle; won: Won; best: number; onNext: () => void }) {
  const row = streak > 1 ? ` ${streak} in a row!` : '', trap = puzzle.kind === 'trap'
  return (
    <Celebrate rang reward={reward}
      kicker={sum === null ? `${puzzle.nums.join(' ')} · NO WAY TO 24` : trap ? `FRACTION TRAP · ${sum} = 24` : `${sum} = 24`}
      headline={sum === null ? "Can't be done!" : 'Solved!'}
      sub={sum === null ? `Right! Pi checked all ${WAYS.toLocaleString('en')} ways to write them, and the closest any gets is ${fracText(closest(puzzle.nums))}.${row}`
        : trap ? `This hand only works through a fraction: whole numbers alone can't do it.${row}`
        : row ? row.trim() : 'Nice thinking.'}
      onAgain={onNext} againLabel="Next puzzle"
      tiles={<>
        <PopTile label="TIME" tone="sky">{formatMs(ms)}</PopTile>
        <PopTile label="STREAK" tone="orange">{streak}</PopTile>
        <PopTile label="BEST" tone="sun">{best}</PopTile>
      </>} />
  )
}
