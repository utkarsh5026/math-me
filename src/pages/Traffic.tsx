import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { LevelBar } from '../components/PuzzleKit'
import { Lot, useLotSize, type Glow } from '../components/TrafficPieces'
import TrafficHowTo from '../components/TrafficHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { addMove, bestMove, blockers, levelKey, LEVELS, makeBoard, N, room, RULES, slideWord, starsFor, won, xpForBoard, type Board, type Level, type Move } from '../lib/traffic'
import { parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Traffic: a parking lot of cars and trucks. Drag them along their own lane,
 * forwards or back, until your car can drive out of the exit. One slide is
 * one move however far it goes, and sliding the same car again straight
 * after is still that move. Par is the fewest moves.
 *
 * Every board is made by mapping every position its traffic can reach, so
 * par is exact and every board can be done. The rules and the board maker
 * live in src/lib/traffic.ts; the lot and the cars in
 * src/components/TrafficPieces.tsx.
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:traffic:level'

export default function Traffic() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, board: makeBoard(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const help = useHowTo('traffic')
  // The next board is made while this one is played, so "Next lot" never waits (a Hard board can take a few hundred ms).
  const ahead = useRef<Board | null>(null)
  useEffect(() => {
    ahead.current = null
    const t = window.setTimeout(() => { ahead.current = makeBoard(run.level, Math.random, run.board) }, 900)
    return () => clearTimeout(t)
  }, [run])
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    const made = l === run.level ? ahead.current : null
    setRun(e => ({ level: l, board: made ?? makeBoard(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, R = RULES[level]

  return <>
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · LOT ${n}`} onNext={() => deal(level, false)} onHelp={help.show}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New lot" tone="orange"
        onNew={() => { markTried('traffic'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{R.cars[0]}–{R.cars[1] + R.trucks[1]} cars{R.trucks[1] ? ' and trucks' : ''} · par {parRange(R.par)}</span>} />} />
    <AnimatePresence>{help.open && <TrafficHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Game({ board: b, level, kicker, onNext, onHelp, picker }: { board: Board; level: Level; kicker: string; onNext: () => void; onHelp: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const [pos, setPos] = useState<number[]>(() => [...b.pos])
  const [hist, setHist] = useState<Move[]>([])
  const [drag, setDrag] = useState<{ car: number; px: number } | null>(null)
  const [hint, setHint] = useState(0)
  /** A hint that gave away a move was used on this board: stars are capped at 2. */
  const [helped, setHelped] = useState(false)
  const [exited, setExited] = useState(false)
  const [said, setSaid] = useState('')
  const [result, setWon] = useState<null | { reward: Reward; stars: number; moves: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('think')
  const [box, size] = useLotSize(360)
  const moves = hist.length
  useImmersive(moves > 0 && !celebrate)

  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const started = useRef<number | null>(null)

  function commit(car: number, to: number) {
    if (to === pos[car] || exited) return
    started.current ??= performance.now()
    const np = pos.slice(); np[car] = to
    const nh = addMove(hist, car, pos[car], to)
    setPos(np); setHist(nh); setHint(0); setSaid('')
    sfx.slide(Math.abs(to - pos[car])); sfx.park()
    if (won(np)) finish(nh.length)
    else if (nh.length === b.par) setSaid("That's par used up, and your car isn't out yet. Undo, or finish for fewer stars.")
  }

  function finish(m: number) {
    setExited(true); setDrag(null); sfx.vroom(); buzz(20)
    const stars = starsFor(m, b.par, helped)
    later(() => {
      if (m <= b.par) { sfx.par(); react('party'); setSaid(helped ? `Out in ${m}, right on par.` : `Out in ${m}, that's par!`) }
      else { sfx.correct(0); react('cheer'); setSaid(`Out in ${m}. Par is ${b.par}.`) }
      const ms = started.current === null ? 0 : performance.now() - started.current
      const reward = completeOther('traffic', { correct: 1, attempted: 1, durationMs: ms, score: m, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped, par: m <= b.par && !helped })
      setWon({ reward, stars, moves: m })
    }, reduce ? 0 : 460)
    later(() => setCelebrate(true), reduce ? 900 : 2000)
  }

  function undo() {
    const last = hist[hist.length - 1]
    if (!last || exited) return
    const np = pos.slice(); np[last.car] = last.from
    setPos(np); setHist(hist.slice(0, -1)); setHint(0); setSaid(''); sfx.swish()
  }
  function restart() {
    if (exited || !moves) return
    markTried('traffic')
    setPos([...b.pos]); setHist([]); setHint(0); setSaid(''); sfx.swish()
  }

  /* Drag: the car follows the pointer along its lane, held inside the room it has; let go and it springs to the nearest spot. */
  const dragging = useRef<{ car: number; start: number; lo: number; hi: number; bumped: boolean } | null>(null)
  function onDown(i: number, e: RPointerEvent<HTMLButtonElement>) {
    if (exited || dragging.current) return
    const [lo, hi] = room(b.cars, pos, i), h = b.cars[i].dir === 'h', cs = size / N
    dragging.current = { car: i, start: h ? e.clientX : e.clientY, lo, hi, bumped: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    sfx.tap()
    const move = (ev: PointerEvent) => {
      const d = dragging.current
      if (!d) return
      const raw = (h ? ev.clientX : ev.clientY) - d.start
      if (!d.bumped && (raw < d.lo * cs - 14 || raw > d.hi * cs + 14)) { d.bumped = true; sfx.bump(); buzz(15) }
      setDrag({ car: i, px: Math.max(d.lo * cs, Math.min(d.hi * cs, raw)) })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      const d = dragging.current
      dragging.current = null
      setDrag(null)
      if (!d) return
      const raw = (h ? ev.clientX : ev.clientY) - d.start
      const steps = Math.max(d.lo, Math.min(d.hi, Math.round(raw / cs)))
      if (steps) commit(i, pos[i] + steps)
      else if (!d.lo && !d.hi) { sfx.bump(); setSaid(`That ${b.cars[i].len === 3 ? 'truck' : 'car'} is boxed in. Move something next to it first.`) }
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  /* Keyboard: Tab to a car, arrows slide it one spot (presses on the same car in a row are still one move). */
  function onKey(i: number, e: KeyboardEvent<HTMLButtonElement>) {
    const h = b.cars[i].dir === 'h'
    const d = e.key === (h ? 'ArrowLeft' : 'ArrowUp') ? -1 : e.key === (h ? 'ArrowRight' : 'ArrowDown') ? 1 : 0
    if (e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return }
    if (!d) return
    e.preventDefault()
    const [lo, hi] = room(b.cars, pos, i)
    if ((d < 0 && lo === 0) || (d > 0 && hi === 0)) { sfx.bump(); return }
    commit(i, pos[i] + d)
  }

  /* Hints, a step at a time: 1 the cars in your way, 2 the car to move (stars capped at 2), 3 where it goes. */
  const block = useMemo(() => blockers(b.cars, pos), [b, pos])
  const best = useMemo(() => (hint >= 2 && !exited ? bestMove(b, pos) : null), [hint, exited, b, pos])
  const glow = (i: number): Glow => (best && i === best[0] ? 'hint' : hint === 1 ? (block.first.includes(i) ? 'first' : block.second.includes(i) ? 'second' : null) : null)
  function askHint() {
    if (exited) return
    const k = Math.min(hint + 1, 3)
    setHint(k); sfx.tap(); react(k === 1 ? 'aha' : 'encourage'); markTried('traffic')
    if (k === 1) {
      const f = block.first.length
      setSaid(!f ? 'Your road is clear: drive out!' : `${f === 1 ? 'This car is' : `These ${f} cars are`} on your road${block.second.length ? ', and the dashed ones are in their way' : ''}. Which can move first?`)
      return
    }
    setHelped(true)
    const m = bestMove(b, pos)
    if (!m) setSaid('Your road is clear: drive out!')
    else setSaid(k === 2 ? `Try moving the green car.${helped ? '' : ' (Max 2 stars now.)'}` : `Slide it ${slideWord(b.cars[m[0]], m[1] - pos[m[0]])}.`)
  }

  if (result && celebrate) return (
    <Celebrate reward={result.reward} kicker={kicker} mood={result.stars === 3 ? 'party' : 'proud'}
      headline="You're out!"
      sub={result.moves <= b.par ? (helped ? 'Right on par, with a hint' : 'Right on par') : `Par is ${b.par}. Can you match it?`}
      onAgain={onNext} againLabel="Next lot"
      tiles={<>
        <PopTile label="MOVES" tone="sky">{result.moves}</PopTile>
        <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
        <PopTile label="STARS" tone="sun">{result.stars}/3</PopTile>
      </>}>
      <Card className="text-left">
        <h2 className="font-display text-xl font-bold">Where does par come from?</h2>
        <p className="mt-1 font-semibold leading-relaxed text-body">
          The computer tried every way these cars can stand and found the fewest moves to the exit: {b.par}. A move is one car slid any distance, so sliding a car all the way in one go saves moves.
        </p>
      </Card>
    </Celebrate>
  )

  const live = moves <= b.par
  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Traffic" sub="Drag the cars and trucks along their lanes until yours can drive out." action={<HowToBtn onClick={onHelp} />} />
      {picker}

      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${live ? 'text-ink' : 'text-coral'}`}>{moves}</b></span>
        <motion.span key={live ? 'in' : 'out'} initial={reduce ? false : { scale: 0.8 }} animate={{ scale: 1 }}
          className={`rounded-full px-2.5 py-0.5 font-display text-sm font-bold ${live ? 'bg-mint text-deep' : 'bg-line text-muted'}`}>par {b.par}</motion.span>
        <button type="button" aria-label="Restart this lot" disabled={!moves || exited} onClick={restart} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink disabled:opacity-40"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold leading-snug" aria-live="polite">
          {said || (moves === 0 ? 'Drag the cars out of the way, then drive yours out the gap on the right.' : 'Which car is in your way now?')}
        </p>
      </div>

      <div ref={box} className="mt-3">
        <Lot cars={b.cars} pos={pos} exited={exited} size={size} still={reduce} glow={glow}
          drag={drag} onDown={onDown} onKey={onKey}
          ghost={hint >= 3 && best ? { car: best[0], at: best[1] } : null} onGhost={commit} />
      </div>

      <AnimatePresence>
        {!exited && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-3 text-base leading-tight" disabled={hint >= 3} onClick={askHint}>
            <Icon name="lightbulb" size={18} className="mr-1 inline" />{hint === 0 ? 'Hint' : hint === 1 ? 'Hint 2 (max 2 stars)' : 'Hint 3'}
          </Btn>
        </motion.div>}
      </AnimatePresence>

      <Strategy mode="traffic">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start from the exit and work back. Which cars stand on your road? For each one, where would it have to go to get off your row, and what's standing there?</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">The car to move first is often not the one on your road but the one behind it. And slide each car all the way in one go: a slide is one move however far it goes.</p>
      </Strategy>
    </div>
  )
}
