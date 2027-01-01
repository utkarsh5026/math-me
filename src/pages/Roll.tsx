import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange, wrongClaimMsg } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Arrows, Counts, GoalStrip } from '../components/RollPieces'
import RollStage from '../components/RollStage'
import type { Aids, RollShow, Tell } from '../components/rollShow'
import { useRollTalk } from '../components/useRollTalk'
import RollHowTo from '../components/RollHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { approaches, checks, DIR_WORD, far, generate, levelKey, LEVELS, roll, RULES, solve, starsFor, top, xpForBoard, type Board, type Dir, type Level } from '../lib/roll'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'

/**
 * Roll: a stuffed felt die in an open sewing basket, and Pi, who pushes it. Press a
 * square next to the die (or an arrow) to see where it would land, let go to
 * roll, or swipe anywhere on the board. The logic, par and the parity rule
 * live in src/lib/roll.ts; what a roll looks like is in
 * src/components/rollShow.ts, which plays it and tells this page. What Pi says
 * is in src/lib/rollTalk.ts.
 */

type End = null | 'won' | 'cant'
/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:roll:level'
/** How long the die sits shining, with Pi dancing on it, before the results, in ms. A tap skips it. */
const SHINE_MS = 2100

export default function Roll() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1, skin: Math.floor(Math.random() * 6) }
  })
  const [round, setRound] = useState(0)
  /** The board last played on: seeing it again skips the entrance. */
  const seen = useRef<Board | null>(null)
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1, skin: e.skin + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, r = RULES[level]
  const help = useHowTo('roll')
  const quick = seen.current === board
  useEffect(() => { seen.current = board }, [board, round])
  const retry = useRetry(board, () => setRound(x => x + 1))

  return (<>
    <Game key={round} board={board} level={level} skin={run.skin} quick={quick} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => deal(level, false)}
      onRestart={() => { markTried('roll'); setRound(x => x + 1) }} retry={retry} onHelp={help.show} paused={help.open}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} onNew={() => { markTried('roll'); deal(level, false) }}
        info={<span className="whitespace-nowrap">Par {parRange(r.par)}{r.impossible > 0 ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <RollHowTo onClose={help.close} />}</AnimatePresence>
  </>)
}

function Game({ board, level, skin, quick, kicker, onNext, onRestart, retry, onHelp, paused, picker }: {
  board: Board; level: Level; skin: number; quick: boolean; kicker: string; onNext: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; paused: boolean; picker: ReactNode
}) {
  const reduce = !!useReducedMotion()
  const show = useRef<RollShow | null>(null)
  const [{ cur, moves }, setNow] = useState({ cur: board.start, moves: 0 })
  const [preview, setPreview] = useState<Dir | null>(null)
  const [hint, setHint] = useState(0)
  const [wrongClaim, setWrongClaim] = useState(false)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState<End>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const { said, say, chat, hush } = useRollTalk(), quietFor = useRef(3)
  // Pi says hello once the die has landed.
  const first = useRef(quick)
  useEffect(() => { if (!paused && !show.current?.hist.length) { say(first.current ? 'again' : 'open', first.current ? 500 : 1300); return hush } }, [paused, say, hush])

  const started = useRef<number | null>(null)
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const results = (ms: number) => { timer.current = window.setTimeout(() => setCelebrate(true), ms) }
  /** The die has dropped in: from here a tap goes straight on to the results, and an eager one before it doesn't. */
  const over = useRef(false)
  useImmersive(moves > 0 && !celebrate)

  const helped = gaveMove(hint)
  const capped = helped || wrongClaim

  function finish(rolls: number, stars: number, how: { par?: boolean; proved?: boolean }) {
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('roll', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: rolls, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, ...how })
    setWon({ reward, stars })
  }

  /** The show reports each moment as it happens on screen. */
  const tell = (e: Tell) => {
    const s = show.current
    if (!s) return
    if (e.k === 'roll') {
      started.current ??= performance.now()
      // Small talk, every few rolls.
      if (--quietFor.current <= 0 && s.state === 'play') { quietFor.current = 3 + Math.floor(Math.random() * 3); chat('roll', 1500) }
      const rolls = s.hist.length
      setNow({ cur: s.pos, moves: rolls }); setMsg('')
      // The win counts from the roll itself, so leaving during the show keeps it.
      if (s.state === 'home') { setEnd('won'); hush(); finish(rolls, starsFor(rolls, board.par, capped), { par: board.par !== null && rolls <= board.par && !capped }) }
    } else if (e.k === 'undo') { setNow({ cur: s.pos, moves: s.hist.length }); setMsg(''); chat('undo', 2500) }
    else if (e.k === 'tick' && s.state === 'play') chat('tick', 300)
    else if (e.k === 'yawn') chat('idle', 4000)
    else if (e.k === 'pastime') chat(e.what, 2500)
    else if (e.k === 'proved') say('proved', 250)
    else if (e.k === 'blocked') { chat('blocked', 0); setMsg('That way is blocked.') }
    else if (e.k === 'misfit') {
      say('misfit', 350)
      const ck = checks(s.pos, board.goal), needs = [!ck.top && `${top(board.goal.R)} on top`, !ck.far && `${far(board.goal.R)} in the mirror`].filter(Boolean)
      setMsg(`Right square, but it doesn't fit yet. It needs ${needs.join(' and ')}.`)
    } else if (e.k === 'home') { over.current = true; say(`home${e.stars as 1 | 2 | 3}`, 300); results(reduce ? 500 : SHINE_MS) }
  }
  const lean = (d: Dir | null) => { if (end) return; setPreview(d); show.current?.lean(d) }
  const move = (d: Dir) => { if (end) return; setPreview(null); show.current?.go(d) }
  const undo = () => { if (end) return; setPreview(null); show.current?.undo() }
  const skip = () => { if (over.current) setCelebrate(true) }

  const claimCant = () => {
    if (end) return
    lean(null)
    if (board.par === null) { setEnd('cant'); setMsg(''); show.current?.prove(); hush(); markTried('roll') }
    else {
      show.current?.nope(); say('claim', 400); setWrongClaim(true); markTried('roll')
      const left = solve(board, cur)
      setMsg(wrongClaimMsg(left?.length ?? null, 'roll'))
    }
  }

  const nextHint = () => {
    if (end || !moves || hint >= HINT_STEPS) return
    markTried('roll'); say('hint')
    if (hint === 0) { setHint(1); setMsg('Colour the board like a chessboard. Every roll changes the colour under the die and gives it a quarter turn. Watch both.'); return }
    if (hint === 1) { setHint(2); setMsg('Work backwards from gold. The last roll starts on one of the squares beside it, with the number shown there on top.'); return }
    const path = solve(board, cur)
    setHint(3)
    setMsg(path ? `Pi says: roll ${DIR_WORD[path[0]]}.` : "No route reaches the goal from here. Maybe it can't be done?")
  }
  const aids = useMemo<Aids | null>(() => (end || !hint ? null : {
    chess: true, from: hint >= 2 ? approaches(board) : undefined, dir: gaveMove(hint) ? solve(board, cur)?.[0] ?? null : null,
  }), [board, cur, end, hint])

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
    <Celebrate stars={won.stars} rang reward={won.reward} kicker={kicker}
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
      <PageTitle title="Roll" sub="Roll it home, the right way up." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <GoalStrip board={board} shown={shown} previewing={!!preview} moves={moves} onRestart={() => { sfx.tap(); onRestart() }} />

      <div className="mt-3">
        <RollStage show={show} board={board} skin={skin} quick={quick} held={paused} aids={aids} cur={cur} said={said} stars={n => starsFor(n, board.par, capped)} onTell={tell} onLean={lean} onGo={move} onDone={skip} />
      </div>

      <div className="mt-4">
        <p className="grid min-h-12 items-center rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {msg || (moves === 0 ? "Get gold's number on top, and the tag's number in the mirror." : end === 'won' ? 'Rolled home!' : 'Keep an eye on the three ticks.')}
        </p>
      </div>

      <AnimatePresence mode="wait">
        {end === 'cant'
          ? <motion.div key="proof" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
              <Proof board={board} onCollect={() => { finish(moves, starsFor(0, null, capped), { proved: true }); results(50) }} />
            </motion.div>
          : <motion.div key="play" exit={{ opacity: 0 }}>
              <Arrows disabled={!!end} onPreview={lean} onMove={move} />
              <div className="mt-3 grid grid-cols-[4fr_6fr_5fr] gap-2">
                <Btn tone="white" depth={5} silent className="!px-2 text-base leading-tight" disabled={!moves || !!end} onClick={undo}>Undo</Btn>
                <HintBtn step={hint} ready={moves > 0} unit="roll" onHint={nextHint} disabled={!!end} />
                <CantBtn className="!px-2" disabled={!!end || wrongClaim} onClick={claimCant} />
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
