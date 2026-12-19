import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PALETTE, PageTitle, Segmented, type Tone } from '../components/ui'
import Mascot, { type Mood } from '../components/Mascot'
import { getData } from '../lib/storage'

/**
 * Chime prototype (ROADMAP memory puzzle 19): Pi plays a short groove on 3 to 5
 * bells; you play it back on the beat over up to three loops. Every note you hit
 * in time locks in and plays along from then on, so the groove fills in as you go.
 *
 * Where Pattern asks WHICH pads lit (any order, no clock), Chime asks WHEN: the
 * same few bells come back, order and timing are the whole puzzle, and the clock
 * keeps going while you think.
 *
 * Three looks share one beat engine: A Handbells (bells swing above a beat strip),
 * B Beat wheel (a music-box dial, the loop is a circle), C Birds on a wire (birds
 * sing; the notes you lock perch on the wire like a score). Fake grooves only:
 * nothing here writes to storage or awards XP. Sounds are a local Web Audio helper
 * in the style of src/lib/sound.ts; they move into `sfx` once the mode is built.
 */

// ---------- proposed sounds (local helper, same style as src/lib/sound.ts) ----------
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
let muted = false
const on = () => { try { return !muted && getData().sound } catch { return false } }

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  const c = ac()
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}

/** Bells tuned C5 E5 G5 A5 C6. A bell, not Pattern's triangle pad: a sine with two inharmonic partials (×2.76, ×5.4) that die fast, and a tiny strike click. */
const BELL_HZ = [523.25, 659.25, 783.99, 880, 1046.5]
const snd = {
  /** One bell. Pi's bells and your play-along ring the same; your own tap is a touch brighter. */
  bell(i: number, mine = false) {
    if (!on()) return
    const f = BELL_HZ[i]
    tone(f, 0, 0.9, 'sine', mine ? 0.13 : 0.11)
    tone(f * 2.76, 0, 0.32, 'sine', 0.035)
    tone(f * 5.4, 0, 0.1, 'sine', 0.018)
    tone(f * 4, 0, 0.012, 'triangle', 0.03)
  },
  /** The metronome: a woodblock tick, higher and louder on the two downbeats. */
  tick(down: boolean) { if (!on()) return; tone(down ? 1560 : 1150, 0, down ? 0.03 : 0.02, 'square', down ? 0.03 : 0.016) },
  /** A note locks in: a little sparkle on top of the bell you just rang. */
  lock() { if (!on()) return; tone(2637, 0.04, 0.08, 'triangle', 0.045); tone(3520, 0.09, 0.07, 'sine', 0.025) },
  /** A slip (no note there, wrong bell or off the beat): a muffled clunk, like a hand on the bell. */
  slip() { if (!on()) return; tone(250, 0, 0.11, 'sine', 0.11, 150); tone(520, 0, 0.025, 'triangle', 0.03) },
  /** A new loop starts: a soft rising whoosh so you know the count reset. */
  lap() { if (!on()) return; tone(700, 0, 0.16, 'sine', 0.035, 1300) },
  /** Every note locked: all bells together, then a quick climb up them. */
  full(n: number) { if (!on()) return; for (let i = 0; i < n; i++) { tone(BELL_HZ[i], 0, 1.1, 'sine', 0.07); tone(BELL_HZ[i] * 2, 0.2 + i * 0.06, 0.25, 'triangle', 0.06) } },
  /** Out of loops: three bells stepping down, damped. */
  out() { if (!on()) return; [783.99, 659.25, 523.25].forEach((f, i) => tone(f, i * 0.14, 0.3, 'sine', 0.08, f * 0.97)) },
}
const buzz = (ms: number) => { try { navigator.vibrate?.(ms) } catch { /* not supported */ } }

// ---------- fake grooves ----------
type Level = 'Learn' | 'Easy' | 'Hard'
type Note = { step: number; bell: number }
type Groove = { bells: number; bpm: number; notes: Note[] }
const STEPS = 8 // one loop = one bar of eighth notes
const DOWN = [0, 4]

const GROOVES: Record<Level, Groove[]> = {
  Learn: [
    { bells: 3, bpm: 88, notes: [{ step: 0, bell: 0 }, { step: 2, bell: 1 }, { step: 4, bell: 0 }, { step: 6, bell: 2 }] },
    { bells: 3, bpm: 88, notes: [{ step: 0, bell: 2 }, { step: 2, bell: 1 }, { step: 4, bell: 2 }, { step: 5, bell: 1 }, { step: 6, bell: 0 }] },
  ],
  Easy: [
    { bells: 4, bpm: 96, notes: [{ step: 0, bell: 0 }, { step: 2, bell: 2 }, { step: 3, bell: 2 }, { step: 4, bell: 1 }, { step: 6, bell: 3 }, { step: 7, bell: 2 }] },
    { bells: 4, bpm: 96, notes: [{ step: 0, bell: 3 }, { step: 1, bell: 2 }, { step: 3, bell: 1 }, { step: 4, bell: 3 }, { step: 6, bell: 0 }] },
  ],
  Hard: [
    { bells: 5, bpm: 104, notes: [{ step: 0, bell: 0 }, { step: 1, bell: 2 }, { step: 3, bell: 4 }, { step: 4, bell: 1 }, { step: 5, bell: 3 }, { step: 6, bell: 2 }, { step: 7, bell: 4 }] },
    { bells: 5, bpm: 104, notes: [{ step: 0, bell: 4 }, { step: 2, bell: 3 }, { step: 3, bell: 0 }, { step: 4, bell: 4 }, { step: 5, bell: 1 }, { step: 7, bell: 2 }] },
  ],
}

/** One candy colour per bell. */
const BELL_TONES: Tone[] = ['pink', 'sun', 'mint', 'sky', 'lilac']
const KEYS = ['1', '2', '3', '4', '5']

// ---------- the beat engine ----------
// Timeline in eighth-note steps: count-in 8 (ticks on the quarters), Pi plays the groove twice (16), then your three loops (24).
const COUNT = 8, LISTEN = 16, PLAY = 24, MAX_LOOPS = 3
type Phase = 'ready' | 'count' | 'listen' | 'play' | 'win' | 'done'
type Ring = { n: number; kind: 'pi' | 'along' | 'lock' | 'tap' | 'slip' }
type Flash = { id: number; step: number; bell: number }

type Engine = {
  groove: Groove; phase: Phase; pos: number; loop: number; locked: number[]; slips: number; rings: Ring[]; flashes: Flash[]
  wonLoop: number | null; lastGrade: { n: number; text: string } | null
  start: () => void; tap: (bell: number) => void; reset: () => void
  ring: (bell: number, kind: Ring['kind']) => void
}

function useEngine(groove: Groove): Engine {
  const stepMs = 60000 / groove.bpm / 2
  const [phase, setPhase] = useState<Phase>('ready')
  const [pos, setPos] = useState(0)
  const [locked, setLocked] = useState<number[]>([])
  const [slips, setSlips] = useState(0)
  const [rings, setRings] = useState<Ring[]>(() => Array.from({ length: 5 }, () => ({ n: 0, kind: 'pi' as const })))
  const [flashes, setFlashes] = useState<Flash[]>([])
  const [wonLoop, setWonLoop] = useState<number | null>(null)
  const [lastGrade, setLastGrade] = useState<Engine['lastGrade']>(null)
  const t0 = useRef(0), lastStep = useRef(-1), raf = useRef(0), endAt = useRef(Infinity)
  const lockedRef = useRef<number[]>([]), phaseRef = useRef<Phase>('ready'), flashId = useRef(0)

  const setP = (p: Phase) => { phaseRef.current = p; setPhase(p) }
  const ring = useCallback((bell: number, kind: Ring['kind']) => {
    setRings(rs => rs.map((r, i) => (i === bell ? { n: r.n + 1, kind } : r)))
  }, [])
  const noteAt = useCallback((k: number) => groove.notes.findIndex(n => n.step === k), [groove])

  const reset = useCallback(() => {
    cancelAnimationFrame(raf.current)
    setP('ready'); setPos(0); setLocked([]); lockedRef.current = []; setSlips(0); setFlashes([]); setWonLoop(null); setLastGrade(null)
    lastStep.current = -1; endAt.current = Infinity
  }, [])
  useEffect(() => { reset() }, [groove, reset])

  const frame = useCallback(() => {
    const g = (performance.now() - t0.current) / stepMs
    setPos(g)
    const s = Math.floor(g)
    if (s !== lastStep.current) {
      lastStep.current = s
      const k = ((s % STEPS) + STEPS) % STEPS
      if (s < COUNT) {
        if (s % 2 === 0) { snd.tick(s === 0 || s === 4); if (s === 0 || s === 4) buzz(15) }
        if (s === 0) setP('count')
      } else if (s < COUNT + LISTEN) {
        if (s === COUNT) setP('listen')
        if (DOWN.includes(k)) snd.tick(k === 0)
        const i = noteAt(k)
        if (i >= 0) {
          const b = groove.notes[i].bell
          snd.bell(b); ring(b, 'pi')
          const id = ++flashId.current
          setFlashes(f => [...f, { id, step: k, bell: b }])
          setTimeout(() => setFlashes(f => f.filter(x => x.id !== id)), stepMs * 3)
        }
      } else if (phaseRef.current === 'play' || phaseRef.current === 'listen' || phaseRef.current === 'win') {
        if (s === COUNT + LISTEN) setP('play')
        if (k === 0 && s > COUNT + LISTEN && phaseRef.current === 'play') snd.lap()
        if (DOWN.includes(k)) { snd.tick(k === 0); buzz(k === 0 ? 20 : 12) }
        const i = noteAt(k)
        if (i >= 0 && lockedRef.current.includes(i)) { snd.bell(groove.notes[i].bell); ring(groove.notes[i].bell, 'along') }
        if (phaseRef.current === 'play' && s >= COUNT + LISTEN + PLAY) { snd.out(); setP('done'); return }
        if (phaseRef.current === 'win' && s >= endAt.current) { setP('done'); return }
      }
    }
    raf.current = requestAnimationFrame(frame)
  }, [groove, noteAt, ring, stepMs])

  const start = useCallback(() => {
    reset()
    try { void ac().resume() } catch { /* no audio */ }
    t0.current = performance.now() + 250
    raf.current = requestAnimationFrame(frame)
  }, [frame, reset])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  const tap = useCallback((bell: number) => {
    if (bell >= groove.bells) return
    snd.bell(bell, true)
    if (phaseRef.current !== 'play') { ring(bell, 'tap'); return }
    const g = (performance.now() - t0.current) / stepMs
    const nearest = Math.round(g)
    const off = (g - nearest) * stepMs
    const win = Math.min(150, stepMs * 0.45) // generous: about ±150 ms
    const k = ((nearest % STEPS) + STEPS) % STEPS
    const i = noteAt(k)
    const slip = (text: string) => { snd.slip(); ring(bell, 'slip'); setSlips(x => x + 1); setLastGrade(l => ({ n: (l?.n ?? 0) + 1, text })) }
    if (nearest < COUNT + LISTEN) { slip('Wait for loop 1'); return }
    if (Math.abs(off) > win) { slip(off < 0 ? 'Early' : 'Late'); return }
    if (i < 0) { slip('No bell there'); return }
    if (lockedRef.current.includes(i)) { ring(bell, 'tap'); return } // already playing along: no cost
    if (groove.notes[i].bell !== bell) { slip('Other bell'); return }
    const next = [...lockedRef.current, i]
    lockedRef.current = next; setLocked(next)
    snd.lock(); ring(bell, 'lock'); buzz(10)
    setLastGrade(l => ({ n: (l?.n ?? 0) + 1, text: Math.abs(off) < 55 ? 'Spot on!' : 'Locked' }))
    if (next.length === groove.notes.length) {
      const loopNow = Math.min(MAX_LOOPS - 1, Math.max(0, Math.floor((nearest - COUNT - LISTEN) / STEPS)))
      setWonLoop(loopNow); setP('win')
      snd.full(groove.bells)
      // Let one full lap of the finished groove play, then show the result.
      endAt.current = (Math.floor(nearest / STEPS) + 2) * STEPS
    }
  }, [groove, noteAt, ring, stepMs])

  const loop = Math.min(MAX_LOOPS, Math.max(1, Math.floor((pos - COUNT - LISTEN) / STEPS) + 1))
  return { groove, phase, pos, loop, locked, slips, rings, flashes, wonLoop, lastGrade, start, tap, reset, ring }
}

/** Stars (proposed): 3 if every note locks in loop 1, 2 in loop 2, 1 in loop 3; more than two slips costs one (never below 1). */
function starsFor(e: Engine) {
  if (e.wonLoop === null) return 0
  return Math.max(1, 3 - e.wonLoop - (e.slips > 2 ? 1 : 0))
}

// ---------- shared bits ----------
const phaseLine = (e: Engine) =>
  e.phase === 'ready' ? 'Pi plays a groove twice. Then you play it back.'
    : e.phase === 'count' ? 'Get ready… 1, 2, 3, 4'
      : e.phase === 'listen' ? 'Listen to Pi'
        : e.phase === 'play' ? `Your turn: loop ${e.loop} of ${MAX_LOOPS}`
          : e.phase === 'win' ? 'Groove complete!'
            : e.wonLoop === null ? `Out of loops: ${e.locked.length} of ${e.groove.notes.length} locked` : 'Nice groove!'

function piMood(e: Engine): Mood {
  if (e.phase === 'count') return 'ready'
  if (e.phase === 'listen') return 'memorize'
  if (e.phase === 'play') return 'focus'
  if (e.phase === 'win') return 'party'
  if (e.phase === 'done') return e.wonLoop === null ? 'encourage' : 'proud'
  return 'idle'
}

/** The loop counter: three dots, filled as loops pass. */
function Loops({ e }: { e: Engine }) {
  const live = e.phase === 'play'
  return (
    <div className="flex items-center gap-1.5" aria-label={live ? `Loop ${e.loop} of ${MAX_LOOPS}` : undefined}>
      {Array.from({ length: MAX_LOOPS }, (_, i) => {
        const used = e.phase === 'done' || e.phase === 'win' ? i <= (e.wonLoop ?? MAX_LOOPS - 1) : live && i < e.loop
        const now = live && i === e.loop - 1
        return <motion.span key={i} animate={{ scale: now ? 1.25 : 1 }} className="h-3 w-3 rounded-full"
          style={{ background: used ? 'var(--color-violet)' : 'var(--color-line)' }} />
      })}
    </div>
  )
}

/** Notes locked out of total, as little bell dots. */
function Tally({ e }: { e: Engine }) {
  return (
    <div className="flex items-center gap-1">
      {e.groove.notes.map((n, i) => {
        const got = e.locked.includes(i)
        return <motion.span key={i} animate={{ scale: got ? [1.6, 1] : 1 }} transition={{ duration: 0.25 }} className="h-2.5 w-2.5 rounded-full"
          style={{ background: got ? PALETTE[BELL_TONES[n.bell]][0] : 'var(--color-line)' }} />
      })}
    </div>
  )
}

function Grade({ e }: { e: Engine }) {
  return (
    <div className="h-7 text-center">
      <AnimatePresence mode="popLayout">
        {e.lastGrade && e.phase === 'play' && (
          <motion.span key={e.lastGrade.n} initial={{ y: 8, opacity: 0, scale: 0.8 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 26 }}
            className="inline-block font-display text-lg font-bold" style={{ color: /Locked|Spot/.test(e.lastGrade.text) ? 'var(--color-mint-d)' : 'var(--color-bad)' }}>
            {e.lastGrade.text}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

/** A visible beat for sound-off play: the step dots under every look; downbeats are bigger. */
function BeatDots({ e }: { e: Engine }) {
  const live = e.phase !== 'ready' && e.phase !== 'done'
  const k = live ? ((Math.floor(e.pos) % STEPS) + STEPS) % STEPS : -1
  return (
    <div className="flex items-center justify-center gap-2" aria-hidden="true">
      {Array.from({ length: STEPS }, (_, i) => (
        <motion.span key={i} animate={{ scale: i === k ? 1.5 : 1, opacity: i === k ? 1 : 0.45 }} transition={{ duration: 0.08 }}
          className="rounded-full bg-ink" style={{ width: DOWN.includes(i) ? 10 : 6, height: DOWN.includes(i) ? 10 : 6 }} />
      ))}
    </div>
  )
}

// ---------- Look A: Handbells ----------
function BellShape({ tone, kind, n, size = 64 }: { tone: Tone; kind: Ring['kind']; n: number; size?: number }) {
  const reduce = useReducedMotion()
  const [face, side] = kind === 'slip' && n > 0 ? PALETTE.coral : PALETTE[tone]
  const swing = kind === 'slip' ? [0, -4, 4, -2, 0] : kind === 'lock' ? [0, -24, 18, -8, 0] : [0, -16, 12, -5, 0]
  return (
    <motion.svg key={n} width={size} height={size * 1.15} viewBox="0 0 40 46" aria-hidden="true"
      style={{ transformOrigin: '50% 8%', overflow: 'visible' }}
      initial={false} animate={reduce || n === 0 ? { filter: n ? ['brightness(1.35)', 'brightness(1)'] : 'brightness(1)' } : { rotate: swing }}
      transition={{ duration: kind === 'slip' ? 0.25 : 0.55, ease: 'easeOut' }}>
      <rect x="17" y="0" width="6" height="7" rx="3" fill={side} />
      <path d="M20 5 C11 5 9 15 9 25 L5 34 Q5 37 8 37 H32 Q35 37 35 34 L31 25 C31 15 29 5 20 5 Z" fill={face} stroke={side} strokeWidth="2" />
      <path d="M14 13 Q16 9 20 8.5" stroke="white" strokeOpacity="0.6" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <motion.circle cx="20" cy="40" r="4" fill={side}
        animate={n && !reduce && kind !== 'slip' ? { cx: [20, 13, 27, 20] } : undefined} transition={{ duration: 0.45 }} />
      {kind === 'lock' && n > 0 && <motion.circle cx="20" cy="22" r="6" fill="none" stroke="white" strokeWidth="2"
        initial={{ r: 6, opacity: 1 }} animate={{ r: 26, opacity: 0 }} transition={{ duration: 0.5 }} />}
    </motion.svg>
  )
}

function LookBells({ e }: { e: Engine }) {
  const live = e.phase !== 'ready' && e.phase !== 'done'
  const x = (k: number) => 8 + (k / STEPS) * 84
  const head = live ? (((e.pos % STEPS) + STEPS) % STEPS) : -1
  const shown = (i: number) => e.phase === 'win' || e.phase === 'done' ? true : e.locked.includes(i)
  return (
    <Card className="!p-4">
      {/* the beam */}
      <div className="relative mx-auto mb-1 h-3 rounded-full" style={{ background: PALETTE.orange[1] }} />
      <div className="flex justify-around">
        {Array.from({ length: e.groove.bells }, (_, b) => (
          <motion.button key={b} type="button" onPointerDown={() => e.tap(b)} whileTap={{ scale: 0.94 }}
            aria-label={`Bell ${b + 1}`} className="flex flex-col items-center rounded-2xl pb-1 pt-0 outline-offset-4">
            <div className="h-4 w-1 rounded-full" style={{ background: PALETTE.orange[1] }} />
            <BellShape tone={BELL_TONES[b]} kind={e.rings[b].kind} n={e.rings[b].n} size={e.groove.bells > 4 ? 52 : 62} />
            <span className="mt-1 font-display text-xs font-bold text-muted">{KEYS[b]}</span>
          </motion.button>
        ))}
      </div>
      {/* the beat strip: a playhead sweeps it; Pi's notes flash and fade; yours stay once locked */}
      <div className="relative mt-3 h-16 rounded-2xl bg-soft">
        {Array.from({ length: STEPS }, (_, k) => (
          <div key={k} className="absolute top-2 bottom-2 w-px" style={{ left: `${x(k)}%`, background: 'var(--color-line)', width: DOWN.includes(k) ? 3 : 1 }} />
        ))}
        {live && <div className="absolute top-1 bottom-1 w-1.5 rounded-full bg-violet" style={{ left: `calc(${x(head)}% - 3px)` }} />}
        <AnimatePresence>
          {e.flashes.map(f => (
            <motion.span key={f.id} initial={{ scale: 0, opacity: 1 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, scale: 0.6 }}
              className="absolute h-5 w-5 rounded-full" style={{ left: `calc(${x(f.step)}% - 10px)`, top: 8 + f.bell * (40 / e.groove.bells), background: PALETTE[BELL_TONES[f.bell]][0] }} />
          ))}
        </AnimatePresence>
        {e.groove.notes.map((n, i) => shown(i) && (
          <motion.span key={i} initial={{ scale: 0, y: -24 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
            className="absolute h-5 w-5 rounded-full border-2 border-white" style={{ left: `calc(${x(n.step)}% - 10px)`, top: 8 + n.bell * (40 / e.groove.bells), background: PALETTE[BELL_TONES[n.bell]][0], boxShadow: `0 2px 0 ${PALETTE[BELL_TONES[n.bell]][1]}` }} />
        ))}
      </div>
    </Card>
  )
}

// ---------- Look B: Beat wheel ----------
function LookWheel({ e }: { e: Engine }) {
  const reduce = useReducedMotion()
  const live = e.phase !== 'ready' && e.phase !== 'done'
  const R = 112, C = 130
  const ang = (k: number) => (-90 + (k / STEPS) * 360) * (Math.PI / 180)
  const lane = (b: number) => 50 + (b * 56) / Math.max(1, e.groove.bells - 1)
  const pt = (k: number, r: number) => [C + r * Math.cos(ang(k)), C + r * Math.sin(ang(k))] as const
  const handDeg = live ? (-90 + (((e.pos % STEPS) + STEPS) % STEPS) / STEPS * 360) : -90
  const shown = (i: number) => e.phase === 'win' || e.phase === 'done' ? true : e.locked.includes(i)
  return (
    <Card className="!p-4">
      <svg viewBox="0 0 260 260" className="mx-auto block w-full max-w-[300px]" aria-hidden="true">
        <circle cx={C} cy={C} r={R + 10} fill="#2a1f5c" />
        <circle cx={C} cy={C} r={R} fill="#352a6e" />
        {Array.from({ length: e.groove.bells }, (_, b) => (
          <circle key={b} cx={C} cy={C} r={lane(b)} fill="none" stroke={PALETTE[BELL_TONES[b]][0]} strokeOpacity="0.22" strokeWidth="2" strokeDasharray="2 5" />
        ))}
        {Array.from({ length: STEPS }, (_, k) => {
          const [x1, y1] = pt(k, R - 4), [x2, y2] = pt(k, R + 6)
          return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} stroke="white" strokeOpacity={DOWN.includes(k) ? 0.9 : 0.35} strokeWidth={DOWN.includes(k) ? 4 : 2} strokeLinecap="round" />
        })}
        {/* Pi's pegs flash in as it plays them, then fade */}
        <AnimatePresence>
          {e.flashes.map(f => {
            const [x, y] = pt(f.step, lane(f.bell))
            return <motion.circle key={f.id} cx={x} cy={y} initial={{ r: 0, opacity: 1 }} animate={{ r: 11 }} exit={{ opacity: 0 }} fill={PALETTE[BELL_TONES[f.bell]][0]} />
          })}
        </AnimatePresence>
        {/* the pegs you've locked stay on the wheel and get plucked by the hand */}
        {e.groove.notes.map((n, i) => {
          if (!shown(i)) return null
          const [x, y] = pt(n.step, lane(n.bell))
          return <motion.g key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}>
            <circle cx={x} cy={y + 2} r={10} fill={PALETTE[BELL_TONES[n.bell]][1]} />
            <circle cx={x} cy={y} r={10} fill={PALETTE[BELL_TONES[n.bell]][0]} stroke="white" strokeWidth="2" />
          </motion.g>
        })}
        {/* the hand */}
        <g transform={`rotate(${handDeg + 90} ${C} ${C})`}>
          <line x1={C} y1={C} x2={C} y2={C - R + 2} stroke="#ffc83d" strokeWidth="5" strokeLinecap="round" />
          <circle cx={C} cy={C - R + 2} r={6} fill="#ffc83d" />
        </g>
        <circle cx={C} cy={C} r={20} fill="#ffc83d" stroke="#d99a00" strokeWidth="3" />
        <text x={C} y={C + 6} textAnchor="middle" className="font-display" fontSize="17" fontWeight={700} fill="#4a2c00">{live && e.phase === 'play' ? e.loop : '♪'}</text>
      </svg>
      <div className="mt-3 flex justify-center gap-2">
        {Array.from({ length: e.groove.bells }, (_, b) => {
          const [face, side, text] = e.rings[b].kind === 'slip' && e.rings[b].n ? PALETTE.coral : PALETTE[BELL_TONES[b]]
          return (
            <motion.button key={`${b}-${e.rings[b].n}`} type="button" onPointerDown={() => e.tap(b)} aria-label={`Bell ${b + 1}`}
              initial={false} animate={e.rings[b].n && !reduce ? { y: [0, 4, 0], scale: e.rings[b].kind === 'lock' ? [1, 1.15, 1] : 1 } : undefined}
              transition={{ duration: 0.2 }}
              className="grid h-14 w-14 place-items-center rounded-full font-display text-lg font-bold"
              style={{ background: face, color: text, boxShadow: `0 5px 0 ${side}` }}>
              {KEYS[b]}
            </motion.button>
          )
        })}
      </div>
    </Card>
  )
}

// ---------- Look C: Birds on a wire ----------
function Bird({ tone, size, sing, slip, flip }: { tone: Tone; size: number; sing?: number; slip?: boolean; flip?: boolean }) {
  const reduce = useReducedMotion()
  const [face, side] = slip ? PALETTE.coral : PALETTE[tone]
  return (
    <motion.svg key={sing} width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" style={{ overflow: 'visible', scaleX: flip ? -1 : 1 }}
      initial={false} animate={sing && !reduce ? (slip ? { x: [0, -3, 3, 0] } : { y: [0, -10, 0], scaleY: [1, 1.08, 0.92, 1] }) : undefined}
      transition={{ duration: 0.35 }}>
      <ellipse cx="20" cy="24" rx="15" ry="13" fill={face} stroke={side} strokeWidth="2" />
      <path d="M7 22 Q2 28 8 31" fill={side} />
      <circle cx="25" cy="19" r="2.6" fill="#2a1f5c" />
      <circle cx="26" cy="18" r="0.9" fill="white" />
      {/* beak: opens when singing */}
      <motion.path d="M33 21 L40 23 L33 25 Z" fill="#ffa76b" animate={sing && !reduce && !slip ? { d: ['M33 21 L40 23 L33 25 Z', 'M33 19 L40 20 L34 23 L40 27 L33 26 Z', 'M33 21 L40 23 L33 25 Z'] } : undefined} transition={{ duration: 0.3 }} />
      <path d="M15 37 v3 M22 37 v3" stroke="#d6702e" strokeWidth="2" strokeLinecap="round" />
      {sing && !slip && <motion.text x="34" y="10" fontSize="10" fill={side} initial={{ opacity: 1, y: 10 }} animate={{ opacity: 0, y: -2 }} transition={{ duration: 0.6 }}>♪</motion.text>}
    </motion.svg>
  )
}

function LookBirds({ e }: { e: Engine }) {
  const live = e.phase !== 'ready' && e.phase !== 'done'
  const x = (k: number) => 22 + (k / STEPS) * 296
  const head = live ? (((e.pos % STEPS) + STEPS) % STEPS) : 0
  const shown = (i: number) => e.phase === 'win' || e.phase === 'done' ? true : e.locked.includes(i)
  const sag = (px: number) => 46 + 10 * Math.sin((Math.PI * (px - 10)) / 320)
  return (
    <Card className="!p-4" tone="sky">
      <svg viewBox="0 0 340 92" className="block w-full" aria-hidden="true">
        <path d="M10 46 Q170 66 330 46" fill="none" stroke="#2a1f5c" strokeWidth="2.5" />
        {Array.from({ length: STEPS }, (_, k) => (
          <circle key={k} cx={x(k)} cy={sag(x(k))} r={DOWN.includes(k) ? 3.5 : 2} fill="#2a1f5c" />
        ))}
        {live && <motion.circle cx={x(head)} cy={sag(x(head))} r={7} fill="#ffc83d" opacity={0.9} transition={{ duration: 0 }} />}
        <AnimatePresence>
          {e.flashes.map(f => (
            <motion.g key={f.id} initial={{ opacity: 0, y: -18 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -18 }}>
              <foreignObject x={x(f.step) - 13} y={sag(x(f.step)) - 25} width="26" height="26"><Bird tone={BELL_TONES[f.bell]} size={26} /></foreignObject>
            </motion.g>
          ))}
        </AnimatePresence>
        {e.groove.notes.map((n, i) => shown(i) && (
          <motion.g key={i} initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }}>
            <foreignObject x={x(n.step) - 13} y={sag(x(n.step)) - 25} width="26" height="26"><Bird tone={BELL_TONES[n.bell]} size={26} sing={e.rings[n.bell].kind === 'along' ? e.rings[n.bell].n : 0} /></foreignObject>
          </motion.g>
        ))}
      </svg>
      {/* the singers on the branch: tap one to make it sing */}
      <div className="relative mt-2">
        <div className="absolute inset-x-2 bottom-3 h-3 rounded-full" style={{ background: '#8a5a2b' }} />
        <div className="relative flex justify-around">
          {Array.from({ length: e.groove.bells }, (_, b) => (
            <motion.button key={b} type="button" onPointerDown={() => e.tap(b)} whileTap={{ scale: 0.92 }} aria-label={`Bird ${b + 1}`}
              className="flex flex-col items-center rounded-2xl pb-4">
              <Bird tone={BELL_TONES[b]} size={e.groove.bells > 4 ? 50 : 58} sing={e.rings[b].n} slip={e.rings[b].kind === 'slip'} flip={b % 2 === 1} />
            </motion.button>
          ))}
        </div>
      </div>
    </Card>
  )
}

// ---------- the page ----------
type Look = 'A' | 'B' | 'C'
const LOOKS: { v: Look; label: string }[] = [{ v: 'A', label: 'Handbells' }, { v: 'B', label: 'Beat wheel' }, { v: 'C', label: 'Birds' }]

function Result({ e, onAgain, onNew }: { e: Engine; onAgain: () => void; onNew: () => void }) {
  const stars = starsFor(e)
  return (
    <motion.div initial={{ y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-4">
      <Card className="text-center">
        <div className="mb-1 flex justify-center gap-1 text-3xl">
          {[0, 1, 2].map(i => <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.15 * i, type: 'spring', stiffness: 500, damping: 14 }}
            style={{ color: i < stars ? 'var(--color-sun)' : 'var(--color-line)' }}>★</motion.span>)}
        </div>
        <p className="font-display text-xl font-bold">
          {e.wonLoop === null ? `${e.locked.length} of ${e.groove.notes.length} notes locked` : `All ${e.groove.notes.length} notes in loop ${e.wonLoop + 1}`}
        </p>
        <p className="font-semibold text-muted">{e.slips === 0 ? 'No slips' : `${e.slips} slip${e.slips > 1 ? 's' : ''}`}</p>
        <div className="mt-3 flex justify-center gap-2">
          <Btn tone="white" onClick={onAgain}>Same groove</Btn>
          <Btn tone="mint" onClick={onNew}>New groove</Btn>
        </div>
      </Card>
    </motion.div>
  )
}

function Moments({ e }: { e: Engine }) {
  const b = e.groove.bells
  const items: [string, () => void][] = [
    ['Each bell', () => { for (let i = 0; i < b; i++) setTimeout(() => { snd.bell(i); e.ring(i, 'pi') }, i * 260) }],
    ['Tick', () => { snd.tick(true); setTimeout(() => snd.tick(false), 300) }],
    ['Lock', () => { snd.bell(1, true); snd.lock(); e.ring(1, 'lock') }],
    ['Slip', () => { snd.slip(); e.ring(0, 'slip') }],
    ['New loop', () => snd.lap()],
    ['Full groove', () => snd.full(b)],
    ['Out of loops', () => snd.out()],
  ]
  return (
    <div className="mt-5">
      <p className="mb-2 text-sm font-extrabold text-muted">Moments and proposed sounds</p>
      <div className="flex flex-wrap gap-2">{items.map(([l, f]) => <Chip key={l} on={false} onClick={f}>{l}</Chip>)}</div>
    </div>
  )
}

export default function ChimeProto() {
  const [look, setLook] = useState<Look>('B')
  const [level, setLevel] = useState<Level>('Learn')
  const [pick, setPick] = useState(0)
  const [mute, setMute] = useState(false)
  const groove = GROOVES[level][pick % GROOVES[level].length]
  const e = useEngine(groove)
  muted = mute

  useEffect(() => {
    const down = (ev: KeyboardEvent) => { const i = KEYS.indexOf(ev.key); if (i >= 0 && !ev.repeat) e.tap(i) }
    window.addEventListener('keydown', down)
    return () => window.removeEventListener('keydown', down)
  }, [e])

  const Board: Record<Look, (p: { e: Engine }) => ReactNode> = { A: LookBells, B: LookWheel, C: LookBirds }
  const View = Board[look]
  const running = e.phase !== 'ready' && e.phase !== 'done'

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Chime" sub="Hear Pi's groove, play it back on the beat" back="/lab" />
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented value={look} onChange={setLook} options={LOOKS} />
        <Segmented value={level} onChange={v => { setLevel(v); setPick(0) }} options={(['Learn', 'Easy', 'Hard'] as Level[]).map(v => ({ v, label: v }))} />
      </div>

      <div className="mb-2 flex items-center gap-3">
        <Mascot mood={piMood(e)} size={64} play={e.locked.length} rest={e.phase === 'play' ? 'focus' : 'idle'} />
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-bold leading-tight">{phaseLine(e)}</p>
          <div className="mt-1 flex items-center gap-3"><Loops e={e} /><Tally e={e} /></div>
        </div>
      </div>

      <View e={e} />
      <div className="mt-3"><BeatDots e={e} /></div>
      <Grade e={e} />

      {e.phase === 'done'
        ? <Result e={e} onAgain={e.start} onNew={() => setPick(p => p + 1)} />
        : <div className="mt-2 flex justify-center gap-2">
            <Btn tone="violet" onClick={e.start} disabled={running}>{e.phase === 'ready' ? 'Play' : 'Playing…'}</Btn>
            {running && <Btn tone="white" onClick={e.reset}>Stop</Btn>}
          </div>}

      <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm font-semibold text-muted">
        <Chip on={mute} onClick={() => setMute(m => !m)}>{mute ? 'Sound off (beat shown)' : 'Try with sound off'}</Chip>
        <span>Keys 1 to {groove.bells} ring the bells.</span>
      </div>

      <Moments e={e} />
    </div>
  )
}
