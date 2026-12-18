import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { HoldBtn } from '../components/PuzzleKit'
import { blast, Burst } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { Jug, Station } from '../components/PourPieces'
import { capsOf, generate, hasTarget, into, par, solve, step, targetOf, bestKey, type Board, type Level, type Move } from '../lib/pour'
import { hashSeed, seeded } from '../lib/rng'
import { dayKey } from '../lib/dates'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Lab prototype for Pour golf (docs/hooks/pour.md, pour-2). Today's course is
 * nine ordinary Pour boards; every move is a stroke and each hole is scored
 * against its exact par. Two looks behind the switch:
 *
 * - Scorecard: a golf scorecard strip sits above the board the whole round.
 * - Course: a little course map with nine flags; the ball rolls to the next
 *   flag after each hole, and a fairway bar under the target shows the strokes
 *   so far against the flag at par.
 *
 * Throwaway: nothing here is saved, no XP is paid, and the course is built
 * with the existing Pour pools and a seed from today's date. The proposed
 * "cup" sound is a local helper, as /prototype-mode asks.
 */

// ---------- the course (becomes src/lib/pourGolf.ts) ----------

type Hole = { level: Level; board: Board; par: number }
/** Holes 1–3 Easy, 4–7 Medium, 8 Hard, 9 Trio: the "signature hole". */
const PLAN: readonly Level[] = ['Easy', 'Easy', 'Easy', 'Medium', 'Medium', 'Medium', 'Medium', 'Hard', 'Trio']

function makeCourse(day: string): Hole[] {
  const rng = seeded(hashSeed(`pour-golf:${day}`)), used = new Set<string>(), out: Hole[] = []
  for (const level of PLAN) {
    for (;;) {
      const board = generate(level, rng), p = par(board)
      if (p === null || used.has(bestKey(board))) continue
      used.add(bestKey(board)); out.push({ level, board, par: p }); break
    }
  }
  return out
}

/** Strokes over par on one hole; par is the fewest moves there are, so never below 0. */
const over = (strokes: number, p: number) => Math.max(0, strokes - p)
const LABEL = (d: number) => (d === 0 ? 'Par' : d === 1 ? 'Bogey' : d === 2 ? 'Double bogey' : `+${d}`)
const COLOR = (d: number) => (d === 0 ? '#22c493' : d === 1 ? '#ffc83d' : d === 2 ? '#ffa76b' : '#ff6b6b')
const SIDE = (d: number) => (d === 0 ? '#138a66' : d === 1 ? '#d99a00' : d === 2 ? '#d6702e' : '#d64545')
const SQUARE = (d: number) => (d === 0 ? '🟩' : d === 1 ? '🟨' : d === 2 ? '🟧' : '🟥')
const total = (d: number) => (d === 0 ? 'E' : `+${d}`)

// ---------- proposed sound ----------

let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  ctx ??= new AudioContext()
  const c = ctx, o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
const soundOn = () => { try { return getData().sound } catch { return false } }
/** The ball drops in the cup: three tiny rattling clicks against the rim, then a low hollow plonk. */
const cupSound = () => {
  if (!soundOn()) return
  ;[0, 0.055, 0.095].forEach((t, i) => note(2600 - i * 450, t, 0.025, 'square', 0.03))
  note(300, 0.14, 0.24, 'sine', 0.18, 150)
}

// ---------- the page ----------

type Look = 'card' | 'course'

export default function PourGolfProto() {
  const [look, setLook] = useState<Look>('card')
  const day = useMemo(() => dayKey(), [])
  const holes = useMemo(() => makeCourse(day), [day])
  const [card, setCard] = useState<(number | null)[]>(() => holes.map(() => null))
  const [at, setAt] = useState(0)
  const [ended, setEnded] = useState(false)
  const [round, setRound] = useState(0)

  const record = (i: number, strokes: number) => setCard(c => c.map((v, k) => (k === i ? strokes : v)))
  const next = () => {
    if (at >= holes.length - 1) { setEnded(true); return }
    setAt(a => a + 1); setRound(r => r + 1)
  }
  const reset = () => { setCard(holes.map(() => null)); setAt(0); setEnded(false); setRound(r => r + 1) }
  /** Lab buttons: hole out the current hole with `d` over par, or finish the round with a made-up card. */
  const fake = (d: number) => { record(at, holes[at].par + d); next() }
  const fakeRound = () => {
    setCard(holes.map(h => h.par + [0, 0, 0, 1, 0, 2, 0, 1, 3][Math.floor(Math.random() * 9)]))
    setAt(holes.length - 1); setEnded(true)
  }
  const fakePerfect = () => { setCard(holes.map(h => h.par)); setAt(holes.length - 1); setEnded(true) }

  const header = look === 'card'
    ? <Scorecard holes={holes} card={card} current={ended ? -1 : at} />
    : <CourseMap holes={holes} card={card} current={at} />

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pour golf" sub={`Today's course · ${day} · lab prototype`} back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={look} onChange={setLook} options={[{ v: 'card', label: 'Scorecard' }, { v: 'course', label: 'Course' }]} /></div>
      <div className="mb-4 flex flex-wrap justify-center gap-2 text-sm">
        <LabBtn onClick={() => fake(0)} disabled={ended}>Hole out at par</LabBtn>
        <LabBtn onClick={() => fake(1)} disabled={ended}>Hole out +1</LabBtn>
        <LabBtn onClick={() => fake(3)} disabled={ended}>Hole out +3</LabBtn>
        <LabBtn onClick={fakeRound}>Round end</LabBtn>
        <LabBtn onClick={fakePerfect}>Perfect round</LabBtn>
        <LabBtn onClick={reset}>Reset</LabBtn>
        <LabBtn onClick={cupSound}>Play "cup" sound</LabBtn>
      </div>
      {ended
        ? <RoundEnd holes={holes} card={card} day={day} look={look} onAgain={reset} />
        : <HolePlay key={round} hole={holes[at]} n={at} look={look} header={header}
            onHoled={s => record(at, s)} onNext={next} />}
    </div>
  )
}

function LabBtn({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return <button type="button" onClick={onClick} disabled={disabled} className="rounded-xl border-2 border-dashed border-line bg-soft px-2.5 py-1 font-bold text-muted disabled:opacity-40">{children}</button>
}

// ---------- look A: the scorecard strip ----------

function Scorecard({ holes, card, current }: { holes: Hole[]; card: (number | null)[]; current: number }) {
  const played = card.map((v, i) => (v === null ? null : over(v, holes[i].par)))
  const sum = played.reduce<number>((a, v) => a + (v ?? 0), 0), any = played.some(v => v !== null)
  const parSum = holes.reduce((a, h) => a + h.par, 0)
  const cell = 'num flex h-8 items-center justify-center font-display font-bold'
  return (
    <div className="overflow-hidden rounded-2xl border-2 border-line bg-card" role="table" aria-label="Scorecard">
      <div className="grid text-sm" style={{ gridTemplateColumns: '2.6rem repeat(9, minmax(0, 1fr)) 2.8rem' }}>
        <div className={`${cell} bg-soft text-xs text-muted`}>Hole</div>
        {holes.map((_, i) => <div key={i} className={`${cell} bg-soft ${i === current ? 'text-ink' : 'text-muted'}`}>
          {i === current ? <motion.span layoutId="golf-current" className="grid size-6 place-items-center rounded-full bg-violet text-white">{i + 1}</motion.span> : i + 1}
        </div>)}
        <div className={`${cell} bg-soft text-xs text-muted`}>Total</div>

        <div className={`${cell} text-xs text-muted`}>Par</div>
        {holes.map((h, i) => <div key={i} className={`${cell} text-muted`}>{h.par}</div>)}
        <div className={`${cell} text-muted`}>{parSum}</div>

        <div className={`${cell} border-t-2 border-line text-xs text-muted`}>You</div>
        {card.map((v, i) => (
          <div key={i} className={`${cell} border-t-2 border-line`}>
            {v !== null && <motion.span key={v} initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}
              className="grid h-6 min-w-6 place-items-center rounded-lg px-1 text-deep" style={{ background: COLOR(played[i]!), boxShadow: `0 2px 0 ${SIDE(played[i]!)}` }}>{v}</motion.span>}
          </div>
        ))}
        <div className={`${cell} border-t-2 border-line text-ink`}>{any ? total(sum) : '–'}</div>
      </div>
    </div>
  )
}

// ---------- look B: the course map and the fairway bar ----------

const MAP_W = 360, MAP_H = 84
const FLAG = (i: number) => ({ x: 22 + i * 39.5, y: i % 2 ? 26 : 62 })
const ROUTE = Array.from({ length: 9 }, (_, i) => FLAG(i)).reduce((d, p, i, a) => {
  if (!i) return `M ${p.x} ${p.y}`
  const q = a[i - 1], mx = (q.x + p.x) / 2
  return `${d} C ${mx} ${q.y} ${mx} ${p.y} ${p.x} ${p.y}`
}, '')

function CourseMap({ holes, card, current }: { holes: Hole[]; card: (number | null)[]; current: number }) {
  const still = !!useReducedMotion(), ball = FLAG(current)
  const played = card.map((v, i) => (v === null ? null : over(v, holes[i].par)))
  const sum = played.reduce<number>((a, v) => a + (v ?? 0), 0)
  return (
    <div className="relative rounded-2xl border-2 border-line bg-card px-1 pt-1">
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H + 8}`} className="block w-full" aria-label={`Course: hole ${current + 1} of 9, ${total(sum)} so far`}>
        <path d={ROUTE} fill="none" stroke="#b8f28c" strokeWidth={20} strokeLinecap="round" opacity={0.55} />
        <path d={ROUTE} fill="none" stroke="#7cc24a" strokeWidth={2} strokeDasharray="2 7" strokeLinecap="round" />
        {holes.map((_, i) => {
          const p = FLAG(i), d = played[i], here = i === current
          return (
            <g key={i} transform={`translate(${p.x} ${p.y})`}>
              <ellipse cx={0} cy={2} rx={7} ry={3} fill="#2a1f5c" opacity={0.35} />
              <line x1={0} y1={2} x2={0} y2={-20} stroke="var(--color-ink)" strokeWidth={1.6} />
              <motion.path d="M0 -20 L13 -16 L0 -12 Z" fill={d === null ? (here ? '#7b61ff' : 'var(--color-line)') : COLOR(d)} stroke="var(--color-ink)" strokeWidth={0.8}
                animate={here && !still ? { skewY: [0, -8, 0, 6, 0] } : { skewY: 0 }} transition={{ duration: 1.4, repeat: here ? Infinity : 0 }}
                style={{ transformBox: 'fill-box', transformOrigin: 'left center' }} />
              <text x={0} y={16} textAnchor="middle" fontSize={10} fontWeight={700} fontFamily="Fredoka,sans-serif" fill="var(--color-muted)">{i + 1}</text>
            </g>
          )
        })}
        <motion.circle r={4.6} fill="#fff" stroke="#2a1f5c" strokeWidth={1.4} initial={false}
          animate={{ cx: ball.x - 8, cy: ball.y }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 90, damping: 14 }} />
      </svg>
      <div className="absolute right-2 top-1.5 rounded-xl bg-soft px-2 font-display text-sm font-bold text-ink">{total(sum)}</div>
    </div>
  )
}

/** Strokes so far against the flag at par: the ball moves one notch a stroke and rolls into the rough past the flag. */
function Fairway({ strokes, par: p }: { strokes: number; par: number }) {
  const slots = Math.max(p + 3, strokes + 1), pos = (k: number) => `${(Math.min(k, slots) / slots) * 100}%`
  const d = strokes - p
  return (
    <div className="mt-3">
      <div className="relative h-5 rounded-full" style={{ background: 'linear-gradient(90deg, #b8f28c 0%, #b8f28c ' + pos(p) + ', #ffc83d66 ' + pos(p) + ', #ffa76b66 100%)' }}>
        <span className="absolute -top-4 text-base" style={{ left: pos(p), transform: 'translateX(-30%)' }} aria-hidden>⛳</span>
        <motion.span className="absolute top-1/2 size-4 -translate-y-1/2 rounded-full border-2 bg-white" style={{ borderColor: '#2a1f5c', marginLeft: -8 }}
          initial={false} animate={{ left: pos(strokes) }} transition={{ type: 'spring', stiffness: 380, damping: 22 }} />
      </div>
      <p className="mt-1 text-center text-sm font-bold text-muted">
        {d < 0 ? `${-d} ${-d === 1 ? 'stroke' : 'strokes'} to par` : d === 0 ? 'On par: the next one should hole out' : `${total(d)}: in the rough`}
      </p>
    </div>
  )
}

// ---------- one hole ----------

const JUG_HEIGHT = 160

function HolePlay({ hole, n, look, header, onHoled, onNext }: { hole: Hole; n: number; look: Look; header: ReactNode; onHoled: (strokes: number) => void; onNext: () => void }) {
  const { board, par: p, level } = hole
  const caps = useMemo(() => capsOf(board), [board]), target = targetOf(board)
  const unit = JUG_HEIGHT / Math.max(...caps), trio = caps.length === 3

  const [s, setS] = useState<number[]>(caps.map(() => 0))
  const [moves, setMoves] = useState(0)
  const [penalty, setPenalty] = useState(0)
  const [sel, setSel] = useState<number | null>(null)
  const [pouring, setPouring] = useState<{ from: number; to: number } | null>(null)
  const [oops, setOops] = useState<number | null>(null)
  const [nudge, setNudge] = useState(0)
  const [hint, setHint] = useState(false)
  const [msg, setMsg] = useState('')
  const [holed, setHoled] = useState<null | 'glow' | 'cup'>(null)
  const live = useRef(s), done = useRef(false), timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const strokes = moves + penalty

  function act(m: Move, extra = 0) {
    if (done.current) return
    const nx = step(caps, live.current, m)
    if (!nx) { sfx.wrong(); buzz(40); setOops(m.i); later(() => setOops(null), 600); setMsg('Nothing changes that way.'); return }
    live.current = nx; setS(nx); setSel(null); setMsg('')
    const count = moves + 1
    setMoves(count)
    if (m.k === 'fill') sfx.fill(); else if (m.k === 'empty') sfx.empty()
    else { sfx.glug(); sfx.swallow(); setPouring({ from: m.i, to: into(m) }); later(() => setPouring(null), 450) }
    if (hasTarget(nx, target)) {
      done.current = true
      const final = count + penalty + extra
      setHoled('glow')
      later(() => { setHoled('cup'); cupSound(); onHoled(final); if (final <= p) blast(0.35) }, 650)
    }
  }
  const tapJug = (i: number) => {
    if (holed) return
    if (sel === null) { setSel(i); sfx.tap() }
    else if (sel === i) setSel(null)
    else act({ k: 'pour', i: sel, j: i })
  }
  const station = (k: 'fill' | 'empty') => {
    if (holed) return
    if (sel === null) { setNudge(x => x + 1); sfx.wrong(); setMsg('Pick a jug first.'); return }
    act({ k, i: sel })
  }
  const piMove = () => {
    const m = solve(caps, live.current, target)?.[0]
    if (!m) return
    setPenalty(x => x + 1); act(m, 1); setMsg('Pi took that stroke: +1 penalty.')
  }
  const restart = () => { if (holed) return; sfx.tap(); live.current = caps.map(() => 0); setS(live.current); setSel(null); setMsg('Jugs back to empty. Your strokes stay on the card.') }
  const next = hint && !holed ? solve(caps, s, target)?.[0] ?? null : null

  useEffect(() => {
    if (holed !== 'cup') return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter') onNext() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [holed, onNext])

  const d = over(strokes, p)
  return (
    <div onClick={e => { if (sel !== null && !(e.target as Element).closest('button')) setSel(null) }}>
      {header}
      <Card className="relative mt-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="text-xs font-extrabold tracking-wide text-muted">HOLE {n + 1} · {level.toUpperCase()}{n === 8 ? ' · SIGNATURE' : ''}</div>
            <div className="mt-0.5 inline-block rounded-2xl bg-sun px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {target} L</div>
          </div>
          <div className="flex items-center gap-3 text-sm font-extrabold text-muted">
            <span>Strokes <b className="num font-display text-lg text-ink">{strokes}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{p}</b></span>
            <button type="button" aria-label="Restart the hole (strokes stay)" onClick={restart} className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
          </div>
        </div>
        {look === 'course' && <Fairway strokes={strokes} par={p} />}

        <div className="mt-3 flex flex-col gap-3">
          <Station kind="faucet" active={sel !== null || next?.k === 'fill'} nudge={nudge} onClick={() => station('fill')} />
          <div className={`flex items-end justify-center ${trio ? 'gap-3' : 'gap-8'}`} style={{ minHeight: JUG_HEIGHT + 30 }}>
            {caps.map((c, i) => (
              <button key={i} type="button" onClick={() => tapJug(i)} aria-pressed={sel === i} aria-label={`${c} litre jug holding ${s[i]} litres`} className="flex flex-col items-center rounded-2xl p-1">
                <Jug cap={c} amount={s[i]} unit={unit} width={trio ? 68 : 80} lifted={sel === i} tilt={pouring?.from === i ? (pouring.to > i ? 24 : -24) : 0}
                  glow={!!holed && s[i] === target} pulse={!!next && sel === null && (next.i === i || (next.k === 'pour' && into(next) === i))}
                  look={i === 0 ? 1 : i === caps.length - 1 ? -1 : 0} flow={pouring?.from === i ? 'out' : pouring?.to === i ? 'in' : null} oops={oops === i}
                  end={holed ? (s[i] === target ? 'won' : 'cheer') : null} />
                <span className="num mt-1 font-display text-xl font-bold leading-none">{s[i]} L</span>
                <span className="text-sm font-bold text-muted">holds {c}</span>
              </button>
            ))}
          </div>
          <Station kind="sink" active={sel !== null || next?.k === 'empty'} nudge={nudge} onClick={() => station('empty')} />
        </div>

        <p className="mt-2 min-h-6 text-center font-bold text-muted" aria-live="polite">{msg || (strokes === 0 ? 'Tap a jug, then the tap, the sink or the other jug. Every move is a stroke.' : '')}</p>

        {!holed && <div className="mt-2 flex gap-3">
          {!hint
            ? <Btn tone="white" depth={5} className="min-w-0 flex-1 px-3 text-base" disabled={strokes < 1} onClick={() => { setHint(true); setMsg('Pi points at the next step. Free.') }}>
                <Icon name="lightbulb" size={18} className="mr-1 inline" />{strokes < 1 ? 'Hint after 1 stroke' : 'Hint (free)'}
              </Btn>
            : <HoldBtn onDone={piMove}>Hold: Pi plays it (+1 stroke)</HoldBtn>}
        </div>}

        <AnimatePresence>
          {holed === 'cup' && <HoleOut strokes={strokes} par={p} last={n === 8} look={look} onNext={onNext} />}
        </AnimatePresence>
        {holed === 'cup' && d === 0 && <span className="pointer-events-none absolute left-1/2 top-1/2"><Burst color="#22c493" r={60} n={12} /></span>}
      </Card>
    </div>
  )
}

/** The hole-out moment: a ball drops into the cup, the hole's score stamps in, and one button goes on. */
function HoleOut({ strokes, par: p, last, look, onNext }: { strokes: number; par: number; last: boolean; look: Look; onNext: () => void }) {
  const still = !!useReducedMotion(), d = over(strokes, p)
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-3xl p-5 text-center" style={{ background: 'color-mix(in srgb, var(--color-card) 92%, transparent)' }}>
      <div className="relative h-24 w-28">
        <span className="absolute bottom-2 left-1/2 h-4 w-16 -translate-x-1/2 rounded-[50%]" style={{ background: '#2a1f5c' }} />
        <span className="absolute bottom-5 left-1/2 h-16 w-0.5 bg-ink" style={{ marginLeft: 14 }} />
        <motion.span className="absolute bottom-[4.6rem] block h-5 w-7 origin-left" style={{ left: 'calc(50% + 15px)', background: COLOR(d), clipPath: 'polygon(0 0, 100% 50%, 0 100%)' }}
          animate={still ? undefined : { scaleX: [1, 0.8, 1] }} transition={{ duration: 0.8, repeat: Infinity }} />
        <motion.span className="absolute left-1/2 size-5 -translate-x-1/2 rounded-full border-2 bg-white" style={{ borderColor: '#2a1f5c' }}
          initial={still ? { bottom: 8, opacity: 0.4 } : { bottom: 90, x: -40, opacity: 1 }}
          animate={still ? { bottom: 8 } : { bottom: [90, 30, 14, 8], x: [-40, -12, -4, 0], opacity: [1, 1, 1, 0.25], scale: [1, 1, 0.9, 0.7] }}
          transition={{ duration: 0.55, times: [0, 0.6, 0.85, 1], ease: 'easeIn' }} />
      </div>
      <motion.div initial={{ scale: 0.4, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: -3, opacity: 1 }} transition={{ delay: 0.45, type: 'spring', stiffness: 500, damping: 14 }}
        className="rounded-2xl px-4 py-1.5 font-display text-2xl font-bold text-deep" style={{ background: COLOR(d), boxShadow: `0 5px 0 ${SIDE(d)}` }}>
        {d === 0 ? 'Par!' : `${LABEL(d)}${d <= 2 ? ` · +${d}` : ''}`}
      </motion.div>
      <p className="mt-2 font-semibold text-muted">{strokes} {strokes === 1 ? 'stroke' : 'strokes'} · par {p}{d === 0 ? '. Perfect hole.' : '.'}</p>
      <Btn tone="mint" className="mt-3 min-w-48" onClick={onNext} autoFocus>{last ? 'See your card' : look === 'course' ? 'Walk to the next tee' : 'Next hole'}</Btn>
    </motion.div>
  )
}

// ---------- the end of the round ----------

function RoundEnd({ holes, card, day, look, onAgain }: { holes: Hole[]; card: (number | null)[]; day: string; look: Look; onAgain: () => void }) {
  const diffs = card.map((v, i) => over(v ?? holes[i].par, holes[i].par))
  const sum = diffs.reduce((a, v) => a + v, 0), parSum = holes.reduce((a, h) => a + h.par, 0)
  const pars = diffs.filter(v => v === 0).length, bogeys = diffs.filter(v => v === 1).length, worse = diffs.filter(v => v >= 2).length
  const [copied, setCopied] = useState(false)
  const line = `MathMe Pour golf · ${day} · ${total(sum)} (${parSum + sum})\n${diffs.map(SQUARE).join('')}`
  useEffect(() => {
    if (sum === 0) { sfx.levelUp(); blast(1.2) } else sfx.win()
  }, [sum])
  const copy = async () => { try { await navigator.clipboard.writeText(line); setCopied(true) } catch { setCopied(false) } }
  return (
    <div className="flex flex-col items-center text-center">
      <Mascot mood={sum === 0 ? 'party' : sum <= 3 ? 'proud' : 'encourage'} size={96} />
      <div className="text-xs font-extrabold tracking-wide text-muted">TODAY'S ROUND</div>
      <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }}
        className="num font-display text-6xl font-bold" style={{ color: sum === 0 ? '#22c493' : 'var(--color-ink)' }}>{total(sum)}</motion.div>
      <p className="font-bold text-muted">{sum === 0 ? 'A perfect round: par on every hole.' : `${parSum + sum} strokes on a par ${parSum} course.`}</p>
      <p className="mb-3 text-sm font-bold text-muted">{pars} par · {bogeys} bogey · {worse} worse</p>
      <div className="w-full">
        {look === 'card' ? <Scorecard holes={holes} card={card} current={-1} /> : <CourseMap holes={holes} card={card} current={holes.length - 1} />}
      </div>
      <div className="mt-4 w-full rounded-2xl border-2 border-dashed border-line bg-soft p-3">
        <pre className="whitespace-pre-wrap font-display text-sm font-bold text-ink">{line}</pre>
        <Btn tone="white" depth={4} className="mt-2 px-4 text-base" onClick={copy}>{copied ? 'Copied' : 'Copy to share'}</Btn>
      </div>
      <Btn className="mt-4 min-w-56" onClick={onAgain}>Play the course again (practice)</Btn>
    </div>
  )
}
