import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { getData } from '../lib/storage'

/**
 * Beat Tables prototype (ROADMAP Phase 9 row 7). Answers ride down three lanes
 * on a beat; tap the lane with the right answer as its row reaches the line.
 * Each track is a times table or a set of number bonds, and it speeds up every
 * 8 rows.
 *
 * Three looks share one fake engine here: Gumballs (candy chutes into Pi's
 * jar), Xylophone (answer bars land on three keys and your right answers play
 * the track's tune) and Lily pads (Pi hops to the pad you tap). A Tune the beat
 * step measures how late your taps land (phone audio lag) and the judge allows
 * for it.
 *
 * Fake data only: no storage writes, no XP, no real game logic. The clock is
 * driven by requestAnimationFrame for the prototype; the real mode schedules
 * the beat on the AudioContext clock (a beat clock in sfx), as the roadmap row
 * asks.
 */

// ---------- a tiny local sound helper, in sound.ts's style ----------
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
const soundOn = () => { try { return getData().sound } catch { return false } }
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  if (!soundOn()) return
  const c = ac(), o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12)
/** An original 16-note tune in C major pentatonic, played one note per right answer in the Xylophone look. */
const TUNE = [72, 76, 79, 76, 74, 72, 69, 72, 76, 79, 81, 79, 76, 74, 72, 79]

const snd = {
  /** The beat: a woodblock tick, higher on the first beat of each bar. */
  tick(down: boolean) { tone(down ? 1500 : 1100, 0, down ? 0.035 : 0.025, 'square', down ? 0.035 : 0.02) },
  /** Perfect: a bright triangle pair a fifth apart, climbing a semitone per combo step (to an octave). */
  perfect(combo: number) { const f = 660 * Math.pow(2, Math.min(combo, 12) / 12); tone(f, 0, 0.1, 'triangle', 0.13); tone(f * 1.5, 0.03, 0.12, 'triangle', 0.08); tone(f * 3, 0.05, 0.08, 'sine', 0.03) },
  /** Good: just the lower triangle note. */
  good(combo: number) { tone(660 * Math.pow(2, Math.min(combo, 12) / 12), 0, 0.1, 'triangle', 0.1) },
  /** Miss: a soft low double thud (quieter than sfx.wrong, so the beat keeps going). */
  miss() { tone(160, 0, 0.12, 'square', 0.05); tone(120, 0.07, 0.16, 'square', 0.05) },
  /** Every 10 in a row: three quick notes up. */
  streak() { [880, 1108, 1318].forEach((f, i) => tone(f, i * 0.05, 0.1, 'triangle', 0.1)) },
  /** The track speeds up: a short rising whoosh. */
  faster() { tone(300, 0, 0.35, 'sawtooth', 0.03, 1200); tone(1200, 0.3, 0.1, 'triangle', 0.06) },
  /** Gumballs: the ball plunks into the jar, a glassy drop 1200 → 700 Hz. */
  plunk() { tone(1200, 0, 0.09, 'sine', 0.12, 700); tone(2400, 0.02, 0.05, 'sine', 0.03) },
  /** Xylophone: one bar of the tune, a short sine with a bright partial that dies fast. */
  xylo(n: number) { tone(midi(n), 0, 0.3, 'sine', 0.16); tone(midi(n) * 3.9, 0, 0.06, 'sine', 0.04) },
  /** Lily pads: Pi's hop, a quick boing up, and a little splash when it lands. */
  hop() { tone(320, 0, 0.12, 'triangle', 0.1, 720) },
  splash() { tone(2000, 0, 0.12, 'sawtooth', 0.02, 500); tone(260, 0.02, 0.18, 'sine', 0.08, 120) },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.22, 'triangle', 0.15)) },
}

// ---------- fake engine ----------
type TrackId = 'x7' | 'x4' | 'b10'
const TRACKS: { v: TrackId; label: string }[] = [{ v: 'x4', label: '× 4' }, { v: 'x7', label: '× 7' }, { v: 'b10', label: 'Bonds to 10' }]
interface Row { q: string; opts: number[]; ans: number }
type Mark = 'open' | 'perfect' | 'good' | 'miss'

const ROWS = 24, COUNT_IN = 4, BEATS_PER_ROW = 2, SPEED_EVERY = 8, BPM0 = 92, BPM_STEP = 8
/** Timing windows in ms: Perfect within 55, Good within 140. */
const PERFECT = 55, GOOD = 140
/** How many beats a row is on screen before it reaches the line. */
const LEAD_BEATS = 4

const rnd = (n: number) => Math.floor(Math.random() * n)
const shuffle = <T,>(a: T[]) => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1);[b[i], b[j]] = [b[j], b[i]] } return b }

function makeTrack(id: TrackId): Row[] {
  const rows: Row[] = []
  for (let i = 0; i < ROWS; i++) {
    let q: string, right: number, near: number[]
    if (id === 'b10') {
      const a = rnd(11); q = `${a} + ? = 10`; right = 10 - a; near = [right + 1, right - 1, right + 2, right - 2, a]
    } else {
      const t = id === 'x7' ? 7 : 4, m = 1 + rnd(10); q = `${m} × ${t}`; right = m * t
      near = [right + t, right - t, right + 1, right - 1, right + 10, right - 10]
    }
    const wrong = shuffle([...new Set(near.filter(n => n >= 0 && n !== right))]).slice(0, 2)
    const opts = shuffle([right, ...wrong])
    rows.push({ q, opts, ans: opts.indexOf(right) })
  }
  return rows
}

const bpmOf = (row: number) => BPM0 + BPM_STEP * Math.floor(Math.max(0, row) / SPEED_EVERY)
/** When each beat falls, in ms from the first count-in tick. Beats past the count-in take their row's tempo. */
function beatTimes() {
  const out: number[] = [0]
  const total = COUNT_IN + ROWS * BEATS_PER_ROW + 2
  for (let b = 1; b <= total; b++) out.push(out[b - 1] + 60000 / bpmOf(Math.floor((b - 1 - COUNT_IN) / BEATS_PER_ROW)))
  return out
}

interface Fx { n: number; kind: Mark }
interface Judged { n: number; lane: number; text: string; good: boolean }
interface View {
  rows: { i: number; y: number; row: Row; mark: Mark; hitLane: number | null }[]
  fx: Fx[]
  hop: { lane: number; n: number; ok: boolean }
  beat: number
  rightCount: number
  tap: (lane: number) => void
}

type Look = 'gum' | 'xylo' | 'pads'
type Phase = 'ready' | 'play' | 'done'

function useBeatGame(look: Look, track: TrackId, lag: number) {
  const [rows, setRows] = useState(() => makeTrack(track))
  const beats = useMemo(beatTimes, [])
  const hitAt = useCallback((i: number) => beats[COUNT_IN + i * BEATS_PER_ROW], [beats])
  const [phase, setPhase] = useState<Phase>('ready')
  const [now, setNow] = useState(-1e9)
  const [marks, setMarks] = useState<Mark[]>(() => Array(ROWS).fill('open'))
  const [lanes, setLanes] = useState<(number | null)[]>(() => Array(ROWS).fill(null))
  const [fx, setFx] = useState<Fx[]>([{ n: 0, kind: 'open' }, { n: 0, kind: 'open' }, { n: 0, kind: 'open' }])
  const [judged, setJudged] = useState<Judged | null>(null)
  const [combo, setCombo] = useState(0)
  const [best, setBest] = useState(0)
  const [hop, setHop] = useState({ lane: 1, n: 0, ok: true })
  const [faster, setFaster] = useState(0)
  const [pi, react] = usePi('focus')
  const t0 = useRef(0), raf = useRef(0), lastBeat = useRef(-1)
  const marksRef = useRef<Mark[]>(marks), comboRef = useRef(0), rightRef = useRef(0)

  const reset = () => {
    cancelAnimationFrame(raf.current)
    const fresh: Mark[] = Array(ROWS).fill('open')
    setRows(makeTrack(track)); setMarks(fresh); marksRef.current = fresh; setLanes(Array(ROWS).fill(null))
    setCombo(0); comboRef.current = 0; rightRef.current = 0; setBest(0); setJudged(null); setPhase('ready'); setNow(-1e9); lastBeat.current = -1
  }
  useEffect(reset, [track])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const mark = (i: number, m: Mark, lane: number | null) => {
    const next = [...marksRef.current]; next[i] = m; marksRef.current = next; setMarks(next)
    setLanes(ls => { const c = [...ls]; c[i] = lane; return c })
  }
  const missed = (i: number, lane: number | null) => {
    mark(i, 'miss', lane)
    comboRef.current = 0; setCombo(0)
    snd.miss(); react('oops')
    setJudged(j => ({ n: (j?.n ?? 0) + 1, lane: lane ?? rows[i].ans, text: lane === null ? 'Missed' : 'Wrong lane', good: false }))
    if (lane !== null) setFx(f => f.map((x, k) => (k === lane ? { n: x.n + 1, kind: 'miss' } : x)))
  }

  const frame = () => {
    const t = performance.now() - t0.current
    setNow(t)
    // Beat ticks, and the speed-up moment.
    let b = lastBeat.current
    while (b + 1 < beats.length && beats[b + 1] <= t) {
      b++
      const inRow = b - COUNT_IN
      snd.tick(inRow < 0 ? b === 0 : inRow % 4 === 0)
      if (inRow > 0 && inRow % (SPEED_EVERY * BEATS_PER_ROW) === 0 && inRow < ROWS * BEATS_PER_ROW) { snd.faster(); setFaster(f => f + 1); react('impressed') }
    }
    lastBeat.current = b
    // Rows that slid past the line untouched are misses.
    marksRef.current.forEach((m, i) => { if (m === 'open' && t - lag - hitAt(i) > GOOD) missed(i, null) })
    if (t > hitAt(ROWS - 1) + 900) {
      setPhase('done'); snd.win(); react(rightRef.current >= ROWS * 0.8 ? 'party' : 'encourage'); return
    }
    raf.current = requestAnimationFrame(frame)
  }

  const start = () => {
    reset()
    ac().resume?.()
    t0.current = performance.now() + 250
    setPhase('play')
    raf.current = requestAnimationFrame(frame)
  }

  const tap = (lane: number) => {
    if (phase !== 'play') return
    const t = performance.now() - t0.current - lag
    let pick = -1, gap = Infinity
    marksRef.current.forEach((m, i) => { const d = Math.abs(t - hitAt(i)); if (m === 'open' && d <= GOOD && d < gap) { pick = i; gap = d } })
    if (look === 'pads') { setHop(h => ({ lane, n: h.n + 1, ok: pick >= 0 && rows[pick].ans === lane })); snd.hop() }
    if (pick < 0) return // A tap with no row at the line does nothing.
    if (rows[pick].ans !== lane) { missed(pick, lane); if (look === 'pads') window.setTimeout(snd.splash, 120); return }
    const kind: Mark = gap <= PERFECT ? 'perfect' : 'good'
    mark(pick, kind, lane)
    const c = comboRef.current + 1; comboRef.current = c; setCombo(c); setBest(x => Math.max(x, c))
    const n = rightRef.current; rightRef.current = n + 1
    if (look === 'xylo') snd.xylo(TUNE[n % TUNE.length])
    else if (look === 'gum') { snd.plunk(); kind === 'perfect' ? snd.perfect(c) : snd.good(c) }
    else kind === 'perfect' ? snd.perfect(c) : snd.good(c)
    if (c % 10 === 0) { snd.streak(); react('cheer') } else if (kind === 'perfect') react('correct')
    setFx(f => f.map((x, k) => (k === lane ? { n: x.n + 1, kind } : x)))
    setJudged(j => ({ n: (j?.n ?? 0) + 1, lane, text: kind === 'perfect' ? 'Perfect' : 'Good', good: true }))
  }

  // Keys: 1 2 3, J K L, or the arrow keys.
  useEffect(() => {
    const keys: Record<string, number> = { '1': 0, '2': 1, '3': 2, j: 0, k: 1, l: 2, ArrowLeft: 0, ArrowDown: 1, ArrowRight: 2 }
    const onKey = (e: KeyboardEvent) => { if (e.key in keys && !e.repeat) { e.preventDefault(); tap(keys[e.key]) } }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const visible = rows.map((row, i) => {
    const lead = (LEAD_BEATS * 60000) / bpmOf(i)
    return { i, y: 1 - (hitAt(i) - now) / lead, row, mark: marks[i], hitLane: lanes[i] }
  }).filter(r => r.y > -0.15 && r.y < 1.25)
  const nextRow = marks.findIndex(m => m === 'open')
  const beat = Math.max(-1, lastBeat.current - COUNT_IN)
  const counts = { perfect: marks.filter(m => m === 'perfect').length, good: marks.filter(m => m === 'good').length, miss: marks.filter(m => m === 'miss').length }
  const view: View = { rows: visible, fx, hop, beat, rightCount: rightRef.current, tap }
  return { phase, start, reset, view, judged, combo, best, pi, counts, faster, nextQ: nextRow >= 0 ? rows[nextRow].q : '', bpm: bpmOf(Math.max(0, nextRow)), countIn: lastBeat.current < COUNT_IN && phase === 'play' ? COUNT_IN - lastBeat.current : 0 }
}

/** Proposed stars: share of rows hit on the right lane. 95% → 3, 80% → 2, 60% → 1. Perfects add XP, not stars. */
const starsFor = (hit: number) => (hit >= 0.95 * ROWS ? 3 : hit >= 0.8 * ROWS ? 2 : hit >= 0.6 * ROWS ? 1 : 0)

// ---------- shared bits ----------
const LINE = 0.8 // the hit line, as a share of the stage height
const STAGE_H = 400
const LANE_TONES: Tone[] = ['pink', 'mint', 'sky']
const face = (t: Tone) => PALETTE[t][0], side = (t: Tone) => PALETTE[t][1]

function Judgement({ j }: { j: Judged | null }) {
  return <AnimatePresence>{j && (
    <motion.div key={j.n} initial={{ y: 6, opacity: 0, scale: 0.7 }} animate={{ y: -14, opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}
      className={`pointer-events-none absolute z-20 w-1/3 text-center font-display text-lg font-bold ${j.good ? 'text-ink' : 'text-bad'}`}
      style={{ left: `${(j.lane * 100) / 3}%`, top: `${LINE * 100 - 16}%` }}>{j.text}</motion.div>
  )}</AnimatePresence>
}

/** A lane button: the whole bottom third of a lane, so a thumb can't miss it. */
function LaneHit({ lane, onTap, children }: { lane: number; onTap: (l: number) => void; children?: ReactNode }) {
  return <button type="button" aria-label={`Lane ${lane + 1}`} onPointerDown={e => { e.preventDefault(); onTap(lane) }}
    className="absolute bottom-0 z-10 touch-none select-none" style={{ left: `${(lane * 100) / 3}%`, width: '33.34%', height: `${(1 - LINE) * 100 + 14}%` }}>{children}</button>
}

const rowTop = (y: number) => `calc(${y * LINE * 100}% - 26px)`

// ---------- Look A: Gumballs ----------
function Gumballs({ v, reduce }: { v: View; reduce: boolean }) {
  return <div className="relative overflow-hidden rounded-3xl bg-soft" style={{ height: STAGE_H }}>
    {[0, 1, 2].map(l => (
      <div key={l} className="absolute inset-y-0 mx-[6%] rounded-b-[40px] border-x-4 border-white/70 dark:border-white/15" style={{ left: `${(l * 100) / 3}%`, width: `calc(33.34% - 12%)`, background: `linear-gradient(${face(LANE_TONES[l])}22, ${face(LANE_TONES[l])}44)` }} />
    ))}
    <div className="absolute inset-x-3 h-1.5 rounded-full bg-violet/60" style={{ top: `${LINE * 100}%` }} />
    {v.rows.map(r => r.row.opts.map((n, l) => {
      const done = r.mark !== 'open', mine = r.hitLane === l, right = l === r.row.ans
      const gone = done && mine && r.mark !== 'miss'
      return <motion.div key={`${r.i}:${l}`} className="absolute grid h-[52px] w-[52px] place-items-center rounded-full font-display text-xl font-bold text-deep"
        style={{ left: `calc(${(l * 100) / 3 + 100 / 6}% - 26px)`, top: rowTop(r.y), background: `radial-gradient(circle at 35% 30%, #fff9 0 18%, ${face(LANE_TONES[l])} 19%)`, boxShadow: `0 4px 0 ${side(LANE_TONES[l])}`, opacity: done && !mine && !(r.mark === 'miss' && right) ? 0.35 : 1 }}
        animate={gone && !reduce ? { scale: [1, 1.35, 0], y: [0, -10, 70] } : r.mark === 'miss' && mine ? { rotate: [0, -12, 12, 0], filter: 'grayscale(1)' } : {}}
        transition={{ duration: 0.3 }}>{n}</motion.div>
    }))}
    {/* Pi with the jar at the bottom; the jar wobbles on each catch. */}
    <div className="pointer-events-none absolute inset-x-0 bottom-1 flex justify-center">
      <JarCount n={v.rightCount} />
    </div>
    {[0, 1, 2].map(l => <LaneHit key={l} lane={l} onTap={v.tap}>
      <motion.span key={v.fx[l].n} className="absolute left-1/2 top-[14px] h-6 w-14 -translate-x-1/2 rounded-full" style={{ background: face(LANE_TONES[l]), boxShadow: `0 4px 0 ${side(LANE_TONES[l])}` }}
        animate={v.fx[l].n && !reduce ? { scaleY: [1, 0.6, 1] } : {}} transition={{ duration: 0.16 }} />
    </LaneHit>)}
  </div>
}
function JarCount({ n }: { n: number }) {
  return <motion.div key={n} animate={{ rotate: [0, -4, 4, 0] }} transition={{ duration: 0.25 }}
    className="grid h-12 w-16 place-items-center rounded-b-2xl rounded-t-md border-4 border-white/80 bg-white/40 font-display text-lg font-bold text-ink dark:border-white/30">{n}</motion.div>
}

// ---------- Look B: Xylophone ----------
const KEY_H = [64, 56, 48] // the three keys get shorter left to right, like a real xylophone
function Xylophone({ v, reduce }: { v: View; reduce: boolean }) {
  return <div className="relative overflow-hidden rounded-3xl bg-card shadow-[0_5px_0_var(--color-side)]" style={{ height: STAGE_H }}>
    {[1, 2].map(l => <div key={l} className="absolute inset-y-0 w-0.5 bg-line" style={{ left: `${(l * 100) / 3}%` }} />)}
    {/* Beat lines scrolling down with the rows, one per beat. */}
    {v.rows.map(r => <div key={`g${r.i}`} className="absolute inset-x-0 h-0.5 bg-line/70" style={{ top: `${r.y * LINE * 100}%` }} />)}
    <div className="absolute inset-x-0 h-1 bg-ink/70" style={{ top: `${LINE * 100}%` }} />
    {v.rows.map(r => r.row.opts.map((n, l) => {
      const done = r.mark !== 'open', mine = r.hitLane === l
      const hit = done && mine && r.mark !== 'miss'
      return <motion.div key={`${r.i}:${l}`} className="absolute grid h-[52px] place-items-center rounded-2xl font-display text-xl font-bold text-deep"
        style={{ left: `calc(${(l * 100) / 3}% + 10px)`, width: 'calc(33.34% - 20px)', top: rowTop(r.y), background: face(LANE_TONES[l]), boxShadow: `0 4px 0 ${side(LANE_TONES[l])}`, opacity: done && !mine ? 0.3 : 1 }}
        animate={hit && !reduce ? { scaleX: [1, 1.15, 0.2], opacity: [1, 1, 0] } : r.mark === 'miss' && mine ? { x: [0, -6, 6, 0] } : {}} transition={{ duration: 0.25 }}>{n}</motion.div>
    }))}
    {[0, 1, 2].map(l => <LaneHit key={l} lane={l} onTap={v.tap}>
      <motion.span key={v.fx[l].n} className="absolute left-2 right-2 top-[22px] rounded-xl"
        style={{ height: KEY_H[l], background: `linear-gradient(${face(LANE_TONES[l])}, ${side(LANE_TONES[l])})`, boxShadow: `0 5px 0 ${side(LANE_TONES[l])}` }}
        animate={v.fx[l].n && !reduce ? { y: [0, 5, 0] } : {}} transition={{ duration: 0.14 }}>
        <span className="absolute left-3 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-white/70" /><span className="absolute right-3 top-1/2 h-2.5 w-2.5 -translate-y-1/2 rounded-full bg-white/70" />
        {v.fx[l].kind === 'perfect' && !reduce && <motion.span key={`s${v.fx[l].n}`} initial={{ opacity: 1, scale: 0.6 }} animate={{ opacity: 0, scale: 1.8 }} transition={{ duration: 0.35 }} className="absolute inset-0 rounded-xl ring-4 ring-sun" />}
      </motion.span>
    </LaneHit>)}
  </div>
}

// ---------- Look C: Lily pads ----------
function LilyPads({ v, reduce }: { v: View; reduce: boolean }) {
  return <div className="relative overflow-hidden rounded-3xl" style={{ height: STAGE_H, background: 'linear-gradient(#6fd3ff55, #2a9fd655)' }}>
    {/* Ripples drifting down the river on the beat. */}
    {v.rows.map(r => [0, 1, 2].map(l => <div key={`w${r.i}${l}`} className="absolute h-1 w-8 rounded-full bg-white/50" style={{ left: `calc(${(l * 100) / 3 + 8}%)`, top: `${(r.y * LINE + 0.06) * 100}%` }} />))}
    <div className="absolute inset-x-3 h-1 rounded-full border-t-4 border-dashed border-white/80" style={{ top: `${LINE * 100}%` }} />
    {v.rows.map(r => r.row.opts.map((n, l) => {
      const done = r.mark !== 'open', mine = r.hitLane === l
      const sunk = done && mine && r.mark === 'miss'
      return <motion.div key={`${r.i}:${l}`} className="absolute grid h-[54px] w-[62px] place-items-center font-display text-xl font-bold text-deep"
        style={{ left: `calc(${(l * 100) / 3 + 100 / 6}% - 31px)`, top: rowTop(r.y), borderRadius: '50% 50% 50% 50% / 55% 55% 45% 45%', background: `conic-gradient(from 200deg, transparent 0 22deg, ${face('lime')} 22deg)`, boxShadow: `0 4px 0 ${side('lime')}`, opacity: done && !mine ? 0.45 : 1 }}
        animate={sunk && !reduce ? { scale: [1, 0.6], opacity: [1, 0.2] } : {}} transition={{ duration: 0.3 }}>{n}</motion.div>
    }))}
    {/* Pi hops along the line to the lane you tap. */}
    <motion.div className="pointer-events-none absolute z-20" initial={false}
      animate={{ left: `calc(${(v.hop.lane * 100) / 3 + 100 / 6}% - 30px)` }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 700, damping: 32 }}
      style={{ top: `calc(${LINE * 100}% + 4px)` }}>
      <motion.div key={v.hop.n} animate={reduce ? {} : v.hop.ok ? { y: [0, -26, 0] } : { y: [0, -26, 8], rotate: [0, 0, 15] }} transition={{ duration: 0.22 }}>
        <Mascot size={60} mood={v.hop.ok ? 'focus' : 'dizzy'} />
      </motion.div>
    </motion.div>
    {[0, 1, 2].map(l => <LaneHit key={l} lane={l} onTap={v.tap} />)}
  </div>
}

// ---------- Tune the beat (audio lag) ----------
/** Plays 8 clicks at 100 bpm; you tap along; the median gap between your taps and the clicks is the lag to allow for. */
function TuneBeat({ lag, onLag }: { lag: number; onLag: (ms: number) => void }) {
  const [on, setOn] = useState(false)
  const [taps, setTaps] = useState(0)
  const clicks = useRef<number[]>([]), gaps = useRef<number[]>([]), timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const go = () => {
    ac().resume?.()
    const base = performance.now() + 400
    clicks.current = Array.from({ length: 8 }, (_, i) => base + i * 600)
    gaps.current = []; setTaps(0); setOn(true)
    clicks.current.forEach((c, i) => timers.current.push(window.setTimeout(() => snd.tick(i % 4 === 0), c - performance.now())))
    timers.current.push(window.setTimeout(() => {
      setOn(false)
      const g = [...gaps.current].sort((a, b) => a - b)
      if (g.length >= 4) onLag(Math.max(0, Math.min(250, Math.round(g[Math.floor(g.length / 2)]))))
    }, base + 8 * 600 - performance.now()))
  }
  const tap = () => {
    if (!on) return
    const t = performance.now()
    const near = clicks.current.reduce((a, c) => (Math.abs(c - t) < Math.abs(a - t) ? c : a), Infinity)
    if (Math.abs(near - t) < 300) { gaps.current.push(t - near); setTaps(n => n + 1) }
  }
  return <Card className="mt-4 p-4">
    <div className="font-display text-lg font-bold">Tune the beat</div>
    <p className="text-sm font-semibold text-muted">Phones play sound a little late. Tap along with 8 ticks and the game allows for the gap. Now: <b className="text-ink">{lag} ms</b></p>
    <div className="mt-3 flex gap-2">
      <Btn tone="lilac" className="px-4 py-2.5" onClick={go} disabled={on}>{on ? 'Listen…' : 'Start'}</Btn>
      <Btn tone="sun" className="flex-1 py-2.5" onPointerDown={tap} silent>{on ? `Tap! ${taps}/8` : 'Tap here'}</Btn>
      <Btn tone="white" className="px-3 py-2.5" onClick={() => onLag(0)}>Reset</Btn>
    </div>
  </Card>
}

// ---------- the page ----------
const LOOKS: { v: Look; label: string }[] = [{ v: 'gum', label: 'Gumballs' }, { v: 'xylo', label: 'Xylophone' }, { v: 'pads', label: 'Lily pads' }]
const BLURB: Record<Look, string> = {
  gum: 'Candy chutes. Tap a chute as its gumball reaches the line; a right one pops into Pi\'s jar.',
  xylo: 'Answer bars land on three keys. Every right answer plays the next note of the track\'s tune, so a clean run sounds like a song.',
  pads: 'Pads float down the river. Pi hops to the pad you tap on the beat; a wrong pad sinks and Pi gets wet.',
}

export default function BeatTablesProto() {
  const reduce = !!useReducedMotion()
  const [look, setLook] = useState<Look>('xylo')
  const [track, setTrack] = useState<TrackId>('x7')
  const [lag, setLag] = useState(0)
  const g = useBeatGame(look, track, lag)
  const hits = g.counts.perfect + g.counts.good
  const Stage = look === 'gum' ? Gumballs : look === 'xylo' ? Xylophone : LilyPads

  return <div className="mx-auto max-w-2xl">
    <PageTitle title="Beat Tables" sub="Prototype: three looks for the rhythm game" back="/lab" />
    <div className="mb-3 flex justify-center"><Segmented value={look} onChange={l => { setLook(l); g.reset() }} options={LOOKS} /></div>
    <p className="mb-3 text-center text-sm font-semibold text-muted">{BLURB[look]}</p>
    <div className="mb-3 flex flex-wrap justify-center gap-2">{TRACKS.map(t => <Chip key={t.v} on={track === t.v} onClick={() => setTrack(t.v)}>{t.label}</Chip>)}</div>

    <div className="mb-2 flex items-center justify-between gap-2">
      <div className="flex items-center gap-2">
        <Mascot size={look === 'pads' ? 48 : 64} {...g.pi} combo={g.combo} />
        <div>
          <div className="num font-display text-2xl font-bold">{g.combo > 1 ? `${g.combo} in a row` : '\u00a0'}</div>
          <div className="text-xs font-bold text-muted">{g.bpm} bpm · best run {g.best}</div>
        </div>
      </div>
      <AnimatePresence mode="popLayout">
        <motion.div key={g.nextQ + g.countIn} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
          className="num rounded-2xl bg-violet px-4 py-2 font-display text-2xl font-bold text-white shadow-[0_4px_0_var(--color-violet-d)]">
          {g.phase === 'play' && g.countIn ? g.countIn : g.nextQ || '—'}
        </motion.div>
      </AnimatePresence>
    </div>

    <div className="relative">
      <Stage v={g.view} reduce={reduce} />
      <Judgement j={g.judged} />
      <AnimatePresence>{g.faster > 0 && g.phase === 'play' && (
        <motion.div key={g.faster} initial={{ x: -40, opacity: 0 }} animate={{ x: 0, opacity: [0, 1, 1, 0] }} transition={{ duration: 1.4 }}
          className="pointer-events-none absolute left-3 top-3 z-20 rounded-full bg-orange px-3 py-1 font-display font-bold text-deep shadow-[0_3px_0_var(--color-orange-d)]">Faster!</motion.div>
      )}</AnimatePresence>
      {g.phase !== 'play' && <div className="absolute inset-0 z-30 grid place-items-center rounded-3xl bg-bg/70 backdrop-blur-[2px]">
        {g.phase === 'ready'
          ? <Btn tone="mint" className="px-8 py-4 text-xl" onClick={g.start}>Play track</Btn>
          : <Card className="w-64 p-5 text-center">
              <div className="font-display text-3xl font-bold text-sun">{'★'.repeat(starsFor(hits)) || '—'}</div>
              <div className="mt-1 font-semibold text-muted">{g.counts.perfect} perfect · {g.counts.good} good · {g.counts.miss} missed</div>
              <div className="font-semibold text-muted">Best run {g.best}</div>
              <Btn tone="mint" className="mt-3 w-full py-3" onClick={g.start}>Again</Btn>
            </Card>}
      </div>}
    </div>
    <p className="mt-2 text-center text-xs font-bold text-muted">Tap a lane, or keys 1 2 3 · J K L · ← ↓ →</p>
    <TuneBeat lag={lag} onLag={setLag} />
  </div>
}
