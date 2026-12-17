import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { Link } from 'react-router-dom'
import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE } from '../components/ui'
import { CELL, centre, ParReveal, ParStrip, R, RUNG_TONES, RunSlots, Stamp, TargetCard, TrailBoard } from '../components/SumTrailPieces'
import { HowToBtn, useHowTo } from '../components/HowTo'
import SumTrailHowTo from '../components/SumTrailHowTo'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import {
  BEST_KEY, HINT_AFTER_MS, HINTS, hits, huntBoard, N, pickTarget, randomBoard, refill, RUN, rungOf, RUNGS, solve, starCap, starsFor, step, xpForTarget,
  type Reveal, type Solution,
} from '../lib/sumtrail'
import type { Reward } from '../lib/game'
import { getData, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import { formatMs } from '../lib/dates'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

interface Result { stars: number; atPar: number; hints: number; xp: number; durationMs: number }

export default function SumTrail() {
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  const [run, setRun] = useState(0)
  const [out, setOut] = useState<{ r: Result; reward: Reward; isNew: boolean; prev?: number } | null>(null)
  const help = useHowTo('sumtrail')
  useImmersive(phase === 'play')

  const start = () => { setRun(r => r + 1); setPhase('play') }
  const done = useCallback((r: Result) => {
    const prev = getData().best[BEST_KEY]
    const isNew = setBest(BEST_KEY, r.stars)
    const reward = completeOther('sumtrail', {
      correct: RUN, attempted: RUN, durationMs: r.durationMs, score: r.stars, xp: r.xp, tag: BEST_KEY,
      par: r.atPar === RUN, helped: r.hints > 0,
    })
    setOut({ r, reward, isNew, prev })
    setPhase('done')
  }, [])

  if (phase === 'play') return <Run key={run} onDone={done} />
  if (phase === 'done' && out) {
    const best = getData().best[BEST_KEY] ?? out.r.stars
    return (
      <Celebrate reward={out.reward} mood={out.isNew ? 'starstruck' : out.r.stars >= 24 ? 'party' : 'proud'} kicker={out.isNew ? 'NEW BEST!' : 'SUM TRAIL'}
        headline={`${out.r.stars} stars!`}
        sub={out.isNew ? (out.prev !== undefined ? `Beat your old best of ${out.prev}` : 'Your first full run') : `Best: ${best} of ${RUN * 3}`}
        onAgain={start}
        tiles={<>
          <PopTile label="STARS" tone="sun">{out.r.stars}/{RUN * 3}</PopTile>
          <PopTile label="AT PAR" tone="mint">{out.r.atPar}/{RUN}</PopTile>
          <PopTile label="TIME" tone="sky">{formatMs(out.r.durationMs)}</PopTile>
        </>}>
        <Card className="mt-5 text-left">
          <div className="font-display text-lg font-semibold">Why the longest trail is hard</div>
          <p className="mt-1 text-sm font-semibold leading-relaxed text-body">Small numbers stretch a trail and big ones end it, so the longest trail strings together the smallest numbers it can reach, and its last few numbers must land exactly on the target. Each target was checked against every trail on its board, so par is always the true longest.</p>
        </Card>
      </Celebrate>
    )
  }

  return (
    <div className="mx-auto max-w-md">
      <AnimatePresence>{help.open && <SumTrailHowTo onClose={help.close} />}</AnimatePresence>
      <PageTitle title="Sum Trail" sub="Make the target with the longest line." action={<HowToBtn onClick={help.show} />} />
      <Card className="space-y-4">
        <div>
          <div className="mb-2 font-display text-lg font-semibold">The climb</div>
          <div className="grid grid-cols-4 gap-2">
            {RUNGS.map((r, i) => {
              const [face, side, ink] = PALETTE[RUNG_TONES[i]]
              return (
                <div key={r.label} className="rounded-2xl py-2 text-center text-xs font-extrabold" style={{ background: face, color: ink, boxShadow: `0 4px 0 ${side}` }}>
                  <div className="num text-lg">{['1–3', '4–6', '7–9', '10'][i]}</div>{i === 3 ? 'The hunt' : r.label}
                </div>
              )
            })}
          </div>
        </div>
        <p className="text-sm font-semibold text-muted">Ten targets. Use as many numbers as you can: the most possible is par, worth 3 stars. The badge says how many longest trails there are. On target 10 there's only one, and it waits until you find it. Stuck? A hint appears after a miss or 20 seconds.</p>
      </Card>
      <div className="mt-3 text-center font-bold text-muted">Best: <span className="num text-ink">{getData().best[BEST_KEY] !== undefined ? `${getData().best[BEST_KEY]} ★` : '—'}</span></div>
      <Btn tone="mint" onClick={start} className="mt-4 w-full py-4 text-2xl" autoFocus>START</Btn>
      <Strategy mode="sumtrail">
        <p className="mt-2 font-semibold leading-relaxed text-body">Small numbers stretch a trail; big ones end it. Look for a chain of small numbers that touch, then work out the gap: for 23, a chain worth 17 needs 6 more at one of its ends.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Rule numbers out before you draw. A 9 boxed in by 8s can rarely be part of a long trail, so start somewhere it can't block you. That's what the first hint shows.</p>
      </Strategy>
    </div>
  )
}

// ---------------------------------------------------------------------------
// One run: ten targets, START to the hunt.
// ---------------------------------------------------------------------------
const SIZE = N * CELL
let nextId = 0

interface Target extends Solution { board: number[]; ids: number[]; target: number; rung: number }
function deal(k: number, board: number[], ids: number[]): Target {
  const { target, rung } = pickTarget(Math.random, board, k)
  return { board, ids, target, rung, ...solve(Math.random, board, target) }
}
const freshIds = (n: number) => Array.from({ length: n }, () => ++nextId)

function Run({ onDone }: { onDone: (r: Result) => void }) {
  const [k, setK] = useState(0)
  const [t, setT] = useState<Target>(() => { const b = randomBoard(Math.random); return deal(0, b, freshIds(b.length)) })
  const [chain, setChainState] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [over, setOver] = useState(false)
  const [stars, setStars] = useState<number[]>([])
  const [stamp, setStamp] = useState<{ len: number; par: number; stars: number } | null>(null)
  const [reveal, setReveal] = useState<Reveal | null>(null)
  const [found, setFound] = useState<number[] | null>(null)
  const [rung, setRung] = useState<string | null>(null)
  const [hint, setHint] = useState(0)
  const [hintOpen, setHintOpen] = useState(false)
  const [now, setNow] = useState(() => performance.now())
  const [pi, react] = usePi(hintOpen && hint === 0 ? 'think' : 'focus')

  const svg = useRef<SVGSVGElement>(null)
  const chainRef = useRef<number[]>([])
  const active = useRef<number | null>(null)
  const penSeen = useRef(false)
  const reached = useRef(false)
  const card = useAnimationControls()
  const shake = useAnimationControls()
  const startedAt = useRef(performance.now())
  const targetAt = useRef(performance.now())
  const finished = useRef(false)
  const stats = useRef({ stars: 0, atPar: 0, hints: 0, xp: 0 })
  const onDoneRef = useRef(onDone)
  onDoneRef.current = onDone

  const hunt = k === RUN - 1
  const setChain = (c: number[]) => { chainRef.current = c; setChainState(c) }
  const sum = chain.reduce((a, i) => a + t.board[i], 0)

  // One clock: the run's time counting up, and how long this target has been up (hints open after HINT_AFTER_MS).
  useEffect(() => {
    const id = setInterval(() => {
      const n = performance.now()
      setNow(n)
      if (n - targetAt.current >= HINT_AFTER_MS) setHintOpen(true)
    }, 250)
    return () => clearInterval(id)
  }, [])

  const showStamp = (s: typeof stamp) => { setStamp(s); setTimeout(() => setStamp(null), 1000) }
  const banner = (text: string) => { setRung(text); setTimeout(() => setRung(null), 1300) }

  const next = (cells: number[], got: number) => {
    const st = stats.current
    st.stars += got; st.xp += xpForTarget(got); if (got === 3) st.atPar++
    setStars(s => [...s, got])
    setReveal({ board: t.board, target: t.target, mine: cells, trail: t.trail, par: t.par })
    const n = k + 1
    if (n >= RUN) {
      finished.current = true
      setTimeout(() => onDoneRef.current({ ...stats.current, durationMs: performance.now() - startedAt.current }), 900)
      return
    }
    // The hunt gets a fresh board, dealt so its target has exactly one longest trail.
    let nt: Target
    if (n === RUN - 1) { const b = huntBoard(Math.random); nt = deal(n, b, freshIds(b.length)) }
    else {
      const gone = new Set(cells)
      const b = refill(Math.random, t.board, cells)
      nt = deal(n, b, t.ids.map((id, i) => (gone.has(i) ? ++nextId : id)))
    }
    if (rungOf(n) > rungOf(k)) {
      sfx.tighten(); react('aha')
      banner(n === RUN - 1 ? 'The hunt: only one longest trail' : `Next rung: ${RUNGS[rungOf(n)].label.toLowerCase()} longest trails`)
    }
    setK(n); setT(nt); setFound(null)
    setHint(0); setHintOpen(false); targetAt.current = performance.now()
  }

  const land = (cells: number[]) => {
    const len = cells.length, atPar = len >= t.par, got = starsFor(len, t.par, hint)
    showStamp({ len, par: t.par, stars: got })
    // The hunt waits for its one longest trail: a shorter one stays drawn, and its stars can be taken.
    if (hunt && !atPar) { sfx.retract(); react('aha'); setFound(cells); return }
    if (got === 3) { sfx.par(); react('cheer'); blast(0.6) } else { sfx.correct(got); react('correct') }
    card.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    next(cells, got)
  }

  const overshoot = () => {
    sfx.wrong(); buzz(); react('oops'); setOver(true); setHintOpen(true)
    shake.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
    setTimeout(() => { setOver(false); setChain([]); setTip(null) }, 420)
  }

  const takeHint = () => {
    if (hint >= HINTS) return
    sfx.tap(); setHint(h => h + 1); stats.current.hints++
  }

  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE }
  }
  // Only the inner part of a bubble counts, so cutting a corner between two bubbles doesn't grab a diagonal by accident.
  const hit = (p: { x: number; y: number }) => t.board.findIndex((_, i) => { const c = centre(i); return Math.hypot(c.x - p.x, c.y - p.y) < R * 0.8 })

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'pen') penSeen.current = true
    if (e.pointerType === 'touch' && penSeen.current) return // a palm resting on the screen while using a pen
    if (active.current !== null || over || finished.current) return
    const p = toBoard(e), i = hit(p)
    if (i < 0) return
    e.preventDefault()
    active.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    reached.current = false
    setFound(null); setChain([i]); setTip(p); sfx.plink(0)
  }
  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current || over) return
    const p = toBoard(e)
    setTip(p)
    const i = hit(p)
    if (i < 0) return
    const r = step(t.board, chainRef.current, i, t.target)
    if (r.kind === 'ignore') return
    setChain(r.chain)
    if (r.kind === 'over') { active.current = null; overshoot(); return }
    sfx.plink(r.chain.length - 1)
    if (r.chain.length === t.par && !reached.current) { reached.current = true; sfx.reach() }
  }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    const c = chainRef.current
    if (!finished.current && hits(t.board, c, t.target)) land(c)
    else if (c.length) sfx.retract()
    setChain([]); setTip(null)
  }

  const takeFound = () => {
    if (!found || finished.current) return
    const got = starsFor(found.length, t.par, hint)
    sfx.correct(got); react('correct')
    next(found, got)
  }

  const shown = chain.length ? chain : found ?? []
  const elapsed = now - startedAt.current
  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      {/* Top bar: quit, progress through the run, time counting up */}
      <div className="flex items-center gap-3">
        <Link to="/" aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></Link>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line">
          <motion.div className="h-full rounded-full bg-lilac" animate={{ width: `${Math.max(k / RUN, 0.02) * 100}%` }}
            style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
        </div>
        <div className="num flex items-center gap-1 text-lg font-bold text-sun-d" aria-label={`Time ${formatMs(elapsed)}`}>
          <Icon name="clock" size={18} />{Math.floor(elapsed / 60000)}:{String(Math.floor((elapsed % 60000) / 1000)).padStart(2, '0')}
        </div>
      </div>

      <RunSlots stars={stars} at={k} rungOf={rungOf} />

      <TargetCard pi={pi} sum={sum} target={t.target} targetKey={`${t.target}-${k}`} parts={chain.map(i => t.board[i])} over={over} card={card} floaters={[]}>
        <Stamp s={stamp} />
        <AnimatePresence>
          {rung && (
            <motion.div initial={{ y: 10, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
              className="pointer-events-none absolute inset-x-0 -bottom-4 z-20 flex justify-center" aria-live="polite">
              <div className="flex items-center gap-1 rounded-full bg-violet px-3 py-1 text-sm font-extrabold text-white shadow-[0_3px_0_#4a2fc4]"><Icon name="ladder" size={15} />{rung}</div>
            </motion.div>
          )}
        </AnimatePresence>
      </TargetCard>
      <ParStrip parWays={t.parWays} par={t.par} len={chain.length} pop={`${t.target}-${k}`} />

      <TrailBoard board={t.board} ids={t.ids} chain={shown} over={over} tip={tip} shake={shake} svgRef={svg}
        onDown={down} onMove={move} onUp={up}
        faded={hint >= 1 ? t.dead : undefined} ring={hint >= 2 ? t.trail[0] : null} next={hint >= 3 ? t.trail[1] : null}
        label={`Number grid, 4 by 4. Make ${t.target} with as many numbers as you can; par is ${t.par}. Numbers row by row: ${t.board.join(', ')}.`} />

      {/* Hints: nothing until a miss or 20 seconds on this target, then one step at a time. */}
      <div className="mt-3 flex min-h-12 flex-col items-center justify-center gap-1">
        <AnimatePresence mode="popLayout">
          {hint > 0 && (
            <motion.p key={`say${hint}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="text-center text-sm font-bold text-ink" aria-live="polite">
              {hint === 1 ? (t.dead.length ? `Faded numbers aren't in any longest trail for ${t.target}.` : 'Every number is in some longest trail here.')
                : hint === 2 ? 'A longest trail starts on the ringed number.' : 'That trail goes here next. The rest is yours.'}
            </motion.p>
          )}
          {hintOpen && hint < HINTS && !found && (
            <motion.div key={`btn${hint}`} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }} className="flex items-center gap-2">
              <Btn tone="sun" depth={4} className="flex items-center gap-1.5 px-3 py-2 text-sm" silent onClick={takeHint}>
                <Icon name="lightbulb" size={16} />Hint {hint + 1}/{HINTS}: {['Rule out', 'Where to start', 'First step'][hint]}
              </Btn>
              <span className="text-xs font-bold text-muted">{starCap(hint + 1) === 3 ? 'free' : `max ${'★'.repeat(starCap(hint + 1))} here`}</span>
            </motion.div>
          )}
        </AnimatePresence>
        {hunt && (found
          ? <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-muted">{found.length} of {t.par}: a longer one exists</span>
              <Btn tone="white" depth={4} className="px-3 py-2 text-sm" onClick={takeFound}>Take {'★'.repeat(starsFor(found.length, t.par, hint))}</Btn>
            </div>
          : <span className="text-center text-sm font-bold text-muted">The hunt: make {t.target} with {t.par} numbers. Shorter trails stay on the board.</span>)}
      </div>

      <div className="mt-2 min-h-24">
        <AnimatePresence mode="wait">{reveal && <ParReveal key={`${reveal.target}-${k}`} r={reveal} />}</AnimatePresence>
      </div>
    </div>
  )
}
