import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange, wrongClaimMsg } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Arrows, Counts, GoalStrip, Stage } from '../components/RollPieces'
import RollHowTo from '../components/RollHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { approaches, checks, DIR_WORD, generate, levelKey, LEVELS, roll, RULES, solve, starsFor, xpForBoard, type Board, type Dir, type Level, type Pos } from '../lib/roll'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Roll, the "Tilted" design: a 3D board seen at an angle, the die tipping edge
 * over edge. Press a square next to the die (or an arrow) to see where it would
 * land, let go to roll, or swipe anywhere on the board. The logic, par and the
 * parity rule live in src/lib/roll.ts.
 */

type End = null | 'won' | 'cant'
/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:roll:level'

export default function Roll() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]
  const help = useHowTo('roll')
  const retry = useRetry(board, () => setRound(x => x + 1))

  return (<>
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => deal(level, false)}
      onRestart={() => { markTried('roll'); setRound(x => x + 1) }} retry={retry} onHelp={help.show} paused={help.open}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('roll'); deal(level, false) }}
        info={<span className="whitespace-nowrap">Par {parRange(r.par)}{r.impossible > 0 ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <RollHowTo onClose={help.close} />}</AnimatePresence>
  </>)
}

function Game({ board, level, kicker, onNext, onRestart, retry, onHelp, paused, picker }: {
  board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; paused: boolean; picker: ReactNode
}) {
  const [cur, setCur] = useState<Pos>(board.start)
  const [hist, setHist] = useState<Pos[]>([])
  const [preview, setPreview] = useState<Dir | null>(null)
  const [hint, setHint] = useState(0)
  const [wrongClaim, setWrongClaim] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState<End>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const moves = hist.length

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(moves > 0 && !celebrate)

  const helped = gaveMove(hint)
  const capped = helped || wrongClaim

  function finish(stars: number, how: { par?: boolean; proved?: boolean }) {
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('roll', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: moves, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, ...how })
    setWon({ reward, stars })
  }

  function move(d: Dir) {
    if (end) return
    setPreview(null)
    const next = roll(board, cur, d)
    if (!next) { sfx.bump(); buzz(30); react('oops'); setMsg('That way is blocked.'); return }
    started.current ??= performance.now()
    const before = checks(cur, board.goal), after = checks(next, board.goal)
    const was = +before.square + +before.top + +before.far, now = +after.square + +after.top + +after.far
    setHist(h => [...h, cur]); setCur(next); setMsg('')
    sfx.knock(); buzz(12)
    if (now > was) later(() => sfx.tick(now), 110)
    if (now === 3) {
      const rolls = moves + 1, stars = starsFor(rolls, board.par, capped)
      setEnd('won')
      later(() => finish(stars, { par: board.par !== null && rolls <= board.par && !capped }), 350)
      later(() => setCelebrate(true), 1300)
    }
  }

  const undo = () => {
    if (end || !hist.length) return
    sfx.tap(); setCur(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setPreview(null)
  }

  const claimCant = () => {
    if (end) return
    setPreview(null)
    if (board.par === null) { setEnd('cant'); sfx.correct(); react('aha'); markTried('roll') }
    else {
      sfx.wrong(); buzz(60); react('encourage'); setWrongClaim(true); markTried('roll')
      const left = solve(board, cur)
      setMsg(wrongClaimMsg(left?.length ?? null, 'roll'))
    }
  }

  const nextHint = () => {
    if (end || !moves || hint >= HINT_STEPS) return
    markTried('roll')
    if (hint === 0) { setHint(1); setMsg('Colour the board like a chessboard. Every roll changes the colour under the die and gives it a quarter turn. Watch both.'); return }
    if (hint === 1) { setHint(2); react('aha'); setMsg('Work backwards from gold. The last roll starts on one of the squares beside it, with the number shown there on top.'); return }
    const path = solve(board, cur)
    setHint(3); react('encourage')
    setMsg(path ? `Pi says: roll ${DIR_WORD[path[0]]}.` : "No route reaches the goal from here. Maybe it can't be done?")
  }
  const hintDir = helped && !end ? solve(board, cur)?.[0] ?? null : null

  // Keyboard: arrows or WASD roll, Z undoes. Not while How to play is open: its arrows turn the pages.
  useEffect(() => {
    if (paused) return
    const K: Record<string, Dir> = { ArrowUp: 'N', ArrowDown: 'S', ArrowLeft: 'W', ArrowRight: 'E', w: 'N', s: 'S', a: 'W', d: 'E' }
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea')) return
      const k = K[e.key] ?? K[e.key.toLowerCase()]
      if (k) { e.preventDefault(); move(k) } else if (e.key.toLowerCase() === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={kicker}
      headline={end === 'cant' ? "Can't be done!" : 'Rolled home!'}
      sub={end === 'cant' ? 'The colours and the quarter turns never agree on this board.' : board.par !== null && moves > board.par ? `Par is ${board.par}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next board"
      {...parResult({ moves, par: board.par, stars: won.stars, xp: xpForBoard(level, won.stars), unit: 'roll' }, retry)}
      tiles={<>
        <PopTile label="ROLLS" tone="sun">{end === 'cant' ? '–' : moves}</PopTile>
        <PopTile label="PAR" tone="sky">{board.par ?? '–'}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>} />
  )

  const shown = preview ? roll(board, cur, preview) ?? cur : cur

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Roll" sub="Roll the die onto gold with the right numbers showing." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <GoalStrip board={board} shown={shown} previewing={!!preview} moves={moves} onRestart={() => { sfx.tap(); onRestart() }} />

      <div className="mt-3">
        <Stage board={board} cur={cur} preview={preview} done={!!end} chess={end === 'cant' || hint >= 1} hintDir={hintDir} from={hint >= 2 && !end ? approaches(board) : undefined} onPreview={setPreview} onMove={move} />
      </div>

      <div className="mt-2 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (moves === 0 ? 'Press a square next to the die, or swipe the board.' : end === 'won' ? 'Rolled home!' : 'Keep an eye on the three ticks.')}
        </p>
      </div>

      <AnimatePresence mode="wait">
        {end === 'cant'
          ? <motion.div key="proof" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
              <Proof board={board} onCollect={() => { finish(starsFor(0, null, capped), { proved: true }); later(() => setCelebrate(true), 50) }} />
            </motion.div>
          : <motion.div key="play" exit={{ opacity: 0 }}>
              <Arrows disabled={!!end} onPreview={setPreview} onMove={move} />
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves || !!end} onClick={undo}>Undo</Btn>
                <HintBtn step={hint} ready={moves > 0} unit="roll" onHint={nextHint} disabled={!!end} />
                <CantBtn className="col-span-2" disabled={!!end || wrongClaim} onClick={claimCant} />
              </div>
            </motion.div>}
      </AnimatePresence>

      <Strategy mode="roll">
        <p className="mt-2 font-semibold leading-relaxed text-body">Colour the board like a chessboard. Every roll moves the die to the other colour, so the number of rolls to reach the gold square is always even or always odd, whatever route you take.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Every roll is also a quarter turn of the die. Turning the start die into the goal die always takes an even number of quarter turns, or always an odd number. When the two counts disagree, no route exists: press "Can't be done". When they agree, plan the turns before the route: two rolls the same way turn the die upside down, so you can fix the top number and then walk it home.</p>
      </Strategy>
    </div>
  )
}

/** The reveal for a correct "Can't be done": the two counts, side by side. */
function Proof({ board, onCollect }: { board: Board; onCollect: () => void }) {
  return (
    <Card className="mt-3 text-center">
      <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
      <Counts board={board} />
      <p className="mx-auto mt-3 max-w-[34ch] font-semibold text-body">Every roll adds one to both counts, so they can never end up one even and one odd. No route exists, however you roll.</p>
      <Btn onClick={onCollect} className="mt-4 min-w-48">Collect stars</Btn>
    </Card>
  )
}
