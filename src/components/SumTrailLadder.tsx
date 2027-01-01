import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useAnimationControls } from 'motion/react'
import { BURST_MS, LadderRail, PopCount, TargetCard, TrailBoard, type Burst } from './SumTrailPieces'
import { useTrailPen } from './useTrailPen'
import { freshIds, idsAfter, newId } from './trailIds'
import { usePi } from './Mascot'
import { Icon } from './icons'
import {
  LADDER_CLOCK_MS, LADDER_START, LADDER_XP, ladderBoard, ladderKey, ladderLift, ladderScore, ladderStart, popXp, pops,
} from '../lib/sumtrail'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

export interface LadderResult {
  /** The highest target made (0 if none). */
  reached: number
  /** Targets made. */
  made: number
  /** What ended the round. */
  why: 'short' | 'over' | 'time'
  clock: boolean
  pops: number
  xp: number
  durationMs: number
}

/**
 * One round of the ladder (hook sumtrail-2): targets go up by one from 10,
 * one line that misses ends it, and the score is the highest target made.
 * The board falls after every clear as on the climb, and is rolled until some
 * line makes the next target (ladderBoard), so every miss had a line to find.
 */
export default function SumTrailLadder({ clock, onDone }: { clock: boolean; onDone: (r: LadderResult) => void }) {
  const [board, setBoard] = useState(() => ladderStart(Math.random))
  const [ids, setIds] = useState(() => freshIds(board.length))
  const [target, setTarget] = useState(LADDER_START)
  const [src, setSrc] = useState<number[] | null>(null)
  const [over, setOver] = useState(false)
  const [burst, setBurst] = useState<Burst | null>(null)
  const [sparks, setSparks] = useState<Burst | null>(null)
  const [popTotal, setPopTotal] = useState(0)
  const [ended, setEnded] = useState<LadderResult['why'] | null>(null)
  const [now, setNow] = useState(() => performance.now())
  const [pi, react] = usePi('focus')

  const card = useAnimationControls()
  const shake = useAnimationControls()
  const busy = useRef(false)
  const startedAt = useRef(performance.now())
  const stats = useRef({ made: 0, pops: 0, xp: 0 })
  const timers = useRef<number[]>([])
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)) }

  const best = getData().best[ladderKey(clock)] ?? 0
  const left = clock ? Math.max(0, LADDER_CLOCK_MS - (now - startedAt.current)) : null

  /** The round is over: say why for a moment over the board, then the results. */
  const end = (why: LadderResult['why']) => {
    if (ended) return
    busy.current = true
    setEnded(why)
    // Going past snaps the line on the board, with its own sound.
    if (why === 'time') { sfx.retract(); react('aha') } else { if (why !== 'over') sfx.wrong(); buzz(); react('oops') }
    const st = stats.current
    later(1400, () => onDoneRef.current({ reached: ladderScore(target), made: st.made, why, clock, pops: st.pops, xp: st.xp, durationMs: performance.now() - startedAt.current }))
  }

  // The opt-in clock: one tick a quarter second, and the round ends at zero.
  useEffect(() => {
    if (!clock) return
    const id = setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(id)
  }, [clock])
  useEffect(() => { if (left === 0 && !ended && !busy.current) end('time') })

  /** A hit: the trail and its twins pop, the board falls, and the target goes up by one. */
  const up = (cells: number[]) => {
    const popped = pops(board, cells)
    const value = popped.reduce((a, i) => a + board[i], 0)
    const st = stats.current
    st.made++; st.pops += value; st.xp += LADDER_XP + popXp(popped.length)
    sfx.correct(Math.min(target - LADDER_START, 12))
    react(popped.length >= 3 ? 'cheer' : 'correct')
    card.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    const b: Burst = { key: newId(), clear: cells, pop: popped, board }
    setBurst(b); setSparks(b); later(700, () => setSparks(x => (x?.key === b.key ? null : x)))
    if (popped.length) { later(90, () => sfx.twins(popped.length)); setPopTotal(x => x + value) }
    busy.current = true
    later(BURST_MS, () => {
      const next = ladderBoard(Math.random, board, [...cells, ...popped], target + 1)
      setBoard(next.board)
      setIds(next.src ? idsAfter(ids, next.src) : freshIds(next.board.length))
      setSrc(next.src)
      setTarget(t => t + 1)
      setBurst(null)
      busy.current = false
    })
  }

  const pen = useTrailPen({
    board, target,
    locked: () => over || busy.current || !!ended,
    onOver: () => {
      setOver(true)
      shake.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
      later(420, () => { setOver(false); pen.clear() })
      end('over')
    },
    onLift: c => {
      const r = ladderLift(board, c, target)
      if (r === 'up') up(c)
      else if (r === 'miss') end('short')
      else if (c.length) sfx.retract()
    },
  })
  const chain = pen.chain
  const sum = chain.reduce((a, i) => a + board[i], 0)

  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      <div className="flex items-center gap-3">
        <Link to="/" aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></Link>
        <div className="flex-1 font-display text-lg font-bold">The ladder</div>
        <PopCount total={popTotal} />
      </div>

      <LadderRail target={target} best={best} left={left} start={LADDER_START} />

      <TargetCard pi={pi} sum={sum} target={target} targetKey={`${target}`} parts={chain.map(i => board[i])} over={over} card={card} floaters={[]} />

      <div className="relative">
        <TrailBoard board={board} ids={ids} chain={chain} over={over} tip={pen.tip} shake={shake} svgRef={pen.svg}
          onDown={pen.down} onMove={pen.move} onUp={pen.up} src={src} burst={burst} sparks={sparks} target={target}
          wouldPop={!burst && !over && !ended ? pops(board, chain) : undefined}
          label={`Number grid, 4 by 4. Make ${target} with one line. Numbers row by row: ${board.join(', ')}.`} />
        {ended && (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
            className="absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-3xl bg-card p-4 text-center shadow-[0_6px_0_var(--color-side)]" aria-live="polite">
            <div className="text-xs font-extrabold tracking-widest text-lilac-d">{ended === 'time' ? 'TIME IS UP' : ended === 'over' ? 'WENT PAST THE TARGET' : 'CAME UP SHORT'}</div>
            <div className="font-display text-3xl font-bold">{ladderScore(target) ? `You reached ${ladderScore(target)}` : 'No targets yet'}</div>
          </motion.div>
        )}
      </div>

      <p className="mt-3 text-center text-sm font-bold text-muted">Make {target} with any line. Matching neighbours pop. One miss ends the round.</p>
    </div>
  )
}
