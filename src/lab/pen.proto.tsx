import { AnimatePresence, motion, useAnimationControls } from 'motion/react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import confetti from 'canvas-confetti'
import { Btn, Card, Chip, CountUp, PageTitle, PALETTE, Ring, Segmented, Tile, type Tone } from '../components/ui'
import Mascot, { type Mood } from '../components/Mascot'
import { Icon } from '../components/icons'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Pen tracing: three design directions for /prototype-mode.
 *
 *   A. Pen answers: write the answer on an ink pad instead of the keypad, in the
 *      normal answer loop. Needs a handwriting reader (a tiny $P point-cloud
 *      matcher lives at the bottom of this file).
 *   B. Sum Trail: the pen is the game. Draw one line through touching number
 *      bubbles that add up to the target. No reader needed, only hit-testing.
 *   C. Trace Dojo: trace a numeral over a guide that fades level by level,
 *      scored by how closely the ink follows it.
 *
 * Throwaway: fake data only, nothing is stored or rewarded. Delete this file
 * once the chosen mode is built.
 */

// ---------------------------------------------------------------------------
// Proposed sounds, in the same synthesized style as src/lib/sound.ts.
// They would move into `sfx` only when the mode is built.
// ---------------------------------------------------------------------------
let actx: AudioContext | null = null
const ac = () => (actx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
const soundOn = () => { try { return getData().sound && typeof window !== 'undefined' } catch { return false } }

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  const c = ac()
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

/** A short burst of filtered noise: the only new building block (oscillators can't scratch). */
function hiss(dur: number, freq: number, vol: number) {
  const c = ac()
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * dur), c.sampleRate)
  const ch = buf.getChannelData(0)
  for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1
  const src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  src.buffer = buf
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 1.4
  g.gain.setValueAtTime(0.0001, c.currentTime)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + 0.008)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur)
  src.connect(f).connect(g).connect(c.destination)
  src.start()
}

const penSfx = {
  /** Soft pencil scratch while ink moves, throttled so it never becomes a drone. */
  scratch() { if (!soundOn()) return; hiss(0.05, 2400 + Math.random() * 900, 0.05) },
  /** Sum Trail: each bubble the line joins plinks a step higher, so a chain sounds like it is climbing. */
  plink(step = 0) { if (!soundOn()) return; tone(392 * Math.pow(2, (Math.min(step, 10) * 2) / 12), 0, 0.09, 'triangle', 0.1) },
  /** Sum Trail: lifting before the target. The line slides back with a falling bloop (not a fail). */
  retract() { if (!soundOn()) return; tone(620, 0, 0.14, 'sine', 0.1, 300) },
  /** Pen answers / Trace Dojo: ink turning into a typed digit. A tiny two-note tick, quieter than tap. */
  settle() { if (!soundOn()) return; tone(1320, 0, 0.04, 'sine', 0.05); tone(1760, 0.03, 0.05, 'sine', 0.04) },
}

// ---------------------------------------------------------------------------
// Ink input: one canvas, pointer events, so mouse, finger and stylus all work.
// ---------------------------------------------------------------------------
interface InkPt { x: number; y: number; p: number }
interface Stroke { pts: InkPt[]; pen: boolean }
interface InkInfo { type: string; pressure: number; palm: boolean }

const cssVar = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback

function useInk({ onStrokeEnd, onPoint }: { onStrokeEnd?: (all: Stroke[]) => void; onPoint?: (p: InkPt) => void } = {}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const strokes = useRef<Stroke[]>([])
  const live = useRef<Stroke | null>(null)
  const active = useRef<number | null>(null)
  const penSeen = useRef(false)
  const travel = useRef({ d: 0, t: 0 })
  const [info, setInfo] = useState<InkInfo>({ type: 'none', pressure: 0, palm: false })
  const [count, setCount] = useState(0)
  const cb = useRef({ onStrokeEnd, onPoint })
  cb.current = { onStrokeEnd, onPoint }

  const draw = useCallback(() => {
    const c = canvas.current
    if (!c) return
    const g = c.getContext('2d')
    if (!g) return
    const dpr = window.devicePixelRatio || 1
    const { width, height } = c.getBoundingClientRect()
    if (c.width !== Math.round(width * dpr) || c.height !== Math.round(height * dpr)) { c.width = Math.round(width * dpr); c.height = Math.round(height * dpr) }
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, width, height)
    g.lineCap = 'round'; g.lineJoin = 'round'
    const ink = cssVar('--color-ink', '#2a1f5c')
    const all = live.current ? [...strokes.current, live.current] : strokes.current
    for (const s of all) {
      // The stroke being written glows violet; it settles to ink when the pen lifts.
      g.strokeStyle = s === live.current ? '#7b61ff' : ink
      if (s.pts.length === 1) { g.fillStyle = g.strokeStyle; g.beginPath(); g.arc(s.pts[0].x, s.pts[0].y, 3.5, 0, Math.PI * 2); g.fill(); continue }
      for (let i = 1; i < s.pts.length; i++) {
        const a = s.pts[i - 1], b = s.pts[i]
        g.lineWidth = s.pen ? 3 + b.p * 7 : 6.5 // stylus pressure sets the width; mouse and finger stay even
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke()
      }
    }
  }, [])

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ro = new ResizeObserver(draw)
    ro.observe(c)
    const mo = new MutationObserver(draw) // theme switch changes --color-ink
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
    return () => { ro.disconnect(); mo.disconnect() }
  }, [draw])

  const at = (e: { clientX: number; clientY: number; pressure: number }): InkPt => {
    const r = canvas.current!.getBoundingClientRect()
    return { x: e.clientX - r.left, y: e.clientY - r.top, p: e.pressure || 0.5 }
  }

  const handlers = {
    onPointerDown(e: ReactPointerEvent<HTMLCanvasElement>) {
      if (e.pointerType === 'pen') penSeen.current = true
      // Palm rejection: once a stylus has been seen, touches are ignored, so a resting hand draws nothing.
      if (e.pointerType === 'touch' && penSeen.current) { setInfo(i => ({ ...i, palm: true })); return }
      if (active.current !== null) return // one pen at a time
      e.preventDefault()
      active.current = e.pointerId
      e.currentTarget.setPointerCapture(e.pointerId)
      const p = at(e)
      live.current = { pts: [p], pen: e.pointerType === 'pen' }
      travel.current = { d: 0, t: performance.now() }
      setInfo({ type: e.pointerType, pressure: e.pressure, palm: penSeen.current })
      cb.current.onPoint?.(p)
      draw()
    },
    onPointerMove(e: ReactPointerEvent<HTMLCanvasElement>) {
      if (e.pointerId !== active.current || !live.current) return
      // Coalesced events keep fast stylus strokes smooth (the browser batches them per frame).
      const evs = e.nativeEvent.getCoalescedEvents?.() ?? []
      for (const ev of evs.length ? evs : [e.nativeEvent]) {
        const p = at(ev), last = live.current.pts[live.current.pts.length - 1]
        travel.current.d += Math.hypot(p.x - last.x, p.y - last.y)
        live.current.pts.push(p)
        cb.current.onPoint?.(p)
      }
      const now = performance.now()
      if (travel.current.d > 26 && now - travel.current.t > 70) { penSfx.scratch(); travel.current = { d: 0, t: now } }
      if (e.pointerType === 'pen') setInfo(i => ({ ...i, pressure: e.pressure }))
      draw()
    },
    onPointerUp(e: ReactPointerEvent<HTMLCanvasElement>) {
      if (e.pointerId !== active.current || !live.current) return
      active.current = null
      strokes.current.push(live.current)
      live.current = null
      draw()
      setCount(strokes.current.length)
      cb.current.onStrokeEnd?.(strokes.current)
    },
  }
  const clear = useCallback(() => { strokes.current = []; live.current = null; active.current = null; setCount(0); draw() }, [draw])

  return { canvas, handlers: { ...handlers, onPointerCancel: handlers.onPointerUp }, info, count, strokes, clear }
}

function PointerChip({ info }: { info: InkInfo }) {
  const label = info.type === 'none' ? 'Draw to test input' : info.type === 'pen' ? `Stylus · pressure ${info.pressure.toFixed(2)}` : info.type === 'touch' ? 'Finger' : 'Mouse'
  return (
    <div className="flex flex-wrap items-center justify-center gap-2 text-xs font-extrabold">
      <span className="rounded-full bg-card px-3 py-1 text-muted shadow-[0_3px_0_var(--color-side)]">{label}</span>
      {info.palm && <span className="rounded-full bg-mint-l px-3 py-1 text-mint-d">Palm rejection on</span>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Shared prototype bits
// ---------------------------------------------------------------------------
const PenIcon = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M14.5 4.5l5 5L9 20H4v-5zM12.5 6.5l5 5" />
  </svg>
)
const TrailIcon = ({ size = 22 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 5a2 2 0 1 0 0 .1M12 12a2 2 0 1 0 0 .1M19 5a2 2 0 1 0 0 .1M19 19a2 2 0 1 0 0 .1M6.5 6.5l4 4M13.5 10.5l4-4M13.5 13.5l4 4" />
  </svg>
)
const mult = (run: number) => (run >= 10 ? 4 : run >= 6 ? 3 : run >= 3 ? 2 : 1)
const party = (m: number) => confetti({ particleCount: 40 + 20 * m, spread: 70, origin: { y: 0.45 }, colors: ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493', '#7b61ff'], scalar: 0.9, disableForReducedMotion: true })

type Screen = 'setup' | 'play' | 'results' | 'home'
const SCREENS: { v: Screen; label: string }[] = [{ v: 'setup', label: 'Setup' }, { v: 'play', label: 'Play' }, { v: 'results', label: 'Results' }, { v: 'home', label: 'Home card' }]

function Moments({ items }: { items: { label: string; on: () => void; tone?: Tone }[] }) {
  return (
    <div className="mt-6 rounded-3xl border-2 border-dashed border-line p-3">
      <div className="mb-2 text-center text-xs font-extrabold tracking-widest text-lilac-d">TRY EACH MOMENT</div>
      <div className="flex flex-wrap justify-center gap-2">
        {items.map(i => <Btn key={i.label} tone={i.tone ?? 'white'} depth={4} silent className="px-3 py-2 text-sm" onClick={i.on}>{i.label}</Btn>)}
      </div>
    </div>
  )
}

/** The Drill top bar: quit, progress (turns coral when time is low), XP. */
function TopBar({ progress, low, xp }: { progress: number; low: boolean; xp: number }) {
  return (
    <div className="flex items-center gap-3">
      <span className="grid size-11 place-items-center rounded-xl text-lilac-d"><Icon name="x" size={24} weight={3} /></span>
      <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line">
        <motion.div className="h-full rounded-full" animate={{ width: `${Math.max(progress, 0.02) * 100}%`, backgroundColor: low ? '#ff6b6b' : '#22c493' }}
          style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
      </div>
      <div className="num flex items-center gap-1 text-lg font-bold text-sun-d">
        <Icon name="star" size={20} fill="currentColor" weight={0} />
        <motion.span key={xp} initial={{ scale: 1.4 }} animate={{ scale: 1 }}>{xp}</motion.span>
      </div>
    </div>
  )
}

function Chips({ seconds, low, run }: { seconds: number; low: boolean; run: number }) {
  const m = mult(run)
  return (
    <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-sm font-extrabold">
      <motion.span animate={low ? { scale: [1, 1.12, 1] } : { scale: 1 }} transition={low ? { duration: 0.6, repeat: Infinity } : undefined}
        className={`num rounded-full px-3 py-1 ${low ? 'bg-coral-l text-bad' : 'bg-[light-dark(#fff3d1,#3a2d0d)] text-[light-dark(#8a5a00,#ffd36b)]'}`}>{seconds}s</motion.span>
      <AnimatePresence mode="popLayout">
        {run > 0 && (
          <motion.span key={m} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
            className="flex items-center gap-1 rounded-full bg-[light-dark(#ffe3d1,#3d2112)] px-3 py-1 text-[light-dark(#b8460c,#ffa76b)]">
            <Icon name="flame" size={15} />{run} in a row{m > 1 && <span className="ml-1 rounded-full bg-[#d6702e] px-1.5 text-white">x{m}</span>}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

function Burst({ value }: { value: number | null }) {
  return (
    <AnimatePresence>
      {value && (
        <motion.div initial={{ scale: 0.3, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 1.6, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 400, damping: 14 }} className="pointer-events-none absolute inset-x-0 -top-12 z-20 flex justify-center" aria-hidden="true">
          <div className="font-display text-4xl font-bold text-orange drop-shadow-[0_4px_0_#d6702e]" style={{ WebkitTextStroke: '2px white' }}>COMBO x{value}!</div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

interface Floater { id: number; text: string; color: string }
function useFloaters() {
  const [list, setList] = useState<Floater[]>([])
  const n = useRef(0)
  const add = (text: string, color: string) => {
    const id = ++n.current
    setList(f => [...f, { id, text, color }])
    setTimeout(() => setList(f => f.filter(x => x.id !== id)), 900)
  }
  const view = (
    <div className="pointer-events-none absolute inset-x-0 top-6" aria-hidden="true">
      <AnimatePresence>
        {list.map(f => (
          <motion.div key={f.id} initial={{ y: 10, opacity: 0, scale: 0.6 }} animate={{ y: -50, opacity: [0, 1, 1, 0], scale: 1.1 }} exit={{ opacity: 0 }}
            transition={{ duration: 0.9, ease: 'easeOut' }} className="num absolute right-6 text-3xl font-bold" style={{ color: f.color }}>{f.text}</motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
  return { add, view }
}

function MockResults({ headline, sub, tiles, mood = 'cheer' }: { headline: string; sub: string; tiles: [string, Tone, number][]; mood?: Mood }) {
  return (
    <div className="text-center">
      <div className="flex justify-center"><Mascot mood={mood} size={120} /></div>
      <div className="mt-2 text-xs font-extrabold tracking-widest text-lilac-d">ROUND OVER</div>
      <div className="font-display text-4xl font-bold">{headline}</div>
      <p className="mt-1 font-semibold text-muted">{sub}</p>
      <div className="mt-5 grid grid-cols-3 gap-3">
        {tiles.map(([label, tone, v]) => <Tile key={label} label={label} tone={tone}><CountUp to={v} /></Tile>)}
      </div>
      <div className="mt-6 grid gap-3"><Btn tone="mint" className="py-4 text-xl">PLAY AGAIN</Btn><Btn tone="white">Home</Btn></div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// A. Pen answers
// ---------------------------------------------------------------------------
const PROBLEMS = [{ text: '7 × 8', answer: 56 }, { text: '48 + 27', answer: 75 }, { text: '9 × 6', answer: 54 }, { text: '91 − 38', answer: 53 }, { text: '12 × 4', answer: 48 }, { text: '63 ÷ 7', answer: 9 }]

function PenPad({ answer, onRight, onWrongRead, keys }: { answer: number; onRight: () => void; onWrongRead: (read: string) => void; keys: boolean }) {
  const [read, setRead] = useState<{ d: string; score: number }[]>([])
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ink = useInk({
    onStrokeEnd: all => {
      if (timer.current) clearTimeout(timer.current)
      // Read after a short pause, so a two-stroke 4 or 7 isn't read halfway.
      timer.current = setTimeout(() => {
        const r = readNumber(all)
        setRead(r)
        if (r.length) penSfx.settle()
        if (r.length && r.every(x => x.score >= MIN_SCORE) && Number(r.map(x => x.d).join('')) === answer) onRight()
      }, 380)
    },
  })
  const { clear } = ink
  useEffect(() => { clear(); setRead([]) }, [answer, clear])
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  const text = read.map(x => (x.score >= MIN_SCORE ? x.d : '?')).join('')

  if (keys) return <div className="mt-5 grid grid-cols-3 gap-2.5">{['1', '2', '3', '4', '5', '6', '7', '8', '9', 'Pen', '0', '⌫'].map(k => (
    <div key={k} className="grid h-14 place-items-center rounded-2xl border-2 border-line bg-card font-display text-2xl font-semibold text-ink shadow-[0_4px_0_var(--color-side)]">{k === 'Pen' ? <span className="flex items-center gap-1 text-base text-muted"><PenIcon size={18} />Pen</span> : k}</div>
  ))}</div>

  return (
    <div className="mt-5">
      <div className="relative h-60 overflow-hidden rounded-3xl border-2 border-line bg-card shadow-[0_5px_0_var(--color-side)]">
        <div className="pointer-events-none absolute inset-x-6 bottom-12 border-b-[3px] border-dashed border-line" aria-hidden="true" />
        {ink.count === 0 && <div className="pointer-events-none absolute inset-0 grid place-items-center font-display text-lg font-semibold text-lilac">Write the answer here</div>}
        <canvas ref={ink.canvas} {...ink.handlers} className="absolute inset-0 size-full cursor-crosshair touch-none" aria-label="Ink pad: write your answer" />
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Btn tone="white" depth={4} className="flex-1 py-2.5 text-base" onClick={() => { clear(); setRead([]) }}>Clear</Btn>
        <Btn tone="white" depth={4} className="flex-1 py-2.5 text-base" onClick={() => onWrongRead(text)}>Check</Btn>
      </div>
      <div className="mt-3"><PointerChip info={ink.info} /></div>
      <p className="mt-2 text-center text-xs font-bold text-muted">
        {read.length ? <>I read <span className="num text-ink">{text}</span> ({read.map(x => `${x.d} ${Math.round(x.score * 100)}%`).join(', ')})</> : 'Right answers score on their own · Check marks a miss · Keys stay as a fallback'}
      </p>
    </div>
  )
}

/** The answer box fills with the digits the reader saw, each one springing in as the ink "settles". */
function ReadSlot({ text }: { text: string }) {
  return (
    <span className="inline-flex">
      <AnimatePresence initial={false}>
        {text.split('').map((d, i) => (
          <motion.span key={`${i}-${d}`} initial={{ scale: 0.3, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}>{d}</motion.span>
        ))}
      </AnimatePresence>
    </span>
  )
}

function DirectionA({ screen }: { screen: Screen }) {
  const [i, setI] = useState(0)
  const [run, setRun] = useState(0)
  const [xp, setXp] = useState(0)
  const [low, setLow] = useState(false)
  const [mood, setMood] = useState<Mood>('happy')
  const [burst, setBurst] = useState<number | null>(null)
  const [miss, setMiss] = useState<string | null>(null)
  const [keys, setKeys] = useState(false)
  const [preview, setPreview] = useState('')
  const card = useAnimationControls()
  const fl = useFloaters()
  const p = PROBLEMS[i % PROBLEMS.length]

  const right = (forceRun?: number) => {
    const r = forceRun ?? run + 1
    setRun(r)
    const gained = 10 * mult(r)
    setXp(x => x + gained)
    fl.add(`+${gained}`, mult(r) > 1 ? '#d6702e' : '#138a66')
    if (mult(r) > mult(r - 1)) { sfx.combo(); setBurst(mult(r)); setTimeout(() => setBurst(null), 1100); party(mult(r)); setMood('cheer') }
    else { sfx.correct(r); setMood('wow') }
    setPreview(String(p.answer))
    card.start({ scale: [1, 1.04, 1], transition: { duration: 0.25 } })
    setTimeout(() => { setI(n => n + 1); setPreview('') }, 260)
  }
  const wrong = (given: string) => {
    sfx.wrong(); buzz(); setMood('sad'); setRun(0); setMiss(given)
    card.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
    setTimeout(() => { setMiss(null); setMood('happy'); setI(n => n + 1) }, 1400)
  }

  if (screen === 'setup') return (
    <div>
      <PageTitle title="Sprint" sub="60 seconds. As many as you can." back={false} />
      <Card>
        <div className="font-display text-lg font-bold">Answer with</div>
        <p className="text-sm font-semibold text-muted">The same choice would appear in Sprint, Survival, Adaptive and Daily.</p>
        <div className="mt-3"><Segmented value={keys ? 'keys' : 'pen'} onChange={v => setKeys(v === 'keys')} options={[{ v: 'keys', label: 'Keys' }, { v: 'pen', label: 'Pen' }]} /></div>
        <div className="mt-4 flex items-center gap-3 rounded-2xl bg-soft p-3">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sky text-deep"><PenIcon /></span>
          <span className="text-sm font-semibold text-body">First time with the pen? Write 0 to 9 once so I learn your handwriting. It takes about 20 seconds and makes reading much more reliable.</span>
        </div>
      </Card>
      <div className="mt-5 grid gap-3"><Btn tone="mint" className="py-4 text-xl">START</Btn></div>
    </div>
  )
  if (screen === 'results') return <MockResults headline="18 right!" sub="Written with the pen · 2 misreads fixed" tiles={[['RIGHT', 'mint', 18], ['BEST RUN', 'orange', 9], ['XP', 'sun', 240]]} />
  if (screen === 'home') return (
    <div>
      <p className="mb-3 font-semibold text-muted">No new Home card: the pen is a way to answer, so it lives on the setup screen of the existing modes (and remembers your choice).</p>
      <Card><div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-sky text-deep"><PenIcon /></span><span className="flex-1"><span className="block font-display text-lg font-bold">Answer with</span><span className="block text-sm font-semibold text-muted">Keys or Pen</span></span><Segmented value="pen" onChange={() => {}} options={[{ v: 'keys', label: 'Keys' }, { v: 'pen', label: 'Pen' }]} /></div></Card>
    </div>
  )

  return (
    <div className="mx-auto max-w-md select-none">
      <TopBar progress={low ? 0.12 : 0.7} low={low} xp={xp} />
      <Chips seconds={low ? 7 : 42} low={low} run={run} />
      <div className="relative mt-8">
        <div className="absolute -top-8 -left-3 z-10"><Mascot mood={mood} size={64} /></div>
        <motion.div animate={card} className="relative rounded-[28px] bg-card px-5 pt-8 pb-6 text-center shadow-[0_6px_0_var(--color-side)]">
          <div className="text-xs font-extrabold tracking-widest text-lilac-d">WHAT IS</div>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={i} initial={{ scale: 0.6, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ opacity: 0, x: -60, scale: 0.9, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="num mt-1 text-5xl font-bold leading-tight">{p.text}</motion.div>
          </AnimatePresence>
          <div className={`num mx-auto mt-4 flex h-16 w-48 items-center justify-center rounded-2xl border-[3px] text-4xl font-bold ${miss !== null ? 'border-coral bg-coral-l text-bad' : preview ? 'border-violet bg-soft text-ink' : 'border-line bg-soft text-lilac'}`}>
            {miss !== null ? p.answer : preview ? <ReadSlot text={preview} /> : <span className="flex items-center gap-1 text-2xl"><PenIcon size={22} />?</span>}
          </div>
          {fl.view}
        </motion.div>
        <Burst value={burst} />
      </div>
      <PenPad answer={p.answer} keys={keys} onRight={() => right()} onWrongRead={t => wrong(t)} />
      <div className="mt-3 flex justify-center"><Chip on={keys} onClick={() => setKeys(k => !k)} tone="sky">{keys ? 'Back to pen' : 'Use keys instead'}</Chip></div>
      <AnimatePresence>
        {miss !== null && (
          <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            className="fixed inset-x-0 bottom-0 z-30 rounded-t-3xl border-t-[3px] border-coral bg-coral-l px-5 pt-4 pb-6" role="status">
            <div className="mx-auto flex max-w-md items-center gap-3">
              <Mascot mood="sad" size={54} />
              <div><div className="font-display text-2xl font-bold text-bad">Not quite!</div><div className="num text-lg font-semibold text-bad">{p.text} = {p.answer}{miss && <span className="text-base opacity-80"> (I read {miss})</span>}</div></div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      <Moments items={[
        { label: 'Correct', on: () => right(), tone: 'mint' },
        { label: 'Wrong', on: () => wrong('45'), tone: 'coral' },
        { label: 'Combo x3', on: () => right(6), tone: 'orange' },
        { label: low ? 'Time normal' : 'Time low', on: () => setLow(l => !l), tone: 'sun' },
        { label: 'Ink scratch', on: () => penSfx.scratch() },
        { label: 'Ink settles', on: () => penSfx.settle() },
      ]} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// B. Sum Trail
// ---------------------------------------------------------------------------
const N = 4, CELL = 100, R = 38
const BUBBLE_TONES: Tone[] = ['sky', 'pink', 'sun', 'mint', 'lilac', 'orange', 'lime', 'sky', 'pink']
interface Bubble { id: number; v: number }
let bubbleId = 0
const freshGrid = (): Bubble[] => Array.from({ length: N * N }, () => ({ id: ++bubbleId, v: 1 + Math.floor(Math.random() * 9) }))
const TARGETS = [15, 12, 20, 18]
const centre = (i: number) => ({ x: (i % N) * CELL + CELL / 2, y: Math.floor(i / N) * CELL + CELL / 2 })
const touching = (a: number, b: number) => Math.max(Math.abs((a % N) - (b % N)), Math.abs(Math.floor(a / N) - Math.floor(b / N))) === 1

function DirectionB({ screen }: { screen: Screen }) {
  const [grid, setGrid] = useState<Bubble[]>(freshGrid)
  const [chain, setChain] = useState<number[]>([])
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null)
  const [t, setT] = useState(0)
  const [over, setOver] = useState(false)
  const [run, setRun] = useState(0)
  const [xp, setXp] = useState(0)
  const [low, setLow] = useState(false)
  const [mood, setMood] = useState<Mood>('happy')
  const [burst, setBurst] = useState<number | null>(null)
  const [info, setInfo] = useState<InkInfo>({ type: 'none', pressure: 0, palm: false })
  const svg = useRef<SVGSVGElement>(null)
  const active = useRef<number | null>(null)
  const penSeen = useRef(false)
  const board = useAnimationControls()
  const fl = useFloaters()
  const target = TARGETS[t % TARGETS.length]
  const sum = chain.reduce((s, i) => s + grid[i].v, 0)

  const toBoard = (e: { clientX: number; clientY: number }) => {
    const r = svg.current!.getBoundingClientRect()
    return { x: ((e.clientX - r.left) / r.width) * N * CELL, y: ((e.clientY - r.top) / r.height) * N * CELL }
  }
  // Only the inner part of a bubble counts, so cutting a corner between two bubbles doesn't grab a diagonal by accident.
  const hit = (p: { x: number; y: number }) => grid.findIndex((_, i) => { const c = centre(i); return Math.hypot(c.x - p.x, c.y - p.y) < R * 0.8 })

  const clearChain = (ok: boolean, length: number, forceRun?: number) => {
    if (ok) {
      const r = forceRun ?? run + 1
      setRun(r)
      const gained = 5 * length * mult(r) // longer chains are harder to plan, so they pay more
      setXp(x => x + gained)
      fl.add(`+${gained}`, mult(r) > 1 ? '#d6702e' : '#138a66')
      if (mult(r) > mult(r - 1)) { sfx.combo(); setBurst(mult(r)); setTimeout(() => setBurst(null), 1100); party(mult(r)); setMood('cheer') }
      else { sfx.correct(r); setMood(length >= 4 ? 'wow' : 'happy') }
      const gone = new Set(chain.length ? chain : [0, 1, 5])
      setGrid(g => g.map((b, i) => (gone.has(i) ? { id: ++bubbleId, v: 1 + Math.floor(Math.random() * 9) } : b)))
      setT(n => n + 1)
    }
    setChain([]); setTip(null)
  }
  const overshoot = () => {
    sfx.wrong(); buzz(); setMood('sad'); setRun(0); setOver(true)
    board.start({ x: [0, -14, 14, -10, 10, -4, 0], transition: { duration: 0.45 } })
    setTimeout(() => { setOver(false); setChain([]); setTip(null); setMood('happy') }, 420)
  }

  const down = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerType === 'pen') penSeen.current = true
    if (e.pointerType === 'touch' && penSeen.current) { setInfo(i => ({ ...i, palm: true })); return }
    if (active.current !== null || over) return
    const p = toBoard(e), i = hit(p)
    setInfo({ type: e.pointerType, pressure: e.pressure, palm: penSeen.current })
    if (i < 0) return
    e.preventDefault()
    active.current = e.pointerId
    e.currentTarget.setPointerCapture(e.pointerId)
    setChain([i]); setTip(p); penSfx.plink(0)
  }
  const move = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current || over) return
    const p = toBoard(e)
    setTip(p)
    const i = hit(p)
    if (i < 0) return
    const last = chain[chain.length - 1]
    if (i === last) return
    if (chain.length > 1 && i === chain[chain.length - 2]) { setChain(c => c.slice(0, -1)); penSfx.plink(chain.length - 2); return } // drawing back undoes
    if (chain.includes(i) || !touching(last, i)) return
    const next = [...chain, i]
    setChain(next)
    const s = next.reduce((a, j) => a + grid[j].v, 0)
    if (s > target) { active.current = null; overshoot() }
    else penSfx.plink(next.length - 1)
  }
  const up = (e: ReactPointerEvent<SVGSVGElement>) => {
    if (e.pointerId !== active.current) return
    active.current = null
    if (sum === target && chain.length >= 2) clearChain(true, chain.length)
    else { if (chain.length) penSfx.retract(); clearChain(false, 0) }
  }

  const path = chain.map(centre)
  const line = [...path, ...(tip && !over ? [tip] : [])].map(p => `${p.x},${p.y}`).join(' ')

  if (screen === 'setup') return (
    <div>
      <PageTitle title="Sum Trail" sub="Draw one line through touching numbers that add up to the target." back={false} />
      <Card>
        <div className="font-display text-lg font-bold">Numbers</div>
        <div className="mt-2 flex flex-wrap gap-2"><Chip on onClick={() => {}} tone="mint">1 to 9</Chip><Chip on={false} onClick={() => {}} tone="mint">Up to 20</Chip><Chip on={false} onClick={() => {}} tone="mint">With negatives</Chip></div>
        <div className="mt-4 font-display text-lg font-bold">Time</div>
        <div className="mt-2"><Segmented value={60} onChange={() => {}} options={[{ v: 60, label: '60s' }, { v: 90, label: '90s' }, { v: 0, label: 'Calm' }]} /></div>
        <p className="mt-4 text-sm font-semibold text-muted">Overshoot the target and the line snaps. Longer trails score more. The target changes after every clear.</p>
      </Card>
      <div className="mt-5 grid gap-3"><Btn tone="mint" className="py-4 text-xl">START</Btn></div>
    </div>
  )
  if (screen === 'results') return <MockResults headline="23 trails!" sub="Longest trail: 6 numbers" tiles={[['TRAILS', 'mint', 23], ['LONGEST', 'sky', 6], ['XP', 'sun', 410]]} />
  if (screen === 'home') return (
    <div>
      <p className="mb-3 font-semibold text-muted">A wide banner like Slide, in mint (no Home card uses mint yet; only the Play Now button does).</p>
      <motion.div whileHover={{ y: -2 }} whileTap={{ y: 4, scale: 0.99 }} className="rounded-3xl" style={{ boxShadow: `0 5px 0 ${PALETTE.mint[1]}` }}>
        <div className="flex items-center gap-3 rounded-3xl p-4" style={{ background: PALETTE.mint[0], color: PALETTE.mint[2] }}>
          <TrailIcon size={30} />
          <span className="flex-1"><span className="block font-display text-lg font-bold">Sum Trail</span><span className="block text-sm font-bold opacity-80">Draw one line through numbers that make the target</span></span>
          <Icon name="back" className="rotate-180" />
        </div>
      </motion.div>
    </div>
  )

  return (
    <div className="mx-auto max-w-md select-none">
      <TopBar progress={low ? 0.12 : 0.55} low={low} xp={xp} />
      <Chips seconds={low ? 6 : 33} low={low} run={run} />
      <div className="relative mt-8 flex items-center gap-4 rounded-[28px] bg-card px-5 py-4 shadow-[0_6px_0_var(--color-side)]">
        <div className="absolute -top-8 -left-3 z-10"><Mascot mood={mood} size={64} /></div>
        <Ring value={sum / target} size={78} color={over ? '#ff6b6b' : sum === target ? '#22c493' : '#ffc83d'} track="var(--color-line)">
          <span className={`num text-2xl font-bold ${over ? 'text-bad' : ''}`}>{sum}</span>
        </Ring>
        <div className="flex-1">
          <div className="text-xs font-extrabold tracking-widest text-lilac-d">MAKE</div>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={target} initial={{ scale: 0.6, opacity: 0, y: 10 }} animate={{ scale: 1, opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
              className="num text-5xl font-bold leading-none">{target}</motion.div>
          </AnimatePresence>
          <div className="num mt-1 h-5 truncate text-sm font-bold text-muted">{chain.map(i => grid[i].v).join(' + ')}</div>
        </div>
        {fl.view}
        <Burst value={burst} />
      </div>

      <motion.div animate={board} className="mt-5 rounded-[28px] bg-soft p-2 shadow-[inset_0_3px_0_var(--color-side)]">
        <svg ref={svg} viewBox={`0 0 ${N * CELL} ${N * CELL}`} className="block w-full cursor-crosshair touch-none" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          role="img" aria-label={`Number grid. Target ${target}.`}>
          {chain.length > 0 && <polyline points={line} fill="none" stroke={over ? '#ff6b6b' : '#7b61ff'} strokeWidth={22} strokeLinecap="round" strokeLinejoin="round" opacity={0.85} />}
          <AnimatePresence>
            {grid.map((b, i) => {
              const c = centre(i), [face, side, text] = PALETTE[BUBBLE_TONES[b.v - 1]], inChain = chain.includes(i)
              return (
                <motion.g key={b.id} initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1, scale: inChain ? 1.12 : 1 }} exit={{ scale: 0, opacity: 0, transition: { duration: 0.18 } }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }} style={{ originX: `${c.x}px`, originY: `${c.y}px` }}>
                  <circle cx={c.x} cy={c.y + 5} r={R} fill={side} />
                  <circle cx={c.x} cy={c.y} r={R} fill={face} stroke={inChain ? '#7b61ff' : 'none'} strokeWidth={6} />
                  <text x={c.x} y={c.y + 13} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={38} fill={text} style={{ pointerEvents: 'none' }}>{b.v}</text>
                </motion.g>
              )
            })}
          </AnimatePresence>
        </svg>
      </motion.div>
      <div className="mt-3"><PointerChip info={info} /></div>
      <p className="mt-2 text-center text-xs font-bold text-muted">Touching includes diagonals · draw back over a bubble to undo · lift on the target to clear</p>
      <Moments items={[
        { label: 'Correct', on: () => clearChain(true, 3), tone: 'mint' },
        { label: 'Overshoot', on: overshoot, tone: 'coral' },
        { label: 'Combo x3', on: () => clearChain(true, 3, 6), tone: 'orange' },
        { label: low ? 'Time normal' : 'Time low', on: () => setLow(l => !l), tone: 'sun' },
        { label: 'Plink ×5', on: () => [0, 1, 2, 3, 4].forEach(s => setTimeout(() => penSfx.plink(s), s * 90)) },
        { label: 'Retract', on: () => penSfx.retract() },
      ]} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// C. Trace Dojo
// ---------------------------------------------------------------------------
type Guide = 'full' | 'faint' | 'memory'
const GLYPHS = ['2', '3', '4', '5', '7', '8']
const BOX = { x: -12, y: -10, w: 84, h: 120 } // template units, with a margin round the 60×100 glyph

function DirectionC({ screen }: { screen: Screen }) {
  const [glyph, setGlyph] = useState('5')
  const [guide, setGuide] = useState<Guide>('full')
  const [flash, setFlash] = useState(false)
  const [covered, setCovered] = useState<Set<number>>(new Set())
  const [result, setResult] = useState<{ stars: number; cover: number; stray: number; shape: number } | null>(null)
  const [mood, setMood] = useState<Mood>('think')
  const wrap = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const strokes = DIGIT_SHAPES[glyph][0]
  // The guide as dots in template units; scored in screen pixels via the same transform the SVG uses.
  const dots = useMemo(() => strokes.flatMap(s => sample(s, 40)), [strokes])
  const fit = () => {
    const r = wrap.current!.getBoundingClientRect(), k = Math.min(r.width / BOX.w, r.height / BOX.h)
    return { k, ox: (r.width - BOX.w * k) / 2 - BOX.x * k, oy: (r.height - BOX.h * k) / 2 - BOX.y * k }
  }

  const ink = useInk({
    onPoint: p => {
      const f = fit(), rad = 9 * f.k
      setCovered(prev => {
        let next: Set<number> | null = null
        dots.forEach((d, i) => { if (!prev.has(i) && Math.hypot(f.ox + d[0] * f.k - p.x, f.oy + d[1] * f.k - p.y) < rad) (next ??= new Set(prev)).add(i) })
        return next ?? prev
      })
    },
    onStrokeEnd: all => {
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => score(all), 550)
    },
  })
  const { clear } = ink
  const reset = useCallback(() => { clear(); setCovered(new Set()); setResult(null); setMood('think') }, [clear])
  useEffect(() => { reset() }, [glyph, guide, reset])
  useEffect(() => {
    if (guide !== 'memory') return
    setFlash(true)
    const id = setTimeout(() => setFlash(false), 1200) // memory level: the guide shows once, then you draw it from memory
    return () => clearTimeout(id)
  }, [guide, glyph])

  const score = (all: Stroke[]) => {
    const f = fit(), pts = all.flatMap(s => s.pts)
    if (!pts.length) return
    const guidePx = dots.map(d => ({ x: f.ox + d[0] * f.k, y: f.oy + d[1] * f.k }))
    const cover = guidePx.filter(g => pts.some(p => Math.hypot(p.x - g.x, p.y - g.y) < 9 * f.k)).length / guidePx.length
    const stray = pts.filter(p => !guidePx.some(g => Math.hypot(p.x - g.x, p.y - g.y) < 14 * f.k)).length / pts.length
    const shape = recognizeAgainst(all.map(s => s.pts), glyph)
    const stars = cover >= 0.9 && stray <= 0.1 && shape >= 0.7 ? 3 : cover >= 0.75 && stray <= 0.25 ? 2 : cover >= 0.55 ? 1 : 0
    setResult({ stars, cover, stray, shape })
    if (stars === 3) { sfx.win(); setMood('cheer'); party(2) } else if (stars > 0) { sfx.correct(stars * 3); setMood('happy') } else { sfx.wrong(); setMood('sad') }
  }

  const showGuide = guide !== 'memory' || flash

  if (screen === 'setup') return (
    <div>
      <PageTitle title="Trace Dojo" sub="Trace numbers and signs, then draw them from memory." back={false} />
      <Card>
        <div className="font-display text-lg font-bold">Trace</div>
        <div className="mt-2 flex flex-wrap gap-2">{['0 to 9', '+ − × ÷ =', 'Two-digit'].map((x, i) => <Chip key={x} on={i === 0} onClick={() => {}} tone="lilac">{x}</Chip>)}</div>
        <div className="mt-4 font-display text-lg font-bold">Guide</div>
        <div className="mt-2"><Segmented value={guide} onChange={setGuide} options={[{ v: 'full', label: 'Full' }, { v: 'faint', label: 'Faint' }, { v: 'memory', label: 'Memory' }]} /></div>
        <p className="mt-4 text-sm font-semibold text-muted">The guide fades as you earn stars, so the last level is drawing it on your own.</p>
      </Card>
      <div className="mt-5 grid gap-3"><Btn tone="mint" className="py-4 text-xl">START</Btn></div>
    </div>
  )
  if (screen === 'results') return <MockResults headline="10 traced" sub="7 with three stars · Memory level unlocked" tiles={[['STARS', 'sun', 24], ['PERFECT', 'mint', 7], ['XP', 'lilac', 60]]} mood="happy" />
  if (screen === 'home') return (
    <div>
      <p className="mb-3 font-semibold text-muted">A lilac banner under Trick Dojo, since it is practice rather than a race. It could also be the pen warm-up that teaches the reader your handwriting for direction A.</p>
      <div className="flex items-center gap-3 rounded-3xl p-4" style={{ background: PALETTE.lilac[0], color: PALETTE.lilac[2], boxShadow: `0 5px 0 ${PALETTE.lilac[1]}` }}>
        <PenIcon size={30} />
        <span className="flex-1"><span className="block font-display text-lg font-bold">Trace Dojo</span><span className="block text-sm font-bold opacity-80">Trace numbers, then draw them from memory</span></span>
        <Icon name="back" className="rotate-180" />
      </div>
    </div>
  )

  return (
    <div className="mx-auto max-w-md select-none">
      <div className="flex flex-wrap items-center justify-center gap-2">{GLYPHS.map(g => <Chip key={g} on={g === glyph} onClick={() => setGlyph(g)} tone="lilac"><span className="num">{g}</span></Chip>)}</div>
      <div className="mt-3 flex justify-center"><Segmented value={guide} onChange={setGuide} options={[{ v: 'full', label: 'Full' }, { v: 'faint', label: 'Faint' }, { v: 'memory', label: 'Memory' }]} /></div>
      <div className="relative mt-8">
        <div className="absolute -top-8 -left-3 z-10"><Mascot mood={mood} size={64} /></div>
        <div ref={wrap} className="relative aspect-[4/5] overflow-hidden rounded-[28px] bg-card shadow-[0_6px_0_var(--color-side)]">
          <svg viewBox={`${BOX.x} ${BOX.y} ${BOX.w} ${BOX.h}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
            <motion.g animate={{ opacity: showGuide ? (guide === 'faint' ? 0.35 : 1) : 0 }} transition={{ duration: 0.25 }}>
              {strokes.map((s, i) => <polyline key={i} points={s.map(p => p.join(',')).join(' ')} fill="none" stroke="var(--color-line)" strokeWidth={13} strokeLinecap="round" strokeLinejoin="round" />)}
            </motion.g>
            {dots.map((d, i) => (
              <motion.circle key={i} cx={d[0]} cy={d[1]} initial={false} animate={{ r: covered.has(i) ? 2.6 : 1.6, opacity: covered.has(i) ? 1 : showGuide && guide === 'full' ? 0.6 : 0 }}
                transition={{ type: 'spring', stiffness: 500, damping: 26 }} fill={covered.has(i) ? '#22c493' : '#9a85e6'} />
            ))}
            <circle cx={strokes[0][0][0]} cy={strokes[0][0][1]} r={5} fill="#22c493" />
            <text x={strokes[0][0][0]} y={strokes[0][0][1] + 2.4} textAnchor="middle" fontFamily="Fredoka" fontWeight={700} fontSize={6.5} fill="#0b3d2e">1</text>
          </svg>
          <canvas ref={ink.canvas} {...ink.handlers} className="absolute inset-0 size-full cursor-crosshair touch-none" aria-label={`Trace the ${glyph}`} />
          <AnimatePresence>
            {result && (
              <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-x-3 bottom-3 rounded-2xl bg-soft p-3 text-center">
                <div className="flex justify-center gap-1">
                  {[0, 1, 2].map(s => (
                    <motion.span key={s} initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14, delay: 0.12 * s }}
                      className={s < result.stars ? 'text-sun' : 'text-line'}><Icon name="star" size={34} fill="currentColor" weight={0} /></motion.span>
                  ))}
                </div>
                <div className="num mt-1 text-xs font-bold text-muted">covered {Math.round(result.cover * 100)}% · off the line {Math.round(result.stray * 100)}% · shape {Math.round(result.shape * 100)}%</div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
      <div className="mt-3 flex gap-2"><Btn tone="white" depth={4} className="flex-1 py-2.5 text-base" onClick={reset}>Again</Btn><Btn tone="white" depth={4} className="flex-1 py-2.5 text-base" onClick={() => setFlash(f => !f)}>Peek</Btn></div>
      <div className="mt-3"><PointerChip info={ink.info} /></div>
      <Moments items={[
        { label: '3 stars', on: () => { setResult({ stars: 3, cover: 0.96, stray: 0.04, shape: 0.9 }); sfx.win(); setMood('cheer'); party(2) }, tone: 'mint' },
        { label: '1 star', on: () => { setResult({ stars: 1, cover: 0.6, stray: 0.3, shape: 0.5 }); sfx.correct(3); setMood('happy') }, tone: 'sun' },
        { label: 'Miss', on: () => { setResult({ stars: 0, cover: 0.3, stray: 0.6, shape: 0.2 }); sfx.wrong(); setMood('sad') }, tone: 'coral' },
        { label: 'Ink scratch', on: () => penSfx.scratch() },
        { label: 'Ink settles', on: () => penSfx.settle() },
      ]} />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Page
// ---------------------------------------------------------------------------
const DIRECTIONS = [
  { v: 'a', label: 'A · Pen answers', blurb: 'Write the answer instead of typing it, in the existing timed modes. Same math, more physical. Needs a handwriting reader.' },
  { v: 'b', label: 'B · Sum Trail', blurb: 'A new puzzle-race mode: one stroke through touching bubbles that add up to the target. Pen-native, no reader needed.' },
  { v: 'c', label: 'C · Trace Dojo', blurb: 'Trace numerals over a guide that fades to nothing. Calm and good for young players, but it trains handwriting more than mental math.' },
] as const
type Dir = (typeof DIRECTIONS)[number]['v']

export default function PenTracingLab() {
  const [dir, setDir] = useState<Dir>('b')
  const [screen, setScreen] = useState<Screen>('play')
  const d = DIRECTIONS.find(x => x.v === dir)!
  const body: Record<Dir, ReactNode> = { a: <DirectionA screen={screen} />, b: <DirectionB screen={screen} />, c: <DirectionC screen={screen} /> }
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Pen tracing" sub="Three directions. Draw with a mouse, a finger or a stylus." back="/lab" />
      <div className="flex flex-col items-center gap-3">
        <Segmented value={dir} onChange={setDir} options={DIRECTIONS.map(x => ({ v: x.v, label: x.label.split(' · ')[0] }))} />
        <div className="text-center"><div className="font-display text-xl font-bold">{d.label.split(' · ')[1]}</div><p className="text-sm font-semibold text-muted">{d.blurb}</p></div>
        <Segmented value={screen} onChange={setScreen} options={SCREENS} />
      </div>
      <div key={dir} className="mt-6">{body[dir]}</div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// A tiny $P point-cloud recognizer (Vatavu, Anthony & Wobbrock, 2012) for
// digits. One or two hand-drawn templates per digit. On synthetic wobbly
// strokes it reads about 95% right; real handwriting will do worse until it
// learns the player's own digits (the setup screen's "write 0 to 9 once").
// ---------------------------------------------------------------------------
type Poly = [number, number][]
interface Pt { x: number; y: number; id: number }
const SAMPLES = 32
const MIN_SCORE = 0.25
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y)

function resample(input: Pt[], n = SAMPLES): Pt[] {
  const pts = input.map(p => ({ ...p }))
  let len = 0
  for (let i = 1; i < pts.length; i++) if (pts[i].id === pts[i - 1].id) len += dist(pts[i - 1], pts[i])
  const I = len / (n - 1)
  if (I === 0) return Array.from({ length: n }, () => ({ ...pts[0] }))
  let D = 0
  const out: Pt[] = [{ ...pts[0] }]
  for (let i = 1; i < pts.length; i++) {
    if (pts[i].id !== pts[i - 1].id) continue
    const d = dist(pts[i - 1], pts[i])
    if (D + d >= I && d > 0) {
      const q = { x: pts[i - 1].x + ((I - D) / d) * (pts[i].x - pts[i - 1].x), y: pts[i - 1].y + ((I - D) / d) * (pts[i].y - pts[i - 1].y), id: pts[i].id }
      out.push(q); pts.splice(i, 0, q); D = 0
    } else D += d
  }
  while (out.length < n) out.push({ ...pts[pts.length - 1] })
  return out.slice(0, n)
}
function normalize(p: Pt[]): Pt[] {
  const xs = p.map(q => q.x), ys = p.map(q => q.y)
  const minX = Math.min(...xs), minY = Math.min(...ys)
  const size = Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY) || 1
  const s = p.map(q => ({ x: (q.x - minX) / size, y: (q.y - minY) / size, id: q.id }))
  const cx = s.reduce((a, q) => a + q.x, 0) / s.length, cy = s.reduce((a, q) => a + q.y, 0) / s.length
  return s.map(q => ({ x: q.x - cx, y: q.y - cy, id: q.id }))
}
const prepare = (p: Pt[]) => normalize(resample(p))
function cloudDistance(a: Pt[], b: Pt[], start: number) {
  const n = a.length, matched = new Array<boolean>(n).fill(false)
  let sum = 0, i = start
  do {
    let idx = -1, min = Infinity
    for (let j = 0; j < n; j++) if (!matched[j]) { const d = dist(a[i], b[j]); if (d < min) { min = d; idx = j } }
    matched[idx] = true
    sum += (1 - ((i - start + n) % n) / n) * min
    i = (i + 1) % n
  } while (i !== start)
  return sum
}
function cloudMatch(a: Pt[], b: Pt[]) {
  const step = Math.floor(Math.sqrt(a.length))
  let min = Infinity
  for (let i = 0; i < a.length; i += step) min = Math.min(min, cloudDistance(a, b, i), cloudDistance(b, a, i))
  return min
}
const ellipse = (cx: number, cy: number, rx: number, ry: number, steps = 24): Poly =>
  Array.from({ length: steps + 1 }, (_, i) => { const t = ((-90 - (360 * i) / steps) * Math.PI) / 180; return [cx + rx * Math.cos(t), cy + ry * Math.sin(t)] as [number, number] })

/** Digits drawn in a 60×100 box, y down. Each digit has one or two ways people commonly write it. */
const DIGIT_SHAPES: Record<string, Poly[][]> = {
  '0': [[ellipse(30, 50, 26, 46)]],
  '1': [[[[35, 3], [35, 97]]], [[[18, 20], [36, 3], [36, 97]]]],
  '2': [[[[8, 26], [16, 8], [30, 2], [45, 8], [52, 24], [47, 42], [8, 96], [56, 96]]]],
  '3': [[[[8, 12], [25, 2], [44, 7], [50, 24], [40, 41], [24, 48], [42, 53], [53, 70], [48, 88], [28, 98], [7, 88]]]],
  '4': [[[[40, 3], [5, 66], [56, 66]], [[42, 30], [42, 98]]], [[[12, 3], [6, 60], [56, 60]], [[44, 20], [44, 98]]]],
  '5': [[[[13, 4], [9, 44], [30, 38], [48, 48], [54, 70], [45, 90], [25, 98], [6, 90]], [[13, 4], [52, 4]]], [[[50, 4], [13, 4], [9, 44], [30, 38], [48, 48], [54, 70], [45, 90], [25, 98], [6, 90]]]],
  '6': [[[[46, 4], [26, 18], [11, 46], [8, 74], [20, 95], [40, 96], [52, 79], [46, 59], [28, 54], [10, 68]]]],
  '7': [[[[5, 4], [56, 4], [24, 98]]], [[[5, 4], [56, 4], [24, 98]], [[16, 52], [48, 52]]]],
  '8': [[[[48, 18], [30, 3], [12, 15], [18, 35], [30, 47], [48, 62], [52, 82], [32, 98], [10, 85], [12, 62], [30, 47], [44, 33], [48, 18]]]],
  '9': [[[[50, 24], [40, 5], [20, 3], [8, 20], [15, 40], [35, 43], [50, 24], [50, 60], [46, 98]]]],
}
const polysToPts = (strokes: Poly[]): Pt[] => strokes.flatMap((s, id) => s.map(([x, y]) => ({ x, y, id })))
const TEMPLATES = Object.entries(DIGIT_SHAPES).flatMap(([d, vs]) => vs.map(v => ({ d, pts: prepare(polysToPts(v)) })))
const toScore = (distance: number) => Math.max(0, (2 - distance) / 2)
const strokesToPts = (strokes: { x: number; y: number }[][]): Pt[] => strokes.flatMap((s, id) => s.map(p => ({ x: p.x, y: p.y, id })))

function recognizeDigit(strokes: { x: number; y: number }[][]) {
  const pts = prepare(strokesToPts(strokes))
  let best = { d: '?', distance: Infinity }
  for (const t of TEMPLATES) { const distance = cloudMatch(pts, t.pts); if (distance < best.distance) best = { d: t.d, distance } }
  return { d: best.d, score: toScore(best.distance) }
}
function recognizeAgainst(strokes: { x: number; y: number }[][], digit: string) {
  const pts = prepare(strokesToPts(strokes))
  return Math.max(...DIGIT_SHAPES[digit].map(v => toScore(cloudMatch(pts, prepare(polysToPts(v))))))
}

/** Splits ink into digits by where strokes sit left to right (a 4's two strokes overlap, so they stay together), then reads each. */
function readNumber(strokes: Stroke[]) {
  const boxes = strokes.filter(s => s.pts.length).map(s => ({ s, minX: Math.min(...s.pts.map(p => p.x)), maxX: Math.max(...s.pts.map(p => p.x)) })).sort((a, b) => a.minX - b.minX)
  const groups: { minX: number; maxX: number; strokes: Stroke[] }[] = []
  for (const b of boxes) {
    const g = groups[groups.length - 1]
    if (g && Math.min(g.maxX, b.maxX) - Math.max(g.minX, b.minX) > -4) { g.maxX = Math.max(g.maxX, b.maxX); g.strokes.push(b.s) }
    else groups.push({ minX: b.minX, maxX: b.maxX, strokes: [b.s] })
  }
  return groups.map(g => recognizeDigit(g.strokes.map(s => s.pts)))
}

/** Evenly spaced points along a polyline, for the trace guide's dots. */
function sample(poly: Poly, n: number): [number, number][] {
  const segs = poly.slice(1).map((p, i) => Math.hypot(p[0] - poly[i][0], p[1] - poly[i][1]))
  const total = segs.reduce((a, b) => a + b, 0)
  const out: [number, number][] = []
  for (let k = 0; k <= n; k++) {
    let t = (k / n) * total, i = 0
    while (i < segs.length - 1 && t > segs[i]) { t -= segs[i]; i++ }
    const f = segs[i] ? t / segs[i] : 0
    out.push([poly[i][0] + (poly[i + 1][0] - poly[i][0]) * f, poly[i][1] + (poly[i + 1][1] - poly[i][1]) * f])
  }
  return out
}
