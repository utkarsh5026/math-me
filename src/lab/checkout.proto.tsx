import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, CountUp, PageTitle, Pill, Segmented, type Tone } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import { PopTile, blast } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * PROTOTYPE: Checkout (Training, darts). A card shows a score; throw up to
 * three darts to take it to exactly 0, the last one a double (or the bull).
 * Fewest darts is par. On Hard some scores have no 3-dart checkout at all,
 * and "Can't be done" is the right answer, with a reveal that proves it.
 * Three ways to play it, to compare:
 *
 *  A  Board  Tap (press, slide, release) a candy dartboard; the score counts down after each dart.
 *  B  Plan   Pick all three darts on a pad with the score hidden, then throw them in one go.
 *  C  Chalk  Tap the board, then chalk the new score yourself on a keypad before the next dart.
 *
 * Fake runs only: nothing is saved or rewarded. The solver below is exact
 * (checked against brute force over every 3-dart throw for scores 2 to 180);
 * it moves to src/lib/checkout.ts, with tests, when the mode is built.
 */

// ---------- the checkout solver (the real one moves to src/lib/checkout.ts) ----------

type Ring = 'S' | 'D' | 'T'
interface Dart { ring: Ring; n: number; v: number; label: string }

const NUMS = [...Array.from({ length: 20 }, (_, i) => i + 1), 25]
const DARTS: Dart[] = NUMS.flatMap(n => (['S', 'D', 'T'] as Ring[])
  .filter(r => !(n === 25 && r === 'T'))
  .map(ring => {
    const v = n * (ring === 'S' ? 1 : ring === 'D' ? 2 : 3)
    const label = n === 25 ? (ring === 'D' ? 'Bull' : '25') : `${ring === 'S' ? '' : ring}${n}`
    return { ring, n, v, label }
  }))
const dartOf = (n: number, ring: Ring) => DARTS.find(d => d.n === n && d.ring === ring)!
const FINISH = DARTS.filter(d => d.ring === 'D')
const VALUES = [...new Set(DARTS.map(d => d.v))].sort((a, b) => a - b)

/** fewest[t]: the fewest darts (any rings) that add up to exactly t. */
const MAXT = 200
const fewest: number[] = Array(MAXT + 1).fill(Infinity)
fewest[0] = 0
for (let t = 1; t <= MAXT; t++) for (const v of VALUES) if (v <= t && fewest[t - v] + 1 < fewest[t]) fewest[t] = fewest[t - v] + 1

/**
 * Par: the fewest darts that take `score` to exactly 0 with the last one a
 * double. Every dart scores at least 1 and the last at least 2, so a route
 * never passes through 1 or 0 early: no bust rule is needed in the search.
 */
function par(score: number): number {
  let best = Infinity
  for (const d of FINISH) if (d.v <= score) best = Math.min(best, fewest[score - d.v] + 1)
  return best
}
const canFinish = (score: number, limit = 3) => par(score) <= limit

/** Pi's way: one route at par, the classic doubles (D20, D16, D8) first, then the biggest set-up darts. */
const pref = (d: Dart) => (d.n === 20 ? 30 : d.n === 16 ? 29 : d.n === 8 ? 20 : d.n === 25 ? 5 : d.n)
const ringRank = (d: Dart) => (d.ring === 'T' ? 0 : d.ring === 'S' ? 1 : 2)
function route(score: number): Dart[] | null {
  const p = par(score)
  if (p > 3) return null
  for (const fin of [...FINISH].sort((a, b) => pref(b) - pref(a))) {
    if (fin.v > score || fewest[score - fin.v] + 1 !== p) continue
    const out: Dart[] = []
    for (let t = score - fin.v; t > 0;) {
      const d = [...DARTS].sort((a, b) => b.v - a.v || ringRank(a) - ringRank(b)).find(x => x.v <= t && fewest[t - x.v] === fewest[t] - 1)!
      out.push(d); t -= d.v
    }
    return [...out, fin]
  }
  return null
}
const routeText = (score: number) => route(score)?.map(d => d.label).join(' ') ?? ''

/** Every total two darts can make. Above 100 there are gaps: 103, 106, 109, 112, 113, 115, 116, 118, 119. */
const TWO = new Set(VALUES.flatMap(a => VALUES.map(b => a + b)))
/** The scores up to 170 with no 3-dart checkout: 159, 162, 163, 165, 166, 168, 169. */
const BOGEYS = Array.from({ length: 169 }, (_, i) => i + 2).filter(s => !canFinish(s))

type Level = 'Easy' | 'Medium' | 'Hard'
const LEVELS: readonly Level[] = ['Easy', 'Medium', 'Hard']
const LEVEL_INFO: Record<Level, { lo: number; hi: number; line: string; cant: boolean }> = {
  Easy: { lo: 2, hi: 60, line: 'Scores 2–60 · par 1–2', cant: false },
  Medium: { lo: 61, hi: 120, line: 'Scores 61–120 · par 2–3', cant: false },
  Hard: { lo: 100, hi: 170, line: "Scores 100–170 · some can't be done", cant: true },
}

/** A card's score for the level. On Hard about one card in four has no checkout. */
function deal(level: Level, prev: number): number {
  const { lo, hi, cant } = LEVEL_INFO[level]
  for (;;) {
    const s = cant && Math.random() < 0.25 ? BOGEYS[Math.floor(Math.random() * BOGEYS.length)] : lo + Math.floor(Math.random() * (hi - lo + 1))
    if (s !== prev && (cant || canFinish(s))) return s
  }
}

// ---------- proposed sounds (move into sfx in src/lib/sound.ts when built) ----------

let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const proto = {
  /** A dart lands: a low thump plus a short click, brighter on a treble or double. */
  thunk(ring: Ring = 'S') { tone(170, 0, 0.07, 'sine', 0.15, 95); tone(ring === 'T' ? 2400 : ring === 'D' ? 2000 : 1500, 0, 0.025, 'triangle', 0.05) },
  /** Checkout at par: a bright double "ding-ding", then C-E-G-C held, like a scoreboard bell. */
  oche() { tone(1318, 0, 0.09, 'triangle', 0.11); tone(1318, 0.1, 0.09, 'triangle', 0.11); [523, 659, 784, 1046].forEach(f => tone(f, 0.2, 0.5, 'sine', 0.07)) },
  /** Bust: the score snaps back, a quick falling slide and a soft low note. */
  bust() { tone(660, 0, 0.16, 'sine', 0.09, 200); tone(196, 0.14, 0.26, 'triangle', 0.1, 150) },
  /** Direction C: a right chalked score, two short scratchy strokes. */
  chalk() { tone(2600, 0, 0.04, 'sawtooth', 0.018, 1900); tone(3000, 0.06, 0.035, 'sawtooth', 0.014, 2300) },
}

// ---------- the board ----------

/** Clockwise from the top, as on a real board. */
const ORDER = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
/** Ring radii in board units: wider trebles and doubles than a real board, so they are easy to tap on a phone. */
const R = { bull: 7, outer: 15, tIn: 50, tOut: 64, dIn: 81, dOut: 96, num: 106, edge: 116 }
const rad = (deg: number) => (deg * Math.PI) / 180
const pt = (r: number, deg: number) => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))]
const centre = (i: number) => -90 + i * 18
function sector(r1: number, r2: number, a1: number, a2: number) {
  const [x1, y1] = pt(r2, a1), [x2, y2] = pt(r2, a2), [x3, y3] = pt(r1, a2), [x4, y4] = pt(r1, a1)
  return `M${x1} ${y1}A${r2} ${r2} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 0 0 ${x4} ${y4}Z`
}
const ringBand = (ring: Ring, inner: boolean): [number, number] =>
  ring === 'T' ? [R.tIn, R.tOut] : ring === 'D' ? [R.dIn, R.dOut] : inner ? [R.outer, R.tIn] : [R.tOut, R.dIn]

/** Which dart a point on the board scores, or null off the board. */
function hitAt(x: number, y: number): { d: Dart; inner: boolean } | null {
  const r = Math.hypot(x, y)
  if (r > R.dOut) return null
  if (r <= R.bull) return { d: dartOf(25, 'D'), inner: true }
  if (r <= R.outer) return { d: dartOf(25, 'S'), inner: true }
  const a = (((Math.atan2(y, x) * 180) / Math.PI + 90 + 9) % 360 + 360) % 360
  const n = ORDER[Math.floor(a / 18)]
  const ring: Ring = r >= R.dIn ? 'D' : r >= R.tIn && r <= R.tOut ? 'T' : 'S'
  return { d: dartOf(n, ring), inner: r < R.tIn }
}
/** Where a dart thrown from the pad (direction B) lands: the middle of its segment. */
function spotOf(d: Dart): [number, number] {
  if (d.n === 25) return d.ring === 'D' ? [0, 0] : [0, -11]
  const [a, b] = ringBand(d.ring, false)
  return pt((a + b) / 2, centre(ORDER.indexOf(d.n))) as [number, number]
}

interface Thrown { d: Dart; x: number; y: number }

const FACE = ['var(--color-card)', '#c9b8ff']
const BAND = ['#ff6b6b', '#22c493']

function Board({ thrown, onThrow, disabled, small }: { thrown: Thrown[]; onThrow?: (t: Thrown) => void; disabled?: boolean; small?: boolean }) {
  const reduce = useReducedMotion()
  const svg = useRef<SVGSVGElement>(null)
  const [aim, setAim] = useState<{ d: Dart; inner: boolean; x: number; y: number } | null>(null)
  const live = !!onThrow && !disabled

  const at = (e: PointerEvent<SVGSVGElement>) => {
    const b = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - b.left) / b.width) * R.edge * 2 - R.edge, y = ((e.clientY - b.top) / b.height) * R.edge * 2 - R.edge
    const h = hitAt(x, y)
    return h ? { ...h, x, y } : null
  }
  const down = (e: PointerEvent<SVGSVGElement>) => { if (!live) return; e.currentTarget.setPointerCapture(e.pointerId); setAim(at(e)) }
  const move = (e: PointerEvent<SVGSVGElement>) => { if (live && aim) setAim(at(e)) }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (!live || !aim) return
    const h = at(e)
    setAim(null)
    if (h) onThrow!({ d: h.d, x: h.x, y: h.y })
  }

  const hl = aim && (aim.d.n === 25
    ? <circle r={aim.d.ring === 'D' ? R.bull : R.outer} fill="#ffc83d" fillOpacity={0.6} stroke="#d99a00" strokeWidth={2} />
    : (() => { const c = centre(ORDER.indexOf(aim.d.n)); const [a, b] = ringBand(aim.d.ring, aim.inner); return <path d={sector(a, b, c - 9, c + 9)} fill="#ffc83d" fillOpacity={0.75} stroke="#d99a00" strokeWidth={2} /> })())

  return (
    <div className={`relative mx-auto w-full ${small ? 'max-w-[210px]' : 'max-w-[340px]'}`}>
      <AnimatePresence>
        {aim && (
          <motion.div key="aim" initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{ type: 'spring', stiffness: 700, damping: 30 }}
            className="pointer-events-none absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-2xl bg-sun px-3 py-1 font-display text-lg font-bold text-deep shadow-[0_4px_0_#d99a00]">
            <span className="num">{aim.d.label}</span> <span className="text-sm opacity-70">· {aim.d.v}</span>
          </motion.div>
        )}
      </AnimatePresence>
      <svg ref={svg} viewBox={`${-R.edge} ${-R.edge} ${R.edge * 2} ${R.edge * 2 + 6}`} className={`w-full select-none ${live ? 'cursor-crosshair touch-none' : ''}`}
        role="img" aria-label="Dartboard" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setAim(null)}>
        <circle cy={6} r={R.edge} fill="#2a1f5c" />
        <circle r={R.edge} fill="#4a2fc4" />
        {ORDER.map((n, i) => {
          const c = centre(i), a1 = c - 9, a2 = c + 9
          const [tx, ty] = pt(R.num, c)
          return <g key={n}>
            <path d={sector(R.outer, R.tIn, a1, a2)} fill={FACE[i % 2]} />
            <path d={sector(R.tIn, R.tOut, a1, a2)} fill={BAND[i % 2]} />
            <path d={sector(R.tOut, R.dIn, a1, a2)} fill={FACE[i % 2]} />
            <path d={sector(R.dIn, R.dOut, a1, a2)} fill={BAND[i % 2]} />
            <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" className="font-display" fontWeight={700} fontSize={11} fill="#fff">{n}</text>
          </g>
        })}
        {ORDER.map((_, i) => { const [x1, y1] = pt(R.outer, centre(i) - 9), [x2, y2] = pt(R.dOut, centre(i) - 9); return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#2a1f5c" strokeOpacity={0.25} strokeWidth={0.6} /> })}
        <circle r={R.outer} fill="#22c493" />
        <circle r={R.bull} fill="#ff6b6b" />
        {hl}
        {thrown.map((t, i) => (
          <motion.g key={i} initial={reduce ? { opacity: 0, x: t.x, y: t.y } : { opacity: 0, x: t.x + 22, y: t.y - 22 }} animate={{ opacity: 1, x: t.x, y: t.y }}
            transition={{ type: 'spring', stiffness: 700, damping: 30 }}>
            <path d="M0 0L9 -9M6 -9L11 -14M9 -6L14 -11" stroke="#2a1f5c" strokeWidth={2} strokeLinecap="round" />
            <path d="M9 -9L10 -16L13 -12L16 -10L9 -9Z" fill="#ffc83d" stroke="#2a1f5c" strokeWidth={0.8} />
            <circle r={3.2} fill="#fff" stroke="#2a1f5c" strokeWidth={1.6} />
          </motion.g>
        ))}
      </svg>
    </div>
  )
}

// ---------- pieces ----------

const sum = (t: Thrown[]) => t.reduce((s, x) => s + x.d.v, 0)
type Dir = 'board' | 'plan' | 'chalk'
type Verdict = 'par' | 'over' | 'bust' | 'noout'
interface Outcome { head: string; sub: string; tone: Tone; gain?: number }

/** What a visit has come to, or null if it carries on. */
function judge(card: number, thrown: Thrown[]): Verdict | null {
  const left = card - sum(thrown), last = thrown[thrown.length - 1].d
  if (left === 0 && last.ring === 'D') return thrown.length <= par(card) ? 'par' : 'over'
  if (left < 2) return 'bust'
  return thrown.length === 3 ? 'noout' : null
}

/** Three slots for the visit's darts. */
function Tray({ thrown, plan, hideValues }: { thrown: { d: Dart }[]; plan?: boolean; hideValues?: boolean }) {
  return (
    <div className="flex justify-center gap-2">
      {[0, 1, 2].map(i => {
        const t = thrown[i]
        return (
          <div key={i} className={`grid h-12 w-[4.6rem] place-items-center rounded-2xl font-display font-bold ${t ? 'bg-card shadow-[0_4px_0_var(--color-side)]' : 'border-2 border-dashed border-line text-muted'}`}>
            <AnimatePresence mode="popLayout">
              {t
                ? <motion.div key={t.d.label + i} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }} className="text-center leading-none">
                    <div className={`num text-lg ${t.d.ring === 'D' ? 'text-mint-d' : t.d.ring === 'T' ? 'text-pink-d' : ''}`}>{t.d.label}</div>
                    {!hideValues && <div className="num text-xs text-muted">−{t.d.v}</div>}
                  </motion.div>
                : <span className="text-sm">{plan ? `Dart ${i + 1}` : '·'}</span>}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}

/** Direction B: build the visit on a pad. Pick a ring, then a number. */
function Planner({ plan, onPick, onUndo, onThrow, disabled }: { plan: Dart[]; onPick: (d: Dart) => void; onUndo: () => void; onThrow: () => void; disabled: boolean }) {
  const [ring, setRing] = useState<Ring>('T')
  const full = plan.length >= 3
  return (
    <div className="mt-3">
      <div className="mb-2 flex justify-center">
        <Segmented value={ring} onChange={setRing} options={[{ v: 'S', label: 'Single' }, { v: 'D', label: 'Double' }, { v: 'T', label: 'Treble' }]} />
      </div>
      <div className="grid grid-cols-7 gap-1.5">
        {NUMS.map(n => {
          const off = disabled || full || (n === 25 && ring === 'T')
          return (
            <motion.button key={n} type="button" disabled={off} whileTap={off ? undefined : { y: 3, boxShadow: '0 1px 0 var(--color-side)' }}
              transition={{ type: 'spring', stiffness: 700, damping: 30 }}
              onClick={() => onPick(dartOf(n, ring))}
              className={`num rounded-xl bg-card py-2 font-display text-lg font-bold shadow-[0_4px_0_var(--color-side)] disabled:opacity-40 ${n === 25 ? 'col-span-1' : ''}`}>
              {n === 25 ? (ring === 'D' ? 'Bull' : '25') : n}
            </motion.button>
          )
        })}
      </div>
      <div className="mt-3 flex gap-2">
        <Btn tone="white" className="flex-1" disabled={disabled || plan.length === 0} onClick={onUndo}>Undo</Btn>
        <Btn tone="sun" className="flex-[2]" disabled={disabled || plan.length === 0} onClick={onThrow}>Throw {plan.length > 0 ? plan.length : ''}</Btn>
      </div>
    </div>
  )
}

/** Direction C: a keypad to chalk the new score. */
function ChalkPad({ value, wrong, onKey }: { value: string; wrong: number; onKey: (k: string) => void }) {
  return (
    <motion.div key={wrong} animate={wrong ? { x: [0, -9, 9, -6, 6, 0] } : undefined} transition={{ duration: 0.3 }} className="mt-3">
      <div className="mb-2 text-center text-sm font-extrabold text-muted">What's left? Chalk it up</div>
      <div className="mx-auto mb-2 w-40 rounded-2xl bg-[#2a3a35] py-2 text-center font-display text-3xl font-bold text-white shadow-[0_4px_0_#16211d]">
        <span className="num">{value || ' '}</span>
      </div>
      <div className="mx-auto grid max-w-[18rem] grid-cols-3 gap-2">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(k => (
          <Btn key={k} tone={k === 'ok' ? 'mint' : 'white'} depth={4} className="py-2.5" onClick={() => onKey(k)}>
            {k === 'del' ? '⌫' : k === 'ok' ? 'OK' : k}
          </Btn>
        ))}
      </div>
    </motion.div>
  )
}

/**
 * The proof for a score with no 3-dart checkout. The last dart must be a
 * double, so try each: most leave more than two darts can make (120); the
 * one or two that don't land in a gap on the strip of two-dart totals.
 */
function Proof({ score }: { score: number }) {
  const reduce = useReducedMotion()
  const rows = [...FINISH].sort((a, b) => b.v - a.v).map(d => ({ d, left: score - d.v }))
  const close = rows.filter(r => r.left <= 120)
  const far = rows.find(r => r.left > 120)
  const need = new Set(close.map(r => r.left))
  const strip = Array.from({ length: 21 }, (_, i) => 100 + i)
  return (
    <Card className="mt-3">
      <div className="text-[11px] font-extrabold tracking-widest text-mint-d">PROVED</div>
      <div className="font-display text-2xl font-bold">{score} has no checkout</div>
      <p className="mt-1 text-sm font-semibold text-body">The last dart has to be a double. Two darts before it make 120 at most (T20 T20), so only the biggest doubles are worth a look:</p>
      <ul className="mt-2 grid gap-1 text-sm font-bold">
        {close.map(r => <li key={r.d.label}><span className="num text-mint-d">{r.d.label}</span> leaves <span className="num">{r.left}</span>, and no two darts add up to {r.left}.</li>)}
        {far && <li><span className="num text-mint-d">{far.d.label}</span> or less leaves <span className="num">{far.left}</span> or more: too much for two darts.</li>}
      </ul>
      <div className="mt-3 text-[11px] font-extrabold tracking-widest text-muted">WHAT TWO DARTS CAN MAKE, 100 TO 120</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {strip.map((t, i) => {
          const ok = TWO.has(t), needed = need.has(t)
          return (
            <motion.div key={t} initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: reduce ? 0 : i * 0.035, type: 'spring', stiffness: 500, damping: 22 }}
              className={`num relative grid h-9 place-items-center rounded-xl text-sm font-bold ${ok ? 'bg-mint text-deep shadow-[0_3px_0_#138a66]' : 'bg-soft text-muted'}`}
              style={needed ? { outline: '3px solid #ff6b6b', outlineOffset: 1 } : undefined}>
              {t}
              {needed && <motion.span initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: reduce ? 0 : 0.9, type: 'spring', stiffness: 600, damping: 18 }}
                className="absolute -right-1 -top-1.5 grid size-4 place-items-center rounded-full bg-coral text-[10px] text-white">✕</motion.span>}
            </motion.div>
          )
        })}
      </div>
      <p className="mt-2 text-xs font-bold text-muted">Green: totals two darts can make. Ringed: what {score} would need. They fall in the gaps.</p>
    </Card>
  )
}

// ---------- the run ----------

const RUN_SECONDS = 90
const mult = (combo: number) => 1 + Math.min(3, Math.floor(combo / 3))

interface Run {
  card: number; thrown: Thrown[]; phase: 'aim' | 'chalk' | 'result' | 'proof' | 'over'; outcome: Outcome | null
  combo: number; best: number; points: number; outs: number; atPar: number; proved: number; time: number; claimed: boolean; cards: number
}
const fresh = (level: Level): Run => ({ card: deal(level, 0), thrown: [], phase: 'aim', outcome: null, combo: 0, best: 0, points: 0, outs: 0, atPar: 0, proved: 0, time: RUN_SECONDS, claimed: false, cards: 0 })

function Play({ dir, level, paused }: { dir: Dir; level: Level; paused: boolean }) {
  const reduce = useReducedMotion()
  const [run, setRun] = useState(() => fresh(level))
  const [plan, setPlan] = useState<Dart[]>([])
  const [pending, setPending] = useState<Thrown | null>(null)
  const [typed, setTyped] = useState('')
  const [wrongChalk, setWrongChalk] = useState(0)
  const [shake, setShake] = useState(0)
  const [flash, setFlash] = useState<{ id: number; text: string; tone: Tone } | null>(null)
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const [pi, react] = usePi(run.time <= 10 ? 'nervous' : 'focus')
  const latest = useRef(run)
  latest.current = run
  const left = run.card - sum(run.thrown)
  const cant = LEVEL_INFO[level].cant

  const say = (text: string, tone: Tone, ms = 1400) => { const id = Date.now(); setFlash({ id, text, tone }); later(() => setFlash(f => (f?.id === id ? null : f)), ms) }

  const next = useCallback(() => {
    setPlan([]); setPending(null); setTyped('')
    setRun(r => (r.phase === 'over' ? r : { ...r, card: deal(level, r.card), thrown: [], phase: 'aim', outcome: null, claimed: false, cards: r.cards + 1 }))
  }, [level])

  // The clock. Pausing is for looking at the prototype; the real mode has no pause in a run.
  useEffect(() => {
    if (paused || run.phase === 'over') return
    const t = window.setInterval(() => setRun(r => (r.phase === 'over' ? r : { ...r, time: Math.max(0, r.time - 1) })), 1000)
    return () => clearInterval(t)
  }, [paused, run.phase])
  useEffect(() => {
    if (run.phase === 'over') return
    if (run.time === 0) { setRun(r => ({ ...r, phase: 'over' })); sfx.win(); react('party'); blast(0.8) }
    else if (run.time <= 10) sfx.tick(1)
  }, [run.time]) // eslint-disable-line react-hooks/exhaustive-deps

  /** A visit has ended: score it, play its moment and deal the next card. */
  function settle(v: Verdict, card: number, thrown: Thrown[]) {
    const r = latest.current
    const p = par(card), n = thrown.length, l = card - sum(thrown), way = routeText(card)
    let out: Outcome, combo = r.combo
    if (v === 'par') {
      combo++
      const gain = card * mult(combo)
      out = { head: 'Checkout!', sub: `${thrown.map(t => t.d.label).join(' ')} · par ${p}`, tone: 'mint', gain }
      proto.oche(); react('cheer'); buzz(30)
      if (mult(combo) > mult(combo - 1)) { sfx.combo(); say(`Combo ×${mult(combo)}`, 'sun') }
      if (!reduce) blast(0.25)
      setRun(c => ({ ...c, card, thrown, phase: 'result', outcome: out, combo, best: Math.max(c.best, combo), points: c.points + gain, outs: c.outs + 1, atPar: c.atPar + 1 }))
    } else if (v === 'over') {
      const gain = Math.round(card / 2)
      out = { head: `Out in ${n}`, sub: `Par was ${p}: ${way}`, tone: 'sky', gain }
      sfx.correct(0); react('encourage')
      setRun(c => ({ ...c, card, thrown, phase: 'result', outcome: out, combo: 0, points: c.points + gain, outs: c.outs + 1 }))
    } else if (v === 'bust') {
      const why = l < 0 ? `${-l} too many` : l === 1 ? '1 left: no double makes 1' : '0, but not on a double'
      out = { head: 'Bust!', sub: `${why}. Pi's way: ${way}`, tone: 'coral' }
      proto.bust(); react('oops'); buzz(80); setShake(s => s + 1)
      setRun(c => ({ ...c, card, thrown, phase: 'result', outcome: out, combo: 0 }))
    } else {
      out = { head: 'No checkout', sub: `${l} left. Pi's way: ${way}`, tone: 'orange' }
      sfx.womp(); react('oops')
      setRun(c => ({ ...c, card, thrown, phase: 'result', outcome: out, combo: 0 }))
    }
    later(next, v === 'par' ? 1500 : 2600)
  }

  /** One dart lands (directions A and C). */
  function land(t: Thrown) {
    if (run.phase !== 'aim' || run.thrown.length >= 3) return
    const thrown = [...run.thrown, t]
    proto.thunk(t.d.ring); buzz(10)
    const v = judge(run.card, thrown)
    // Chalk: write the new score before the next dart. A bust or a checkout settles straight away.
    if (dir === 'chalk' && (v === null || v === 'noout')) { setPending(t); setRun({ ...run, thrown, phase: 'chalk' }); return }
    if (v) settle(v, run.card, thrown)
    else setRun({ ...run, thrown })
  }

  function chalkKey(k: string) {
    if (run.phase !== 'chalk') return
    if (k === 'del') { setTyped(s => s.slice(0, -1)); return }
    if (k !== 'ok') { setTyped(s => (s.length < 3 ? s + k : s)); return }
    if (!typed) return
    if (Number(typed) === left) {
      proto.chalk(); setPending(null); setTyped('')
      const v = judge(run.card, run.thrown)
      if (v) settle(v, run.card, run.thrown)
      else setRun({ ...run, phase: 'aim' })
    } else {
      sfx.wrong(); buzz(60); setWrongChalk(w => w + 1); setTyped('')
      say('Not quite: −3 seconds', 'coral', 1100)
      setRun(r => ({ ...r, time: Math.max(0, r.time - 3) }))
    }
  }
  useEffect(() => {
    if (run.phase !== 'chalk') return
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) chalkKey(e.key)
      else if (e.key === 'Backspace') chalkKey('del')
      else if (e.key === 'Enter') chalkKey('ok')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  /** Direction B: throw the planned darts one after another, stopping at a checkout or a bust. */
  function throwPlan() {
    if (run.phase !== 'aim' || plan.length === 0) return
    const all = plan.map(d => { const [x, y] = spotOf(d); return { d, x, y } })
    let end = all.length
    for (let i = 1; i <= all.length; i++) { const v = judge(run.card, all.slice(0, i)); if (v && v !== 'noout') { end = i; break } }
    const thrown = all.slice(0, end)
    setRun(r => ({ ...r, phase: 'result' }))
    thrown.forEach((t, i) => later(() => { proto.thunk(t.d.ring); setRun(r => ({ ...r, thrown: thrown.slice(0, i + 1) })) }, i * 320))
    const card = run.card
    later(() => settle(judge(card, thrown) ?? 'noout', card, thrown), thrown.length * 320 + 150)
  }

  function claim() {
    if (run.phase !== 'aim' || run.claimed) return
    if (!canFinish(run.card)) {
      const gain = 100 * mult(run.combo + 1)
      sfx.proved(); react('aha'); buzz(30)
      setRun({ ...run, phase: 'proof', combo: run.combo + 1, best: Math.max(run.best, run.combo + 1), points: run.points + gain, proved: run.proved + 1,
        outcome: { head: 'Proved!', sub: `No three darts finish ${run.card}`, tone: 'mint', gain } })
    } else {
      sfx.wrong(); react('shrug'); buzz(80)
      say(`It can be done in ${par(run.card)} darts. −10 seconds, combo lost`, 'coral', 2200)
      setRun({ ...run, claimed: true, combo: 0, time: Math.max(0, run.time - 10) })
    }
  }

  // ---- buttons that act out every moment, for looking at the prototype ----
  const force = (card: number, darts: Dart[]) => {
    timers.current.forEach(clearTimeout); timers.current = []
    setPlan([]); setPending(null); setTyped('')
    const thrown = darts.map(d => { const [x, y] = spotOf(d); return { d, x, y } })
    setRun(c => ({ ...c, card, thrown: [], outcome: null, claimed: false, time: Math.max(c.time, 30) }))
    darts.forEach(d => proto.thunk(d.ring))
    settle(judge(card, thrown) ?? 'noout', card, thrown)
  }
  const moments: [string, () => void][] = [
    ['Checkout at par', () => force(100, [dartOf(20, 'T'), dartOf(20, 'D')])],
    ['Over par', () => force(40, [dartOf(20, 'S'), dartOf(10, 'D')])],
    ['Bust', () => force(32, [dartOf(20, 'T')])],
    ['No checkout', () => force(121, [dartOf(20, 'T'), dartOf(20, 'T'), dartOf(1, 'S')])],
    ['Combo ×2', () => { setRun(r => ({ ...r, combo: 2 })); later(() => force(170, [dartOf(20, 'T'), dartOf(20, 'T'), dartOf(25, 'D')]), 30) }],
    ['Proof (169)', () => { timers.current.forEach(clearTimeout); sfx.proved(); react('aha'); setRun(r => ({ ...r, card: 169, thrown: [], phase: 'proof', proved: r.proved + 1, outcome: { head: 'Proved!', sub: 'No three darts finish 169', tone: 'mint', gain: 100 } })) }],
    ['Wrong claim', () => { setRun(r => ({ ...r, card: 121, thrown: [], phase: 'aim', claimed: false })); later(() => { sfx.wrong(); react('shrug'); say('It can be done in 3 darts. −10 seconds, combo lost', 'coral', 2200) }, 30) }],
    ['Time low', () => setRun(r => ({ ...r, time: 10 }))],
    ['Finish', () => setRun(r => ({ ...r, time: 0 }))],
  ]

  if (run.phase === 'over') {
    return (
      <div className="text-center">
        <Mascot mood="party" size={110} className="mx-auto" />
        <div className="mt-1 text-[11px] font-extrabold tracking-widest text-muted">TIME!</div>
        <div className="font-display text-5xl font-bold"><CountUp to={run.points} /></div>
        <div className="font-semibold text-muted">points</div>
        <motion.div initial="h" animate="s" transition={{ staggerChildren: 0.08 }} className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <PopTile label="CHECKOUTS" tone="mint">{run.outs}</PopTile>
          <PopTile label="AT PAR" tone="sun">{run.atPar}</PopTile>
          <PopTile label="BEST COMBO" tone="pink">{run.best}</PopTile>
          <PopTile label={cant ? 'PROVED' : 'CARDS'} tone="sky">{cant ? run.proved : run.cards + 1}</PopTile>
        </motion.div>
        <Btn tone="violet" className="mt-5 w-full" onClick={() => setRun(fresh(level))}>Play again</Btn>
      </div>
    )
  }

  const hidden = dir === 'plan' && run.phase === 'aim'
  const shown = run.phase === 'chalk' && pending ? run.card - sum(run.thrown.slice(0, -1)) : left
  const busy = run.phase !== 'aim'

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-2">
        <motion.div animate={run.time <= 10 && !reduce ? { scale: [1, 1.08, 1] } : { scale: 1 }} transition={{ duration: 0.5, repeat: run.time <= 10 && !reduce ? Infinity : 0 }}>
          <Pill icon="timer" color={run.time <= 10 ? '#d64545' : 'var(--color-ink)'}><span className="num">{run.time}s</span></Pill>
        </motion.div>
        <AnimatePresence mode="popLayout">
          {run.combo > 0 && (
            <motion.div key={mult(run.combo)} initial={{ scale: 0.4, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
              className="rounded-full bg-sun px-3 py-1.5 font-display font-bold text-deep shadow-[0_3px_0_#d99a00]">
              {run.combo} in a row{mult(run.combo) > 1 ? ` · ×${mult(run.combo)}` : ''}
            </motion.div>
          )}
        </AnimatePresence>
        <Pill icon="star" color="#d99a00"><span className="num">{run.points}</span></Pill>
      </div>

      <Card className="relative flex items-center gap-3 !p-4">
        <Mascot {...pi} size={68} combo={mult(run.combo)} />
        <div className="min-w-0 flex-1 text-center">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">{hidden ? `START ${run.card} · LEFT` : run.phase === 'chalk' ? 'CHALK THE NEW SCORE' : 'LEFT'}</div>
          <motion.div key={`${run.cards}:${shake}`} animate={shake && run.outcome?.tone === 'coral' ? { x: [0, -10, 10, -6, 6, 0] } : undefined} transition={{ duration: 0.35 }}
            className="num font-display text-6xl font-bold leading-none">
            {hidden && run.thrown.length === 0 ? '?' : run.outcome?.tone === 'coral' && !reduce ? <CountUp key="back" from={Math.max(left, 0)} to={run.card} duration={0.45} /> : <CountUp key={`${run.cards}:${shown}`} from={run.phase === 'chalk' ? shown : shown + (run.thrown.at(-1)?.d.v ?? 0)} to={shown} duration={reduce ? 0 : 0.35} />}
          </motion.div>
          {run.phase === 'chalk' && pending && <div className="num mt-1 font-display text-lg font-bold text-pink-d">− {pending.d.v} ({pending.d.label})</div>}
        </div>
        <div className="flex w-14 flex-col items-center text-center">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">PAR</div>
          <div className="num font-display text-2xl font-bold">{canFinish(run.card) ? par(run.card) : '?'}</div>
        </div>
      </Card>

      <div className="mt-3"><Tray thrown={dir === 'plan' && run.phase === 'aim' ? plan.map(d => ({ d })) : run.thrown} plan={dir === 'plan'} hideValues={hidden} /></div>

      <div className="relative mt-2 min-h-14">
        <AnimatePresence mode="popLayout">
          {(run.outcome && run.phase !== 'proof') || flash ? (
            <motion.div key={flash ? `f${flash.id}` : `o${run.cards}`} initial={{ scale: 0.6, opacity: 0, y: 6 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10, transition: { duration: 0.1 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 22 }} aria-live="polite">
              {flash
                ? <Card tone={flash.tone} className="!py-2 text-center font-display text-lg font-bold">{flash.text}</Card>
                : <Card tone={run.outcome!.tone} className="!py-2 text-center">
                    <div className="font-display text-xl font-bold">{run.outcome!.head}{run.outcome!.gain ? <span className="num ml-2 text-base">+{run.outcome!.gain}</span> : null}</div>
                    <div className="text-sm font-bold opacity-80">{run.outcome!.sub}</div>
                  </Card>}
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      {run.phase === 'proof'
        ? <>
            <Proof score={run.card} />
            <Btn tone="violet" className="mt-3 w-full" onClick={next}>Next card</Btn>
          </>
        : dir === 'plan'
          ? <>
              <Board thrown={run.thrown} small />
              <Planner plan={plan} disabled={busy} onPick={d => setPlan(p => (p.length < 3 ? [...p, d] : p))} onUndo={() => setPlan(p => p.slice(0, -1))} onThrow={throwPlan} />
            </>
          : <>
              {run.phase === 'chalk'
                ? <ChalkPad value={typed} wrong={wrongChalk} onKey={chalkKey} />
                : <Board thrown={run.thrown} onThrow={land} disabled={busy} />}
            </>}

      {cant && run.phase !== 'proof' && (
        <div className="mt-3 flex justify-center"><CantBtn className="w-full max-w-xs" disabled={busy || run.claimed} onClick={claim} /></div>
      )}

      <Card className="mt-6">
        <div className="mb-2 text-[11px] font-extrabold tracking-widest text-muted">TRY EVERY MOMENT</div>
        <div className="flex flex-wrap gap-2">
          {moments.map(([label, fn]) => <Chip key={label} on={false} onClick={fn}>{label}</Chip>)}
        </div>
        <div className="mb-2 mt-4 text-[11px] font-extrabold tracking-widest text-muted">NEW SOUNDS</div>
        <div className="flex flex-wrap gap-2">
          <Chip on={false} onClick={() => proto.thunk('T')}>Dart lands</Chip>
          <Chip on={false} onClick={() => proto.oche()}>Checkout</Chip>
          <Chip on={false} onClick={() => proto.bust()}>Bust</Chip>
          <Chip on={false} onClick={() => proto.chalk()}>Chalk</Chip>
        </div>
      </Card>
    </div>
  )
}

// ---------- the page ----------

const DIRS: { v: Dir; label: string }[] = [{ v: 'board', label: 'A Board' }, { v: 'plan', label: 'B Plan' }, { v: 'chalk', label: 'C Chalk' }]
const NOTE: Record<Dir, ReactNode> = {
  board: <>Press on the board to aim (the segment lights up and its score shows), slide to adjust, let go to throw. The score counts down after each dart. Quickest to learn and the most toy-like.</>,
  plan: <>Pick all your darts on a pad first, with the score left hidden, then throw them in one go. You do every subtraction in your head: the most "planning backwards", and keyboard friendly.</>,
  chalk: <>Throw on the board, then chalk the new score on a keypad before the next dart (a wrong one costs 3 seconds). Drills the subtraction directly, but slower.</>,
}

export default function CheckoutProto() {
  const [dir, setDir] = useState<Dir>('board')
  const [level, setLevel] = useState<Level>('Medium')
  const [paused, setPaused] = useState(false)
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Checkout" back="/lab" sub="Take the score to exactly 0 in as few darts as you can. The last dart must be a double." />
      <div className="mb-2 flex justify-center"><Segmented value={dir} onChange={setDir} options={DIRS} /></div>
      <p className="mb-3 text-center text-sm font-semibold text-muted">{NOTE[dir]}</p>
      <div className="mb-2 flex justify-center"><Segmented value={level} onChange={setLevel} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
      <div className="mb-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-sm font-bold text-muted">
        {LEVEL_INFO[level].line} · {RUN_SECONDS}s run
        <Chip on={paused} tone="sky" onClick={() => setPaused(p => !p)}>{paused ? 'Clock paused' : 'Pause clock'}</Chip>
      </div>
      <Play key={`${dir}:${level}`} dir={dir} level={level} paused={paused} />
    </div>
  )
}
