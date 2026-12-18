import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { Jug, Station } from '../components/PourPieces'
import { starsFor } from '../lib/puzzle'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Prototype: Pour Café (docs/hooks/pour.md, pour-1). Lab only, fake data, no
 * storage. Two jugs, a tap and a sink for a whole shift of customers; a jug
 * holding exactly the front customer's order serves them and is then empty.
 * Water stays where you left it between orders, so the question is what to
 * leave in the jugs for the next customer.
 *
 * Two directions behind the switch:
 * - Counter: customers with faces queue at the counter. Pick up a jug and tap
 *   the front customer to serve, the same lift-then-tap as Pour.
 * - Tickets: order tickets clip to a rail. A jug holding the front order grows
 *   a Serve button; tap it. No characters, one tap fewer.
 */

// ---------- shift logic (prototype only; moves to src/lib/pourCafe.ts once a direction is picked) ----------

type Jugs = [number, number]
type CafeMove = { k: 'fill' | 'empty' | 'pour' | 'serve'; i: number }
interface Shift { caps: Jugs; orders: number[] }

const gcd2 = (a: number, b: number): number => (b ? gcd2(b, a % b) : a)

/** Fill, empty or pour one jug into the other; null when nothing changes. */
function jugStep(caps: Jugs, s: Jugs, m: CafeMove): Jugs | null {
  const n: Jugs = [s[0], s[1]], o = 1 - m.i
  if (m.k === 'fill') { if (s[m.i] === caps[m.i]) return null; n[m.i] = caps[m.i] }
  else if (m.k === 'empty') { if (s[m.i] === 0) return null; n[m.i] = 0 }
  else if (m.k === 'pour') { const t = Math.min(s[m.i], caps[o] - s[o]); if (t === 0) return null; n[m.i] -= t; n[o] += t }
  else return null
  return n
}

const JUG_MOVES: CafeMove[] = [{ k: 'fill', i: 0 }, { k: 'fill', i: 1 }, { k: 'empty', i: 0 }, { k: 'empty', i: 1 }, { k: 'pour', i: 0 }, { k: 'pour', i: 1 }]

/**
 * The fewest moves for a whole shift and one shortest route. A state is the two
 * amounts and how many orders are served. Fills, empties and pours cost a move;
 * serving is free (every order needs exactly one serve, so counting it would add
 * the same number to every score). 0-1 breadth-first search.
 */
function solveShift(sh: Shift, start: Jugs = [0, 0], from = 0): { par: number; path: CafeMove[] } | null {
  const { caps, orders } = sh
  const key = (a: number, b: number, i: number) => `${a},${b},${i}`
  const dist = new Map<string, number>(), prev = new Map<string, [string, CafeMove]>()
  const at = new Map<string, [number, number, number]>()
  const k0 = key(start[0], start[1], from)
  dist.set(k0, 0); at.set(k0, [start[0], start[1], from])
  const back: string[] = [k0], ahead: string[] = []
  let head = 0
  while (ahead.length || head < back.length) {
    const k = ahead.length ? ahead.pop()! : back[head++]
    const [a, b, i] = at.get(k)!, d = dist.get(k)!
    if (i === orders.length) {
      const path: CafeMove[] = []
      for (let c = k; c !== k0;) { const [p, m] = prev.get(c)!; path.unshift(m); c = p }
      return { par: d, path }
    }
    const relax = (n: Jugs, ni: number, m: CafeMove, cost: number) => {
      const nk = key(n[0], n[1], ni), nd = d + cost
      if (dist.has(nk) && dist.get(nk)! <= nd) return
      dist.set(nk, nd); prev.set(nk, [k, m]); at.set(nk, [n[0], n[1], ni])
      if (cost) back.push(nk); else ahead.push(nk)
    }
    for (const j of [0, 1]) if ([a, b][j] === orders[i]) { const n: Jugs = [a, b]; n[j] = 0; relax(n, i + 1, { k: 'serve', i: j }, 0) }
    for (const m of JUG_MOVES) { const n = jugStep(caps, [a, b], m); if (n) relax(n, i, m, 1) }
  }
  return null
}

/** Every state holding `v` that is fewest moves away from `s`, and how many moves that is. */
function nearest(caps: Jugs, s: Jugs, v: number): [number, Jugs[]] {
  const seen = new Set([s.join()])
  let layer: Jugs[] = [s]
  for (let d = 0; layer.length; d++) {
    const hits = layer.filter(x => x[0] === v || x[1] === v)
    if (hits.length) return [d, hits]
    const next: Jugs[] = []
    for (const x of layer) for (const m of JUG_MOVES) { const n = jugStep(caps, x, m); if (n && !seen.has(n.join())) { seen.add(n.join()); next.push(n) } }
    layer = next
  }
  return [Infinity, []]
}

/**
 * One order at a time: serve each order by a shortest route from wherever you
 * are, never thinking about the next one. Of all such ways, the best. When this
 * is more than par, planning ahead matters on this shift.
 */
function oneAtATime(sh: Shift, s: Jugs = [0, 0], i = 0): number {
  if (i === sh.orders.length) return 0
  const [d, hits] = nearest(sh.caps, s, sh.orders[i])
  let best = Infinity
  for (const h of hits) for (const j of [0, 1]) if (h[j] === sh.orders[i]) { const n: Jugs = [h[0], h[1]]; n[j] = 0; best = Math.min(best, oneAtATime(sh, n, i + 1)) }
  return d + best
}

type CafeLevel = 'Easy' | 'Normal' | 'Hard'
const CAFE_RULES: Record<CafeLevel, { big: [number, number]; orders: number; par: [number, number] }> = {
  Easy: { big: [5, 7], orders: 3, par: [5, 12] },
  Normal: { big: [7, 11], orders: 4, par: [10, 20] },
  Hard: { big: [9, 13], orders: 5, par: [16, 30] },
}

/**
 * A fresh shift: two jugs, a queue of orders that can all be made (multiples of
 * the gcd up to the bigger jug, never the same twice in a row), par in the
 * level's range, and planning matters (one at a time takes more moves than par).
 * Checked: planning only ever matters when some order is a jug's own size, the
 * order you can get for free on the way to another one.
 */
function makeShift(level: CafeLevel, rng: () => number = Math.random): { shift: Shift; par: number; path: CafeMove[]; greedy: number } {
  const r = CAFE_RULES[level]
  for (let tries = 0; tries < 5000; tries++) {
    const b = r.big[0] + Math.floor(rng() * (r.big[1] - r.big[0] + 1)), a = 2 + Math.floor(rng() * (b - 2)), g = gcd2(a, b)
    const vals: number[] = []
    for (let v = g; v <= b; v += g) vals.push(v)
    if (vals.length < 3) continue
    const orders: number[] = []
    while (orders.length < r.orders) { const v = vals[Math.floor(rng() * vals.length)]; if (v !== orders[orders.length - 1]) orders.push(v) }
    const shift: Shift = { caps: [a, b], orders }
    const sol = solveShift(shift)
    if (!sol || sol.par < r.par[0] || sol.par > r.par[1]) continue
    const greedy = oneAtATime(shift)
    if (greedy > sol.par) return { shift, par: sol.par, path: sol.path, greedy }
  }
  throw new Error('no shift')
}

// ---------- the proposed new sound: a service bell when an order is served ----------

let ctx: AudioContext | null = null
function bell() {
  if (!getData().sound || typeof window === 'undefined') return
  const c = (ctx ??= new AudioContext())
  for (const [f, vol, dur] of [[1760, 0.09, 0.6], [2637, 0.04, 0.35], [4400, 0.02, 0.08]] as const) {
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime
    o.type = 'sine'; o.frequency.setValueAtTime(f, t)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
  }
}

// ---------- customers ----------

const GUESTS = [
  { name: 'Ana', tone: '#ff8fb8', side: '#d65a8a' },
  { name: 'Bo', tone: '#6fd3ff', side: '#2a9fd6' },
  { name: 'Cleo', tone: '#b8f28c', side: '#7cc24a' },
  { name: 'Dev', tone: '#ffa76b', side: '#d6702e' },
  { name: 'Eli', tone: '#ffc83d', side: '#d99a00' },
] as const
const INK = '#2a1f5c'
type GuestMood = 'wait' | 'next' | 'yum' | 'no'

/** A round candy customer holding a cup with their order on it. The cup fills when they are served. */
function Guest({ k, order, mood, size, full }: { k: number; order: number; mood: GuestMood; size: number; full: boolean }) {
  const g = GUESTS[k % GUESTS.length], still = !!useReducedMotion()
  return (
    <motion.svg viewBox="0 0 80 96" width={size} height={size * 1.2} className="overflow-visible" aria-hidden
      animate={mood === 'no' && !still ? { x: [0, -5, 5, -3, 0] } : mood === 'yum' && !still ? { y: [0, -8, 0] } : { x: 0, y: 0 }} transition={{ duration: 0.4 }}>
      <circle cx={40} cy={34} r={28} fill={g.tone} stroke={g.side} strokeWidth={4} />
      {mood === 'yum'
        ? <><path d="M24 30q5-6 10 0M46 30q5-6 10 0" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" /><path d="M31 40q9 10 18 0z" fill={INK} /></>
        : mood === 'no'
          ? <><path d="M25 27l8 4-8 4M55 27l-8 4 8 4" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" /><path d="M32 45q8-6 16 0" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" /></>
          : <><circle cx={30} cy={30} r={mood === 'next' ? 5 : 4} fill="#fff" stroke={INK} strokeWidth={1.5} /><circle cx={50} cy={30} r={mood === 'next' ? 5 : 4} fill="#fff" stroke={INK} strokeWidth={1.5} />
              <circle cx={30} cy={mood === 'next' ? 32 : 31} r={2.2} fill={INK} /><circle cx={50} cy={mood === 'next' ? 32 : 31} r={2.2} fill={INK} />
              <path d={mood === 'next' ? 'M33 41q7 6 14 0' : 'M34 42h12'} fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" /></>}
      <ellipse cx={22} cy={40} rx={4} ry={2.4} fill="#ff6b8b" opacity={0.45} /><ellipse cx={58} cy={40} rx={4} ry={2.4} fill="#ff6b8b" opacity={0.45} />
      {/* the cup */}
      <path d="M22 62h36l-4 32H26z" fill="var(--color-card)" stroke={INK} strokeWidth={3} strokeLinejoin="round" />
      <motion.rect x={26} width={28} fill="#2a9fd6" initial={false} animate={{ y: full ? 66 : 92, height: full ? 26 : 0 }} transition={{ duration: still ? 0 : 0.35 }} />
      <text x={40} y={83} textAnchor="middle" fontFamily="Fredoka,sans-serif" fontWeight={700} fontSize={15} fill={full ? '#fff' : INK}>{order} L</text>
    </motion.svg>
  )
}

/** Counter: the queue, front customer biggest. */
function Queue({ orders, served, happy, cross, onTap, lifted }: { orders: number[]; served: number; happy: number | null; cross: number; onTap: (k: number) => void; lifted: boolean }) {
  const shown = orders.map((o, k) => ({ o, k })).filter(({ k }) => k >= served || k === happy)
  return (
    <div className="flex min-h-[132px] items-end gap-1.5 overflow-hidden rounded-2xl bg-soft px-2 pt-2">
      <AnimatePresence initial={false}>
        {shown.map(({ o, k }) => {
          const front = k === served || k === happy
          return (
            <motion.button layout key={k} type="button" onClick={() => onTap(k)}
              initial={{ opacity: 0, x: 40 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -60, y: -10 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              aria-label={`${GUESTS[k % GUESTS.length].name} wants ${o} litres${front ? ', next in line' : ''}`}
              className={`flex flex-col items-center rounded-2xl pb-1 ${front && lifted ? 'ring-4 ring-violet/40' : ''}`}>
              <Guest k={k} order={o} size={front ? 74 : 48} full={k === happy} mood={k === happy ? 'yum' : front && cross ? 'no' : front ? 'next' : 'wait'} key={`${k}-${cross}`} />
              <span className={`font-display font-bold ${front ? 'text-sm text-ink' : 'text-xs text-muted'}`}>{GUESTS[k % GUESTS.length].name}</span>
            </motion.button>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/** Tickets: paper order slips on a rail; the front one is big. */
function Rail({ orders, served, happy }: { orders: number[]; served: number; happy: number | null }) {
  const shown = orders.map((o, k) => ({ o, k })).filter(({ k }) => k >= served || k === happy)
  return (
    <div className="relative min-h-[96px] rounded-2xl bg-soft px-2 pt-3">
      <div className="absolute inset-x-2 top-2 h-1.5 rounded-full bg-line" />
      <div className="relative flex items-start gap-2">
        <AnimatePresence initial={false}>
          {shown.map(({ o, k }) => {
            const front = k === served || k === happy
            return (
              <motion.div layout key={k} initial={{ opacity: 0, y: -20 }} animate={{ opacity: 1, y: 0, rotate: k === happy ? -8 : 0 }} exit={{ opacity: 0, y: -40, rotate: -20 }}
                transition={{ type: 'spring', stiffness: 500, damping: 28 }}
                className={`flex flex-col items-center rounded-b-xl border-2 border-t-[6px] bg-card px-2 pb-1.5 pt-1 ${front ? 'min-w-20 border-sun' : 'min-w-14 border-line'}`}
                style={{ boxShadow: '0 3px 0 var(--color-side)' }}>
                <span className="text-[11px] font-extrabold tracking-wider text-muted">#{k + 1} {GUESTS[k % GUESTS.length].name.toUpperCase()}</span>
                <span className={`num font-display font-bold ${front ? 'text-3xl' : 'text-xl text-muted'}`}>{k === happy ? <Icon name="check" size={26} /> : `${o} L`}</span>
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}

// ---------- the shift ----------

type Dir = 'counter' | 'tickets'
type Deal = ReturnType<typeof makeShift>
const JUG_HEIGHT = 170

function ShiftBoard({ dir, deal, level, onNext }: { dir: Dir; deal: Deal; level: CafeLevel; onNext: () => void }) {
  const { shift, par, path, greedy } = deal, { caps, orders } = shift
  const unit = JUG_HEIGHT / Math.max(...caps)
  const [s, setS] = useState<Jugs>([0, 0])
  const [served, setServed] = useState(0)
  const [moves, setMoves] = useState(0)
  /** Moves made by the time each order was served, for the end screen. */
  const [at, setAt] = useState<number[]>([])
  const [sel, setSel] = useState<number | null>(null)
  const [pouring, setPouring] = useState<{ from: number; to: number } | null>(null)
  const [serving, setServing] = useState<number | null>(null)
  const [happy, setHappy] = useState<number | null>(null)
  const [cross, setCross] = useState(0)
  const [oops, setOops] = useState<number | null>(null)
  const [nudge, setNudge] = useState(0)
  const [msg, setMsg] = useState('')
  const [done, setDone] = useState(false)
  const [replaying, setReplaying] = useState(false)

  const live = useRef({ s: [0, 0] as Jugs, served: 0, moves: 0, at: [] as number[] })
  const crosses = useRef(0)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const who = (k: number) => GUESTS[k % GUESTS.length].name

  function reset() {
    timers.current.forEach(clearTimeout); timers.current = []
    live.current = { s: [0, 0], served: 0, moves: 0, at: [] }
    setS([0, 0]); setServed(0); setMoves(0); setAt([]); setSel(null); setPouring(null); setServing(null); setHappy(null); setMsg(''); setDone(false)
  }

  function act(m: CafeMove, quiet = false): boolean {
    const L = live.current
    if (L.served === orders.length) return false
    if (m.k === 'serve') {
      const want = orders[L.served]
      if (L.s[m.i] !== want) {
        sfx.villager(L.served, false); buzz(40)
        const c = ++crosses.current; setCross(c); later(() => setCross(x => (x === c ? 0 : x)), 700)
        setMsg(`${who(L.served)} wants ${want} L. That jug holds ${L.s[m.i]} L.`)
        return false
      }
      const n: Jugs = [L.s[0], L.s[1]]; n[m.i] = 0
      const k = L.served
      L.s = n; L.served = k + 1; L.at = [...L.at, L.moves]
      setS(n); setAt(L.at); setSel(null); setMsg(quiet ? '' : `${who(k)}: “Thanks!”`)
      sfx.glug(); bell(); later(() => sfx.villager(k, true), 250)
      setServing(m.i); later(() => setServing(null), 450)
      setHappy(k); later(() => { setHappy(h => (h === k ? null : h)); setServed(k + 1) }, 650)
      if (L.served === orders.length) later(() => { setDone(true); if (L.moves <= par) sfx.par(); else sfx.win() }, 1100)
      return true
    }
    const n = jugStep(caps, L.s, m)
    if (!n) {
      sfx.wrong(); buzz(40); setOops(m.i); later(() => setOops(null), 700)
      setMsg(m.k === 'fill' ? 'That jug is already full.' : m.k === 'empty' ? 'That jug is already empty.' : 'Nothing can move that way.')
      return false
    }
    L.s = n; L.moves += 1
    setS(n); setMoves(L.moves); setSel(null); if (!quiet) setMsg('')
    if (m.k === 'fill') sfx.fill()
    else if (m.k === 'empty') sfx.empty()
    else { sfx.glug(); sfx.swallow(); setPouring({ from: m.i, to: 1 - m.i }); later(() => setPouring(null), 450) }
    return true
  }

  const tapJug = (i: number) => {
    if (done || replaying) return
    if (sel === null) { setSel(i); sfx.tap(); setMsg(dir === 'counter' ? `Tap the tap, the sink, the other jug, or ${who(live.current.served)} to serve.` : 'Tap the tap, the sink or the other jug.') }
    else if (sel === i) { setSel(null); setMsg('') }
    else act({ k: 'pour', i: sel })
  }
  const station = (k: 'fill' | 'empty') => {
    if (done || replaying) return
    if (sel === null) { setNudge(x => x + 1); sfx.wrong(); setMsg('Pick a jug first.'); return }
    act({ k, i: sel })
  }
  const tapGuest = (k: number) => {
    if (done || replaying) return
    const front = live.current.served
    if (k !== front) { sfx.tap(); setMsg(`${who(front)} is first in line.`); return }
    if (sel === null) { sfx.tap(); setMsg(`Pick up the jug holding ${orders[front]} L, then tap ${who(front)}.`); return }
    act({ k: 'serve', i: sel })
  }
  useEffect(() => {
    if (sel === null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { setSel(null); setMsg('') } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sel])

  /** Pi plays the whole shift from empty, a move every 0.65 s. */
  function watchPi() {
    reset(); setReplaying(true)
    path.forEach((m, k) => later(() => act(m, true), 600 + k * 650))
    later(() => setReplaying(false), 600 + path.length * 650 + 1200)
  }
  /** Lab button: let Pi finish from here. */
  function skipToEnd() {
    const rest = solveShift(shift, live.current.s, live.current.served)
    rest?.path.forEach((m, k) => later(() => act(m, true), k * 120))
  }

  const front = Math.min(served, orders.length - 1)
  const canServe = (i: number) => !done && s[i] === orders[live.current.served] && live.current.served < orders.length

  if (done && !replaying) return <EndScreen orders={orders} caps={caps} at={at} moves={moves} par={par} path={path} greedy={greedy} level={level} onWatch={watchPi} onAgain={reset} onNext={onNext} />

  return (
    <Card className="relative">
      <div className="flex items-center justify-between gap-2">
        <div className="rounded-2xl bg-sun px-3 py-1.5 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Order {Math.min(served + 1, orders.length)} of {orders.length}</div>
        <div className="flex items-center gap-4 text-sm font-extrabold text-muted">
          <span>Moves <b className="num font-display text-lg text-ink">{moves}</b></span>
          <span>Par <b className="num font-display text-lg text-ink">{par}</b></span>
          <button type="button" aria-label="Restart this shift" onClick={() => { sfx.tap(); reset() }} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
        </div>
      </div>

      <div className="mt-3">
        {dir === 'counter'
          ? <Queue orders={orders} served={served} happy={happy} cross={cross} onTap={tapGuest} lifted={sel !== null} />
          : <Rail orders={orders} served={served} happy={happy} />}
      </div>

      <div className="mt-3 flex flex-col gap-3">
        <Station kind="faucet" active={sel !== null} nudge={nudge} onClick={() => station('fill')} />
        <div className="flex items-end justify-center gap-8" style={{ minHeight: JUG_HEIGHT + 30 }}>
          {caps.map((cap, i) => (
            <div key={i} className="flex flex-col items-center">
              <button type="button" onClick={() => tapJug(i)} aria-pressed={sel === i} aria-label={`${cap} litre jug holding ${s[i]} litres${sel === i ? ', picked up' : ''}`} className="flex flex-col items-center rounded-2xl p-1">
                <Jug cap={cap} amount={s[i]} unit={unit} lifted={sel === i} tilt={pouring?.from === i ? (i === 0 ? 24 : -24) : serving === i ? -30 : 0}
                  glow={canServe(i) && !replaying} pulse={false} look={i === 0 ? 1 : -1}
                  flow={pouring?.from === i || serving === i ? 'out' : pouring?.to === i ? 'in' : null} oops={oops === i} />
                <span className="mt-1.5 text-center">
                  <span className="num block font-display text-2xl font-bold leading-none">{s[i]} L</span>
                  <span className="block text-sm font-bold text-muted">holds {cap}</span>
                </span>
              </button>
              {dir === 'tickets' && (
                <div className="mt-1 h-12">
                  <AnimatePresence>
                    {canServe(i) && !replaying && (
                      <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
                        <Btn tone="mint" depth={4} className="px-4 py-1.5 text-base" onClick={() => act({ k: 'serve', i })}>Serve {who(front)}</Btn>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          ))}
        </div>
        <Station kind="sink" active={sel !== null} nudge={nudge} onClick={() => station('empty')} />
      </div>

      <p className="mt-3 min-h-6 text-center font-bold text-muted" aria-live="polite">
        {replaying ? 'Pi is playing the shift…' : msg || (moves === 0 && served === 0 ? (dir === 'counter' ? `${who(0)} wants ${orders[0]} L. Water stays in the jugs between orders.` : `Make ${orders[0]} L in a jug. Water stays between orders.`) : '')}
      </p>

      <div className="mt-3 rounded-2xl border-2 border-dashed border-line p-2">
        <p className="mb-2 text-center text-xs font-extrabold tracking-wider text-muted">LAB: TRY EACH MOMENT</p>
        <div className="flex flex-wrap justify-center gap-2">
          <Chip on={false} onClick={() => act({ k: 'serve', i: live.current.s[0] === orders[live.current.served] ? 1 : 0 })}>Wrong serve</Chip>
          <Chip on={false} onClick={bell}>Bell sound</Chip>
          <Chip on={false} onClick={skipToEnd}>Pi finishes the shift</Chip>
        </div>
      </div>
    </Card>
  )
}

/** After the shift: your moves against Pi's, order by order, and why planning ahead won. */
function EndScreen({ orders, caps, at, moves, par, path, greedy, level, onWatch, onAgain, onNext }: {
  orders: number[]; caps: Jugs; at: number[]; moves: number; par: number; path: CafeMove[]; greedy: number; level: CafeLevel
  onWatch: () => void; onAgain: () => void; onNext: () => void
}) {
  const stars = starsFor(moves, par, false)
  // Pi's moves per order and what Pi had left in the jugs after each serve.
  const pi: { n: number; left: Jugs }[] = []
  let s: Jugs = [0, 0], n = 0
  for (const m of path) {
    if (m.k === 'serve') { s = [s[0], s[1]]; s[m.i] = 0; pi.push({ n, left: s }); n = 0 }
    else { s = jugStep(caps, s, m)!; n++ }
  }
  const mine = at.map((v, k) => v - (k ? at[k - 1] : 0))
  return (
    <Card className="text-center">
      <Mascot mood={moves <= par ? 'party' : 'proud'} size={84} className="mx-auto" />
      <h2 className="font-display text-3xl font-bold">{moves <= par ? 'Perfect shift!' : 'Shift done!'}</h2>
      <p className="font-semibold text-muted">{level} · {orders.length} customers</p>
      <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.08, delayChildren: 0.2 } } }} className="mt-4 grid grid-cols-3 gap-2.5">
        <PopTile label="MOVES" tone="sun">{moves}</PopTile>
        <PopTile label="PAR" tone="sky">{par}</PopTile>
        <PopTile label="STARS" tone="orange">{stars}/3</PopTile>
      </motion.div>

      <div className="mt-5 text-left">
        <p className="mb-2 text-center font-display text-lg font-bold">Order by order</p>
        <div className="grid gap-1.5">
          {orders.map((o, k) => {
            const kept = pi[k].left.map((v, j) => (v ? `${v} L in the ${caps[j]} L jug` : '')).filter(Boolean).join(', ')
            return (
              <motion.div key={k} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.5 + k * 0.15 }}
                className="flex items-center gap-2 rounded-2xl bg-soft px-2 py-1.5">
                <Guest k={k} order={o} mood="yum" size={30} full />
                <span className="min-w-0 flex-1 text-sm font-bold leading-tight">
                  {GUESTS[k % GUESTS.length].name}, {o} L
                  {kept && <span className="block font-semibold text-muted">Pi kept {kept}</span>}
                </span>
                <span className="num text-sm font-extrabold">You {mine[k]}</span>
                <span className="num rounded-full bg-sky px-2 text-sm font-extrabold text-deep">Pi {pi[k].n}</span>
              </motion.div>
            )
          })}
        </div>
        <p className="mt-3 text-center font-semibold text-muted">One order at a time takes <b className="num text-ink">{greedy}</b> moves. Pi plans ahead: <b className="num text-ink">{par}</b>.</p>
      </div>

      <div className="mt-4 grid gap-2.5">
        <Btn tone="mint" onClick={onNext}>Next shift</Btn>
        <div className="grid grid-cols-2 gap-2.5">
          <Btn tone="white" depth={5} onClick={onWatch}>Watch Pi's shift</Btn>
          <Btn tone="white" depth={5} onClick={onAgain}>Try again</Btn>
        </div>
      </div>
    </Card>
  )
}

export default function PourCafeProto() {
  const [dir, setDir] = useState<Dir>('counter')
  const [level, setLevel] = useState<CafeLevel>('Normal')
  const [deal, setDeal] = useState<Deal>(() => makeShift('Normal'))
  const [round, setRound] = useState(0)
  const next = (l: CafeLevel) => { setLevel(l); setDeal(makeShift(l)); setRound(r => r + 1) }
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pour Café" sub="Serve every order with the same two jugs." back="/lab" />
      <div className="mb-3 flex justify-center">
        <Segmented value={dir} onChange={d => { setDir(d); setRound(r => r + 1) }} options={[{ v: 'counter', label: 'A · Counter' }, { v: 'tickets', label: 'B · Tickets' }]} />
      </div>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-2">
        {(['Easy', 'Normal', 'Hard'] as const).map(l => <Chip key={l} on={level === l} onClick={() => next(l)}>{l}</Chip>)}
        <Chip on={false} onClick={() => next(level)}>New shift</Chip>
      </div>
      <ShiftBoard key={`${round}-${dir}`} dir={dir} deal={deal} level={level} onNext={() => next(level)} />
    </div>
  )
}
