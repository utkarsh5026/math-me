import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { CantBtn, HintBtn, LevelBar, parResult, type Retry, useRetry } from '../components/PuzzleKit'
import { gaveMove, HINT_STEPS, parRange, wrongClaimMsg } from '../lib/puzzle'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { GearsBoard, GoalStrip, PAINT_OTHER, PAINT_SAME, Tray, useTau } from '../components/GearsPieces'
import GearsHowTo from '../components/GearsHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import {
  canPlace, generate, left, levelKey, LEVELS, run, RULES, samePeg, SIZE_NAME, sizeFor, solve, solved as isSolved, speedText, starsFor, teeth,
  WAY_WORD, xpForBoard, type Board, type Gear, type Level, type Peg, type Size,
} from '../lib/gears'
import { loadPref, savePref } from '../lib/onboarding'
import { markTried } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Gears, in the Workshop look: link gears on a pegboard so the output axle
 * turns the way the goal asks at the speed it asks. Pick a size from the
 * tray, tap a peg to place it, tap a gear to take it back. Everything turns
 * live. The rules, the exact solver and the paint rule live in src/lib/gears.ts.
 */

type End = null | 'won' | 'cant'
/** A first visit opens on Learn; after that, the last level picked. */
const LEVEL_KEY = 'mathme:gears:level'

export default function Gears() {
  const [deal, setDeal] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Learn', LEVELS)
    return { level: l, board: generate(l), n: 1 }
  })
  const [round, setRound] = useState(0)
  const next = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setDeal(e => ({ level: l, board: generate(l, Math.random, e.board), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const { level, board, n } = deal, r = RULES[level]
  const help = useHowTo('gears')
  const retry = useRetry(board, () => setRound(x => x + 1))

  return (<>
    <Game key={round} board={board} level={level} kicker={`${level.toUpperCase()} · BOARD ${n}`} onNext={() => next(level, false)}
      onRestart={() => { markTried('gears'); setRound(x => x + 1) }} retry={retry} onHelp={help.show}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => next(l, true)} onNew={() => { markTried('gears'); next(level, false) }}
        info={<span className="whitespace-nowrap">Par {parRange(r.par)}{r.impossible > 0 ? " · some can't be done" : ''}</span>} />} />
    <AnimatePresence>{help.open && <GearsHowTo onClose={help.close} />}</AnimatePresence>
  </>)
}

function Game({ board, level, kicker, onNext, onRestart, retry, onHelp, picker }: {
  board: Board; level: Level; kicker: string; onNext: () => void; onRestart: () => void; retry: Retry; onHelp: () => void; picker: ReactNode
}) {
  const reduce = !!useReducedMotion()
  const [placed, setPlaced] = useState<Gear[]>([])
  const [pick, setPick] = useState<Size>(() => sizeFor(board.motor.r, board.goal.speed) === 1 ? 2 : 1)
  const [hint, setHint] = useState(0)
  const [wrongClaim, setWrongClaim] = useState(false)
  const [msg, setMsg] = useState('')
  const [refused, setRefused] = useState<{ x: number; y: number; n: number } | null>(null)
  const [end, setEnd] = useState<End>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const tau = useTau(!reduce && !celebrate)

  const m = useMemo(() => run(board, placed), [board, placed])
  const done = useMemo(() => isSolved(board, placed), [board, placed])
  const count = placed.length

  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(count > 0 && !celebrate)

  const helped = gaveMove(hint)
  const capped = helped || wrongClaim

  function finish(stars: number, how: { par?: boolean; proved?: boolean }) {
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('gears', { paid: retry.paid, correct: 1, attempted: 1, durationMs: ms, score: count, xp: xpForBoard(level, stars), tag: levelKey(level), stars, helped: capped, ...how })
    setWon({ reward, stars })
  }

  // One sound and one reaction for each new state of the machine.
  const sig = `${m.jam ? 'jam' : ''}|${m.output ? `${m.output.way}:${m.output.speed.num}/${m.output.speed.den}` : ''}|${done}`
  const last = useRef(sig)
  useEffect(() => {
    if (sig === last.current) return
    last.current = sig
    if (m.jam) { sfx.gearJam(); buzz(60); react('oops'); return }
    if (!m.output) return
    sfx.gearRun(m.output.speed.num / m.output.speed.den)
    if (done) {
      const stars = starsFor(count, board.par, capped)
      setEnd('won'); markTried('gears')
      later(() => { sfx.gearSolve(); react('party') }, 350)
      later(() => finish(stars, { par: board.par !== null && count <= board.par && !capped }), 400)
      later(() => setCelebrate(true), 1600)
    } else if (m.output.way !== board.goal.way) later(() => { sfx.gearWrongWay(); react('shrug') }, 300)
  })

  function tap(p: Peg) {
    if (end) return
    const hit = placed.find(g => (g.x - p.x) ** 2 + (g.y - p.y) ** 2 < (g.r - 0.3) ** 2 || samePeg(g, p))
    if (hit) { setPlaced(gs => gs.filter(g => g !== hit)); sfx.gearLift(); setMsg(''); return }
    const g: Gear = { ...p, r: pick }
    if (canPlace(board, placed, g)) {
      started.current ??= performance.now()
      setPlaced(gs => [...gs, g]); sfx.gearPlace(pick); buzz(10); setMsg('')
    } else {
      setRefused({ ...p, n: Date.now() }); sfx.bump()
      setMsg(left(board, placed, pick) <= 0 ? `No ${SIZE_NAME[pick]} gears left. Take one back or pick another size.` : "That gear won't fit there: it would overlap another gear or the edge.")
    }
  }

  const undo = () => { if (end || !count) return; sfx.gearLift(); setPlaced(gs => gs.slice(0, -1)); setMsg('') }

  const claimCant = () => {
    if (end) return
    markTried('gears')
    if (board.par === null) { setEnd('cant'); sfx.proved(); react('aha') }
    else {
      sfx.wrong(); buzz(60); react('encourage'); setWrongClaim(true)
      const rest = solve(board, placed)
      setMsg(wrongClaimMsg(rest?.length ?? null, 'gear'))
    }
  }

  const nextHint = () => {
    if (end || !count || hint >= HINT_STEPS) return
    markTried('gears')
    if (hint === 0) {
      setHint(1)
      setMsg('Paint the pegs like a chessboard. Medium gears keep their peg\'s colour, Small and Large swap it. Every gear the motor turns shows the motor\'s colour.')
      return
    }
    if (hint === 1) {
      setHint(2); react('aha')
      setMsg(`Work backwards from the ringed axle. Only its gear sets the speed: ${teeth(board.motor.r)} motor teeth ÷ its teeth = ${speedText(board.goal.speed)}. Which size is that, and which paint does it have there?`)
      return
    }
    const rest = solve(board, placed)
    setHint(3); react('encourage')
    setMsg(rest ? `Pi says: a ${SIZE_NAME[rest[0].r]} gear on the ringed peg.` : "No machine works from here. Take a gear back, or maybe it can't be done?")
  }
  const hintGear = useMemo(() => (helped && !end ? solve(board, placed)?.[0] ?? null : null), [helped, end, board, placed])

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={kicker}
      headline={end === 'cant' ? "Can't be done!" : 'It runs!'}
      sub={end === 'cant' ? 'The gear the goal needs has the wrong paint for the motor.' : board.par !== null && count > board.par ? `Par is ${board.par}. Can you match it?` : 'Right on par'}
      onAgain={onNext} againLabel="Next board"
      {...parResult({ moves: count, par: board.par, stars: won.stars, xp: xpForBoard(level, won.stars), unit: 'gear' }, retry)}
      tiles={<>
        <PopTile label="GEARS" tone="sun">{end === 'cant' ? '–' : count}</PopTile>
        <PopTile label="PAR" tone="sky">{board.par ?? '–'}</PopTile>
        <PopTile label="STARS" tone="orange">{won.stars}/3</PopTile>
      </>} />
  )

  const need = sizeFor(board.motor.r, board.goal.speed)
  const line = msg || (end === 'won' ? 'It runs!'
    : m.jam ? `Jammed! These ${m.jam.loop.length} gears make a loop. Each mesh flips the way, so going round an odd loop you'd need a gear to turn both ways.`
    : m.output && m.output.way !== board.goal.way ? `The output turns ${WAY_WORD[m.output.way]}. Each mesh flips the way: try one gear more or fewer in the chain.`
    : m.output ? `It turns ${speedText(m.output.speed)}: motor ${teeth(board.motor.r)} teeth ÷ output ${teeth(placed.concat(board.fixed).find(g => samePeg(g, board.out))!.r)} teeth. Speed comes from those two gears only.`
    : count === 0 ? 'Pick a gear below, then tap a peg. Gears whose rims touch turn each other.'
    : 'Link gears from the motor to the dashed output axle.')

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Gears" sub="Make the output turn the right way at the right speed." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <div className="flex items-center gap-2">
        <div className="flex-1"><GoalStrip board={board} m={m} placed={count} solved={done} /></div>
        <button type="button" aria-label="Clear the board" onClick={() => { sfx.tap(); onRestart() }} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>

      <div className="mt-3">
        <GearsBoard board={board} placed={placed} m={m} tau={tau} still={reduce} paintView={hint >= 1 || end === 'cant'} needGhost={end === 'cant' ? need : null}
          hint={hintGear} axle={hint === 2 && !end} pick={end ? undefined : pick} onTap={end ? undefined : tap} refused={refused} canGo={p => canPlace(board, placed, { ...p, r: pick })} />
      </div>

      <div className="mt-2 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{line}</p>
      </div>

      <AnimatePresence mode="wait">
        {end === 'cant'
          ? <motion.div key="proof" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}>
              <Proof board={board} onCollect={() => { finish(starsFor(0, null, capped), { proved: true }); later(() => setCelebrate(true), 50) }} />
            </motion.div>
          : <motion.div key="play" exit={{ opacity: 0 }}>
              <div className="mt-4"><Tray pick={pick} left={s => left(board, placed, s)} onPick={s => { sfx.tap(); setPick(s) }} /></div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Btn tone="white" depth={5} className="px-3 text-base" disabled={!count || !!end} onClick={undo}>Undo</Btn>
                <HintBtn step={hint} ready={count > 0} unit="gear" onHint={nextHint} disabled={!!end} />
                <CantBtn className="col-span-2" disabled={!!end || wrongClaim} onClick={claimCant} />
              </div>
            </motion.div>}
      </AnimatePresence>

      <Strategy mode="gears">
        <p className="mt-2 font-semibold leading-relaxed text-body">Gears that touch turn opposite ways, so the way flips at every mesh. Count the gears from the motor to the output: an even count turns the output the other way from the motor, an odd count the same way. A loop with an odd number of gears jams.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Speed only depends on the motor and the output: motor teeth ÷ output teeth. The gears in between flip the way but never the speed, so the goal's speed tells you which size goes on the output.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Paint the pegs like a chessboard and swap the paint for Small and Large gears. Touching gears always share a paint, so the motor can only reach gears of its own paint. If the size the output needs has the other paint, it can't be done.</p>
      </Strategy>
    </div>
  )
}

/** The reveal for a right "Can't be done": the paint of the motor against the paint of the gear the goal needs. */
function Proof({ board, onCollect }: { board: Board; onCollect: () => void }) {
  const need = sizeFor(board.motor.r, board.goal.speed)!
  return (
    <Card className="mt-3 text-center">
      <div className="flex items-center justify-center gap-2"><Mascot mood="aha" size={56} /><h2 className="font-display text-2xl font-bold">Right, it can't be done</h2></div>
      <div className="mt-3 flex items-center justify-center gap-4 font-display font-bold">
        <span className="flex items-center gap-1.5"><span className="size-4 rounded-full" style={{ background: PAINT_SAME }} />Motor</span>
        <span className="flex items-center gap-1.5"><span className="size-4 rounded-full" style={{ background: PAINT_OTHER }} />{SIZE_NAME[need]} on the output</span>
      </div>
      <p className="mx-auto mt-3 max-w-[36ch] font-semibold text-body">
        {speedText(board.goal.speed)} needs a {SIZE_NAME[need]} gear on the output ({teeth(board.motor.r)} ÷ {teeth(need)}). Touching gears always share a paint, so everything the motor turns has its paint, and that gear has the other one.
      </p>
      <Btn onClick={onCollect} className="mt-4 min-w-48">Collect stars</Btn>
    </Card>
  )
}
