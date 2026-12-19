import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented, Tile } from '../components/ui'
import { Lot, useLotSize, type Glow } from '../components/TrafficPieces'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { addMove, bestMove, blockers, makeBoard, N, room, won, type Board, type Level, type Move } from '../lib/traffic'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype for traffic-1 "Rush hour" (docs/hooks/traffic.md): a run of lots,
 * par climbing by one each lot, a count of lots cleared at par in a row, and
 * the run over on the first lot finished over par. Three looks for the run's
 * counter and its run-over screen; the "One lot / Rush hour" switch shows
 * where the run would sit next to the usual levels.
 *
 * Fake data only: the best run lives in this page's state, nothing is saved
 * and no XP is given. Lots are real, with an exact par: the prototype makes
 * a board with the real makeBoard and starts it k moves from the exit along
 * a best line (Board.left is exact for every position the traffic can reach).
 * The real build gives makeBoard a single-number par range instead, as the
 * hook says.
 */

type Look = 'road' | 'chip' | 'ticket'
/** Proposed: the run starts at par 3 (Easy's lowest) and tops out at 16 (Hard's highest); past that every lot is par 16. */
const START = 3, TOP = 16
const parOf = (cleared: number) => Math.min(START + cleared, TOP)
const levelFor = (p: number): Level => (p <= 5 ? 'Easy' : p <= 9 ? 'Normal' : 'Hard')

/** A real lot whose par is exactly k: a board with par at least k, started k moves from the exit along a best line. */
function rushLot(k: number, avoid?: Board): Board {
  for (let t = 0; t < 40; t++) {
    const b = makeBoard(levelFor(k), Math.random, avoid)
    if (b.par < k) continue
    let pos = [...b.pos]
    while (b.left(pos) > k) { const m = bestMove(b, pos); if (!m) break; pos[m[0]] = m[1] }
    if (b.left(pos) === k) return { ...b, pos, par: k }
  }
  /* v8 ignore next */
  throw new Error('no lot')
}

export default function TrafficRushProto() {
  const [look, setLook] = useState<Look>('road')
  const [way, setWay] = useState<'one' | 'rush'>('rush')
  const [best, setBest] = useState(4)
  const [run, setRun] = useState<{ cleared: number; board: Board; round: number } | null>(null)
  const [over, setOver] = useState<{ cleared: number; par: number; moves: number; prev: number } | null>(null)
  const ahead = useRef<Board | null>(null)
  useEffect(() => {
    ahead.current = null
    if (!run) return
    const t = window.setTimeout(() => { ahead.current = rushLot(parOf(run.cleared + 1), run.board) }, 900)
    return () => clearTimeout(t)
  }, [run])

  const start = () => { setOver(null); setRun({ cleared: 0, board: rushLot(START), round: Date.now() }); sfx.swish(true) }
  const cleared = () => setRun(r => r && ({ cleared: r.cleared + 1, board: ahead.current ?? rushLot(parOf(r.cleared + 1), r.board), round: r.round + 1 }))
  const missed = (moves: number) => {
    if (!run) return
    const prev = best
    if (run.cleared > best) { setBest(run.cleared); sfx.levelUp() } else sfx.piWins()
    buzz(30)
    setOver({ cleared: run.cleared, par: run.board.par, moves, prev })
    setRun(null)
  }

  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-line p-2">
        <span className="text-xs font-extrabold tracking-wider text-muted">LOOK</span>
        <Segmented value={look} onChange={setLook} options={[{ v: 'road', label: 'Road' }, { v: 'chip', label: 'Chips' }, { v: 'ticket', label: 'Ticket' }]} />
      </div>

      {run ? (
        <RushLot key={run.round} board={run.board} cleared={run.cleared} best={best} look={look} onCleared={cleared} onMissed={missed} onQuit={() => missed(-1)} />
      ) : over ? (
        <Over look={look} {...over} best={best} onAgain={start} onBack={() => setOver(null)} />
      ) : (
        <>
          <PageTitle title="Traffic" sub="Drag the cars and trucks along their lanes until yours can drive out." back="/lab" />
          <div className="mb-3 flex justify-center">
            <Segmented value={way} onChange={setWay} options={[{ v: 'one', label: 'One lot' }, { v: 'rush', label: 'Rush hour' }]} />
          </div>
          {way === 'one' ? (
            <Card className="text-center font-semibold text-muted">The usual Easy / Normal / Hard picker and one lot at a time stay here, as today.</Card>
          ) : (
            <Card>
              <div className="flex items-center gap-3">
                <div className="grid size-12 place-items-center rounded-2xl bg-orange text-white shadow-[0_4px_0_#d6702e]"><Icon name="car" size={26} /></div>
                <div className="flex-1">
                  <div className="font-display text-lg font-semibold">Rush hour</div>
                  <p className="text-sm font-semibold leading-snug text-muted">Lot after lot, par goes up by one. Drive out at par to keep going. One lot over par ends the run.</p>
                </div>
              </div>
              <div className="mt-3 flex items-center justify-between rounded-2xl bg-soft px-3 py-2 text-sm font-extrabold text-muted">
                <span>Starts at par {START}</span><span>Best run <b className="num font-display text-lg text-ink">{best}</b></span>
              </div>
              <Btn tone="orange" className="mt-3 w-full" onClick={start}>Start the run</Btn>
            </Card>
          )}
          <p className="mt-4 text-center text-xs font-semibold text-muted">Prototype: the best run is pretend (starts at 4) and nothing is saved.</p>
        </>
      )}
    </div>
  )
}

/* ---------- the three counters ---------- */

function Counter({ look, cleared, best, par, flash }: { look: Look; cleared: number; best: number; par: number; flash: boolean }) {
  const reduce = !!useReducedMotion()
  const pop = reduce ? {} : { initial: { scale: 1.5 }, animate: { scale: 1 }, transition: { type: 'spring' as const, stiffness: 500, damping: 18 } }
  if (look === 'chip') return (
    <div className="grid grid-cols-3 gap-2">
      <Tile label="AT PAR" tone="sun"><motion.span key={cleared} className="inline-block" {...pop}>{cleared}</motion.span></Tile>
      <Tile label="THIS PAR" tone="mint">{par}</Tile>
      <Tile label="BEST" tone="lilac">{Math.max(best, cleared)}</Tile>
    </div>
  )
  if (look === 'ticket') return <Ticket cleared={cleared} par={par} flash={flash} />
  return <Road cleared={cleared} best={best} par={par} />
}

/** Road: one marker per lot with its par, your car on the lot you're in, a flag at your best run. */
function Road({ cleared, best, par, missed }: { cleared: number; best: number; par: number; missed?: boolean }) {
  const first = Math.max(0, cleared - 3), shown = Array.from({ length: 6 }, (_, k) => first + k)
  return (
    <div className="rounded-3xl bg-card px-3 pb-2 pt-3 shadow-[0_5px_0_var(--color-side)]">
      <div className="relative flex items-end justify-between">
        <div className="absolute inset-x-1 bottom-[22px] h-1.5 rounded-full bg-line" />
        {shown.map(i => {
          const p = parOf(i), done = i < cleared, here = i === cleared, flag = i === best && best > 0
          return (
            <div key={i} className="relative z-10 flex w-11 flex-col items-center">
              <div className="h-7">
                {here && <motion.div layoutId="rush-car" transition={{ type: 'spring', stiffness: 420, damping: 30 }}
                  className="h-5 w-9 rounded-md" style={{ background: PALETTE.coral[0], boxShadow: `inset 0 -3px 0 ${PALETTE.coral[1]}` }} />}
                {!here && flag && <span className="text-lilac-d" title="Your best run"><Icon name="trophy" size={20} /></span>}
              </div>
              <motion.div initial={false} animate={{ scale: here ? 1.12 : 1 }}
                className={`num grid size-9 place-items-center rounded-xl font-display text-sm font-bold ${here && missed ? 'bg-coral text-white' : done ? 'bg-mint text-deep' : here ? 'bg-sun text-deep' : 'bg-soft text-muted'}`}>
                {done ? <Icon name="check" size={16} /> : p}
              </motion.div>
            </div>
          )
        })}
      </div>
      <div className="mt-1 flex justify-between px-1 text-xs font-extrabold text-muted">
        <span>{cleared} at par in a row</span><span>best {Math.max(best, cleared)}</span>
      </div>
    </div>
  )
}

/** Ticket: a parking ticket that gets a stamp for each lot cleared at par. */
function Ticket({ cleared, par, flash, over }: { cleared: number; par: number; flash?: boolean; over?: boolean }) {
  const reduce = !!useReducedMotion()
  const slots = Math.max(6, cleared + 1)
  return (
    <div className="relative rounded-2xl bg-card px-3 py-2 shadow-[0_5px_0_var(--color-side)]">
      <div className="flex items-center justify-between border-b-2 border-dashed border-line pb-1 text-[11px] font-extrabold tracking-widest text-muted">
        <span>RUSH HOUR TICKET</span><span>{cleared} STAMPED</span>
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {Array.from({ length: slots }, (_, i) => {
          const done = i < cleared, here = i === cleared
          return (
            <div key={i} className={`relative grid size-9 place-items-center rounded-full border-2 ${here ? 'border-orange' : 'border-line'} num font-display text-xs font-bold text-muted`}>
              P{parOf(i)}
              {done && <motion.span initial={reduce || (i < cleared - 1 || !flash) ? false : { scale: 2, rotate: -30, opacity: 0 }} animate={{ scale: 1, rotate: -12, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 520, damping: 16 }}
                className="absolute inset-0 grid place-items-center rounded-full bg-mint text-deep"><Icon name="check" size={16} /></motion.span>}
              {here && over && <span className="absolute inset-0 grid place-items-center rounded-full bg-coral text-white"><Icon name="x" size={16} /></span>}
            </div>
          )
        })}
      </div>
      {!over && <div className="mt-1 text-right text-xs font-extrabold text-muted">this lot: par {par}</div>}
    </div>
  )
}

/* ---------- one lot of the run ---------- */

function RushLot({ board: b, cleared, best, look, onCleared, onMissed, onQuit }: {
  board: Board; cleared: number; best: number; look: Look; onCleared: () => void; onMissed: (moves: number) => void; onQuit: () => void
}) {
  const reduce = !!useReducedMotion()
  const [pos, setPos] = useState<number[]>(() => [...b.pos])
  const [hist, setHist] = useState<Move[]>([])
  const [drag, setDrag] = useState<{ car: number; px: number } | null>(null)
  const [hint, setHint] = useState(false)
  const [exited, setExited] = useState(false)
  const [said, setSaid] = useState('')
  const [banner, setBanner] = useState<null | 'par' | 'over'>(null)
  const [pi, react] = usePi('focus')
  const [box, size] = useLotSize(340)
  const moves = hist.length
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }

  function commit(car: number, to: number) {
    if (to === pos[car] || exited) return
    const np = pos.slice(); np[car] = to
    const nh = addMove(hist, car, pos[car], to)
    setPos(np); setHist(nh); setHint(false); setSaid('')
    sfx.slide(Math.abs(to - pos[car])); sfx.park()
    if (won(np)) finish(nh.length)
    else if (nh.length === b.par) setSaid("That's par used up. Undo to keep the run alive.")
  }
  function finish(m: number) {
    setExited(true); setDrag(null); sfx.vroom(); buzz(20)
    if (m <= b.par) {
      later(() => { sfx.par(); react('party'); setBanner('par') }, reduce ? 0 : 420)
      later(onCleared, reduce ? 700 : 1300)
    } else {
      later(() => { react('oops'); setBanner('over') }, reduce ? 0 : 420)
      later(() => onMissed(m), reduce ? 700 : 1400)
    }
  }
  /** Prototype shortcuts, so every moment can be seen without solving lots. */
  function skip(atPar: boolean) { if (!exited) { setPos(p => { const q = p.slice(); q[0] = N - 2; return q }); finish(atPar ? b.par : b.par + 2) } }
  function undo() {
    const last = hist[hist.length - 1]
    if (!last || exited) return
    const np = pos.slice(); np[last.car] = last.from
    setPos(np); setHist(hist.slice(0, -1)); setSaid(''); sfx.swish()
  }

  const dragging = useRef<{ start: number; lo: number; hi: number; bumped: boolean } | null>(null)
  function onDown(i: number, e: RPointerEvent<HTMLButtonElement>) {
    if (exited || dragging.current) return
    const [lo, hi] = room(b.cars, pos, i), h = b.cars[i].dir === 'h', cs = size / N
    dragging.current = { start: h ? e.clientX : e.clientY, lo, hi, bumped: false }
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
      const steps = Math.max(d.lo, Math.min(d.hi, Math.round(((h ? ev.clientX : ev.clientY) - d.start) / cs)))
      if (steps) commit(i, pos[i] + steps)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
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
  const block = blockers(b.cars, pos)
  const glow = (i: number): Glow => (hint ? (block.first.includes(i) ? 'first' : block.second.includes(i) ? 'second' : null) : null)
  const live = moves <= b.par

  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="font-display text-sm font-bold tracking-wider text-muted">RUSH HOUR · LOT {cleared + 1}</span>
        <button type="button" onClick={onQuit} className="rounded-xl px-2 py-1 text-sm font-extrabold text-muted hover:text-ink">End run</button>
      </div>
      <Counter look={look} cleared={cleared} best={best} par={b.par} flash={cleared > 0} />

      <div className="mt-3 flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${live ? 'text-ink' : 'text-coral'}`}>{moves}</b></span>
        <span className={`rounded-full px-2.5 py-0.5 font-display text-sm font-bold ${live ? 'bg-mint text-deep' : 'bg-coral text-white'}`}>par {b.par}</span>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={52} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold leading-snug" aria-live="polite">
          {said || (hint ? (block.first.length ? 'These cars are on your road, and the dashed ones are in their way.' : 'Your road is clear: drive out!') : moves === 0 ? `Par ${b.par}. Drive out in ${b.par} moves to keep the run going.` : moves > b.par ? 'Over par. Undo to get back under it.' : 'Which car is in your way now?')}
        </p>
      </div>

      <div ref={box} className="relative mt-3">
        <Lot cars={b.cars} pos={pos} exited={exited} size={size} still={reduce} glow={glow} drag={drag} onDown={onDown} onKey={onKey} />
        <AnimatePresence>
          {banner && <motion.div initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 22 }}
            className={`absolute inset-x-6 top-1/3 rounded-3xl px-4 py-3 text-center font-display text-xl font-bold shadow-[0_5px_0_var(--color-side)] ${banner === 'par' ? 'bg-mint text-deep' : 'bg-coral text-white'}`}>
            {banner === 'par' ? `At par! Next lot: par ${parOf(cleared + 1)}` : `Out in ${moves}, par was ${b.par}`}
          </motion.div>}
        </AnimatePresence>
      </div>

      {!exited && <div className="mt-4 grid grid-cols-2 gap-3">
        <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves} onClick={undo}>Undo</Btn>
        <Btn tone="white" depth={5} className="px-3 text-base" disabled={hint} onClick={() => { setHint(true); sfx.tap(); react('aha') }}>
          <Icon name="lightbulb" size={18} className="mr-1 inline" />Hint
        </Btn>
      </div>}
      <p className="mt-2 text-center text-xs font-semibold text-muted">In the run, the hint only lights the cars in your way. The hints that show a move are off.</p>

      <div className="mt-4 flex flex-wrap justify-center gap-2 rounded-2xl border-2 border-dashed border-line p-2">
        <span className="w-full text-center text-xs font-extrabold tracking-wider text-muted">PROTOTYPE SHORTCUTS</span>
        <Btn tone="mint" depth={4} className="px-3 py-1.5 text-sm" onClick={() => skip(true)}>Clear at par</Btn>
        <Btn tone="coral" depth={4} className="px-3 py-1.5 text-sm" onClick={() => skip(false)}>Miss par</Btn>
      </div>
    </div>
  )
}

/* ---------- run over ---------- */

function Over({ look, cleared, par, moves, prev, best, onAgain, onBack }: {
  look: Look; cleared: number; par: number; moves: number; prev: number; best: number; onAgain: () => void; onBack: () => void
}) {
  const isNew = cleared > prev
  const why = moves < 0 ? 'You ended the run.' : `Lot ${cleared + 1}: out in ${moves}, par was ${par}.`
  let body: ReactNode
  if (look === 'road') body = <Road cleared={cleared} best={prev} par={par} missed />
  else if (look === 'ticket') body = (
    <div className="relative">
      <Ticket cleared={cleared} par={par} over />
      <motion.div initial={{ scale: 2, rotate: -25, opacity: 0 }} animate={{ scale: 1, rotate: -10, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14, delay: 0.2 }}
        className="pointer-events-none absolute right-4 top-2 rounded-lg border-3 border-coral px-2 py-0.5 font-display text-lg font-bold text-coral">OVER PAR</motion.div>
    </div>
  )
  else body = (
    <div className="grid grid-cols-3 gap-2">
      <Tile label="AT PAR" tone="sun">{cleared}</Tile>
      <Tile label="REACHED" tone="mint">par {parOf(cleared)}</Tile>
      <Tile label="BEST" tone="lilac">{best}</Tile>
    </div>
  )
  return (
    <div>
      <div className="flex flex-col items-center text-center">
        <Mascot mood={isNew ? 'party' : 'encourage'} size={92} />
        <h1 className="mt-1 font-display text-3xl font-bold">{isNew ? 'New best run!' : 'Rush hour is over'}</h1>
        <p className="mt-1 font-semibold text-muted">{cleared} {cleared === 1 ? 'lot' : 'lots'} at par in a row · {isNew && prev ? `old best ${prev}` : `best ${best}`}</p>
        <p className="mt-0.5 text-sm font-semibold text-muted">{why}</p>
      </div>
      <div className="mt-4">{body}</div>
      <Btn tone="orange" className="mt-5 w-full" onClick={onAgain}>Go again from par {START}</Btn>
      <button type="button" onClick={onBack} className="mt-3 w-full text-center text-sm font-extrabold text-muted hover:text-ink">Back</button>
    </div>
  )
}
