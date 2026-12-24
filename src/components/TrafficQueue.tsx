import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'motion/react'
import { Btn, Card, PALETTE, type Tone } from './ui'
import { DRIVE_S, Lot, toneOf, useLotSize, Vehicle } from './TrafficPieces'
import { lotFeelings, type Gaze, type Phase } from './TrafficFaces'
import { Icon } from './icons'
import { clearRoad, slideWord, type Board, type Car, type Move } from '../lib/traffic'
import { chain, gains, longest, parRoute, type Link } from '../lib/trafficChain'
import { sfx } from '../lib/sound'

/**
 * Traffic's reveal after a lot (hook traffic-3): why par is what it is. The
 * cars line up behind yours in the order they wait ("your car waits on A, A
 * waits on B"), then the queue empties from the back while the lot plays a par
 * route. Under it, the player's own moves against par.
 *
 * The route and the chain come from src/lib/trafficChain.ts. The card plays
 * once when the lot scrolls into view; with reduced motion it waits for a tap.
 */

const WORD: Partial<Record<Tone, string>> = { sun: 'yellow', sky: 'blue', mint: 'green', violet: 'purple' }
/** A car in words, by its colour: "the blue truck". */
const nameOf = (cars: readonly Car[], i: number) => {
  const tone = toneOf(i, cars[i])
  return i === 0 ? 'your car' : `the ${WORD[tone] ?? tone} ${cars[i].len === 3 ? 'truck' : 'car'}`
}
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

const AHEAD: Gaze = [0.6, 0.1]
/** A car as a small chip, face and all, always lying down so a row of them reads as a queue. */
function Chip({ i, c, h = 24 }: { i: number; c: Car; h?: number }) {
  const flat = useMemo<Car>(() => ({ ...c, dir: 'h' }), [c])
  return <span className="block" style={{ width: h * (c.len === 3 ? 3.2 : 2.1), height: h }}><Vehicle c={flat} i={i} mood="calm" look={AHEAD} /></span>
}

/**
 * The queue: your car, the one it waits on, the one that one waits on. Moves
 * off that line hang below the move that needs them. `shown` of the line have
 * joined; the first `t` moves of the route have been made.
 */
function Queue({ cars, links, line, shown, t, still }: { cars: readonly Car[]; links: readonly Link[]; line: readonly number[]; shown: number; t: number; still: boolean }) {
  const side = (k: number): number[] => links.flatMap((l, j) => (l.frees === k && !line.includes(j) ? [j, ...side(j)] : []))
  const now = (k: number) => k === t - 1
  const ring = (k: number) => (now(k) ? `0 0 0 3px ${PALETTE.mint[0]}` : undefined)
  const label = (k: number) => (links[k].car === 0 ? `you ${k + 1}` : k + 1)
  return (
    <ol className="mt-3 flex flex-wrap items-start gap-y-3" aria-label="Who waits on whom, starting from your car">
      {line.map((k, n) => {
        const on = n < shown, extra = side(k), car = links[k].car
        return (
          <motion.li key={k} className="flex items-start" initial={false} animate={{ opacity: !on ? 0 : k < t && !now(k) ? 0.35 : 1, x: on ? 0 : 24 }}
            transition={still ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 28 }}>
            <span className="sr-only">{`${n ? 'waits on ' : ''}${nameOf(cars, car)}, move ${k + 1}${extra.length ? `, which also needs ${extra.map(j => `move ${j + 1}, ${nameOf(cars, links[j].car)}`).join(', ')}` : ''}`}</span>
            {n > 0 && <span aria-hidden className="grid h-6 w-5 place-items-center font-display text-lg font-bold text-muted">‹</span>}
            <span aria-hidden className="flex flex-col items-center gap-1">
              <span className="relative rounded-xl" style={{ boxShadow: ring(k) }}>
                <Chip i={car} c={cars[car]} />
                {k < t && <span className="absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full bg-mint text-deep"><Icon name="check" size={11} /></span>}
              </span>
              <span className="num text-[11px] font-extrabold leading-none text-muted">{label(k)}</span>
              {extra.length > 0 && <span className="flex flex-col items-center gap-1 border-t-2 border-dashed border-line pt-1">
                {extra.map(j => (
                  <span key={j} className="flex items-center gap-1 rounded-lg transition-opacity" style={{ boxShadow: ring(j), opacity: j < t && !now(j) ? 0.35 : 1 }}>
                    <Chip i={links[j].car} c={cars[links[j].car]} h={17} /><span className="num text-[11px] font-extrabold text-muted">{label(j)}</span>
                  </span>
                ))}
              </span>}
            </span>
          </motion.li>
        )
      })}
    </ol>
  )
}

/** The player's moves, one mark each: closer, no closer, or further away. The first that left the best way is outlined. */
function YourWay({ g, kept, par, onFork }: { g: readonly number[]; kept: number; par: number; onFork: () => void }) {
  if (kept === par) return <p className="mt-3 rounded-2xl bg-mint px-3 py-2 text-sm font-bold text-deep">This is your own route, move for move.</p>
  const look = (d: number) => (d < 0 ? 'bg-mint text-deep' : d ? 'bg-coral text-white' : 'bg-sun text-deep')
  const same = g.filter(d => d === 0).length, back = g.filter(d => d > 0).length
  return (
    <div className="mt-3 rounded-2xl bg-soft p-3">
      <div className="text-sm font-extrabold text-muted">Your {g.length} moves</div>
      <ol className="mt-1.5 flex flex-wrap gap-1">
        {g.map((d, i) => (
          <li key={i} className={`num grid size-6 place-items-center rounded-lg text-xs font-bold ${look(d)} ${i === kept ? 'outline-3 outline-offset-1 outline-violet' : ''}`}>
            <span aria-hidden>{i + 1}</span><span className="sr-only">{`Move ${i + 1}: ${d < 0 ? 'closer' : d ? 'further away' : 'no closer'}`}</span>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm font-semibold text-body">
        {kept ? `Your first ${kept === 1 ? 'move was' : `${kept} moves were`} on a best route. ` : ''}Move {kept + 1} got you {g[kept] ? 'further away' : 'no closer'}.
        {same + back > 1 && ` In all, ${[same && `${same} got you no closer`, back && `${back} took you further away`].filter(Boolean).join(' and ')}.`}
      </p>
      <button type="button" onClick={onFork} className="mt-1 py-1 text-sm font-extrabold text-violet-d underline">Show the best move there</button>
    </div>
  )
}

/** The card itself, for a lot finished with the moves in `hist`. */
export default function TrafficQueue({ board: b, hist, park }: { board: Board; hist: readonly Move[]; park: boolean }) {
  const still = !!useReducedMotion(), cars = b.cars
  const { moves, kept, links, line, at, g } = useMemo(() => {
    const route = parRoute(b, hist), links = chain(b.cars, route.moves)
    const at = [b.pos.slice()]
    for (const m of route.moves) { const p = at[at.length - 1].slice(); p[m.car] = m.to; at.push(p) }
    return { ...route, links, line: longest(links), at, g: gains(b, hist) }
  }, [b, hist])

  // Frames: the cars join the queue one by one, then the route plays.
  const par = moves.length, joined = line.length, last = joined + par
  const [f, setF] = useState(still ? joined : 0)
  const [run, setRun] = useState(false)
  /** Showing the player's own position where they left the best way, with the move that was there. */
  const [fork, setFork] = useState(false)
  const lot = useRef<HTMLDivElement>(null)
  const seen = useInView(lot, { once: true, amount: 0.8 })
  useEffect(() => { if (seen && !still) setRun(true) }, [seen, still])

  const t = Math.max(0, f - joined)
  const step = useCallback((to: number) => {
    setFork(false); setF(to)
    if (to <= f) return
    if (to <= joined) sfx.queue(to - 1)
    else if (to === last) sfx.vroom()
    else { const m = moves[to - joined - 1]; sfx.slide(Math.abs(m.to - m.from)); sfx.park() }
  }, [f, joined, last, moves])
  useEffect(() => {
    if (!run) return
    if (f >= last) { setRun(false); return }
    const id = window.setTimeout(() => step(f + 1), f < joined ? 420 : f === joined ? 900 : 620)
    return () => clearTimeout(id)
  }, [run, f, last, joined, step])

  const [box, size] = useLotSize(290)
  const out = !fork && t === par
  // The route ends the way a lot does in play: your car sees the way, drives off, and in Park it the plate lifts it once it's in.
  const [inBay, setInBay] = useState(false)
  useEffect(() => {
    setInBay(false)
    if (!out || !park) return
    const id = window.setTimeout(() => setInBay(true), still ? 0 : DRIVE_S * 1000)
    return () => clearTimeout(id)
  }, [out, park, still])
  const now = fork ? at[kept] : at[t]
  const phase: Phase = out ? (inBay ? 'done' : 'go') : !fork && clearRoad(cars, now, b.goal) ? 'see' : 'play'
  const lit = fork ? moves[kept].car : t > 0 && t < par ? moves[t - 1].car : -1
  const name = (i: number) => nameOf(cars, i)
  const slide = (m: Move) => slideWord(cars[m.car], m.to - m.from)
  const words = fork ? `Your move ${kept + 1}: ${name(moves[kept].car)} could have gone ${slide(moves[kept])}.`
    : f === 0 ? 'What was your car waiting for?'
    : f === 1 && joined > 1 ? 'Your car waits on...'
    : f < joined ? `${cap(name(links[line[f - 2]].car))} waits on ${name(links[line[f - 1]].car)}.`
    : t === 0 ? `${cap(name(links[line[joined - 1]].car))} can go first. Then the rest, from the back.`
    : out ? `All ${par} moves were needed.`
    : `Move ${t}: ${name(moves[t - 1].car)} goes ${slide(moves[t - 1])}.`

  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">Why {par} moves?</h2>
      <p className="mt-1 min-h-11 text-[15px] font-bold leading-snug text-body" aria-live={run ? 'off' : 'polite'}>{words}</p>
      <div ref={lot} className="mt-2"><div ref={box}>
        {/* The page's own lot, for looking at only: nothing in it can be dragged or focused. */}
        <div inert><Lot cars={cars} pos={now} phase={phase} bay={park ? b.goal : undefined} {...lotFeelings(cars, now, phase, b.goal)} size={size} still={still}
          glow={i => (i === lit ? 'hint' : null)} ghost={fork ? { car: moves[kept].car, at: moves[kept].to } : null} /></div>
      </div></div>
      <Queue cars={cars} links={links} line={line} shown={fork ? joined : Math.min(f, joined)} t={fork ? kept : t} still={still} />
      <div className="mt-3 flex items-center gap-2">
        <Btn tone="white" depth={4} className="px-4 py-2 text-base" disabled={f === 0} aria-label="One step back" onClick={() => { setRun(false); step(f - 1) }}>‹</Btn>
        <Btn tone="violet" depth={4} className="flex-1 px-3 py-2 text-base" onClick={() => { if (f >= last) step(0); setFork(false); setRun(r => !r) }}>{run ? 'Pause' : f >= last ? 'Play again' : 'Play'}</Btn>
        <Btn tone="white" depth={4} className="px-4 py-2 text-base" disabled={f >= last} aria-label="One step on" onClick={() => { setRun(false); step(f + 1) }}>›</Btn>
      </div>
      <YourWay g={g} kept={kept} par={par} onFork={() => { sfx.tap(); setRun(false); setFork(true); lot.current?.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }) }} />
      <p className="mt-3 text-sm font-semibold leading-relaxed text-muted">{par > 1 ? 'Every move but the last is needed by a later one, so none can be skipped. ' : ''}The computer also searched every other way {park ? 'into the bay' : 'out'}: none is shorter. A move is one car slid any distance.</p>
    </Card>
  )
}
