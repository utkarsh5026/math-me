import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { LevelBar, parResult, PiWay, type Retry, useRetry } from '../components/PuzzleKit'
import { DRIVE_S, LIFT_S, Lot, RushRoad, SEE_S, useLotSize, type Glow, type Knock, type Slid } from '../components/TrafficPieces'
import { useLotFeelings, type Phase } from '../components/TrafficFaces'
import TrafficQueue from '../components/TrafficQueue'
import TrafficHowTo from '../components/TrafficHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { addMove, bestMove, blockers, clearRoad, levelKey, LEVELS, makeBoard, N, parkBoard, parkKey, room, RULES, RUSH_KEY, RUSH_START, RUSH_TOP, rushBoard, rushPar, rushXp, slideWord, starsFor, touches, xpForBoard, type Board, type Level, type Move } from '../lib/traffic'
import { parRange } from '../lib/puzzle'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Traffic: a parking lot of cars and trucks. Drag them along their own lane,
 * forwards or back, until your car can see the exit. Then it drives itself
 * out. One slide is one move however far it goes, and sliding the same car
 * again straight after is still that move. Par is the fewest moves.
 *
 * The drive out (hook traffic-4) is the same one move as dragging your car
 * there, and always a best move, so it never costs a star. Undo works while
 * the car revs up. In Rush hour, when driving out would be over par and end
 * the run, the car waits for a tap instead. Every car has a face that answers
 * what just happened to it (src/components/TrafficFaces.tsx).
 *
 * Every board is made by mapping every position its traffic can reach, so
 * par is exact and every board can be done. The rules and the board maker
 * live in src/lib/traffic.ts; the lot and the cars in
 * src/components/TrafficPieces.tsx.
 *
 * Rush hour (hook traffic-1) sits beside the levels: lot after lot, par one
 * higher each time, until a lot is finished over par. Its score is the lots
 * at par in a row, and the best run is kept.
 *
 * Park it (hook traffic-2) turns the goal round: no exit, and your car, in any
 * row or column, has to park in a marked bay on its lane.
 *
 * After a lot, the results show why par is what it is (hook traffic-3): the
 * cars queue up in the order they wait on each other, then a par route plays.
 * While a retry could still earn the third star, that waits behind a tap.
 */

/** A first visit opens on Easy; after that, the last level picked. */
const LEVEL_KEY = 'mathme:traffic:level'
/** Park it keeps its own level. */
const PARK_LEVEL_KEY = 'mathme:traffic:parklevel'
/** One lot at a time, Rush hour or Park it: the last one picked. */
const WAY_KEY = 'mathme:traffic:way'
const WAYS = ['lot', 'rush', 'park'] as const
type Way = (typeof WAYS)[number]

export default function Traffic() {
  const [way, setWay] = useState<Way>(() => loadPref<Way>(WAY_KEY, 'lot', WAYS))
  const help = useHowTo('traffic')
  // Rush hour's own sheet opens when it's picked until a run has a best, and Park it's until a lot has been parked.
  const [wayHelp, setWayHelp] = useState<'rush' | 'park' | null>(null)
  const pickWay = (w: Way) => {
    savePref(WAY_KEY, w); setWay(w)
    if (w === 'rush' && getData().best[RUSH_KEY] === undefined) setWayHelp('rush')
    if (w === 'park' && !getData().sessions.some(s => LEVELS.some(l => s.tag === parkKey(l)))) setWayHelp('park')
  }
  const ways = <div className="mb-3 flex justify-center"><Segmented value={way} onChange={pickWay} options={[{ v: 'lot', label: 'One lot' }, { v: 'rush', label: 'Rush hour' }, { v: 'park', label: 'Park it' }]} /></div>
  return <>
    {way === 'rush' ? <Rush ways={ways} onHelp={() => setWayHelp('rush')} /> : <Lots key={way} park={way === 'park'} ways={ways} onHelp={way === 'park' ? () => setWayHelp('park') : help.show} />}
    <AnimatePresence>{help.open && <TrafficHowTo onClose={help.close} />}</AnimatePresence>
    <AnimatePresence>{wayHelp && !help.open && <TrafficHowTo way={wayHelp} onClose={() => setWayHelp(null)} />}</AnimatePresence>
  </>
}

/** One lot at a time, at the level picked: out of the exit, or into a bay when `park`. */
function Lots({ park, ways, onHelp }: { park: boolean; ways: ReactNode; onHelp: () => void }) {
  const prefKey = park ? PARK_LEVEL_KEY : LEVEL_KEY, make = park ? parkBoard : makeBoard
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(prefKey, 'Easy', LEVELS)
    return { level: l, board: make(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  // The next board is made while this one is played, so "Next lot" never waits (a Hard board can take a few hundred ms).
  const ahead = useRef<Board | null>(null)
  useEffect(() => {
    ahead.current = null
    const t = window.setTimeout(() => { ahead.current = make(run.level, Math.random, run.board) }, 900)
    return () => clearTimeout(t)
  }, [run, make])
  const deal = (l: Level, fresh: boolean) => {
    savePref(prefKey, l)
    const made = l === run.level ? ahead.current : null
    setRun(e => ({ level: l, board: made ?? make(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = run, R = RULES[level]
  const retry = useRetry(board, () => setRound(r => r + 1))

  return <Game key={round} board={board} level={level} park={park} kicker={`${park ? 'PARK IT · ' : ''}${level.toUpperCase()} · LOT ${n}`} onNext={() => deal(level, false)} onHelp={onHelp} retry={retry}
    picker={<>{ways}<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New lot" tone="orange"
      onNew={() => { markTried('traffic'); deal(level, false) }}
      info={<span className="whitespace-nowrap">{R.cars[0]}–{R.cars[1] + R.trucks[1]} cars{R.trucks[1] ? ' and trucks' : ''} · par {parRange(R.par)}</span>} /></>} />
}

/** How a run ended: the lots at par, the lot that ended it (moves null when the player ended the run), and the reward. */
interface RushOut { cleared: number; par: number; moves: number | null; prev?: number; isNew: boolean; reward: Reward; xp: number }

/** Rush hour: lots in a row, par one higher each time, until one is finished over par. */
function Rush({ ways, onHelp }: { ways: ReactNode; onHelp: () => void }) {
  const [run, setRun] = useState<{ cleared: number; board: Board; round: number } | null>(null)
  const [out, setOut] = useState<RushOut | null>(null)
  const started = useRef(0)
  // The next lot is made while this one is played (a par-16 lot can take a second or so).
  const ahead = useRef<Board | null>(null)
  useEffect(() => {
    ahead.current = null
    if (!run) return
    const t = window.setTimeout(() => { ahead.current = rushBoard(run.cleared + 1, Math.random, run.board) }, 900)
    return () => clearTimeout(t)
  }, [run])
  const start = () => { started.current = performance.now(); setOut(null); setRun(r => ({ cleared: 0, board: rushBoard(0), round: (r?.round ?? 0) + 1 })) }
  const next = () => setRun(r => r && { cleared: r.cleared + 1, board: ahead.current ?? rushBoard(r.cleared + 1, Math.random, r.board), round: r.round + 1 })
  const end = (moves: number | null) => {
    if (!run) return
    const { cleared } = run, prev = getData().best[RUSH_KEY], xp = rushXp(cleared)
    const isNew = cleared > 0 && setBest(RUSH_KEY, cleared)
    const reward = completeOther('traffic', { correct: cleared, attempted: cleared + (moves === null ? 0 : 1), durationMs: performance.now() - started.current, score: cleared, xp, tag: RUSH_KEY })
    setOut({ cleared, par: run.board.par, moves, prev, isNew, reward, xp })
    setRun(null)
  }

  if (run) return <Game key={run.round} board={run.board} level={run.board.level} kicker="" onNext={next} onHelp={onHelp}
    rush={{ cleared: run.cleared, best: getData().best[RUSH_KEY] ?? 0, onCleared: next, onMissed: m => end(m), onEnd: () => end(null) }}
    picker={null} />

  if (out) {
    const best = getData().best[RUSH_KEY] ?? 0
    return (
      <Celebrate best={out.isNew} reward={out.reward} kicker={`RUSH HOUR · ${out.cleared} AT PAR`} mood={out.isNew ? 'party' : out.cleared ? 'proud' : 'encourage'}
        headline={out.isNew ? 'New best run!' : 'Rush hour is over'}
        sub={out.moves === null ? 'You ended the run.' : `Lot ${out.cleared + 1}: out in ${out.moves}, par was ${out.par}.`}
        onAgain={start} againLabel={`Go again from par ${RUSH_START}`}
        tiles={<>
          <PopTile label="AT PAR" tone="sun">{out.cleared}</PopTile>
          <PopTile label="BEST" tone="lilac">{best || '—'}</PopTile>
          <PopTile label="XP" tone="mint">{out.xp}</PopTile>
        </>}>
        <div className="mt-5"><RushRoad cleared={out.cleared} best={out.prev ?? 0} missed={out.moves !== null} /></div>
        {out.isNew && out.prev !== undefined && <p className="mt-2 text-center text-sm font-bold text-muted">Your old best was {out.prev}.</p>}
        <Card className="mt-4 text-left">
          <h2 className="font-display text-xl font-bold">Why each lot is harder</h2>
          <p className="mt-1 font-semibold leading-relaxed text-body">
            Every lot's par is exact: the computer tried every way its cars can stand and made sure the fewest moves out is the par shown, one more than the lot before. More moves means more cars to clear in the right order, so you have to plan further back.
          </p>
        </Card>
      </Celebrate>
    )
  }

  const best = getData().best[RUSH_KEY]
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Traffic" sub="Drag the cars and trucks along their lanes until yours can drive out." action={<HowToBtn onClick={onHelp} />} />
      {ways}
      <Card className="space-y-3">
        <div className="font-display text-lg font-semibold">Rush hour</div>
        <p className="text-sm font-semibold text-muted">Lot after lot, par goes up by one: {RUSH_START}, {RUSH_START + 1}, {RUSH_START + 2} and on, up to {RUSH_TOP}. Get out at par to keep going; one lot finished over par ends the run. Undo is free, and the hint only lights the cars in your way.</p>
        <RushRoad cleared={0} best={best ?? 0} still />
      </Card>
      <div className="mt-3 text-center font-bold text-muted">Best run: <span className="num text-ink">{best !== undefined ? `${best} at par` : '—'}</span></div>
      <Btn tone="orange" onClick={start} className="mt-4 w-full py-4 text-2xl" autoFocus>START</Btn>
    </div>
  )
}

/** In a Rush hour run: the count so far, the best run, and what to do when a lot ends. */
interface RushPlay { cleared: number; best: number; onCleared: () => void; onMissed: (moves: number) => void; onEnd: () => void }

function Game({ board: b, level, park = false, kicker, onNext, onHelp, picker, rush, retry }: { board: Board; level: Level; park?: boolean; kicker: string; onNext: () => void; onHelp: () => void; picker: ReactNode; rush?: RushPlay; retry?: Retry }) {
  const reduce = !!useReducedMotion()
  const [pos, setPos] = useState<number[]>(() => [...b.pos])
  const [hist, setHist] = useState<Move[]>([])
  const [drag, setDrag] = useState<{ car: number; px: number } | null>(null)
  const [hint, setHint] = useState(0)
  /** A hint that gave away a move was used on this board: stars are capped at 2. */
  const [helped, setHelped] = useState(false)
  /** Where your car is on its way out; once it goes, the lot is over. */
  const [phase, setPhase] = useState<Phase>('play')
  const exited = phase === 'go' || phase === 'done'
  /** The car your drag just bumped into, for its little shove, and the car that just slid, for its nod. */
  const [knock, setKnock] = useState<Knock | null>(null)
  const [slid, setSlid] = useState<Slid | null>(null)
  const [said, setSaid] = useState('')
  const [result, setWon] = useState<null | { reward: Reward; stars: number; moves: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  /** The par route has been opened on the results screen. */
  const [looked, setLooked] = useState(false)
  /** Rush hour: the lot is scored (at par or over), shown on the lot before the run moves on. */
  const [banner, setBanner] = useState<null | 'par' | 'over'>(null)
  const [pi, react] = usePi('think')
  const [box, size] = useLotSize(360)
  const cs = size / N
  const moves = hist.length
  const pull = useMemo(() => { if (!drag) return null; const [lo, hi] = room(b.cars, pos, drag.car); return { car: drag.car, by: drag.px / cs, lo, hi } }, [b, pos, drag, cs])
  const { moods, looks, asleep, feel, touch, forget } = useLotFeelings({ cars: b.cars, pos, goal: b.goal, phase, drag: pull, sad: !!rush && exited && moves > b.par, still: reduce })
  // A run hides the tab bar from its first lot to its last.
  useImmersive(rush ? true : moves > 0 && !celebrate)

  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const started = useRef<number | null>(null)

  const launching = useRef(0)
  /** Undo, restart or leaving the page calls the car back. */
  const callBack = () => { clearTimeout(launching.current); setPhase('play') }
  useEffect(() => () => clearTimeout(launching.current), [])

  function commit(car: number, to: number) {
    if (to === pos[car] || (phase !== 'play' && phase !== 'wait')) return
    started.current ??= performance.now()
    const np = pos.slice(); np[car] = to
    const nh = addMove(hist, car, pos[car], to)
    setPos(np); setHist(nh); setHint(0); setSaid(''); setSlid(s => ({ car, by: to - pos[car], n: (s?.n ?? 0) + 1 }))
    sfx.slide(Math.abs(to - pos[car])); sfx.park()
    if (!clearRoad(b.cars, np, b.goal)) {
      setPhase('play')
      // A car that has just got out of your way gives you a wink.
      if (blockers(b.cars, pos, b.goal).first.includes(car) && !blockers(b.cars, np, b.goal).first.includes(car)) feel(car, 'wink', 900)
      if (nh.length === b.par) setSaid(park ? "That's par used up, and your car can't see its bay yet. Undo, or finish for fewer stars." : rush ? "That's par used up, and your car can't get out yet. Undo to keep the run going." : "That's par used up, and your car can't get out yet. Undo, or finish for fewer stars.")
      return
    }
    // Driving out over par would end a Rush hour run, so there it's the player's call.
    if (rush && addMove(nh, 0, np[0], b.goal).length > b.par) { setPhase('wait'); sfx.carRev(); return }
    launch(np, nh)
  }

  /** Your car can see the way: it notices, revs up and goes. */
  function launch(from: readonly number[], h: readonly Move[]) {
    setPhase('see'); setDrag(null)
    sfx.carVoice('wow', 0)
    if (b.goal >= from[0]) sfx.carRev(); else sfx.carReverse()
    launching.current = window.setTimeout(() => {
      // The drive is one slide like any other, all the way to the goal.
      const np = from.slice(), nh = addMove(h, 0, from[0], b.goal)
      np[0] = b.goal
      setPos(np); setHist(nh); setHint(0); setPhase('go')
      finish(nh.length)
    }, reduce ? 350 : SEE_S * 1000)
  }

  function finish(m: number) {
    buzz(20)
    if (!rush || m <= b.par) sfx.carCheer(b.cars.length - 1)
    const drive = reduce ? 0 : DRIVE_S * 1000
    if (park) later(() => { setPhase('done'); sfx.showLift() }, drive)
    else sfx.vroom()
    if (rush) {
      const atPar = m <= b.par
      later(() => {
        if (atPar) { sfx.par(); react('party') } else { sfx.piWins(); buzz(30); react('oops') }
        setBanner(atPar ? 'par' : 'over')
      }, reduce ? 0 : 520)
      later(() => (atPar ? rush.onCleared() : rush.onMissed(m)), reduce ? 900 : atPar ? 1400 : 1800)
      return
    }
    // Having seen the par route caps a retry at 2 stars, as a hint does.
    const capped = helped || !!retry?.seen
    const stars = starsFor(m, b.par, capped)
    const done = park ? 'Parked' : 'Out'
    // Your car drives in and the show lift plays before the score sounds.
    const lift = park && !reduce ? drive + LIFT_S * 1000 : 0
    if (park) { react('impressed'); setSaid('Right in the bay. Up you go!') }
    later(() => {
      sfx.solved(stars === 3)
      if (m <= b.par) { react('party'); setSaid(capped ? `${done} in ${m}, right on par.` : `${done} in ${m}, that's par!`) }
      else { react('cheer'); setSaid(`${done} in ${m}. Par is ${b.par}.`) }
      const ms = started.current === null ? 0 : performance.now() - started.current
      const reward = completeOther('traffic', { paid: retry?.paid, correct: 1, attempted: 1, durationMs: ms, score: m, xp: xpForBoard(level, stars), tag: (park ? parkKey : levelKey)(level), stars, helped: capped, par: m <= b.par && !capped })
      setWon({ reward, stars, moves: m })
    }, reduce ? 0 : lift || 620)
    later(() => setCelebrate(true), reduce ? 900 : lift ? lift + 1100 : 2000)
  }

  function undo() {
    const last = hist[hist.length - 1]
    if (!last || exited) return
    callBack(); touch(); setKnock(null); setSlid(null)
    const np = pos.slice(); np[last.car] = last.from
    setPos(np); setHist(hist.slice(0, -1)); setHint(0); setSaid(''); sfx.swish()
  }
  function restart() {
    if (exited || !moves) return
    markTried('traffic')
    callBack(); touch(); setKnock(null); setSlid(null)
    setPos([...b.pos]); setHist([]); setHint(0); setSaid(''); sfx.swish()
  }

  /* Drag: the car follows the pointer along its lane, held inside the room it has; let go and it springs to the nearest spot. */
  const dragging = useRef<{ car: number; start: number; lo: number; hi: number; bumped: boolean } | null>(null)
  function onDown(i: number, e: RPointerEvent<HTMLButtonElement>) {
    touch()
    if (phase === 'wait' && i === 0) { launch(pos, hist); return }
    if ((phase !== 'play' && phase !== 'wait') || dragging.current) return
    const [lo, hi] = room(b.cars, pos, i), h = b.cars[i].dir === 'h'
    dragging.current = { car: i, start: h ? e.clientX : e.clientY, lo, hi, bumped: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setKnock(null); forget(i); setDrag({ car: i, px: 0 })
    sfx.carVoice('held', i, b.cars[i].len === 3)
    const move = (ev: PointerEvent) => {
      const d = dragging.current
      if (!d) return
      const raw = (h ? ev.clientX : ev.clientY) - d.start
      if (!d.bumped && (raw < d.lo * cs - 14 || raw > d.hi * cs + 14)) {
        d.bumped = true; sfx.bump(); buzz(15)
        // The car it bumped into, if it wasn't the wall.
        const s = raw > 0 ? 1 : -1, hit = touches(b.cars, pos, i, s)
        if (hit >= 0) { setKnock(k => ({ car: hit, x: h ? s : 0, y: h ? 0 : s, n: (k?.n ?? 0) + 1 })); feel(hit, 'ouch', 1000) }
      }
      setDrag({ car: i, px: Math.max(d.lo * cs, Math.min(d.hi * cs, raw)) })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      const d = dragging.current
      dragging.current = null
      setDrag(null); touch()
      if (!d) return
      const raw = (h ? ev.clientX : ev.clientY) - d.start
      const steps = Math.max(d.lo, Math.min(d.hi, Math.round(raw / cs)))
      if (steps) commit(i, pos[i] + steps)
      else if (!d.lo && !d.hi) { sfx.bump(); feel(i, 'stuck', 1200); setSaid(`That ${b.cars[i].len === 3 ? 'truck' : 'car'} is boxed in. Move something next to it first.`) }
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  /* Keyboard: Tab to a car, arrows slide it one spot (presses on the same car in a row are still one move). */
  function onKey(i: number, e: KeyboardEvent<HTMLButtonElement>) {
    const h = b.cars[i].dir === 'h'
    const d = e.key === (h ? 'ArrowLeft' : 'ArrowUp') ? -1 : e.key === (h ? 'ArrowRight' : 'ArrowDown') ? 1 : 0
    if (e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return }
    if (phase === 'wait' && i === 0 && (d || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); launch(pos, hist); return }
    if (!d || (phase !== 'play' && phase !== 'wait')) return
    e.preventDefault(); touch()
    const [lo, hi] = room(b.cars, pos, i)
    if ((d < 0 && lo === 0) || (d > 0 && hi === 0)) {
      const hit = touches(b.cars, pos, i, d)
      sfx.bump()
      if (hit >= 0) { setKnock(k => ({ car: hit, x: h ? d : 0, y: h ? 0 : d, n: (k?.n ?? 0) + 1 })); feel(hit, 'ouch', 1000) }
      return
    }
    commit(i, pos[i] + d)
  }

  /* Hints, a step at a time: 1 the cars in your way, 2 the car to move (stars capped at 2), 3 where it goes. */
  const block = useMemo(() => blockers(b.cars, pos, b.goal), [b, pos])
  const best = useMemo(() => (hint >= 2 && phase === 'play' ? bestMove(b, pos) : null), [hint, phase, b, pos])
  const glow = (i: number): Glow => (best && i === best[0] ? 'hint' : hint === 1 ? (block.first.includes(i) ? 'first' : block.second.includes(i) ? 'second' : null) : null)
  const clear = 'Your road is clear. Tap your car to drive out, or undo to stay at par.'
  function askHint() {
    if (exited || phase === 'see') return
    touch()
    // In Rush hour only the first hint, a way of looking at the lot, is there: every lot in the count is your own.
    const k = Math.min(hint + 1, rush ? 1 : 3)
    setHint(k); sfx.tap(); react(k === 1 ? 'aha' : 'encourage'); markTried('traffic')
    if (k === 1) {
      const f = block.first.length
      setSaid(!f ? clear : `${f === 1 ? 'This car is' : `These ${f} cars are`} ${park ? 'between you and the bay' : 'on your road'}${block.second.length ? ', and the dashed ones are in their way' : ''}. Which can move first?`)
      return
    }
    setHelped(true)
    const m = bestMove(b, pos)
    if (!m) setSaid(clear)
    else setSaid(k === 2 ? `Try moving the green car.${helped ? '' : ' (Max 2 stars now.)'}` : `Slide it ${slideWord(b.cars[m[0]], m[1] - pos[m[0]])}.`)
  }

  if (result && celebrate) {
    const res = parResult({ moves: result.moves, par: b.par, stars: result.stars, xp: xpForBoard(level, result.stars), unit: 'move', seen: looked }, retry, 'Retry this lot')
    return (
    <Celebrate stars={result.stars} rang reward={result.reward} kicker={kicker} mood={result.stars === 3 ? 'party' : 'proud'}
      headline={park ? 'Parked!' : "You're out!"}
      sub={result.moves <= b.par ? (helped ? 'Right on par, with a hint' : retry?.seen ? 'Right on par, with the route seen' : 'Right on par') : `Par is ${b.par}. Can you match it?`}
      onAgain={onNext} againLabel="Next lot"
      {...res}
      tiles={<>
        <PopTile label="MOVES" tone="sky">{result.moves}</PopTile>
        <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
        <PopTile label="STARS" tone="sun">{result.stars}/3</PopTile>
      </>}>
      <PiWay hidden={!!res.onRetry && !looked && !retry?.seen} onShow={() => { sfx.tap(); setLooked(true) }} label={`See why par is ${b.par}`}>
        <TrafficQueue board={b} hist={hist} park={park} />
      </PiWay>
    </Celebrate>
    )
  }

  const live = moves <= b.par
  return (
    <div className="mx-auto max-w-md select-none">
      {rush ? <>
        <div className="mb-2 flex items-center justify-between">
          <span className="font-display text-sm font-bold tracking-wider text-muted">RUSH HOUR · LOT {rush.cleared + 1}</span>
          <div className="flex items-center gap-1">
            <HowToBtn onClick={onHelp} />
            <button type="button" disabled={exited} onClick={rush.onEnd} className="rounded-xl px-2 py-1 text-sm font-extrabold text-muted hover:text-ink disabled:opacity-40">End run</button>
          </div>
        </div>
        <div className="mb-3"><RushRoad cleared={rush.cleared} best={rush.best} still={reduce} /></div>
      </> : <>
        <PageTitle title="Traffic" sub={park ? 'Make room, and your car parks itself in the bay marked P.' : 'Clear the road, and your car drives itself out.'} action={<HowToBtn onClick={onHelp} />} />
        {picker}
      </>}

      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${live ? 'text-ink' : 'text-coral'}`}>{moves}</b></span>
        <motion.span key={live ? 'in' : 'out'} initial={reduce ? false : { scale: 0.8 }} animate={{ scale: 1 }}
          className={`rounded-full px-2.5 py-0.5 font-display text-sm font-bold ${live ? 'bg-mint text-deep' : rush ? 'bg-coral text-white' : 'bg-line text-muted'}`}>par {b.par}</motion.span>
        <button type="button" aria-label="Restart this lot" disabled={!moves || exited} onClick={restart} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink disabled:opacity-40"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={56} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold leading-snug" aria-live="polite">
          {phase === 'see' ? (park ? 'It can see the bay!' : 'It can see the way out!')
            : phase === 'wait' ? "The road is clear, but that's over par. Undo, or tap your car to drive out and end the run."
            : said || (asleep ? 'Shh, they nodded off. Touch one to wake them.'
            : moves === 0 ? (rush ? `Par ${b.par}, with the drive out as the last move. Match it to keep the run going.` : park ? 'Clear the way to the bay marked P. Your car parks itself.' : 'Clear the road to the gap on the right. Your car drives itself out.')
            : exited ? 'Off it goes!' : rush && !live ? 'Over par. Undo to get back to par before you clear the road.' : park ? "What's between your car and the bay now?" : 'Which car is in your way now?')}
        </p>
      </div>

      <div ref={box} className="relative mt-3">
        <Lot cars={b.cars} pos={pos} phase={phase} bay={park ? b.goal : undefined} moods={moods} looks={looks} knock={knock} slid={slid} size={size} still={reduce} glow={glow}
          drag={drag} onDown={onDown} onKey={onKey}
          ghost={hint >= 3 && best ? { car: best[0], at: best[1] } : null} onGhost={commit} />
        <AnimatePresence>
          {banner && <motion.div initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 22 }} role="status"
            className={`absolute inset-x-6 top-1/3 rounded-3xl px-4 py-3 text-center font-display text-xl font-bold shadow-[0_5px_0_var(--color-side)] ${banner === 'par' ? 'bg-mint text-deep' : 'bg-coral text-white'}`}>
            {banner === 'par' ? `At par! Next lot: par ${rushPar((rush?.cleared ?? 0) + 1)}` : `Out in ${moves}, par was ${b.par}`}
          </motion.div>}
        </AnimatePresence>
      </div>

      <AnimatePresence>
        {!exited && <motion.div exit={{ opacity: 0 }} className="mt-4 grid grid-cols-2 gap-3">
          <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-3 text-base leading-tight" disabled={hint >= (rush ? 1 : 3) || phase === 'see'} onClick={askHint}>
            <Icon name="lightbulb" size={18} className="mr-1 inline" />{hint === 0 || rush ? 'Hint' : hint === 1 ? 'Hint 2 (max 2 stars)' : 'Hint 3'}
          </Btn>
        </motion.div>}
      </AnimatePresence>

      <Strategy mode="traffic">
        <p className="mt-2 font-semibold leading-relaxed text-body">{park
          ? "Start from the bay and work back. Which cars stand between it and yours, or on the bay itself? For each one, where would it have to go to get off your lane, and what's standing there?"
          : "Start from the exit and work back. Which cars stand on your road? For each one, where would it have to go to get off your row, and what's standing there?"}</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">The car to move first is often not the one in your way but the one behind it. And slide each car all the way in one go: a slide is one move however far it goes.</p>
      </Strategy>
    </div>
  )
}
