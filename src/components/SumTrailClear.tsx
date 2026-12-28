import { useEffect, useMemo, useRef, useState, type ComponentProps, type PointerEvent, type Ref } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PALETTE } from './ui'
import Mascot, { usePi } from './Mascot'
import { CELL, R, toneFor } from './SumTrailPieces'
import { Icon } from './icons'
import {
  CLEAR_RUN, CLEAR_TIERS, clearLevel, clearLift, clearSolver, clearStars, clearState, clearStep, clearXp, fullMask, layout, listOf, maskOf, twinsAt,
  valuesAt, type ClearLevel, type ClearState, type Shape,
} from '../lib/sumtrailClear'
import { buzz, sfx } from '../lib/sound'

/**
 * Sum Trail's third way to play, Clear the board (hook sumtrail-4): four calm
 * levels on 3×3 and 4×3 boards. Every line must make the target; empty the
 * board in the fewest lines. Twins pop and the numbers above fall, as on the
 * climb, but no new numbers come in. Par, the card's "par still in reach" and
 * "can't clear from here" all come from the exact solver in sumtrailClear.ts.
 * Undo and Restart are free; only the lines on the board when it empties count.
 */

const VIOLET = '#7b61ff', CORAL = '#ff6b6b', GOLD = '#ffc83d', MINT = '#22c493'

const STATE_TEXT: Record<ClearState, string> = { cleared: 'Cleared', par: 'Par still in reach', over: 'Par is out of reach', stuck: "Can't clear from here" }
const STATE_COLOR: Record<ClearState, string> = { cleared: MINT, par: MINT, over: GOLD, stuck: CORAL }

/** The card above the board: Pi, the target, the line's sum so far, and a dot per line against par. */
export function ClearCard({ pi, target, parts, over, lines, par, state, level }: {
  pi: Omit<ComponentProps<typeof Mascot>, 'size'>
  target: number
  /** The numbers drawn so far. */
  parts: number[]
  over: boolean
  lines: number
  par: number
  state: ClearState
  /** "Level 2 of 4", when there is one. */
  level?: string
}) {
  const sum = parts.reduce((a, b) => a + b, 0)
  return (
    <div className="relative mt-6">
      <div className="absolute -top-8 -left-3 z-10"><Mascot {...pi} size={64} /></div>
      <div className="flex items-center gap-3 rounded-[28px] bg-card px-5 py-4 shadow-[0_6px_0_var(--color-side)]">
        <div className="min-w-0 flex-1 pl-10">
          <div className="text-xs font-extrabold tracking-widest text-lilac-d">EVERY LINE MAKES</div>
          <div className="num text-5xl font-bold leading-none" data-testid="target">{target}</div>
          <div className={`num mt-1 h-5 truncate text-sm font-bold ${over ? 'text-bad' : 'text-muted'}`}>{parts.length ? `${parts.join(' + ')} = ${sum}` : ''}</div>
        </div>
        <div className="text-right">
          {level && <div className="text-[11px] font-extrabold tracking-widest text-muted">{level}</div>}
          <div className="text-xs font-extrabold tracking-widest text-lilac-d">LINES · PAR {par}</div>
          <div className="mt-1 flex justify-end gap-1.5" aria-label={`${lines} lines, par ${par}`}>
            {Array.from({ length: Math.max(par, lines) }, (_, k) => (
              <motion.span key={k} initial={false} animate={{ scale: k < lines ? [1.35, 1] : 1 }} className="inline-block size-4 rounded-full"
                style={{ background: k < lines ? (k < par ? VIOLET : CORAL) : 'var(--color-line)' }} />
            ))}
          </div>
          <div className="mt-1 text-xs font-bold" style={{ color: STATE_COLOR[state] }} aria-live="polite">{STATE_TEXT[state]}</div>
        </div>
      </div>
    </div>
  )
}

/**
 * The board: a bubble per number still on it, keyed by its cell, so when
 * gravity moves a number its bubble springs to the new place. Empty places
 * show a small dot so the board's shape stays readable.
 */
export function ClearBoard({ board, left, shape, target, chain, over, tip, leaving, svgRef, onDown, onMove, onUp, aim, still, label }: {
  board: readonly number[]; left: number; shape: Shape; target: number
  /** The places drawn so far, in order. */
  chain: readonly number[]
  over: boolean
  tip?: { x: number; y: number } | null
  /** A clear in progress: the line's places leave, the twins pop. */
  leaving: { line: readonly number[]; pop: readonly number[] } | null
  svgRef?: Ref<SVGSVGElement>
  onDown?: (e: PointerEvent<SVGSVGElement>) => void
  onMove?: (e: PointerEvent<SVGSVGElement>) => void
  onUp?: (e: PointerEvent<SVGSVGElement>) => void
  /** How to play: marks each place for the ghost hand. */
  aim?: (p: number) => (el: HTMLElement | null) => void
  still?: boolean
  label: string
}) {
  const { w, h } = shape
  const at = layout(left, shape)
  const centre = (p: number) => ({ x: (p % w) * CELL + CELL / 2, y: Math.floor(p / w) * CELL + CELL / 2 })
  const vals = at.map(c => (c >= 0 ? board[c] : 0))
  const sum = chain.reduce((s, p) => s + vals[p], 0)
  const hit = !over && chain.length >= 2 && sum === target
  // While the line makes the target, dashed rings show what would pop if it lifted now.
  const wouldPop = hit ? listOf(twinsAt(board, at, maskOf(chain), shape)) : []
  const lineColor = over ? CORAL : VIOLET
  const pts = [...chain.map(centre), ...(tip && !over ? [tip] : [])].map(p => `${p.x},${p.y}`).join(' ')
  return (
    <div className="relative mx-auto mt-5 rounded-[28px] bg-soft p-2 shadow-[inset_0_3px_0_var(--color-side)]" style={{ maxWidth: w === 3 ? 340 : 440 }}>
      <svg ref={svgRef} viewBox={`0 0 ${w * CELL} ${h * CELL}`} className="block w-full cursor-crosshair touch-none overflow-visible"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="img" aria-label={label}>
        {at.map((c, p) => {
          if (c >= 0) return null
          const o = centre(p)
          return <circle key={`hole${p}`} cx={o.x} cy={o.y} r={9} fill="var(--color-line)" />
        })}
        {chain.length > 0 && <polyline points={pts} fill="none" stroke={lineColor} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />}
        <AnimatePresence initial={false}>
          {at.map((c, p) => {
            if (c < 0) return null
            const o = centre(p), v = board[c], [face, side, text] = PALETTE[toneFor(v)], inChain = chain.includes(p)
            const popping = !!leaving?.pop.includes(p), going = popping || !!leaving?.line.includes(p)
            return (
              <motion.g key={c} initial={still ? false : { x: o.x, y: o.y - 40, opacity: 0 }}
                animate={going && !still
                  ? { x: o.x, y: o.y, scale: popping ? [1, 1.35, 0] : [1.12, 0], opacity: popping ? [1, 1, 0] : [1, 0] }
                  : { x: o.x, y: o.y, opacity: going ? 0 : 1, scale: inChain ? 1.12 : 1 }}
                exit={{ opacity: 0, scale: 0, transition: { duration: 0.12 } }}
                transition={going
                  ? { duration: popping ? 0.28 : 0.2, delay: popping ? 0.08 + leaving!.pop.indexOf(p) * 0.04 : 0, ease: 'easeOut' }
                  : { type: 'spring', stiffness: 380, damping: 22 }}>
                <circle cx={0} cy={5} r={R} fill={side} />
                <circle cx={0} cy={0} r={R} fill={face} stroke={inChain ? lineColor : 'none'} strokeWidth={6} />
                <text x={0} y={13} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={38} fill={text} style={{ pointerEvents: 'none' }}>{v}</text>
              </motion.g>
            )
          })}
        </AnimatePresence>
        {wouldPop.map(p => {
          const o = centre(p)
          return (
            <motion.circle key={`pv${p}`} cx={o.x} cy={o.y} r={R + 8} fill="none" stroke={GOLD} strokeWidth={5} strokeDasharray="9 7" pointerEvents="none"
              initial={{ opacity: 0 }} animate={{ opacity: 1 }} />
          )
        })}
      </svg>
      {aim && (
        <div className="pointer-events-none absolute inset-2" aria-hidden="true">
          {at.map((_, p) => (
            <div key={p} ref={aim(p)} className="absolute"
              style={{ left: `${((p % w) / w) * 100}%`, top: `${(Math.floor(p / w) / h) * 100}%`, width: `${100 / w}%`, height: `${100 / h}%` }} />
          ))}
        </div>
      )}
    </div>
  )
}

export interface ClearResult { stars: number; atPar: number; xp: number; durationMs: number }

/** One run: CLEAR_RUN levels, Warm-up to Deep. */
export default function SumTrailClear({ onDone }: { onDone: (r: ClearResult) => void }) {
  const [k, setK] = useState(0)
  const [level, setLevel] = useState<ClearLevel>(() => clearLevel(Math.random, CLEAR_TIERS[0]))
  const stats = useRef({ stars: 0, atPar: 0, xp: 0 })
  const startedAt = useRef(performance.now())
  const next = (stars: number) => {
    const st = stats.current
    st.stars += stars; st.xp += clearXp(stars); if (stars === 3) st.atPar++
    if (k + 1 >= CLEAR_RUN) { onDone({ ...st, durationMs: performance.now() - startedAt.current }); return }
    setLevel(clearLevel(Math.random, CLEAR_TIERS[k + 1]))
    setK(k + 1)
  }
  return <Level key={k} level={level} label={`LEVEL ${k + 1} OF ${CLEAR_RUN}`} last={k + 1 >= CLEAR_RUN} onNext={next} />
}

function Level({ level, label, last, onNext }: { level: ClearLevel; label: string; last: boolean; onNext: (stars: number) => void }) {
  const { board, target, par } = level
  const shape = useMemo(() => ({ w: level.w, h: level.h }), [level.w, level.h])
  const solver = useMemo(() => clearSolver(board, target, shape), [board, target, shape])
  const [history, setHistory] = useState<number[]>(() => [fullMask(shape)])
  const left = history[history.length - 1]
  const lines = history.length - 1
  const state = clearState(lines, solver.left(left), par)
  const won = state === 'cleared'

  const [chain, setChainState] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [over, setOver] = useState(false)
  const [leaving, setLeaving] = useState<{ line: number[]; pop: number[] } | null>(null)
  const [pi, react] = usePi(state === 'stuck' ? 'worried' : 'focus')
  const svg = useRef<SVGSVGElement>(null)
  const active = useRef<number | null>(null)
  const chainRef = useRef<number[]>([])
  const overRef = useRef(false)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, ms)) }
  const setChain = (c: number[]) => { chainRef.current = c; setChainState(c) }

  const vals = valuesAt(board, left, shape)
  const W = shape.w * CELL, H = shape.h * CELL
  const centre = (p: number) => ({ x: (p % shape.w) * CELL + CELL / 2, y: Math.floor(p / shape.w) * CELL + CELL / 2 })
  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H }
  }
  // Only the inner part of a bubble counts, so cutting a corner doesn't grab a diagonal by accident.
  const hitAt = (pt: { x: number; y: number }) => vals.findIndex((v, p) => v !== null && Math.hypot(centre(p).x - pt.x, centre(p).y - pt.y) < R * 0.8)

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (active.current !== null || leaving || won) return
    const pt = toBoard(e), p = hitAt(pt)
    if (p < 0) return
    e.preventDefault()
    active.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    overRef.current = false; setOver(false)
    setChain([p]); setTip(pt); sfx.plink(0)
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current || overRef.current) return
    const pt = toBoard(e)
    setTip(pt)
    const p = hitAt(pt)
    if (p < 0) return
    const r = clearStep(vals, chainRef.current, p, target, shape.w)
    if (r.kind === 'ignore') return
    setChain(r.chain)
    if (r.kind === 'undo') { sfx.retract(); return }
    if (r.kind === 'over') { overRef.current = true; setOver(true); sfx.wrong(); buzz(40); react('oops'); return }
    if (r.sum === target) sfx.reach(); else sfx.plink(r.chain.length - 1)
  }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    setTip(null)
    const c = chainRef.current
    if (overRef.current) { later(260, () => { setChain([]); overRef.current = false; setOver(false) }); return }
    const mv = clearLift(board, left, c, target, shape)
    setChain([])
    if (!mv) { if (c.length >= 2) sfx.retract(); return }
    const pop = listOf(mv.pop)
    setLeaving({ line: c, pop })
    sfx.correct(lines)
    if (pop.length) later(80, () => sfx.twins(pop.length))
    buzz(25)
    later(320, () => {
      setLeaving(null)
      setHistory(hs => [...hs, mv.after])
      if (!mv.after) { sfx.solved(lines + 1 <= par); react(lines + 1 <= par ? 'party' : 'proud'); return }
      later(140, sfx.fall)
      const toGo = solver.left(mv.after)
      react(toGo === Infinity ? 'shrug' : lines + 1 + toGo <= par ? (pop.length ? 'cheer' : 'correct') : 'aha')
    })
  }

  const busy = !!leaving
  const undo = () => { if (history.length > 1 && !busy && !won) { setHistory(hs => hs.slice(0, -1)); sfx.retract() } }
  const restart = () => { if (history.length > 1 && !busy) { setHistory([fullMask(shape)]) } }
  // Keyboard: Z (or Backspace) undoes, R restarts.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return
      if (e.key === 'z' || e.key === 'Z' || e.key === 'Backspace') undo()
      else if (e.key === 'r' || e.key === 'R') restart()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const stars = won ? clearStars(lines, par) : 0
  return (
    <div className="mx-auto max-w-md">
      <ClearCard pi={pi} target={target} parts={chain.map(p => vals[p]!)} over={over} lines={lines} par={par} state={state} level={label} />
      <ClearBoard board={board} left={left} shape={shape} target={target} chain={chain} over={over} tip={tip} leaving={leaving} svgRef={svg} onDown={down} onMove={move} onUp={up}
        label={`Number grid, ${shape.w} by ${shape.h}. Every line must make ${target}. Par is ${par} lines.`} />
      {!won && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Btn tone="sky" depth={4} className="inline-flex items-center justify-center gap-1" onClick={undo} disabled={history.length < 2 || busy}><Icon name="back" size={18} /> Undo</Btn>
          <Btn tone="sun" depth={4} onClick={restart} disabled={history.length < 2 || busy}>Restart</Btn>
        </div>
      )}
      <AnimatePresence>
        {won && (
          <motion.div initial={{ y: 20, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 22, delay: 0.15 }}>
            <Card className="mt-4 text-center">
              <div className="text-3xl text-sun-d" aria-label={`${stars} stars`}>{'★'.repeat(stars)}<span className="opacity-25">{'★'.repeat(3 - stars)}</span></div>
              <div className="mt-1 font-display text-xl font-bold">Cleared in {lines} {lines === 1 ? 'line' : 'lines'}</div>
              <div className="text-sm font-semibold text-muted">{lines <= par ? 'That’s par, the fewest possible.' : `Par is ${par}. Restart to try for fewer.`}</div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Btn tone="sun" depth={4} onClick={restart}>Try again</Btn>
                <Btn tone="mint" depth={4} onClick={() => onNext(stars)} autoFocus>{last ? 'Finish' : 'Next level'}</Btn>
              </div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
