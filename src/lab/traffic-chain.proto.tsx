import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { PopTile } from '../components/Celebrate'
import { CarBody, Lot, toneOf, useLotSize } from '../components/TrafficPieces'
import { Icon } from '../components/icons'
import { addMove, bestMove, cells, LEVELS, makeBoard, N, parkBoard, slides, slideWord, starsFor, won, type Board, type Car, type Level, type Move } from '../lib/traffic'
import { chain, driven, gains, longest, parRoute, type Link } from '../lib/trafficChain'
import { getData } from '../lib/storage'
import { sfx } from '../lib/sound'

/**
 * Prototype for traffic-3 "Who waits on whom" (docs/hooks/traffic.md): a card
 * on the win screen that shows why par is what it is. Three looks:
 *
 * - Queue: under the lot, the cars line up behind yours in the order they
 *   wait. Then the queue empties from the back, and yours goes last.
 * - Tow ropes: the waits are ropes on the lot itself, from your car to the
 *   one it waits on, and on. Each rope snaps when its car moves.
 * - Rewind: starts with your car out and goes backwards, one "why?" at a time,
 *   lighting the spots each car had to leave. Then it all plays forwards.
 *
 * All three end with your own moves against par. The lots, the route and the
 * chain are real; the "player" is made up. Nothing is saved, no XP is given.
 */

type Look = 'queue' | 'ropes' | 'rewind'
const LOOKS: { v: Look; label: string }[] = [{ v: 'queue', label: 'Queue' }, { v: 'ropes', label: 'Tow ropes' }, { v: 'rewind', label: 'Rewind' }]

/* ---------- new sounds, tried out here first ---------- */

let ctx: AudioContext | null = null
function tone(freq: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination)
  o.start(t); o.stop(t + dur + 0.02)
}
/** A car joins the chain: a small knock, lower for each car further back. */
const link = (n: number) => tone(660 * Math.pow(2, (-2 * Math.min(n, 9)) / 12), 0.09, 'triangle', 0.09)
/** Tow ropes: a rope lets go, a quick twang up. */
const twang = () => tone(300, 0.12, 'triangle', 0.09, 900)
/** Rewind: one step back, a short tape squeal down. */
const tape = () => tone(1100, 0.1, 'sine', 0.05, 500)

/* ---------- a made-up player ---------- */

/** A route by a player who keeps to par for a while, then makes `extra` slides at random before finding the way again. */
function pretend(b: Board, extra: number): Move[] {
  let hist: Move[] = [], pos = b.pos.slice()
  const go = (car: number, to: number) => { hist = addMove(hist, car, pos[car], to); pos = pos.slice(); pos[car] = to }
  const after = extra ? Math.floor(b.par / 2) : 0
  for (let k = 0; k < after; k++) go(...bestMove(b, pos)!)
  for (let k = 0; k < extra; k++) {
    const ways = slides(b.cars, pos).filter(q => !won(q, b.goal) && b.left(q) >= b.left(pos))
    if (!ways.length) break
    const q = ways[Math.floor(Math.random() * ways.length)], i = q.findIndex((v, j) => v !== pos[j])
    go(i, q[i])
  }
  for (let m = bestMove(b, pos); m; m = bestMove(b, pos)) go(...m)
  return hist
}

/* ---------- pieces ---------- */

const WORD: Partial<Record<Tone, string>> = { sun: 'yellow', sky: 'blue', mint: 'green', violet: 'purple' }
const nameOf = (i: number, c: Car) => (i === 0 ? 'your car' : `the ${WORD[toneOf(i, c)] ?? toneOf(i, c)} ${c.len === 3 ? 'truck' : 'car'}`)
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

/** A car as a small flat chip, always lying down so a row of them reads as a queue. */
function Chip({ i, c, h = 26 }: { i: number; c: Car; h?: number }) {
  return <div style={{ width: h * (c.len === 3 ? 2.1 : 1.6), height: h }}><CarBody c={{ ...c, dir: 'h' }} tone={toneOf(i, c)} you={false} /></div>
}

/** Soft squares over the spots that matter for a move. */
function Spots({ at, cs, color }: { at: readonly number[]; cs: number; color: string }) {
  return <>{at.map(x => (
    <motion.span key={x} aria-hidden className="pointer-events-none absolute rounded-xl" initial={{ opacity: 0, scale: 0.7 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.18 }}
      style={{ left: 6 + (x % N) * cs + 4, top: 6 + Math.floor(x / N) * cs + 4, width: cs - 8, height: cs - 8, border: `3px dashed ${color}`, background: `${color}40`, zIndex: 5 }} />
  ))}</>
}

/** The ropes from each car in the line to the one it waits on. */
function Ropes({ b, pos, line, links, shown, cs, w, h }: { b: Board; pos: readonly number[]; line: readonly number[]; links: readonly Link[]; shown: number; cs: number; w: number; h: number }) {
  const mid = (k: number) => {
    const i = links[k].car, c = b.cars[i], along = (pos[i] + c.len / 2) * cs, across = (c.lane + 0.5) * cs
    return c.dir === 'h' ? [6 + along, 6 + across] : [6 + across, 6 + along]
  }
  return (
    <svg aria-hidden className="pointer-events-none absolute left-0 top-0" width={w} height={h} style={{ zIndex: 6 }}>
      {line.slice(1, shown + 1).map((k, n) => {
        const [x1, y1] = mid(line[n]), [x2, y2] = mid(k), dx = x2 - x1, dy = y2 - y1, len = Math.hypot(dx, dy) || 1
        // A little sag, so two ropes between the same cars don't sit on each other.
        const s = n % 2 ? 12 : -12, qx = (x1 + x2) / 2 - (dy / len) * s, qy = (y1 + y2) / 2 + (dx / len) * s
        const d = `M${x1} ${y1} Q${qx} ${qy} ${x2} ${y2}`
        return (
          <g key={k}>
            <motion.path d={d} fill="none" stroke="#2a1f5c" strokeWidth={7} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25 }} />
            <motion.path d={d} fill="none" stroke="#fff" strokeWidth={3} strokeLinecap="round" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.25 }} />
          </g>
        )
      })}
      {/* The numbers go on top of every rope. A car waited on twice keeps its first one. */}
      {line.slice(1, shown + 1).map((k, n, on) => {
        if (on.findIndex(j => links[j].car === links[k].car) < n) return null
        const [x, y] = mid(k)
        return <g key={k}><circle cx={x} cy={y} r={10} fill="#2a1f5c" stroke="#fff" strokeWidth={2} /><text x={x} y={y + 4} textAnchor="middle" fontSize={12} fontWeight={700} fill="#fff" className="font-display">{n + 1}</text></g>
      })}
    </svg>
  )
}

/** The queue under the lot: your car, the one it waits on, the one that waits on, with the shorter lines that also feed in hanging below. */
function Queue({ b, links, line, shown, t }: { b: Board; links: readonly Link[]; line: readonly number[]; shown: number; t: number }) {
  /** Moves off the main line that a move in it needs, straight or through another. */
  const side = (k: number): number[] => links.flatMap((l, j) => (l.frees === k && !line.includes(j) ? [j, ...side(j)] : []))
  const ring = (k: number) => (k === t - 1 ? `0 0 0 3px ${PALETTE.mint[0]}` : undefined)
  return (
    <ol className="mt-3 flex flex-wrap items-start gap-y-3" aria-label="Who waits on whom, starting from your car">
      {line.map((k, n) => {
        const done = k < t, on = n < shown, l = links[k], extra = side(k)
        return (
          <motion.li key={k} className="flex items-start" initial={false} animate={{ opacity: !on ? 0 : done && k !== t - 1 ? 0.35 : 1, x: on ? 0 : 24 }} transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            aria-label={`${n ? 'which waits on ' : ''}${nameOf(l.car, b.cars[l.car])}, move ${k + 1}`}>
            {n > 0 && <span aria-hidden className="grid h-[26px] w-5 place-items-center font-display text-lg font-bold text-muted">‹</span>}
            <span aria-hidden className="flex flex-col items-center gap-1">
              <span className="relative rounded-xl" style={{ boxShadow: ring(k) }}>
                <Chip i={l.car} c={b.cars[l.car]} />
                {done && <span className="absolute -right-1.5 -top-1.5 grid size-4 place-items-center rounded-full bg-mint text-deep"><Icon name="check" size={11} /></span>}
              </span>
              <span className="num text-[11px] font-extrabold leading-none text-muted">{l.car === 0 ? `you ${k + 1}` : k + 1}</span>
              {extra.length > 0 && <span className="flex flex-col items-center gap-1 border-t-2 border-dashed border-line pt-1">
                {extra.map(j => <motion.span key={j} className="flex items-center gap-1 rounded-lg" initial={false} animate={{ opacity: j < t && j !== t - 1 ? 0.35 : 1 }} style={{ boxShadow: ring(j) }}>
                  <Chip i={links[j].car} c={b.cars[links[j].car]} h={17} /><span className="num text-[11px] font-extrabold text-muted">{links[j].car === 0 ? `you ${j + 1}` : j + 1}</span>
                </motion.span>)}
              </span>}
            </span>
          </motion.li>
        )
      })}
    </ol>
  )
}

/** Your moves, one dot each: a move that got you closer, one that got you no closer, one that took you further away. */
function YourWay({ g, kept, par, onFork }: { g: readonly number[]; kept: number; par: number; onFork: () => void }) {
  if (kept === par) return <p className="mt-3 rounded-2xl bg-mint px-3 py-2 text-sm font-bold text-deep">This is your own route, move for move.</p>
  const look = (d: number) => (d < 0 ? 'bg-mint text-deep' : d ? 'bg-coral text-white' : 'bg-sun text-deep')
  const same = g.filter(d => d === 0).length, back = g.filter(d => d > 0).length
  return (
    <div className="mt-3 rounded-2xl bg-soft p-3">
      <div className="text-sm font-extrabold text-muted">Your {g.length} moves</div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {g.map((d, i) => <span key={i} className={`num grid size-6 place-items-center rounded-lg text-xs font-bold ${look(d)} ${i === kept ? 'outline-3 outline-offset-1 outline-violet' : ''}`}
          aria-label={`Move ${i + 1}: ${d < 0 ? 'closer' : d ? 'further away' : 'no closer'}`}>{i + 1}</span>)}
      </div>
      <p className="mt-2 text-sm font-semibold text-body">
        {kept ? `Your first ${kept === 1 ? 'move was' : `${kept} moves were`} on a best route. ` : ''}Move {kept + 1} got you {g[kept] ? 'further away' : 'no closer'}.
        {same + back > 1 && ` In all, ${[same && `${same} got you no closer`, back && `${back} took you further away`].filter(Boolean).join(' and ')}.`}
      </p>
      <button type="button" onClick={onFork} className="mt-1 text-sm font-extrabold text-violet-d underline">Show the best move there</button>
    </div>
  )
}

/* ---------- the card ---------- */

function Reveal({ look, b, hist, still }: { look: Look; b: Board; hist: readonly Move[]; still: boolean }) {
  const { moves, kept } = useMemo(() => parRoute(b, hist), [b, hist])
  const links = useMemo(() => chain(b.cars, moves), [b, moves])
  const line = useMemo(() => longest(links), [links])
  const at = useMemo(() => moves.reduce<number[][]>((a, m) => { const p = a[a.length - 1].slice(); p[m.car] = m.to; return [...a, p] }, [[...b.pos]]), [b, moves])
  const g = useMemo(() => gains(b, hist), [b, hist])
  const par = moves.length, park = b.goal !== N - 2 || b.cars[0].lane !== 2 || b.cars[0].dir !== 'h'

  // Frames: first the look back (a car joins the chain, or one step rewound), then the route forwards.
  const back = look === 'rewind' ? par : line.length, last = back + par
  const [f, setF] = useState(still ? back : 0)
  const [run, setRun] = useState(false)
  const [fork, setFork] = useState(false)
  const card = useRef<HTMLDivElement>(null)
  const seen = useInView(card, { once: true, amount: 0.8 })
  useEffect(() => { if (seen && !still) setRun(true) }, [seen, still])

  const forwards = f > back || (f === back && look !== 'rewind')
  const t = look === 'rewind' && f <= back ? par - f : Math.max(0, f - back)
  const step = useCallback((to: number) => {
    setFork(false); setF(to)
    if (to > f) {
      if (to <= back) { if (look === 'rewind') tape(); else link(to - 1) }
      else {
        const m = moves[to - back - 1]
        if (look === 'ropes' && line.includes(to - back - 1) && to < last) twang()
        if (to === last) sfx.vroom(); else sfx.slide(Math.abs(m.to - m.from))
      }
    }
  }, [f, back, last, look, moves, line])
  useEffect(() => {
    if (!run) return
    if (f >= last) { setRun(false); return }
    const wait = look === 'rewind' ? (f <= back ? (f ? 1700 : 900) : 420) : f < back ? 420 : f === back ? 900 : 620
    const id = window.setTimeout(() => step(f + 1), wait)
    return () => clearTimeout(id)
  }, [run, f, last, back, look, step])

  const [box, size] = useLotSize(290)
  const cs = size / N
  const pos = fork ? at[kept] : at[t]
  const out = !fork && t === par
  // Rewind lights the spots move t left behind for the one that needed them.
  const why = look === 'rewind' && f > 0 && f <= back && !fork ? links[t] : null
  const spots = why && why.frees >= 0 ? cells(b.cars[why.car], why.from).filter(x => driven(b.cars[links[why.frees].car], links[why.frees]).includes(x)) : []
  const lit = fork ? moves[kept].car : why ? why.car : forwards && t > 0 && t < par ? moves[t - 1].car : -1

  const words = fork ? `Your move ${kept + 1}: ${nameOf(moves[kept].car, b.cars[moves[kept].car])} could have gone ${slideWord(b.cars[moves[kept].car], moves[kept].to - moves[kept].from)}.`
    : look === 'rewind' && f === 0 ? `${park ? 'Parked' : 'Out'} in ${par}. Why did it take ${par}?`
    : why ? (why.frees < 0 ? `Your car ${park ? 'parks' : 'drives out'} last. What was it waiting for?`
      : spots.length ? `Move ${t + 1}: ${nameOf(why.car, b.cars[why.car])} went ${slideWord(b.cars[why.car], why.to - why.from)}, because ${nameOf(links[why.frees].car, b.cars[links[why.frees].car])} needed ${spots.length > 1 ? 'these spots' : 'this spot'}.`
      : `Move ${t + 1}: ${nameOf(why.car, b.cars[why.car])} went ${slideWord(b.cars[why.car], why.to - why.from)}, on its way to its next move.`)
    : !forwards ? (f === 0 ? 'What was your car waiting for?' : f === 1 ? 'Your car waits on...' : `${cap(nameOf(links[line[f - 2]].car, b.cars[links[line[f - 2]].car]))} waits on ${nameOf(links[line[f - 1]].car, b.cars[links[line[f - 1]].car])}${f === back ? ', and that one can go!' : '.'}`)
    : t === 0 ? 'Now let them go, from the back.'
    : t === par ? `All ${par} moves were needed.`
    : `Move ${t}: ${nameOf(moves[t - 1].car, b.cars[moves[t - 1].car])} goes ${slideWord(b.cars[moves[t - 1].car], moves[t - 1].to - moves[t - 1].from)}.`

  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">Why {par} moves?</h2>
      <p className="mt-1 min-h-11 text-[15px] font-bold leading-snug text-body" aria-live={run ? 'off' : 'polite'}>{words}</p>
      <div ref={card}><div ref={box} className="mt-2">
        <div className="relative mx-auto" style={{ width: size + (park ? 12 : 28) }}>
          <div inert><Lot cars={b.cars} pos={pos} exited={out && !park} bay={park ? { at: b.goal, parked: out } : undefined} size={size} still={still}
            glow={i => (i === lit ? 'hint' : why && why.frees >= 0 && i === links[why.frees].car ? 'second' : null)} ghost={fork ? { car: moves[kept].car, at: moves[kept].to } : null} /></div>
          {spots.length > 0 && <Spots key={t} at={spots} cs={cs} color={PALETTE.violet[0]} />}
          {look === 'ropes' && size > 0 && !out && !fork && <Ropes b={b} pos={pos} links={links} line={line.filter(k => k >= t)} shown={forwards ? line.length : f - 1} cs={cs} w={size + 28} h={size + 12} />}
        </div>
      </div></div>
      {look === 'queue' && <Queue b={b} links={links} line={line} shown={Math.min(f, back)} t={t} />}
      <div className="mt-3 flex items-center gap-2">
        <Btn tone="white" depth={4} className="px-4 py-2 text-base" disabled={f === 0} aria-label="One step back" onClick={() => { setRun(false); step(f - 1) }}>‹</Btn>
        <Btn tone="violet" depth={4} className="flex-1 px-3 py-2 text-base" onClick={() => { if (f >= last) step(0); setFork(false); setRun(r => !r) }}>{run ? 'Pause' : f >= last ? 'Play again' : 'Play'}</Btn>
        <Btn tone="white" depth={4} className="px-4 py-2 text-base" disabled={f >= last} aria-label="One step on" onClick={() => { setRun(false); step(f + 1) }}>›</Btn>
      </div>
      <YourWay g={g} kept={kept} par={par} onFork={() => { setRun(false); setFork(true) }} />
      <p className="mt-3 text-sm font-semibold leading-relaxed text-muted">Every move but the last is needed by a later one, so none can be skipped. The computer also searched every other way: none is shorter.</p>
    </Card>
  )
}

/* ---------- the page ---------- */

type Kind = 'exit' | 'park'
type Played = 'par' | 'over'

export default function TrafficChainProto() {
  const reduce = !!useReducedMotion()
  const [look, setLook] = useState<Look>('queue')
  const [level, setLevel] = useState<Level>('Normal')
  const [kind, setKind] = useState<Kind>('exit')
  const [played, setPlayed] = useState<Played>('over')
  const [n, setN] = useState(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps -- n deals a new lot
  const b = useMemo(() => (kind === 'park' ? parkBoard : makeBoard)(level), [kind, level, n])
  const hist = useMemo(() => pretend(b, played === 'over' ? 2 : 0), [b, played])
  const stars = starsFor(hist.length, b.par, false)
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Who waits on whom" sub="traffic-3: the win screen shows why par is par. Pick a look, then a lot." back="/lab" />
      <div className="mb-4 space-y-2 rounded-3xl bg-soft p-3">
        <div className="flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS} /></div>
        <div className="flex justify-center"><Segmented value={level} onChange={setLevel} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
        <div className="flex flex-wrap justify-center gap-2">
          <Segmented value={kind} onChange={setKind} options={[{ v: 'exit', label: 'Exit' }, { v: 'park', label: 'Park it' }]} />
          <Segmented value={played} onChange={setPlayed} options={[{ v: 'over', label: 'Over par' }, { v: 'par', label: 'At par' }]} />
        </div>
      </div>
      <div className="text-center font-display text-4xl font-bold text-violet-d">{kind === 'park' ? 'Parked!' : "You're out!"}</div>
      <motion.div key={`${n}${level}${kind}${played}`} initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.08 } } }} className="my-4 grid grid-cols-3 gap-2.5">
        <PopTile label="MOVES" tone="sky">{hist.length}</PopTile>
        <PopTile label="PAR" tone="lilac">{b.par}</PopTile>
        <PopTile label="STARS" tone="sun">{stars}/3</PopTile>
      </motion.div>
      <Reveal key={`${look}${n}${level}${kind}${played}`} look={look} b={b} hist={hist} still={reduce} />
      <Btn tone="mint" className="mt-6 w-full text-xl" onClick={() => setN(x => x + 1)}>Next lot</Btn>
    </div>
  )
}
