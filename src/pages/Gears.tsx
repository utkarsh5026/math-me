import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, useReducedMotion } from 'motion/react'
import { Btn, PageTitle } from '../components/ui'
import { HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { GearsBoard, JamStrip, moodsOf, RIDERS, type Gone } from '../components/GearsPieces'
import GearsHowTo from '../components/GearsHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { generate, levelKey, LEVELS, lookAt, nextStep, parSpan, riding, run, solved as isSolved, starsFor, WAY_WORD, xpForBoard, type Board, type Level } from '../lib/gears'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { shuffle } from '../lib/rng'
import { buzz, sfx } from '../lib/sound'

/**
 * Gears: every hole has a gear in it and the machine is stuck. Tap gears to
 * take them out until the motor spins every friend, the way they like. The
 * rules, the exact solver and the boards live in src/lib/gears.ts, the
 * drawings in src/components/GearsPieces.tsx.
 */

/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:gears:level'
/** Who rides in each friend's gear, no two alike. */
const cast = (b: Board) => shuffle(Math.random, RIDERS.map((_, i) => i)).slice(0, b.friends.length)

export default function Gears() {
  const [deal, setDeal] = useState(() => {
    const level = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS), board = generate(level)
    return { level, board, who: cast(board), n: 1 }
  })
  const [round, setRound] = useState(0)
  /** `n` is the board's place in its level, which gets harder over its first few. */
  const next = (level: Level, n: number) => {
    savePref(LEVEL_KEY, level)
    setDeal(e => { const board = generate(level, Math.random, n, e.board); return { level, board, who: cast(board), n } })
    setRound(r => r + 1)
  }
  const { level, board, who, n } = deal
  const help = useHowTo('gears')
  const retry = useRetry(board, () => setRound(x => x + 1))

  return (<>
    <Game key={round} board={board} who={who} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => next(level, n + 1)}
      onRestart={() => { markTried('gears'); setRound(x => x + 1) }} retry={retry} onHelp={help.show}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => next(l, 1)} onNew={() => { markTried('gears'); next(level, n) }}
        info={<span className="whitespace-nowrap">Board {n} · par {parRange(parSpan(level))}</span>} />} />
    <AnimatePresence>{help.open && <GearsHowTo onClose={help.close} />}</AnimatePresence>
  </>)
}

function Game({ board, who, level, kicker, onNext, onRestart, retry, onHelp, picker }: {
  board: Board; who: readonly number[]; level: Level; kicker: string; onNext: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; picker: ReactNode
}) {
  const still = !!useReducedMotion()
  /** The gears taken out, in the order they went. */
  const [out, setOut] = useState<number[]>([])
  const [hint, setHint] = useState(0)
  const [look, setLook] = useState<number[] | null>(null)
  const [msg, setMsg] = useState('')
  const [ouch, setOuch] = useState<number | null>(null)
  const [gone, setGone] = useState<Gone[]>([])
  const [plus, setPlus] = useState<{ id: number; at: number; n: number } | null>(null)
  const [done, setDone] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')

  const m = useMemo(() => run(board, out), [board, out])
  const started = useRef<number | null>(null), ids = useRef(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(out.length > 0 && !celebrate)

  const helped = gaveMove(hint)
  const step = useMemo(() => (helped && !done ? nextStep(board, out) : null), [helped, done, board, out])
  const nameAt = (i: number) => RIDERS[who[board.friends.findIndex(f => f.at === i)]]?.name
  const names = (at: readonly number[]) => at.map(nameAt).join(' and ')

  function finish(count: number) {
    const stars = starsFor(count, board.par, helped)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('gears', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: count, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped, par: count <= board.par && !helped })
    setWon({ reward, stars })
  }

  /** Changes which gears are out: drops what fell, and says how the machine took it. */
  function change(to: number[], at: number) {
    const now = run(board, to)
    const fell = m.on.flatMap((o, i) => (o && !now.on[i] ? [{ id: ++ids.current, at: i, way: m.jam ? 0 as const : m.way[i] }] : []))
    started.current ??= performance.now()
    setOut(to); setMsg(''); setLook(null); buzz(10)
    if (fell.length) { setGone(g => [...g, ...fell]); later(() => setGone(g => g.filter(p => !fell.includes(p))), 850) }
    if (now.on[at]) sfx.gearPlace(1); else sfx.gearLift()
    const broke = m.bad.length - now.bad.length
    if (broke > 0) { setPlus({ id: ++ids.current, at, n: broke }); later(() => sfx.pop(Math.min(12, broke * 2)), 70) }
    if (now.jam) {
      if (!m.jam) { sfx.gearJam(); buzz(60); react('oops') } else if (broke >= 4) react('impressed')
      return
    }
    if (isSolved(board, to)) {
      setDone(true); markTried('gears'); sfx.gearRun(2)
      later(() => { sfx.gearSolve(); react('party') }, 350)
      later(() => finish(to.length), 400)
      later(() => setCelebrate(true), 1900)
    } else if (board.friends.some(f => now.way[f.at] && !riding(now, f))) { sfx.gearRun(1); later(() => { sfx.gearWrongWay(); react('shrug') }, 300) }
    else react('oops')
  }

  function tap(i: number) {
    if (done) return
    if (i === board.motor || nameAt(i)) {
      sfx.bump(); setMsg(i === board.motor ? 'Moe the motor has to stay in.' : `${nameAt(i)} is staying right there.`)
      if (i !== board.motor) { setOuch(i); later(() => setOuch(null), 450) }
      return
    }
    if (out.includes(i)) change(out.filter(x => x !== i), i)
    else if (m.on[i]) change([...out, i], i)
    else { sfx.bump(); setMsg('That one dropped off by itself. Put back the gear that was holding it.') }
  }
  const undo = () => { if (!done && out.length) change(out.slice(0, -1), out[out.length - 1]) }

  const nextHint = () => {
    if (done || !out.length || hint >= HINT_STEPS) return
    markTried('gears')
    if (hint === 0) {
      setHint(1)
      setMsg('Gears that turn are blue or yellow, and touching gears are never the same colour. Moe turns clockwise, and that is blue. The rings show who has to be which.')
      return
    }
    if (hint === 1) {
      const t = lookAt(board, m)
      setHint(2); setLook(t); react('aha')
      setMsg(t ? `Look at the ${t.length === 3 ? 'three' : 'ring of'} gears with the dots. At least one of them has to go.` : 'Trace the way from Moe to each friend, one gear at a time: blue, yellow, blue, yellow. Where does it go wrong?')
      return
    }
    setHint(3); setLook(null); react('encourage')
  }

  if (won && celebrate) return (
    <Celebrate stars={won.stars} rang perfect={won.stars === 3} reward={won.reward} kicker={kicker} headline="Everybody spins!"
      sub={out.length > board.par ? `Par is ${board.par}. Can you match it?` : 'As few gears as it takes'}
      onAgain={onNext} againLabel="Next board"
      {...parResult({ moves: out.length, par: board.par, stars: won.stars, xp: xpForBoard(level, won.stars), unit: 'gear' }, retry)}
      tiles={<>
        <PopTile label="TAKEN OUT" tone="sun">{out.length}</PopTile>
        <PopTile label="PAR" tone="sky">{board.par}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>} />
  )

  const lost = board.friends.filter(f => !m.way[f.at]).map(f => f.at)
  const dizzy = m.jam ? [] : board.friends.filter(f => m.way[f.at] && !riding(m, f))
  const line = done ? 'Everybody spins!'
    : msg || (step ? (step.put === 'out' ? 'Pi says: take out the ringed gear.' : 'Pi says: put a gear back in the ringed hole.')
    : lost.length ? `${names(lost)} came loose from the motor. Put a gear back.`
    : m.jam ? (!out.length ? (board.friends.some(f => f.way) ? "It's stuck! Take gears out until everyone spins the way their arrow points." : "It's stuck! Tap gears to take them out until everyone spins.")
      : m.bad[0].length > 3 ? "A ring with an odd number of gears can't turn either. Break it."
      : m.bad.length === 1 ? 'One jam left!' : 'Still stuck. Every burst is three gears that all touch.')
    : dizzy.length ? `${names(dizzy.map(f => f.at))} ${dizzy.length > 1 ? 'are' : 'is'} going round the wrong way! ${dizzy.length > 1 ? 'Follow the arrows.' : `It should be ${WAY_WORD[dizzy[0].way as 1 | -1]}.`}`
    : 'Everybody spins!')

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Gears" sub="The machine is stuck. Take gears out until everyone spins." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <JamStrip m={m} out={out.length} par={board.par} won={done}>
        <button type="button" aria-label="Start this board again" onClick={() => { sfx.tap(); onRestart() }} className="ml-auto grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </JamStrip>

      <div className="mt-3">
        <GearsBoard board={board} m={m} who={who} moods={moodsOf(board, m, ouch)} gone={gone} speed={done ? 200 : m.jam ? 0 : 60} still={still} party={done} plus={plus}
          colours={hint >= 1 && !done} look={look} hint={step?.at ?? null} onTap={done ? undefined : tap}
          label={i => (i === board.motor || nameAt(i) ? null : m.on[i] ? `Take out gear ${i + 1}` : out.includes(i) ? `Put gear ${i + 1} back` : null)} />
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{line}</p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Btn tone="white" depth={5} className="px-3 text-base" disabled={!out.length || done} onClick={undo}>Undo</Btn>
        <HintBtn step={hint} ready={out.length > 0} unit="gear" onHint={nextHint} disabled={done} />
      </div>

      <Strategy mode="gears">
        <p className="mt-2 font-semibold leading-relaxed text-body">Touching gears turn opposite ways. So colour every gear by the way it turns, blue or yellow: a machine runs only when no two touching gears share a colour.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Go round three gears that all touch: blue, yellow, and the third touches both, so there is no colour left for it. The same happens in any ring with an odd number of gears. Rings with an even number are fine.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">To plan, start from the arrows. Moe is blue, and every arrow gives a friend's colour, so the chain between them needs an odd or an even number of gears. Always taking the gear in the most jams works on small machines, but never reaches par on Hard or Expert: that gear is often the one holding everybody together.</p>
      </Strategy>
    </div>
  )
}
