import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { blast } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { starsFor } from '../lib/puzzle'
import { buzz, sfx } from '../lib/sound'
import { BUILD, UNJAM, type Plan } from './gears-boards'
import { arrive, gap, grid, happy, jams, MIDDLE, NON_STOP, pay, run, type Friend, type Grid, type Machine, type Way } from './gears-rules'
import { BAD, Cat, CCW, Clash, CSS, CW, GearArt, Head, MotorFace, RIDERS, TurnArrow, U, useSpin, viewOf, type Look, type Mood } from './gears-art'

/**
 * Gears, thought through again: three ways to play, all with one size of gear
 * and one thing to do (tap). Friends sit in some of the gears and want a ride.
 *
 * - Unjam: every hole is full and the machine is stuck. Take gears out until it runs.
 * - Build: only the motor and the friends are there. Put gears in to reach them.
 * - Non-stop: friends keep arriving; keep the machine from filling up.
 *
 * Rules in gears-rules.ts, drawings in gears-art.tsx, boards in gears-boards.ts.
 */

type Version = 'Unjam' | 'Build' | 'Non-stop'
const ABOUT: Record<Version, string> = {
  Unjam: "The ride is stuck. Take gears out until everyone's spinning.",
  Build: 'Put gears in until everyone spins the way they like.',
  'Non-stop': 'Friends keep coming. Give them rides before the place fills up.',
}

export default function GearsNew() {
  const [v, setV] = useState<Version>('Unjam')
  return (
    <div className="mx-auto max-w-xl">
      <style>{CSS}</style>
      <PageTitle title="Gears" sub={ABOUT[v]} back="/lab" />
      <div className="mb-4 flex justify-center"><Segmented value={v} onChange={setV} options={(['Unjam', 'Build', 'Non-stop'] as const).map(x => ({ v: x, label: x }))} /></div>
      {v === 'Non-stop' ? <NonStop /> : <Boards key={v} version={v} />}
    </div>
  )
}

// ---------------------------------------------------------------- the board

/** A piece on its way off the board. */
interface Gone { id: number; at: number; look: Look; who?: number; fly?: boolean }

interface Seat { at: number; who: number; way: Way | 0; mood: Mood }

/** The machine on its holes: gears, riders, cats, jams, and whatever is falling off. */
function Table({ g, on, m, motor, seats, cats = [], woken, gone, speed, still, party, holes = true, plus, soon, onTap }: {
  g: Grid; on: readonly boolean[]; m: Machine; motor: number | null; seats: readonly Seat[]; cats?: readonly number[]; woken?: number | null
  gone: readonly Gone[]; speed: number; still: boolean; party?: boolean
  /** Show the empty holes. */
  holes?: boolean
  /** A number that floats up from a hole. */
  plus?: { id: number; at: number; text: string } | null
  /** Who sits down next, and where. */
  soon?: Seat | null
  onTap?: (i: number) => void
}) {
  const svg = useRef<SVGSVGElement>(null)
  const v = useMemo(() => viewOf(g), [g])
  const ways = m.jam ? m.way.map(() => 0) : m.way
  const spin = useSpin(ways, speed, still)
  const bad = new Set(m.bad.flat())
  const look = (i: number): Look => m.jam ? (bad.has(i) ? 'bad' : 'idle') : m.way[i] > 0 ? 'cw' : m.way[i] < 0 ? 'ccw' : 'idle'
  const xy = (i: number) => `translate(${g.cells[i].x * U} ${g.cells[i].y * U})`
  const at = (e: RPointerEvent) => {
    const el = svg.current, ctm = el?.getScreenCTM()
    if (!el || !ctm) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    let best = -1, d = 58
    g.cells.forEach((c, i) => { const k = Math.hypot(c.x * U - p.x, c.y * U - p.y); if (k < d) { d = k; best = i } })
    if (best >= 0) onTap?.(best)
  }
  const mid = (t: readonly number[]) => ({ x: t.reduce((s, i) => s + g.cells[i].x, 0) / t.length * U, y: t.reduce((s, i) => s + g.cells[i].y, 0) / t.length * U })

  return (
    <div className="overflow-hidden rounded-3xl bg-card shadow-[0_6px_0_var(--color-side)]">
      <svg ref={svg} viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} className={`mx-auto block w-full select-none ${onTap ? 'touch-none' : ''}`} style={{ maxHeight: '58vh' }}
        role="img" aria-label="The machine" onPointerDown={onTap ? at : undefined}>
        {/* Holes */}
        {g.cells.map((_, i) => (holes || on[i]) && !cats.includes(i) && (
          <g key={i} transform={xy(i)}><circle r="17" fill="var(--color-soft)" stroke="var(--color-line)" strokeWidth="4" /><circle r="5" fill="var(--color-line)" /></g>
        ))}
        {soon && <g transform={xy(soon.at)} className="gx-next"><g opacity=".5"><circle r="42" fill="none" stroke="var(--color-muted)" strokeWidth="4" strokeDasharray="9 9" /><g transform="translate(0 4) scale(.72)"><Head who={soon.who} mood="wait" /></g></g>
          {soon.way !== 0 && <TurnArrow way={soon.way} color={soon.way > 0 ? CW[1] : CCW[1]} />}</g>}
        {cats.map(i => <g key={`c${i}`} transform={xy(i)}><Cat up={woken === i} /></g>)}

        {/* Gears first, so heads are never under a neighbour's teeth */}
        {g.cells.map((_, i) => on[i] && (
          <g key={i} transform={xy(i)}>
            <g className="gx-pop"><g className={m.jam && m.way[i] ? 'gx-shake' : ''}>
              <GearArt look={i === motor ? 'motor' : look(i)} heat={m.bad.filter(t => t.includes(i)).length} plate={i === motor || seats.some(s => s.at === i)} spin={spin(i)} still={still} />
            </g></g>
          </g>
        ))}

        {/* What is stuck: every three gears that all touch, or an odd ring */}
        {m.bad.map(t => {
          const c = mid(t), ring = t.length > 3
          return (
            <g key={t.join()} pointerEvents="none">
              {(ring || m.bad.length < 5) && <path className="gx-jamtri" d={t.map((i, k) => `${k ? 'L' : 'M'}${g.cells[i].x * U} ${g.cells[i].y * U}`).join('') + 'Z'} fill={ring ? 'none' : BAD[0]} fillOpacity=".28" stroke={BAD[1]} strokeWidth="7" strokeLinejoin="round" strokeDasharray={ring ? '14 12' : undefined} />}
              <g transform={`translate(${c.x} ${c.y})`}><Clash /></g>
            </g>
          )
        })}

        {motor !== null && <g transform={xy(motor)}><MotorFace jam={m.jam} run={!m.jam && ways.some((w, i) => w && i !== motor)} /></g>}
        {seats.map(s => (
          <g key={`${s.at}-${s.who}`} transform={xy(s.at)}>
            <g className="gx-in"><g className={party ? 'gx-hop' : ''}>
              <Head who={s.who} mood={s.mood} />
              {s.way !== 0 && <TurnArrow way={s.way} color={s.mood === 'dizzy' ? BAD[0] : s.way > 0 ? CW[1] : CCW[1]} />}
            </g></g>
          </g>
        ))}

        {gone.map(p => (
          <g key={p.id} transform={xy(p.at)}>
            <g className={p.fly ? 'gx-fly' : 'gx-fall'} style={{ '--dx': `${(p.id % 5) * 22 - 44}px`, '--rot': `${p.id % 2 ? 260 : -260}deg` } as CSSProperties}>
              {p.who === undefined ? <GearArt look={p.look} /> : <Head who={p.who} mood="ride" />}
            </g>
          </g>
        ))}
        {plus && <g key={plus.id} transform={xy(plus.at)} pointerEvents="none"><text className="gx-minus" textAnchor="middle" fontSize="44" fontWeight="700" fontFamily="Fredoka, sans-serif" fill="var(--color-ink)" stroke="var(--color-card)" strokeWidth="9" paintOrder="stroke">{plus.text}</text></g>}
      </svg>
    </div>
  )
}

/** Pieces falling off, each forgotten once it is out of sight. */
function useGone() {
  const [gone, setGone] = useState<Gone[]>([])
  const n = useRef(0), timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const drop = (ps: Omit<Gone, 'id'>[]) => {
    if (!ps.length) return
    const add = ps.map(p => ({ ...p, id: ++n.current }))
    setGone(x => [...x, ...add])
    timers.current.push(window.setTimeout(() => setGone(x => x.filter(p => !add.some(a => a.id === p.id))), 850))
  }
  return [gone, drop] as const
}

function useLater() {
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  return (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
}

const names = (xs: readonly Seat[]) => xs.map(s => RIDERS[s.who].name).join(' and ')

/** Pi and one line about what is going on. */
const Says = ({ pi, children }: { pi: ReturnType<typeof usePi>[0]; children: ReactNode }) => (
  <div className="mt-3 flex items-center gap-3">
    <Mascot {...pi} size={56} />
    <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2.5 text-[15px] font-bold" aria-live="polite">{children}</p>
  </div>
)

// ---------------------------------------------------------------- Unjam and Build

function Boards({ version }: { version: 'Unjam' | 'Build' }) {
  const plans = version === 'Unjam' ? UNJAM : BUILD
  const [n, setN] = useState(0)
  const [round, setRound] = useState(0)
  const [best, setBest] = useState<Record<number, number>>({})
  const go = (i: number) => { setN(i); setRound(r => r + 1) }
  return <>
    <div className="mb-3 flex flex-wrap justify-center gap-1.5">
      {plans.map((_, i) => (
        <button key={i} type="button" aria-label={`Board ${i + 1}`} aria-pressed={i === n} onClick={() => { sfx.tap(); go(i) }}
          className="grid size-9 place-items-center rounded-xl font-display text-sm font-bold"
          style={i === n ? { background: '#7b61ff', color: '#fff' } : best[i] ? { background: '#ffc83d', color: '#4a2c00' } : { background: 'var(--color-card)', color: 'var(--color-muted)' }}>{i + 1}</button>
      ))}
    </div>
    <Puzzle key={`${n}-${round}`} version={version} plan={plans[n]} n={n} last={n === plans.length - 1}
      onWin={s => setBest(b => ({ ...b, [n]: Math.max(b[n] ?? 0, s) }))} onNext={() => go((n + 1) % plans.length)} onAgain={() => go(n)} />
    <Rules version={version} />
  </>
}

const TEACH: Record<'Unjam' | 'Build', Record<number, string>> = {
  Unjam: {
    0: "Three gears that all touch can't turn. Tap the plain one to take it out.",
    1: 'Take one gear out. Which one frees them all?',
    3: 'Two friends on this one. Friends and Moe the motor stay in.',
    4: 'See the arrow? That is the way this friend likes to spin.',
  },
  Build: {
    0: 'Tap a hole to put a gear in it. Reach your friend!',
    1: 'Each gear turns the next one the other way. This friend wants the other way round.',
    2: "Careful: three gears that all touch can't turn.",
    4: 'Shh! The cat is asleep. Keep gears off the holes right beside the cat.',
  },
}

function Puzzle({ version, plan, n, last, onWin, onNext, onAgain }: { version: 'Unjam' | 'Build'; plan: Plan; n: number; last: boolean; onWin: (stars: number) => void; onNext: () => void; onAgain: () => void }) {
  const still = !!useReducedMotion()
  const out = version === 'Unjam'
  const g = useMemo(() => grid(plan.at), [plan])
  const friends = useMemo<(Friend & { who: number })[]>(() => plan.friends.map(([at, way], i) => ({ at, way, who: (n * 3 + i * (n % 2 ? 3 : 1)) % RIDERS.length })), [plan, n])
  /** Holes the player has changed: emptied in Unjam, filled in Build. */
  const [mine, setMine] = useState<number[]>([])
  const [ouch, setOuch] = useState<number | null>(null)
  const [woken, setWoken] = useState<number | null>(null)
  const [msg, setMsg] = useState('')
  const [plus, setPlus] = useState<{ id: number; at: number; text: string } | null>(null)
  const [won, setWon] = useState(0)
  const [gone, drop] = useGone()
  const [pi, react] = usePi('focus')
  const later = useLater()

  const table = (xs: readonly number[]) => {
    const on = g.cells.map((_, i) => i === plan.motor || friends.some(f => f.at === i) || (out ? !xs.includes(i) : xs.includes(i)))
    const m = run(g, on, plan.motor)
    // In Unjam, a gear with nothing left to hold it to the machine drops off by itself.
    if (out) on.forEach((o, i) => { if (o && !m.way[i] && !friends.some(f => f.at === i)) on[i] = false })
    return { on, m, done: friends.every(f => happy(m, f)) }
  }
  const { on, m, done } = table(mine)
  const seats: Seat[] = friends.map(f => ({ ...f, mood: ouch === f.at ? 'ouch' : !m.way[f.at] ? (out ? 'lost' : 'wait') : m.jam ? 'stuck' : happy(m, f) ? 'ride' : 'dizzy' }))
  const lost = seats.filter(s => s.mood === 'lost'), dizzy = seats.filter(s => s.mood === 'dizzy')
  const stars = won ? starsFor(mine.length, plan.par, false) : 0

  function tap(i: number) {
    if (won) return
    if (i === plan.motor || friends.some(f => f.at === i)) {
      sfx.bump(); setOuch(i); later(() => setOuch(null), 450)
      setMsg(i === plan.motor ? 'Moe the motor stays in. No motor, no ride!' : `${RIDERS[friends.find(f => f.at === i)!.who].name} is staying right here.`)
      return
    }
    if (plan.cats?.includes(i)) { sfx.bump(); wake(i); return }
    const cat = plan.cats?.find(c => g.nb[c].includes(i))
    if (cat !== undefined && !mine.includes(i)) { wake(cat); drop([{ at: i, look: 'idle' }]); return }
    if (out && !on[i] && !mine.includes(i)) { sfx.bump(); setMsg('That one dropped off by itself. Put back the gear that held it on.'); return }

    const was = { on, m }
    const next = mine.includes(i) ? mine.filter(x => x !== i) : [...mine, i]
    const now = table(next)
    drop(was.on.flatMap((o, k) => o && !now.on[k] ? [{ at: k, look: was.m.jam ? 'idle' as const : was.m.way[k] < 0 ? 'ccw' as const : 'cw' as const }] : []))
    setMine(next); setMsg(''); buzz(10)
    if (now.on[i]) sfx.gearPlace(1); else sfx.gearLift()
    const freed = was.m.bad.length - now.m.bad.length
    if (freed > 0) { setPlus({ id: Date.now(), at: i, text: `−${freed}` }); later(() => sfx.pop(next.length), 60) }
    if (now.m.jam && !was.m.jam) { sfx.gearJam(); buzz(60); react('oops') }
    else if (!now.m.jam && now.done) {
      setWon(1)
      const s = starsFor(next.length, plan.par, false)
      later(() => { sfx.gearSolve(); react('party'); blast(s === 3 ? 0.7 : 0.4); onWin(s) }, 350)
    } else if (!now.m.jam && friends.some(f => now.m.way[f.at] && !happy(now.m, f)) && !friends.every(f => was.m.way[f.at] === now.m.way[f.at] && !was.m.jam)) { sfx.gearWrongWay(); react('shrug') }
  }
  function wake(c: number) { sfx.wrong(); buzz(40); setWoken(c); later(() => setWoken(null), 1100); setMsg('You woke the cat! No gears right beside the cat, please.'); react('oops') }

  const line = msg || (won ? (stars === 3 ? 'Everybody spins, and you did it with as few gears as it takes!' : `Everybody spins! It can be done with ${plan.par}.`)
    : m.jam ? (mine.length ? (m.bad.some(b => b.length > 3) ? "A ring with an odd number of gears can't turn either. Break it." : out ? 'Keep going. Which gear is in the most red triangles?' : "Red gears are stuck: three that all touch can't turn.") : TEACH[version][n] ?? 'Which gears have to go?')
    : lost.length ? `${names(lost)} came loose from the motor. Put a gear back.`
    : dizzy.length ? `${names(dizzy)} ${dizzy.length > 1 ? 'are' : 'is'} going the wrong way round!`
    : TEACH[version][n] ?? 'Reach everyone, and match their arrows.')

  return <>
    <div className="mb-3 flex items-center gap-2 font-display font-bold">
      {out && <span className="num rounded-2xl px-3.5 py-1.5 text-lg" style={m.jam ? { background: BAD[0], color: '#fff', boxShadow: `0 4px 0 ${BAD[1]}` } : { background: '#22c493', color: '#0b3d2e', boxShadow: '0 4px 0 #138a66' }}>{m.jam ? `${m.bad.length} ${m.bad.length === 1 ? 'jam' : 'jams'}` : lost.length || dizzy.length ? 'Not yet' : 'It runs!'}</span>}
      <span className="num text-muted">{out ? 'Out' : 'Gears'} <b className="text-lg text-ink">{mine.length}</b> · par {plan.par}</span>
      <button type="button" aria-label="Start this board again" onClick={() => { sfx.tap(); onAgain() }} className="ml-auto grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
    </div>
    <Table g={g} on={on} m={m} motor={plan.motor} seats={seats} cats={plan.cats} woken={woken} gone={gone} speed={won ? 190 : m.jam ? 0 : 60} still={still} party={!!won && done} plus={plus} onTap={tap} />
    <Says pi={pi}>{line}</Says>
    {!!won && (
      <div className="gx-in mt-3 rounded-3xl bg-card p-4 text-center shadow-[0_5px_0_var(--color-side)]">
        <div className="flex justify-center gap-1.5">{[1, 2, 3].map(k => <span key={k} style={{ color: k <= stars ? '#ffc83d' : 'var(--color-line)' }}><Icon name="star" size={36} fill="currentColor" weight={0} /></span>)}</div>
        <div className="mt-3 flex justify-center gap-3">
          {stars < 3 && <Btn tone="white" depth={5} className="px-4 text-base" onClick={onAgain}>Try for {plan.par}</Btn>}
          <Btn depth={5} className="px-5 text-base" onClick={onNext}>{last ? 'From the start' : 'Next board'}</Btn>
        </div>
      </div>
    )}
  </>
}

// ---------------------------------------------------------------- the rules, drawn

const PAIR = grid([[0, 0], [1, 0]]), TRIO = grid([[0, 0], [1, 0], [0, 1]])

/** Three small machines that show the rules, under every board. */
function Rules({ version }: { version: Version }) {
  const still = !!useReducedMotion()
  const pair = run(PAIR, [true, true], 0), trio = run(TRIO, [true, true, true], 0)
  const card = (pic: ReactNode, text: string) => <div className="text-center"><div className="[&_svg]:max-h-28!">{pic}</div><p className="mt-2 text-[13px] font-bold leading-snug text-body">{text}</p></div>
  const props = { gone: [], speed: 60, still, holes: false } as const
  return (
    <div className="mt-6">
      <h2 className="mb-2 font-display text-lg font-bold">How to play</h2>
      <div className={`grid gap-2.5 ${version === 'Build' ? 'grid-cols-2' : 'grid-cols-3'}`}>
        {card(<Table {...props} g={PAIR} on={[true, true]} m={pair} motor={0} seats={[]} />, 'Touching gears turn opposite ways.')}
        {card(<Table {...props} g={TRIO} on={[true, true, true]} m={trio} motor={0} seats={[]} />, "Three that all touch can't turn.")}
        {card(<Table {...props} g={PAIR} on={[true, true]} m={pair} motor={0} seats={[{ at: 1, who: 1, way: -1, mood: 'ride' }]} />, 'Match the arrow for a happy ride.')}
        {version === 'Build' && card(<Table {...props} g={PAIR} on={[false, false]} m={{ way: [0, 0], jam: false, bad: [] }} motor={null} seats={[]} cats={[0]} />, 'Keep gears off the holes beside a sleeping cat.')}
      </div>
    </div>
  )
}

// ---------------------------------------------------------------- Non-stop

type Guest = Friend & { who: number }
interface Fair { on: boolean[]; guests: Guest[]; next: Guest | null; wait: number; arrived: number; score: number; rides: number; hearts: number; over: '' | 'full' | 'jam' }

const guest = (s: Pick<Fair, 'on' | 'guests' | 'arrived'>): Guest | null => {
  const f = arrive({ on: s.on, friends: s.guests }, Math.random)
  if (!f) return null
  const taken = s.guests.map(x => x.who), free = RIDERS.map((_, i) => i).filter(i => !taken.includes(i))
  return { ...f, who: free.length ? free[Math.floor(Math.random() * free.length)] : s.arrived % RIDERS.length }
}
/** The next friend sits down: where they were going to, or somewhere else if that hole is taken or would jam now. */
function sit(s: Fair): Fair {
  const f = s.next && !s.on[s.next.at] && !jams(NON_STOP, s.on, s.next.at) ? s.next : guest(s)
  if (!f) return { ...s, over: 'full' }
  const on = s.on.map((o, i) => o || i === f.at)
  const t = { ...s, on, guests: [...s.guests, f], arrived: s.arrived + 1 }
  return { ...t, next: guest(t), wait: gap(t.arrived) }
}
const open = (): Fair => {
  const s: Fair = { on: NON_STOP.cells.map((_, i) => i === MIDDLE), guests: [], next: null, wait: 0, arrived: 0, score: 0, rides: 0, hearts: 3, over: '' }
  return sit(sit(s))
}

function NonStop() {
  const still = !!useReducedMotion()
  const [s, setS] = useState(open)
  const [best, setBest] = useState(0)
  const [busy, setBusy] = useState(false)
  const [trio, setTrio] = useState<number[][]>([])
  const [ouch, setOuch] = useState<number | null>(null)
  const [plus, setPlus] = useState<{ id: number; at: number; text: string } | null>(null)
  const [msg, setMsg] = useState('')
  const [gone, drop] = useGone()
  const [pi, react] = usePi('focus')
  const later = useLater()
  const g = NON_STOP
  const m = useMemo(() => run(g, s.on, MIDDLE), [g, s.on])
  const riding = s.guests.filter(f => happy(m, f))

  /** After a turn: anyone spinning their way rides off with the machine that turned them, then the clock moves on (`free`: it doesn't). */
  function settle(t: Fair, free = false) {
    const r = run(g, t.on, MIDDLE), off = t.guests.filter(f => happy(r, f))
    setS(t)
    const turn = (x: Fair) => {
      const y = { ...x, wait: x.wait - (free ? 0 : 1) }, z = y.wait <= 0 ? sit(y) : y, r2 = run(g, z.on, MIDDLE)
      setS(z)
      if (z.over) end(z)
      // Someone who sits down in the right place is off at once.
      else if (z !== y && z.guests.some(f => happy(r2, f))) settle(z, true)
    }
    if (!off.length) {
      if (t.guests.some(f => r.way[f.at] && !m.way[f.at])) { sfx.gearWrongWay(); react('shrug') }
      turn(t)
      return
    }
    const add = pay(off.length)
    setBusy(true); sfx.gearRun(1.5); react(off.length > 1 ? 'starstruck' : 'correct')
    setMsg(off.length > 1 ? `${off.length} rides at once! That's ${add} points.` : '')
    setPlus({ id: Date.now(), at: off[off.length - 1].at, text: `+${add}` })
    later(() => {
      const stay = t.guests.filter(f => !off.includes(f))
      const on = t.on.map((o, i) => o && (i === MIDDLE || !r.way[i] || stay.some(f => f.at === i)))
      drop([...t.on.flatMap((o, i) => o && !on[i] && !off.some(f => f.at === i) ? [{ at: i, look: r.way[i] > 0 ? 'cw' as const : 'ccw' as const }] : []), ...off.map(f => ({ at: f.at, look: 'idle' as const, who: f.who, fly: true }))])
      sfx.correct(off.length * 2); if (off.length > 1) blast(0.3 * off.length)
      setBusy(false)
      turn({ ...t, on, guests: stay, score: t.score + add, rides: t.rides + off.length })
    }, still ? 400 : 750)
  }
  function end(z: Fair) { setBusy(false); setBest(b => Math.max(b, z.score)); sfx.gearSolve(); react(z.over === 'full' ? 'proud' : 'deflated') }

  function tap(i: number) {
    if (busy || s.over || trio.length) return
    setMsg('')
    if (i === MIDDLE || s.guests.some(f => f.at === i)) { sfx.bump(); setOuch(i); later(() => setOuch(null), 450); return }
    if (s.on[i]) { sfx.gearLift(); drop([{ at: i, look: 'idle' }]); settle({ ...s, on: s.on.map((o, k) => o && k !== i) }); return }
    const on = s.on.map((o, k) => o || k === i)
    const hit = run(g, on, i)
    if (hit.jam) {
      // Show the clash for a moment, then the gear flies out and a heart goes.
      setTrio(hit.bad); setMsg("Jammed! Three gears that all touch can't turn."); sfx.gearJam(); buzz(60); react('oops')
      const h = { ...s, hearts: s.hearts - 1, over: s.hearts === 1 ? 'jam' as const : '' as const }
      later(() => { setTrio([]); drop([{ at: i, look: 'bad' }]); setS(h); if (h.over) end(h) }, 700)
      setS({ ...s, on })
      return
    }
    sfx.gearPlace(1); buzz(10); settle({ ...s, on })
  }

  const shown: Machine = trio.length ? { way: m.way, jam: true, bad: trio } : m
  const seats: Seat[] = s.guests.map(f => ({ ...f, mood: ouch === f.at ? 'ouch' : trio.some(t => t.includes(f.at)) ? 'stuck' : !m.way[f.at] || m.jam ? 'wait' : happy(m, f) ? 'ride' : 'dizzy' }))
  const again = () => { setS(open()); setMsg(''); setTrio([]); setPlus(null) }

  return <>
    <div className="mb-3 flex items-center gap-4 font-display font-bold">
      <span className="num text-muted">Score <b className="text-2xl text-ink">{s.score}</b></span>
      <span className="num text-muted">Best <b className="text-lg text-ink">{Math.max(best, s.score)}</b></span>
      <span className="ml-auto flex gap-1" aria-label={`${s.hearts} hearts left`}>{[1, 2, 3].map(k => <span key={k} style={{ color: k <= s.hearts ? '#ff6b6b' : 'var(--color-line)' }}><Icon name="heart" size={24} fill="currentColor" weight={0} /></span>)}</span>
    </div>
    <Table g={g} on={s.on} m={shown} motor={MIDDLE} seats={seats} gone={gone} speed={riding.length ? 260 : 60} still={still} plus={plus}
      soon={s.next && !s.over && !s.on[s.next.at] ? { ...s.next, mood: 'wait' } : null} onTap={tap} />
    <div className="mt-3 flex items-center justify-center gap-2 text-sm font-bold text-muted">
      {s.over ? null : <>Next friend sits down in {s.wait} {s.wait === 1 ? 'turn' : 'turns'}{Array.from({ length: s.wait }, (_, k) => <span key={k} className="size-2.5 rounded-full bg-violet" />)}</>}
    </div>
    <Says pi={pi}>{s.over ? (s.over === 'full' ? `No room left! ${s.rides} friends got a ride.` : `Three jams, so the ride is closed. ${s.rides} friends got a ride.`)
      : msg || (s.rides < 2 ? 'Link friends to Moe in the middle, one gear a turn. Match their arrows.' : s.rides < 6 ? 'Two friends in one go is worth 3 points, three is worth 6.' : 'Everyone who spins their way leaves, and the gears go with them.')}</Says>
    {s.over && <div className="gx-in mt-3 flex justify-center"><Btn className="px-8" onClick={again}>Play again</Btn></div>}
    <Rules version="Non-stop" />
  </>
}
