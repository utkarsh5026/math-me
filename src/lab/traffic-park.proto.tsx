import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as RPointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented } from '../components/ui'
import { CarBody, toneOf, useLotSize, type Glow } from '../components/TrafficPieces'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { addMove, bestMove, blockers, cells, grid, LEVELS, N, parkBoard, room, starsFor, won, type Board, type Car, type Level, type Move } from '../lib/traffic'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype for traffic-2 "Park it" (docs/hooks/traffic.md): no exit, a
 * marked bay somewhere on your car's lane, and your car has to stop in it.
 * Three looks for the bay, the driving and the moment you park:
 *
 * - Nap time: the cars have eyes. Your car is tired and the bay is its bed;
 *   when it's in, it falls asleep, the other cars nod off one by one and
 *   night comes down over the lot.
 * - Sensor: painted arrows lead to the bay and a parking sensor beeps higher
 *   and higher as you get closer, with a row of lights under the lot.
 * - Show lift: the bay is a round plate that lifts your car, turns it once
 *   and sets it down while the others hoot.
 *
 * The lots are real (`parkBoard`, exact par). Nothing is saved and no XP is
 * given.
 */

type Look = 'nap' | 'sensor' | 'lift'
const LOOKS: { v: Look; label: string }[] = [{ v: 'nap', label: 'Nap time' }, { v: 'sensor', label: 'Sensor' }, { v: 'lift', label: 'Show lift' }]
const ABOUT: Record<Look, string> = {
  nap: 'Your car is sleepy and the bay is its bed. The other cars watch it go by.',
  sensor: 'Arrows lead to the bay, and the sensor beeps higher the closer you get.',
  lift: 'The bay is a show plate. Park on it and it lifts your car for everyone to see.',
}

/* ---------- new sounds, tried out here first ---------- */

let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination)
  o.start(t); o.stop(t + dur + 0.02)
}
/** Nap time: a slow four-note lullaby falling G5 E5 C5 G4, then a soft snore. */
const lullaby = () => { [784, 659, 523, 392].forEach((f, i) => tone(f, i * 0.2, 0.34, 'sine', 0.1)); tone(110, 1, 0.5, 'triangle', 0.05, 82) }
/** Sensor: one beep, a whole tone higher for each spot closer to the bay. */
const beep = (near: number) => tone(660 * Math.pow(2, (near * 2) / 12), 0, 0.06, 'square', 0.035)
/** Sensor: in the bay, two quick beeps and one held. */
const beepIn = () => { tone(1320, 0, 0.06, 'square', 0.04); tone(1320, 0.1, 0.06, 'square', 0.04); tone(1760, 0.2, 0.3, 'triangle', 0.1) }
/** Show lift: a motor rising, then the lot's cars hoot one after another. */
const liftUp = () => { tone(140, 0, 0.6, 'sawtooth', 0.03, 420); [523, 659, 587, 784, 698].forEach((f, i) => tone(f, 0.5 + i * 0.12, 0.11, 'triangle', 0.08)) }

/* ---------- the lot ---------- */

const NIGHT = '#1b1547'
const GLOW: Record<Exclude<Glow, null>, string> = { first: '#ffa76b', second: '#c9b8ff', hint: '#22c493' }
type Mood = 'awake' | 'oof' | 'asleep'

/** Two eyes on a car's windscreen. They look along (dx, dy), blink now and then, open wide on a bump and shut to sleep. */
function Eyes({ h, cs, dx, dy, mood, i, still }: { h: boolean; cs: number; dx: number; dy: number; mood: Mood; i: number; still: boolean }) {
  const d = Math.round(cs * (mood === 'oof' ? 0.34 : 0.28)), len = Math.hypot(dx, dy) || 1, off = d * 0.2
  const eye = (k: number) => mood === 'asleep'
    ? <span key={k} className="block rounded-b-full border-b-3 border-deep" style={{ width: d, height: d / 2 }} />
    : (
      <motion.span key={k} className="grid place-items-center rounded-full bg-white" style={{ width: d, height: d }}
        animate={still || mood === 'oof' ? { scaleY: 1 } : { scaleY: [1, 1, 0.1, 1] }}
        transition={still || mood === 'oof' ? { duration: 0 } : { duration: 0.25, times: [0, 0.4, 0.6, 1], repeat: Infinity, repeatDelay: 2.2 + (i % 5) * 0.6, delay: i * 0.45 }}>
        <motion.span className="block rounded-full bg-deep" style={{ width: d * 0.5, height: d * 0.5 }} initial={false}
          animate={{ x: (dx / len) * off, y: (dy / len) * off }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 300, damping: 20 }} />
      </motion.span>
    )
  return (
    <span aria-hidden className={`pointer-events-none absolute flex items-center justify-around ${h ? 'inset-y-0 flex-col py-0.5' : 'inset-x-0 px-0.5'}`}
      style={h ? { right: cs * 0.12 } : { bottom: cs * 0.14 }}>{eye(0)}{eye(1)}</span>
  )
}

/** Letters drifting up from a sleeping car. */
function Zzz({ left, top }: { left: number; top: number }) {
  return <>{[0, 1, 2].map(k => (
    <motion.span key={k} aria-hidden className="pointer-events-none absolute font-display text-lg font-bold text-white" style={{ left: left + k * 9, top, zIndex: 12 }}
      initial={{ opacity: 0, y: 0, scale: 0.6 }} animate={{ opacity: [0, 1, 0], y: -34 - k * 6, scale: 0.8 + k * 0.2 }}
      transition={{ duration: 1.9, delay: 0.3 + k * 0.45, repeat: Infinity, ease: 'easeOut' }}>z</motion.span>
  ))}</>
}

function ParkLot({ look, board: b, pos, parked, glow, ghost, onGhost, drag, jolt, onDown, onKey, size, still }: {
  look: Look; board: Board; pos: readonly number[]; parked: boolean
  glow: (i: number) => Glow; ghost: { car: number; at: number } | null; onGhost: (car: number, at: number) => void
  drag: { car: number; px: number } | null
  /** The car just knocked, and which way it was pushed. */
  jolt: { car: number; x: number; y: number; n: number } | null
  onDown: (i: number, e: RPointerEvent<HTMLButtonElement>) => void
  onKey: (i: number, e: KeyboardEvent<HTMLButtonElement>) => void
  size: number; still: boolean
}) {
  const cs = size / N, pad = 3, cars = b.cars, you = cars[0], H = you.dir === 'h'
  const box = (c: Car, p: number, gap = pad) => {
    const h = c.dir === 'h'
    return { left: (h ? p : c.lane) * cs + gap, top: (h ? c.lane : p) * cs + gap, width: (h ? c.len : 1) * cs - 2 * gap, height: (h ? 1 : c.len) * cs - 2 * gap }
  }
  const mid = (c: Car, p: number) => { const r = box(c, p); return [r.left + r.width / 2, r.top + r.height / 2] }
  const bay = box(you, b.goal, 1), [bx, by] = mid(you, b.goal), [yx, yy] = mid(you, pos[0])
  const [coral] = PALETTE.coral, [mint] = PALETTE.mint
  const ahead = b.goal > pos[0]
  /** The empty cells between your car and the bay, for the painted arrows. */
  const lane = Array.from({ length: Math.max(0, Math.abs(b.goal - pos[0]) - 2) }, (_, k) => (ahead ? pos[0] + 2 + k : pos[0] - 1 - k))
  const spring = still ? { duration: 0 } : { type: 'spring' as const, stiffness: 520, damping: 34 }

  return (
    <div className="relative mx-auto" style={{ width: size + 12, height: size + 12 }} role="group"
      aria-label={`Parking lot, ${cars.length} cars. Your bay covers ${H ? `row ${you.lane + 1}, columns ${b.goal + 1} and ${b.goal + 2}` : `column ${you.lane + 1}, rows ${b.goal + 1} and ${b.goal + 2}`}.`}>
      <div className="absolute inset-0 rounded-3xl bg-soft" style={{ boxShadow: '0 5px 0 var(--color-side)' }} />
      <div className="absolute" style={{ left: 6, top: 6, width: size, height: size }}>
        {Array.from({ length: N * N }, (_, k) => (
          <span key={k} className="absolute block size-1.5 rounded-full bg-line" style={{ left: (k % N) * cs + cs / 2 - 3, top: Math.floor(k / N) * cs + cs / 2 - 3 }} />
        ))}

        {/* the bay, painted on the ground so other cars drive over it */}
        {look === 'lift' ? (
          <motion.div aria-hidden className="absolute rounded-full" style={{ left: bx - cs * 0.98, top: by - cs * 0.98, width: cs * 1.96, height: cs * 1.96, border: `4px dashed ${parked ? mint : coral}`, background: `${parked ? mint : coral}26` }}
            animate={still ? undefined : { rotate: 360 }} transition={{ duration: parked ? 2 : 14, repeat: Infinity, ease: 'linear' }} />
        ) : (
          <motion.div aria-hidden className="absolute rounded-2xl" initial={false}
            style={{ ...bay, border: `3px ${look === 'sensor' ? 'solid' : 'dashed'} ${parked ? mint : coral}` }}
            animate={{ background: `${parked ? mint : coral}${parked ? '55' : '26'}`, scale: still || parked ? 1 : [1, 1.035, 1] }}
            transition={still || parked ? { duration: 0.2 } : { scale: { duration: 1.5, repeat: Infinity, ease: 'easeInOut' }, default: { duration: 0.2 } }}>
            {look === 'nap' && <span className="absolute rounded-lg bg-white shadow-[0_2px_0_#c9b8ff]" style={H ? { right: '7%', top: '16%', bottom: '16%', width: '18%' } : { bottom: '7%', left: '16%', right: '16%', height: '18%' }} />}
          </motion.div>
        )}
        <span aria-hidden className="absolute grid place-items-center font-display font-bold" style={{ ...bay, color: coral, fontSize: cs * 0.6, opacity: 0.9 }}>P</span>
        {look === 'sensor' && !parked && lane.map((p, k) => (
          <motion.span key={p} aria-hidden className="absolute grid place-items-center font-display text-2xl font-bold"
            style={{ left: (H ? p : you.lane) * cs, top: (H ? you.lane : p) * cs, width: cs, height: cs, color: coral }}
            animate={still ? { opacity: 0.6 } : { opacity: [0.2, 0.9, 0.2] }} transition={still ? undefined : { duration: 1.2, repeat: Infinity, delay: k * 0.18 }}>
            <span style={{ transform: `rotate(${H ? (ahead ? 0 : 180) : ahead ? 90 : 270}deg)` }}>›</span>
          </motion.span>
        ))}

        {ghost && <button type="button" aria-label="Slide it here" onClick={() => onGhost(ghost.car, ghost.at)} className="absolute rounded-xl border-2 border-dashed"
          style={{ ...box(cars[ghost.car], ghost.at), borderColor: PALETTE[toneOf(ghost.car, cars[ghost.car])][1], background: `${PALETTE[toneOf(ghost.car, cars[ghost.car])][0]}33` }} />}

        {cars.map((c, i) => {
          const h = c.dir === 'h', off = drag?.car === i ? drag.px : 0, r = box(c, pos[i]), g = glow(i), mine = i === 0
          const [cx, cy] = mid(c, pos[i])
          // Your car looks where it's headed, the others at yours; the car being dragged looks the way it's going.
          const look2 = drag?.car === i && Math.abs(off) > 2 ? [h ? off : 0, h ? 0 : off] : mine ? [bx - cx, by - cy] : [yx - cx, yy - cy]
          const knocked = jolt?.car === i
          const far = Math.hypot(yx - cx, yy - cy) / cs
          const show = look === 'lift' && parked
          return (
            <motion.button key={i} type="button"
              aria-label={mine ? `Your car, slides ${h ? 'left and right' : 'up and down'}` : `${c.len === 3 ? 'Truck' : 'Car'} ${i}, slides ${h ? 'left and right' : 'up and down'}`}
              onPointerDown={e => onDown(i, e)} onKeyDown={e => onKey(i, e)}
              className="absolute touch-none select-none p-0 focus-visible:outline-3 focus-visible:outline-violet"
              initial={false} animate={{ x: r.left + (h ? off : 0), y: r.top + (h ? 0 : off) }} transition={drag?.car === i ? { duration: 0 } : spring}
              style={{ left: 0, top: 0, width: r.width, height: r.height, cursor: 'grab', zIndex: mine ? 6 : 2, filter: g ? `drop-shadow(0 0 6px ${GLOW[g]})` : undefined }}>
              {/* knocked: a quick shove; parked: the show lift turns yours, and the rest hop as they hoot */}
              <motion.div key={knocked ? `k${jolt.n}` : 'rest'} className="relative size-full rounded-xl"
                animate={still ? undefined
                  : knocked ? { x: [0, jolt.x * 5, 0], y: [0, jolt.y * 5, 0] }
                  : show ? (mine ? { scale: [1, 1.28, 1.28, 1], rotate: [0, 0, 360, 360] } : { y: [0, -7, 0], rotate: [0, i % 2 ? 4 : -4, 0] })
                  : parked && mine ? { scaleX: [1, 1.07, 0.97, 1], scaleY: [1, 0.94, 1.03, 1] } : { x: 0, y: 0 }}
                transition={knocked ? { duration: 0.2 } : show ? (mine ? { duration: 1.5, times: [0, 0.2, 0.8, 1], ease: 'easeInOut' } : { duration: 0.32, delay: 0.5 + (i % 5) * 0.12, repeat: 1 }) : { duration: 0.35 }}
                style={{ boxShadow: show && mine ? '0 14px 22px rgb(0 0 0 / .35)' : undefined }}>
                <CarBody c={c} tone={toneOf(i, c)} you={mine} />
                {look === 'nap' && <Eyes h={h} cs={cs} i={i} still={still} dx={look2[0]} dy={look2[1]} mood={parked ? 'asleep' : knocked ? 'oof' : 'awake'} />}
                {/* the others dim one by one, nearest first, as they nod off */}
                {look === 'nap' && parked && !mine && <motion.span aria-hidden className="absolute inset-0 rounded-xl" style={{ background: NIGHT }} initial={{ opacity: 0 }} animate={{ opacity: 0.35 }} transition={{ duration: still ? 0 : 0.3, delay: still ? 0 : 0.25 + far * 0.14 }} />}
              </motion.div>
              {g && <span className="pointer-events-none absolute -inset-1 rounded-2xl border-3" style={{ borderColor: GLOW[g], borderStyle: g === 'second' ? 'dashed' : 'solid' }} />}
            </motion.button>
          )
        })}

        {look === 'sensor' && parked && !still && [0, 1, 2].map(k => (
          <motion.div key={k} aria-hidden className="pointer-events-none absolute rounded-2xl border-4" style={{ ...bay, borderColor: mint, zIndex: 8 }}
            initial={{ opacity: 0.9, scale: 1 }} animate={{ opacity: 0, scale: 1.6 }} transition={{ duration: 0.6, delay: k * 0.16 }} />
        ))}
      </div>

      {/* Nap time: night comes down over the lot, lightest where your car sleeps */}
      {look === 'nap' && parked && (
        <motion.div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl" style={{ background: `radial-gradient(circle at ${yx + 6}px ${yy + 6}px, transparent ${cs * 0.9}px, ${NIGHT}cc ${cs * 2.6}px)`, zIndex: 10 }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: still ? 0 : 0.9, delay: still ? 0 : 0.35 }}>
          {[[12, 10], [78, 16], [40, 7], [90, 60], [8, 72], [60, 90], [28, 88]].map(([l, t], k) => (
            <motion.span key={k} className="absolute block size-1.5 rounded-full bg-sun" style={{ left: `${l}%`, top: `${t}%` }}
              animate={still ? undefined : { opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.4, repeat: Infinity, delay: k * 0.2 }} />
          ))}
        </motion.div>
      )}
      {look === 'nap' && parked && !still && <Zzz left={yx + 8} top={yy - 14} />}
    </div>
  )
}

/** The parking sensor: five lights, more of them the closer your car is, all green in the bay. */
function SensorBar({ near, parked }: { near: number; parked: boolean }) {
  return (
    <div className="mt-3 flex items-center justify-center gap-1.5" role="img" aria-label={parked ? 'In the bay' : `Sensor: ${near} of 5`}>
      {[1, 2, 3, 4, 5].map(k => (
        <motion.span key={k} className="block h-3 w-9 rounded-full" initial={false}
          animate={{ background: parked ? PALETTE.mint[0] : k <= near ? (near >= 4 ? PALETTE.sun[0] : PALETTE.coral[0]) : 'var(--color-line)', scaleY: k <= near || parked ? 1 : 0.7 }} transition={{ duration: 0.12 }} />
      ))}
    </div>
  )
}

/* ---------- the page ---------- */

export default function TrafficParkProto() {
  const [look, setLook] = useState<Look>('nap')
  const [run, setRun] = useState<{ level: Level; board: Board; round: number }>(() => ({ level: 'Easy', board: parkBoard('Easy'), round: 1 }))
  const deal = (level: Level) => setRun(r => ({ level, board: parkBoard(level, Math.random, r.board), round: r.round + 1 }))
  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-3 rounded-2xl border-2 border-dashed border-line p-2 text-center">
        <div className="mb-1 text-xs font-extrabold tracking-wider text-muted">LOOK</div>
        <div className="flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS} /></div>
        <p className="mt-1.5 text-sm font-semibold text-muted">{ABOUT[look]}</p>
      </div>
      <PageTitle title="Traffic" sub="Make room, then park your car in the bay marked P." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value="park" onChange={() => {}} options={[{ v: 'lot', label: 'One lot' }, { v: 'rush', label: 'Rush hour' }, { v: 'park', label: 'Park it' }]} /></div>
      <div className="mb-3 flex justify-center"><Segmented value={run.level} onChange={deal} options={LEVELS.map(l => ({ v: l, label: l }))} /></div>
      <Play key={run.round} look={look} board={run.board} onNext={() => deal(run.level)} />
      <p className="mt-4 text-center text-xs font-semibold text-muted">Prototype: the lots and their par are real, but nothing is saved. One lot and Rush hour stay as they are.</p>
    </div>
  )
}

function Play({ look, board: b, onNext }: { look: Look; board: Board; onNext: () => void }) {
  const still = !!useReducedMotion()
  const [pos, setPos] = useState<number[]>(() => [...b.pos])
  const [hist, setHist] = useState<Move[]>([])
  const [drag, setDrag] = useState<{ car: number; px: number } | null>(null)
  const [jolt, setJolt] = useState<{ car: number; x: number; y: number; n: number } | null>(null)
  const [hint, setHint] = useState(0)
  const [helped, setHelped] = useState(false)
  const [parked, setParked] = useState(false)
  const [done, setDone] = useState(false)
  const [auto, setAuto] = useState<null | 'all' | 'last'>(null)
  const [said, setSaid] = useState('')
  const [pi, react] = usePi('think')
  const [boxRef, size] = useLotSize(350)
  const moves = hist.length, live = moves <= b.par, busy = parked || auto !== null

  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }

  /** How close your car is to the bay, 1 to 5 lights, counting the pull of a drag. */
  const nearAt = (p: number) => Math.max(1, 5 - Math.round(Math.abs(p - b.goal)))
  const near = nearAt(pos[0] + (drag?.car === 0 ? drag.px / (size / N) : 0))
  const lastNear = useRef(near)
  useEffect(() => {
    if (look === 'sensor' && near !== lastNear.current && !parked) beep(near)
    lastNear.current = near
  }, [look, near, parked])

  function commit(car: number, to: number) {
    if (to === pos[car] || parked) return
    const np = pos.slice(); np[car] = to
    const nh = addMove(hist, car, pos[car], to)
    setPos(np); setHist(nh); setHint(0); setSaid('')
    sfx.slide(Math.abs(to - pos[car])); sfx.park()
    if (won(np, b.goal)) park(nh.length)
    else if (nh.length === b.par) setSaid("That's par used up, and you're not in the bay yet. Undo, or finish for fewer stars.")
  }

  function park(m: number) {
    setParked(true); setAuto(null); setDrag(null); buzz(20)
    later(() => {
      if (look === 'nap') lullaby(); else if (look === 'sensor') beepIn(); else liftUp()
      react(m <= b.par ? 'party' : 'cheer')
      setSaid(look === 'nap' ? 'Shhh. Good night, little car.' : look === 'sensor' ? 'Right on the spot!' : 'Give it a hoot!')
    }, still ? 0 : 160)
    if (m <= b.par) later(() => sfx.par(), still ? 200 : 1500)
    later(() => setDone(true), still ? 900 : 2200)
  }

  /* Prototype shortcuts: play the best moves, all of them or all but the last. */
  useEffect(() => {
    if (!auto || parked) return
    if (auto === 'last' && b.left(pos) <= 1) { setAuto(null); return }
    const t = window.setTimeout(() => { const m = bestMove(b, pos); if (m) commit(m[0], m[1]) }, 420)
    return () => clearTimeout(t)
  })

  function undo() {
    const last = hist[hist.length - 1]
    if (!last || busy) return
    const np = pos.slice(); np[last.car] = last.from
    setPos(np); setHist(hist.slice(0, -1)); setHint(0); setSaid(''); sfx.swish()
  }

  /** The car standing against car i on one side, or -1 for the wall. */
  function against(i: number, dir: 1 | -1, lo: number, hi: number) {
    const c = b.cars[i], p = dir > 0 ? pos[i] + hi + c.len : pos[i] + lo - 1
    return p < 0 || p >= N ? -1 : grid(b.cars, pos)[c.dir === 'h' ? c.lane * N + p : p * N + c.lane]
  }

  const dragging = useRef<{ start: number; lo: number; hi: number; bumped: boolean } | null>(null)
  function onDown(i: number, e: RPointerEvent<HTMLButtonElement>) {
    if (busy || dragging.current) return
    const [lo, hi] = room(b.cars, pos, i), h = b.cars[i].dir === 'h', cs = size / N
    dragging.current = { start: h ? e.clientX : e.clientY, lo, hi, bumped: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    sfx.tap()
    const move = (ev: PointerEvent) => {
      const d = dragging.current
      if (!d) return
      const raw = (h ? ev.clientX : ev.clientY) - d.start
      if (!d.bumped && (raw < d.lo * cs - 14 || raw > d.hi * cs + 14)) {
        d.bumped = true; sfx.bump(); buzz(15)
        const s = raw > 0 ? 1 : -1, hit = against(i, s, d.lo, d.hi)
        if (hit >= 0) setJolt(j => ({ car: hit, x: h ? s : 0, y: h ? 0 : s, n: (j?.n ?? 0) + 1 }))
      }
      setDrag({ car: i, px: Math.max(d.lo * cs, Math.min(d.hi * cs, raw)) })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      const d = dragging.current
      dragging.current = null
      setDrag(null)
      later(() => setJolt(null), 250)
      if (!d) return
      const steps = Math.max(d.lo, Math.min(d.hi, Math.round(((h ? ev.clientX : ev.clientY) - d.start) / cs)))
      if (steps) commit(i, pos[i] + steps)
      else if (!d.lo && !d.hi) setSaid(`That ${b.cars[i].len === 3 ? 'truck' : 'car'} is boxed in. Move something next to it first.`)
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  function onKey(i: number, e: KeyboardEvent<HTMLButtonElement>) {
    if (busy) return
    const h = b.cars[i].dir === 'h'
    const d = e.key === (h ? 'ArrowLeft' : 'ArrowUp') ? -1 : e.key === (h ? 'ArrowRight' : 'ArrowDown') ? 1 : 0
    if (e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return }
    if (!d) return
    e.preventDefault()
    const [lo, hi] = room(b.cars, pos, i)
    if ((d < 0 && lo === 0) || (d > 0 && hi === 0)) { sfx.bump(); return }
    commit(i, pos[i] + d)
  }

  const block = useMemo(() => blockers(b.cars, pos, b.goal), [b, pos])
  const best = useMemo(() => (hint >= 2 && !parked ? bestMove(b, pos) : null), [hint, parked, b, pos])
  const glow = (i: number): Glow => (best && i === best[0] ? 'hint' : hint === 1 && !parked ? (block.first.includes(i) ? 'first' : block.second.includes(i) ? 'second' : null) : null)
  function askHint() {
    const k = Math.min(hint + 1, 3)
    setHint(k); sfx.tap(); react(k === 1 ? 'aha' : 'encourage')
    if (k > 1) setHelped(true)
    const f = block.first.length
    setSaid(!f ? 'The way to your bay is clear: park!'
      : k === 1 ? `${f === 1 ? 'This car is' : `These ${f} cars are`} between you and the bay${block.second.length ? ', and the dashed ones are in their way' : ''}. Which can move first?`
      : k === 2 ? 'Try moving the green car. (Max 2 stars now.)' : 'Slide it to the dashed spot.')
  }

  const stars = starsFor(moves, b.par, helped)
  // Your car starts on part of its bay in some lots: say so, since stopping half in doesn't count.
  const half = !parked && cells(b.cars[0], pos[0]).some(x => cells(b.cars[0], b.goal).includes(x))
  return (
    <div>
      <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Moves <b className={`num font-display text-lg ${live ? 'text-ink' : 'text-coral'}`}>{moves}</b></span>
        <span className={`rounded-full px-2.5 py-0.5 font-display text-sm font-bold ${live ? 'bg-mint text-deep' : 'bg-line text-muted'}`}>par {b.par}</span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        {look === 'nap' && parked ? <Mascot mood="sleepy" size={56} /> : <Mascot {...pi} size={56} />}
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold leading-snug" aria-live="polite">
          {said || (half ? 'Half in! Your car has to fill the whole bay.' : moves === 0 ? (look === 'nap' ? 'Your car is sleepy. Clear the way to its bay, marked P.' : 'Clear the way, then stop your car in the bay marked P.') : "What's between you and the bay now?")}
        </p>
      </div>

      <div ref={boxRef} className="relative mt-3">
        <ParkLot look={look} board={b} pos={pos} parked={parked} glow={glow} drag={drag} jolt={jolt} onDown={onDown} onKey={onKey} size={size} still={still}
          ghost={hint >= 3 && best ? { car: best[0], at: best[1] } : null} onGhost={commit} />
      </div>
      {look === 'sensor' && <SensorBar near={near} parked={parked} />}

      <AnimatePresence mode="wait">
        {done ? (
          <motion.div key="done" initial={still ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 26 }} className="mt-4">
            <Card className="text-center">
              <div className="font-display text-2xl font-bold">Parked!</div>
              <p className="font-semibold text-muted">{moves <= b.par ? (helped ? 'Right on par, with a hint' : 'Right on par') : `In ${moves}. Par is ${b.par}.`}</p>
              <div className="mt-1 flex justify-center gap-1">{[1, 2, 3].map(k => (
                <motion.span key={k} className={k <= stars ? 'text-sun' : 'text-line'} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 480, damping: 16, delay: k * 0.12 }}><Icon name="star" size={30} /></motion.span>
              ))}</div>
              <Btn tone="orange" className="mt-3 w-full" onClick={onNext}>Next lot</Btn>
            </Card>
          </motion.div>
        ) : !parked && (
          <motion.div key="keys" exit={{ opacity: 0 }}>
            <div className="mt-4 grid grid-cols-2 gap-3">
              <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves || busy} onClick={undo}>Undo</Btn>
              <Btn tone="white" depth={5} className="px-3 text-base leading-tight" disabled={hint >= 3 || busy} onClick={askHint}>
                <Icon name="lightbulb" size={18} className="mr-1 inline" />{hint === 0 ? 'Hint' : hint === 1 ? 'Hint 2 (max 2 stars)' : 'Hint 3'}
              </Btn>
            </div>
            <div className="mt-4 flex flex-wrap justify-center gap-2 rounded-2xl border-2 border-dashed border-line p-2">
              <span className="w-full text-center text-xs font-extrabold tracking-wider text-muted">PROTOTYPE SHORTCUTS</span>
              <Btn tone="mint" depth={4} className="px-3 py-1.5 text-sm" disabled={busy} onClick={() => setAuto('last')}>Skip to the last move</Btn>
              <Btn tone="sky" depth={4} className="px-3 py-1.5 text-sm" disabled={busy} onClick={() => setAuto('all')}>Watch it parked</Btn>
              <Btn tone="lilac" depth={4} className="px-3 py-1.5 text-sm" disabled={busy} onClick={onNext}>New lot</Btn>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
