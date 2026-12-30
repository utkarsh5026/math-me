import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode, type RefObject } from 'react'
import { makeCanvas, mayPlay, useShow } from '../components/show/stage'
import { useTilt } from '../components/show/tilt'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { capsOf, gcdOf, generate, hasTarget, LEVELS, movesFor, par, pool, RULES, solve, starsFor, step, targetOf, type Board, type Level, type Move } from '../lib/pour'
import { type Stars, wrongClaimMsg } from '../lib/puzzle'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { FLOOR, K, W } from './pour-art'
import { bucketFor, clear, drip, drowned, dry, newRun, NOSE, wrong, type Flood } from './pour-flood'
import { blooms, nextVisitor, plantFor, type Plant } from './pour-garden'
import { homesFor, PourShow, tallOf, type Place, type Tell } from './pour-show'
import { water } from './pour-sound'

/**
 * Pour with real water (docs/feel/games-3-keep.md#pour), and two reasons to
 * play one more board: a flood run and a garden. All three play by the real
 * rules, boards and par of src/lib/pour.ts. Nothing is saved.
 */
const LOOKS: readonly { v: Place; label: string; what: string; cost: string }[] = [
  { v: 'yard', label: 'Real water', what: 'The game as it is, with water you can see and hear. A jug tips exactly as far as its water needs, the stream falls into the other one, and it sloshes until it is level. You can carry a jug with your finger too.', cost: 'The base of the other two, and it would suit the Café and Golf as well. By itself it gives no new reason to play on.' },
  { v: 'cellar', label: 'Flood run', what: 'Every move drips into Pi\'s bucket. Once it is full, every move floods the cellar a step, and the run ends at Pi\'s nose. Finish a board without a spill and Pi bails a step out.', cost: 'The one with something to lose. Good players can go on for long, so how fast it gets harder needs your playing.' },
  { v: 'garden', label: "Pi's garden", what: 'Every board is a thirsty sprout, and the jug you solved it with waters it. Three stars bring it into full bloom, fewer leave it smaller until you come back. Animals move in as it fills up.', cost: 'The calmest. Nothing is ever lost, so it pulls you back tomorrow more than it keeps you now.' },
]

function sound(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'flow': water.flow(e.how, e.dur, e.f0, e.f1); buzz(8); break
    case 'lift': water.lift(); break
    case 'down': water.down(); break
    case 'deal': water.deal(e.i); break
    case 'brim': water.brim(); break
    case 'no': water.no(); buzz(35); break
    case 'drip': water.drip(e.f); break
    case 'rise': water.rise(e.left); buzz(e.left <= 2 ? 70 : 40); break
    case 'bail': water.bail(); break
    case 'nose': water.nose(); buzz(110); break
    case 'out': sfx.roundOver(); break
    case 'win': water.win(e.stars); buzz(e.stars === 3 ? 60 : 20); break
    case 'grow': water.grow(); break
    case 'bloom': water.bloom(e.stars, e.gnome); break
    case 'visitor': water.visitor(); break
  }
}

export default function PourWater() {
  const [place, setPlace] = useState<Place>('cellar')
  const at = LOOKS.find(l => l.v === place)!
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Pour: real water" sub="Three ideas to play, with the real rules. Nothing is saved." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={place} onChange={setPlace} options={LOOKS.map(({ v, label }) => ({ v, label }))} /></div>
      <Game key={place} place={place} />
      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">{at.label}</h2>
        <p className="mt-1 font-semibold text-body">{at.what}</p>
        <p className="mt-1 font-semibold text-muted">{at.cost}</p>
      </Card>
    </div>
  )
}

type End = null | 'won' | 'cant' | 'out'
interface Table { board: Board; level: Level; s: number[]; moves: number; claimed: boolean; end: End; stars: Stars }
const fresh = (board: Board, level: Level): Table => ({ board, level, s: capsOf(board).map(() => 0), moves: 0, claimed: false, end: null, stars: 3 })

function Game({ place }: { place: Place }) {
  const [first] = useState(() => { const run = newRun(Math.random); return { run, table: place === 'cellar' ? fresh(run.now.board, run.now.level) : fresh(generate('Easy'), 'Easy') } })
  const [v, setV] = useState(first.table), [run, setRun] = useState(first.run), [grown, setGrown] = useState<Plant[]>([])
  const [sel, setSel] = useState<number | null>(null), [msg, setMsg] = useState(''), [ready, setReady] = useState(false)
  const [intro, setIntro] = useState(place === 'cellar'), [tour, setTour] = useState(false), [best, setBest] = useState(0)
  // The latest of everything, so a tap or a timer never acts on an old board.
  const live = useRef(first.table), flood = useRef(first.run), plants = useRef<Plant[]>([]), force = useRef<Stars | null>(null)
  const show = useRef<PourShow | null>(null), timers = useRef<number[]>([]), auto = useRef(0)
  const put = (t: Table) => { live.current = t; setV(t) }
  const later = (go: () => void, ms: number) => { timers.current.push(window.setTimeout(go, ms)) }
  const quiet = () => { timers.current.forEach(clearTimeout); timers.current = []; auto.current++ }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const caps = capsOf(v.board), target = targetOf(v.board), trio = caps.length === 3
  const cellarOf = (f: Flood) => ({ used: f.used, size: f.now.bucket, water: f.water, nose: NOSE })

  const start = useCallback((s: PourShow) => {
    if (place === 'cellar') s.cellar(cellarOf(flood.current), 'now')
    if (place === 'garden') s.garden([], plantFor(live.current.board, live.current.level, 3), `${targetOf(live.current.board)} L`, true)
  }, [place])

  const onTell = useRef<(e: Tell) => void>(() => {})
  useEffect(() => {
    onTell.current = e => {
      sound(e)
      if (e.k === 'out') { setReady(true); return }
      // The garden waits for its flower, the others for the splash.
      if (e.k === (place === 'garden' ? 'bloom' : 'win')) {
        if (place !== 'cellar') { later(() => setReady(true), 500); return }
        const f = flood.current, saved = dry(f) && f.water > 0
        if (saved) { setMsg('No spill! Pi bails a step out.'); later(() => show.current?.cellar({ ...cellarOf(f), water: f.water - 1 }, 'bail'), 350) }
        else setMsg(live.current.end === 'cant' ? `Right! ${why(live.current.board)}` : dry(f) ? 'No spill!' : '')
        later(next, live.current.end === 'cant' ? 2600 : saved ? 1500 : 1050)
      }
    }
  })

  /** On to the next board, or a new run when the last one is over. */
  function next(level: Level = live.current.level, board?: Board) {
    quiet(); setSel(null); setMsg(''); setReady(false); force.current = null; setTour(false); show.current?.tour(false)
    if (place === 'cellar') {
      const over = live.current.end === 'out', f = over ? newRun(Math.random) : board ? { ...flood.current, now: { board, level, bucket: bucketFor(board, level) }, used: 0, claimed: false } : clear(flood.current, Math.random)
      flood.current = f; setRun(f); setBest(b => Math.max(b, f.cleared)); put(fresh(f.now.board, f.now.level))
      show.current?.deal(capsOf(f.now.board)); if (over) show.current?.cellar(cellarOf(f), 'now'); else show.current?.bucket(f.now.bucket)
      return
    }
    const t = fresh(board ?? generate(level, Math.random, live.current.board), level)
    put(t); show.current?.deal(capsOf(t.board)); if (place === 'garden') show.current?.garden(plants.current, plantFor(t.board, level, 3), `${targetOf(t.board)} L`)
  }
  const finish = (end: 'won' | 'cant', t: Table) => {
    const stars = force.current ?? starsFor(t.moves, end === 'cant' ? null : par(t.board), t.claimed), p = plantFor(t.board, t.level, stars, end === 'cant')
    put({ ...t, end, stars }); setSel(null)
    if (place === 'garden') { plants.current = [...plants.current, p]; setGrown(plants.current) }
    show.current?.win(end === 'cant' ? -1 : t.s.indexOf(targetOf(t.board)), stars, place === 'garden' ? p : undefined)
  }
  function act(m: Move): boolean {
    const t = live.current
    if (t.end) return false
    const n = step(capsOf(t.board), t.s, m)
    if (!n) { show.current?.no(m.i); setSel(null); show.current?.select(null); setMsg(m.k === 'fill' ? 'That jug is already full.' : m.k === 'empty' ? 'That jug is already empty.' : 'Nothing can move that way.'); return false }
    const done = hasTarget(n, targetOf(t.board)), after = { ...t, s: n, moves: t.moves + 1 }
    show.current?.play(m, n); setSel(null); setMsg('')
    if (place === 'cellar') {
      const f = drip(flood.current, done); flood.current = f; setRun(f); show.current?.cellar(cellarOf(f), 'drip')
      if (drowned(f)) { quiet(); put({ ...after, end: 'out' }); setBest(b => Math.max(b, f.cleared)); return true }
    }
    if (done) finish('won', after); else put(after)
    return true
  }
  const claim = () => {
    const t = live.current
    if (t.end || t.claimed) return
    if (par(t.board) === null) { setMsg(why(t.board)); finish('cant', t); return }
    const left = solve(capsOf(t.board), t.s, targetOf(t.board))?.length ?? null
    put({ ...t, claimed: true }); setMsg(place !== 'cellar' ? wrongClaimMsg(left, 'move') : left === null ? 'It could be done from the start. In comes the water!' : `It can be done, in ${left} more ${left === 1 ? 'move' : 'moves'}. In comes the water!`); sfx.wrong(); buzz(60)
    if (place === 'cellar') { const f = wrong(flood.current); flood.current = f; setRun(f); show.current?.cellar(cellarOf(f), 'rise'); if (drowned(f)) { quiet(); put({ ...live.current, end: 'out' }); setBest(b => Math.max(b, f.cleared)) } }
  }
  const tapJug = (i: number) => {
    if (live.current.end) return
    if (sel === null) { setSel(i); show.current?.select(i); setMsg('') } else if (sel === i) { setSel(null); show.current?.select(null) } else act({ k: 'pour', i: sel, j: i })
  }
  useEffect(() => {
    if (sel === null) return
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSel(null); show.current?.select(null) } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [sel])
  const station = (k: 'fill' | 'empty') => { if (sel !== null) act({ k, i: sel }); else if (!live.current.end) { sfx.wrong(); setMsg('Pick a jug first.') } }

  // ---------- jumps to each moment ----------
  /** Plays the board out by itself, from where it stands. */
  const playOut = (stars: Stars | null = null) => {
    if (live.current.end) return
    quiet(); setIntro(false); force.current = stars; const id = auto.current
    const go = () => { if (id !== auto.current || live.current.end) return; const t = live.current, m = solve(capsOf(t.board), t.s, targetOf(t.board))?.[0]; if (!m) { claim(); return } act(m); later(go, 780) }
    go()
  }
  const mash = () => { setIntro(false); for (let i = 0; i < 6; i++) { const t = live.current; if (t.end) return; const ok = movesFor(capsOf(t.board).length).filter(m => { const n = step(capsOf(t.board), t.s, m); return n && !hasTarget(n, targetOf(t.board)) }); if (!ok.length) return; act(ok[Math.floor(Math.random() * ok.length)]) } }
  const cannot = () => { const l = live.current.level, all = pool(RULES[l].impossible ? l : 'Medium').impossible, b = all[Math.floor(Math.random() * all.length)]; if (live.current.end === 'out') return; next(RULES[l].impossible ? l : 'Medium', b); later(claim, 1100) }
  const flow = (n: number) => { if (live.current.end) return; setIntro(false); const f = { ...flood.current, water: Math.min(NOSE, n) }; flood.current = f; setRun(f); show.current?.cellar(cellarOf(f), 'rise'); if (drowned(f)) { quiet(); put({ ...live.current, end: 'out' }); setBest(b => Math.max(b, f.cleared)) } }
  const plentiful = () => { const lots = Array.from({ length: 10 }, () => { const l = LEVELS[Math.floor(Math.random() * LEVELS.length)], cant = Math.random() < 0.12 && RULES[l].impossible > 0, all = pool(l)[cant ? 'impossible' : 'solvable']; return plantFor(all[Math.floor(Math.random() * all.length)], l, (Math.random() < 0.75 ? 3 : Math.random() < 0.6 ? 2 : 1) as Stars, cant) }); plants.current = [...plants.current, ...lots]; setGrown(plants.current); next(); setTour(true); show.current?.tour(true) }

  const p = par(v.board), hide = RULES[v.level].impossible > 0 && !v.end && !v.claimed, small = '!px-2 !py-2.5 !text-base', visitor = nextVisitor(grown)
  return (
    <div className="select-none">
      {place !== 'cellar' && <div className="mb-3 flex justify-center"><Segmented value={v.level} onChange={l => next(l)} options={LEVELS.map(l => ({ v: l, label: l }))} tight /></div>}
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="rounded-2xl bg-sun px-3 py-1.5 font-display text-lg font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {target} L</div>
        {place === 'cellar'
          ? <span className="text-right text-sm font-extrabold text-muted">Board <b className="num text-lg text-ink">{run.cleared + 1}</b> · {v.level}{best > 0 && <> · Best <b className="num text-lg text-ink">{best}</b></>}</span>
          : <span className="text-sm font-extrabold text-muted">Moves <b className="num text-lg text-ink">{v.moves}</b> · Par <b className="num text-lg text-ink">{hide ? '?' : p ?? '–'}</b></span>}
      </div>
      <Stage show={show} place={place} caps={caps} s={v.s} sel={sel} off={!!v.end || intro || tour} onStart={start} onTell={onTell} onJug={tapJug} onStation={station} onMove={m => { if (!act(m)) show.current?.letGo() }} onHold={i => { setSel(i) }}
        label={place === 'cellar' ? `Pi's bucket takes ${Math.max(0, run.now.bucket - run.used)} more moves. The water is ${run.water} of ${NOSE} steps up to Pi's nose.` : place === 'garden' ? `${grown.length} plants in the garden, ${blooms(grown)} in full bloom.` : ''}>
        <AnimatePresence>
          {intro && <motion.div key="intro" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} className="absolute inset-x-4 top-[10%] z-20">
            <Card className="!p-4 text-center">
              <h2 className="font-display text-2xl font-bold">Keep Pi's nose dry!</h2>
              <ol className="mx-auto mt-2 grid max-w-[17rem] gap-1.5 text-left font-bold text-body">
                <li>1. Every move drips into Pi's bucket.</li><li>2. Bucket full? Now every move floods the cellar.</li><li>3. No spill on a board? Pi bails some out.</li>
              </ol>
              <Btn tone="mint" className="mt-3 w-full" onClick={() => setIntro(false)}>Start</Btn>
            </Card></motion.div>}
          {v.end === 'out' && ready && <motion.div key="out" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="absolute inset-x-5 top-[12%] z-20">
            <Card className="!p-4 text-center">
              <h2 className="font-display text-2xl font-bold">Pi floats out!</h2>
              <p className="mt-1 font-bold text-body">You cleared <b className="num">{run.cleared}</b> {run.cleared === 1 ? 'board' : 'boards'}{run.cleared > 0 && run.cleared >= best ? ', your best so far.' : `. Your best is ${best}.`}</p>
              <p className="mt-1 text-sm font-semibold text-muted">{p === null ? why(v.board) : `The last one needed ${p} moves.`}</p>
              <Btn tone="mint" className="mt-3 w-full" onClick={() => next()}>One more run</Btn>
            </Card></motion.div>}
        </AnimatePresence>
      </Stage>
      <p className="mt-2 min-h-12 text-center font-bold text-muted" aria-live="polite">{msg || (v.end && v.end !== 'out' ? (v.end === 'cant' ? why(v.board) : place === 'garden' ? (v.stars === 3 ? 'In full bloom!' : `Par is ${p}. Match it and it blooms.`) : v.stars === 3 ? 'Right on par.' : `Par is ${p}.`) : v.moves === 0 && !intro ? `Tap a jug, then the tap, the drain or ${trio ? 'another' : 'the other'} jug. Or drag it there.` : '')}</p>
      {place === 'garden' && <p className="mb-2 text-center text-sm font-extrabold text-muted">{blooms(grown)} in full bloom{visitor ? ` · ${visitor.who} moves in at ${visitor.at}` : ' · everyone has moved in'}</p>}
      <div className="flex gap-3">
        {place !== 'cellar' && v.end ? <Btn tone="mint" className="flex-1" disabled={!ready} onClick={() => next()}>Next board</Btn>
          : RULES[v.level].impossible > 0 ? <Btn tone="coral" className="flex-1" disabled={v.claimed || !!v.end || intro} onClick={claim}>Can't be done</Btn> : null}
        {place === 'garden' && <Btn tone="sky" className="flex-1" onClick={() => { show.current?.tour(!tour); setTour(!tour) }}>{tour ? 'Back to the jugs' : 'See the garden'}</Btn>}
      </div>

      <p className="mb-2 mt-5 font-bold">Jump to a moment</p>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="mint" className={small} onClick={() => playOut()}>Pi plays it well</Btn>
        <Btn tone="sun" className={small} onClick={mash}>Six moves at once</Btn>
        {place === 'cellar' ? <>
          <Btn tone="sky" className={small} onClick={() => flow(flood.current.water + 1)}>Flood one step</Btn>
          <Btn tone="orange" className={small} onClick={() => flow(NOSE - 1)}>One step from the nose</Btn>
          <Btn tone="coral" className={small} onClick={() => flow(NOSE)}>Up to the nose</Btn>
        </> : <Btn tone="sky" className={small} onClick={() => playOut(1)}>{place === 'garden' ? 'Only one star' : 'A poor finish'}</Btn>}
        <Btn tone="lilac" className={small} onClick={cannot}>One that can't be done</Btn>
        {place === 'garden' && <Btn tone="pink" className={`${small} col-span-2`} onClick={plentiful}>Ten more plants</Btn>}
      </div>
    </div>
  )
}
/** Why a board can't be done, in a line. */
const why = (b: Board) => { const g = gcdOf(capsOf(b)); return `${b.length === 4 ? 'All three' : 'Both'} jugs go up in ${g}s, so ${targetOf(b)} L never comes.` }

/** The picture, with a real button over every jug, the tap and the drain. A jug can be tapped or carried. */
function Stage({ show, place, caps, s, sel, off, label, onStart, onTell, onJug, onStation, onMove, onHold, children }: {
  show: RefObject<PourShow | null>; place: Place; caps: number[]; s: number[]; sel: number | null; off: boolean; label: string
  onStart: (s: PourShow) => void; onTell: RefObject<(e: Tell) => void>; onJug: (i: number) => void; onStation: (k: 'fill' | 'empty') => void; onMove: (m: Move) => void; onHold: (i: number | null) => void
  children?: ReactNode
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', H = tallOf(place)
  const [first] = useState({ caps, calm, dark })
  const cv = useShow(show), box = useRef<HTMLDivElement>(null)
  const tilt = useTilt(p => { if (show.current) show.current.tilt = p }, calm)
  useEffect(() => {
    // The theme and the motion setting are handed over below, so changing one never restarts a board.
    const p = new PourShow({ place, ...first, make: makeCanvas, tell: e => onTell.current(e) })
    show.current = p; onStart(p)
    return () => { if (show.current === p) show.current = null }
  }, [place, first, show, onStart, onTell])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])

  const homes = homesFor(caps), press = useRef<{ x: number; y: number; moved: boolean } | null>(null), dragged = useRef(false)
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H } }
  const down = (e: PointerEvent) => { dragged.current = false; press.current = { x: e.clientX, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) }
  const move = (i: number, e: PointerEvent) => {
    const p = press.current
    if (!p || off) return
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) { p.moved = true; onHold(i); show.current?.select(i) }
    if (p.moved) { const q = at(e); show.current?.carry(i, q.x, q.y) }
  }
  const up = (i: number, e: PointerEvent, lost = false) => {
    const p = press.current
    press.current = null
    if (!p?.moved) return
    dragged.current = true; show.current?.letGo(); onHold(null)
    const q = at(e), over = homes.findIndex((h, j) => j !== i && Math.abs(q.x - h.x) < h.w / 2 + 20 && q.y > 70 && q.y < FLOOR + 14)
    if (lost || off) show.current?.select(null)
    else if (q.y < 66) onMove({ k: 'fill', i })
    else if (over >= 0) onMove({ k: 'pour', i, j: over })
    else if (q.y > FLOOR + 14 || (Math.abs(q.x - homes[i].x) > homes[i].w / 2 + 8 && q.y > FLOOR - 70)) onMove({ k: 'empty', i })
    else show.current?.select(null)
  }
  const pct = (n: number, of: number) => `${(n / of) * 100}%`, picked = sel !== null && !off
  const zone = 'absolute inset-x-1 rounded-2xl border-[3px] border-dashed transition-opacity focus-visible:opacity-100'
  return (
    <div className="relative">
      <div ref={box} className="relative mx-auto w-full touch-none overflow-hidden rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}`, maxWidth: 430 }}>
        <canvas ref={cv} className="absolute inset-0 size-full" role="img" aria-label={`${caps.map((c, i) => `${c} litre jug holding ${s[i]}`).join(', ')}. ${label}`} />
        {(['fill', 'empty'] as const).map(k => (
          <button key={k} type="button" disabled={off} aria-label={k === 'fill' ? 'Tap: fill the jug you picked up' : 'Drain: empty the jug you picked up'} onClick={() => onStation(k)}
            className={`${zone} ${picked ? 'border-violet bg-violet/15 opacity-100' : 'border-transparent opacity-0'}`} style={k === 'fill' ? { top: pct(3, H), height: pct(62, H) } : { top: pct(FLOOR + 14, H), height: pct(K - FLOOR - 17, H), zIndex: picked ? 5 : 0 }}>
            <span className={`absolute left-1/2 -translate-x-1/2 rounded-full bg-violet px-3 py-0.5 font-display text-sm font-bold text-white ${k === 'fill' ? 'bottom-1' : 'top-1/2 -translate-y-1/2'}`}>{k === 'fill' ? 'Fill it' : 'Empty it'}</span>
          </button>
        ))}
        {homes.map((h, i) => (
          <button key={`${caps.length}-${i}`} type="button" disabled={off} aria-pressed={sel === i} aria-label={`${caps[i]} litre jug holding ${s[i]} ${s[i] === 1 ? 'litre' : 'litres'}${sel === i ? ', picked up' : ''}`}
            className="absolute -translate-x-1/2 cursor-grab touch-none rounded-2xl focus-visible:outline-4 focus-visible:outline-violet active:cursor-grabbing disabled:pointer-events-none"
            style={{ left: pct(h.x, W), top: pct(FLOOR - h.h - 12, H), width: pct(h.w + 26, W), height: pct(h.h + 16 + (picked ? 0 : 50), H) }}
            onPointerDown={down} onPointerMove={e => move(i, e)} onPointerUp={e => up(i, e)} onPointerCancel={e => up(i, e, true)}
            onClick={() => { if (dragged.current) { dragged.current = false; return } onJug(i) }} />
        ))}
        {children}
      </div>
      {tilt.can && <button type="button" aria-pressed={tilt.on} onClick={() => { sfx.tap(); void tilt.toggle() }} className={`absolute -left-1 -top-2 z-10 min-h-9 rounded-full border-2 border-line px-3 font-display text-sm font-bold shadow-[0_3px_0_var(--color-side)] ${tilt.on ? 'bg-violet text-white' : 'bg-card text-ink'}`}><span role="status">{tilt.refused ? 'Your phone said no' : 'Tilt'}</span></button>}
    </div>
  )
}
