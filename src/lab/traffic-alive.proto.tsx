import { memo, useEffect, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useAnimate, useReducedMotion, type AnimationOptions, type DOMKeyframesDefinition } from 'motion/react'
import { Btn, Chip, PageTitle, PALETTE, Segmented } from '../components/ui'
import { toneOf, useLotSize } from '../components/TrafficPieces'
import Mascot, { usePi } from '../components/Mascot'
import { addMove, bestMove, blockers, grid, makeBoard, N, EXIT_ROW, parkBoard, room, type Board, type Car, type Move } from '../lib/traffic'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { Emote, Face, FACE_CSS, STYLES, type FaceStyle, type Mood, type Role } from './traffic-faces'

/**
 * PROTOTYPE (hook traffic-4): a Traffic lot whose vehicles are characters, and
 * a car that drives itself out. The moment your car can see all the way to the
 * exit (or to its bay in Park it) its lights come on, it crouches, revs, drops
 * its shades and goes. That drive is the same one move as dragging it, so par
 * and stars don't move.
 *
 * Faces was picked from three looks (Faces, Road, Street). This round is the
 * faces themselves: thirteen feelings, in four styles (traffic-faces.tsx).
 */

/** play: your turn. wait: the road is clear but driving out would end a run. see: your car has noticed. go: it's driving. done: it's out, or in its bay. */
type Phase = 'play' | 'wait' | 'see' | 'go' | 'done'

/** The beat between the road clearing and your car moving: long enough to see why, too short to wait for. */
const SEE_MS = 560
const GO_MS = 640
/** Nothing touched for this long, and the lot nods off. */
const DOZE_MS = 14000

/* ---- Proposed sounds, in the style of src/lib/sound.ts. They move into `sfx` when the look is built. ---- */

let audio: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  if (!getData().sound) return
  audio ??= new AudioContext()
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime + start
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(audio.destination)
  o.start(t); o.stop(t + dur + 0.02)
}
/** A car's own pitch: five notes, trucks an octave down. */
const pitch = (i: number, len: number) => [523, 587, 659, 698, 784][i % 5] / (len === 3 ? 2 : 1)
const noise = {
  /** Your car sees the way out: two quick blips on the throttle. */
  rev() { tone(90, 0, 0.16, 'sawtooth', 0.045, 190); tone(100, 0.2, 0.26, 'sawtooth', 0.05, 260) },
  /** Your car backing into its bay. */
  reverse() { [0, 0.24, 0.48].forEach(t => tone(980, t, 0.11, 'square', 0.022)) },
  /** A car's voice, one for each feeling that makes a noise. */
  voice(mood: Mood, i: number, len: number) {
    const f = pitch(i, len)
    if (mood === 'held') tone(f, 0, 0.09, 'triangle', 0.06, f * 1.5)
    else if (mood === 'ouch') { tone(f, 0, 0.1, 'square', 0.03); tone(f * 1.26, 0, 0.1, 'square', 0.02); tone(f * 1.4, 0.12, 0.12, 'triangle', 0.05, f * 0.8) }
    else if (mood === 'stuck') [0, 0.1].forEach(t => tone(f * 0.5, t, 0.08, 'sawtooth', 0.03, f * 0.4))
    else if (mood === 'wow') tone(f, 0, 0.18, 'triangle', 0.07, f * 2)
    else if (mood === 'wink') { tone(f * 1.5, 0, 0.06, 'triangle', 0.05); tone(f * 2, 0.07, 0.1, 'triangle', 0.05) }
    else if (mood === 'sleepy') tone(f * 0.75, 0, 0.5, 'sine', 0.04, f * 0.4)
  },
  /** The lot sees you off: every car toots its own note. */
  cheer(cars: readonly Car[]) { cars.slice(1, 7).forEach((c, k) => tone(pitch(k + 1, c.len), 0.1 + k * 0.07, 0.1, 'triangle', 0.05, pitch(k + 1, c.len) * 1.2)) },
}

/* ---- Loops that run while nothing happens. CSS, on opacity and transform only, so a phone's compositor does them. ---- */

const CSS = FACE_CSS + `
@keyframes ta-idle { 0%, 100% { transform: none } 50% { transform: translateY(-.6px) } }
@keyframes ta-breathe { 0%, 100% { transform: none } 50% { transform: scale(1.025, .985) } }
@keyframes ta-rev { 0%, 100% { transform: translate(0, 0) } 25% { transform: translate(.8px, -.8px) } 75% { transform: translate(-.8px, .8px) } }
@keyframes ta-arrow { 0%, 100% { transform: none; opacity: .5 } 50% { transform: translateX(3px); opacity: 1 } }
@keyframes ta-puff { 0% { transform: scale(.3); opacity: 0 } 20% { opacity: .55 } 100% { transform: translate(var(--px), var(--py)) scale(1.3); opacity: 0 } }
@media (prefers-reduced-motion: reduce) { .ta-any { animation: none !important } }
`

/* ---- The vehicles ---- */

/** Which character a vehicle is, from its colour and length. */
const roleOf = (i: number, c: Car): Role => {
  const t = toneOf(i, c)
  if (i === 0) return 'you'
  if (c.len === 3) return t === 'sky' ? 'bus' : t === 'mint' ? 'lorry' : 'icecream'
  return t === 'sun' ? 'taxi' : t === 'mint' ? 'camper' : t === 'lime' ? 'mini' : t === 'pink' ? 'sweetheart' : t === 'orange' ? 'pickup' : t === 'lilac' ? 'sports' : 'beetle'
}

/** Where a face sits on a car, in the car's own 100-to-a-cell units: towards its nose, always upright. */
const faceAt = (c: Car) => { const L = c.len * 100 - 11; return c.dir === 'h' ? [L - 53, 42] : [44.5, L - 52] }

/**
 * A car or truck, drawn once facing right and turned for the lanes that go up
 * and down (they face down, as they do in the game today). A cell is 100 units.
 * It redraws only when its feeling or its gaze changes, not on every pixel of
 * a drag.
 */
interface VehicleProps { c: Car; i: number; style: FaceStyle; mood?: Mood; look?: readonly [number, number]; lights?: boolean; back?: boolean }
export const Vehicle = memo(function Vehicle({ c, i, style, mood = 'calm', look = [0, 0], lights = false, back = false }: VehicleProps) {
  const L = c.len * 100 - 11, H = 89, h = c.dir === 'h'
  const [paint, side] = PALETTE[toneOf(i, c)]
  // The candy "side" is always at the bottom of the screen, whichever way the car is turned.
  const top = h ? { x: 3, y: 5, width: L - 6, height: H - 16 } : { x: 3, y: 5, width: L - 12, height: H - 10 }
  const [fx, fy] = faceAt(c)
  return (
    <svg viewBox={h ? `0 0 ${L} ${H}` : `0 0 ${H} ${L}`} className="block size-full overflow-visible" preserveAspectRatio="none" aria-hidden>
      <g transform={h ? undefined : `translate(${H} 0) rotate(90)`}>
        {[0.17, 0.71].map(f => [0, H - 13].map(y => <rect key={`${f}${y}`} x={L * f} y={y} width="30" height="13" rx="5" fill="#2a2440" />))}
        <rect x="3" y="5" width={L - 6} height={H - 10} rx="25" fill={side} />
        <rect {...top} rx="24" fill={paint} />
        {/* Lamps: headlights at the nose, brake lights at the tail (white when it backs up). */}
        {[17, H - 29].map(y => <rect key={y} x={L - 14} y={y} width="9" height="14" rx="4.5" fill={lights ? '#fff6c2' : '#ffe9a8'} stroke={lights ? '#ffc83d' : 'none'} strokeWidth="3" />)}
        {[17, H - 29].map(y => <rect key={y} x="5" y={y} width="7" height="14" rx="3.5" fill={back ? '#ffffff' : '#b8324a'} />)}
        <g transform={c.len === 3 || roleOf(i, c) === 'pickup' ? 'translate(-6 0)' : i === 0 ? undefined : 'translate(-20 0)'}><Extras i={i} c={c} L={L} H={H} side={side} /></g>
      </g>
      <Face x={fx} y={fy} scale={h ? 1.15 : 1.02} style={style} role={roleOf(i, c)} mood={mood} look={look} seed={i} side={side} />
      {i === 0 && <text x={h ? 45 : H / 2} y={h ? H / 2 + 5 : 50} textAnchor="middle" fontSize="24" fontWeight="700" fill="#fff" style={{ fontFamily: 'var(--font-display)' }}>YOU</text>}
    </svg>
  )
}, (a, b) => a.c === b.c && a.i === b.i && a.style === b.style && a.mood === b.mood && a.look?.[0] === b.look?.[0] && a.look?.[1] === b.look?.[1] && a.lights === b.lights && a.back === b.back)

/** What makes each one itself: a taxi, a beetle, a pickup with crates, an ice cream van, a bus, a lorry of melons. */
function Extras({ i, c, L, H, side }: { i: number; c: Car; L: number; H: number; side: string }) {
  const m = H / 2 - 3
  /** Turns a picture on the roof back upright when the car faces down. */
  const upright = (x: number) => (c.dir === 'v' ? `rotate(-90 ${x} ${m})` : undefined)
  if (i === 0) return <><rect x="4" y={m - 25} width={L - 8} height="6" fill="#fff" opacity=".85" /><rect x="4" y={m + 19} width={L - 8} height="6" fill="#fff" opacity=".85" /></>
  const kind = toneOf(i, c)
  if (c.len === 3) {
    // The box or bed behind the cab.
    const bed = { x: 16, y: 12, width: L - 112, height: H - 30 }
    if (kind === 'sky') return <>{[0, 1, 2, 3].map(k => <rect key={k} x={24 + k * 42} y="17" width="30" height={H - 40} rx="8" fill="#e8f8ff" opacity=".9" />)}</>
    if (kind === 'mint') return <><rect {...bed} rx="10" fill={side} />{[0, 1, 2, 3, 4, 5].map(k => <g key={k}><circle cx={40 + Math.floor(k / 2) * 54} cy={27 + (k % 2) * 28} r="14" fill="#7cc24a" /><path d={`M${30 + Math.floor(k / 2) * 54} ${27 + (k % 2) * 28} h20`} stroke="#3f7d1c" strokeWidth="4" strokeLinecap="round" /></g>)}</>
    return <>
      <rect {...bed} rx="12" fill="#fff" opacity=".92" />
      {[0, 1, 2].map(k => <rect key={k} x={30 + k * 56} y="12" width="26" height={H - 30} fill="#ff8fb8" opacity=".85" />)}
      <g transform={upright(100)}><path d={`M84 ${m} L116 ${m} L100 ${m + 34} Z`} fill="#ffa76b" stroke="#d6702e" strokeWidth="3" strokeLinejoin="round" /><circle cx="100" cy={m - 9} r="18" fill="#fff6dc" stroke="#ffd9a0" strokeWidth="3" /><circle cx="106" cy={m - 24} r="6" fill="#ff6b6b" /></g>
    </>
  }
  if (kind === 'sun') return <>{[0, 1, 2, 3, 4, 5].flatMap(k => [0, 1].map(r => <rect key={`${k}${r}`} x={44 + k * 10} y={m - 10 + r * 10} width="10" height="10" fill={(k + r) % 2 ? '#2a2440' : '#ffffff'} />))}</>
  if (kind === 'orange') return <><rect x="16" y="14" width="70" height={H - 34} rx="9" fill={side} /><rect x="24" y="20" width="26" height="22" rx="4" fill="#ffd9a0" stroke="#b86a2a" strokeWidth="3" /><rect x="52" y="34" width="26" height="22" rx="4" fill="#ffe7c2" stroke="#b86a2a" strokeWidth="3" /></>
  if (kind === 'mint') return <><rect x="42" y={m - 9} width="66" height="18" rx="9" fill="#fff" opacity=".9" /><rect x="46" y={m - 3} width="58" height="6" rx="3" fill="#ff8fb8" /></>
  if (kind === 'lime') return <>{[[56, m - 12], [76, m + 10], [94, m - 10], [50, m + 14]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="7" fill="#fff" opacity=".8" />)}</>
  if (kind === 'pink') return <path transform={upright(74)} d={`M74 ${m + 16} c-26 -18 -16 -36 0 -24 c16 -12 26 6 0 24z`} fill="#fff" opacity=".9" />
  if (kind === 'lilac') return <><rect x="44" y="18" width="62" height={H - 42} rx="13" fill="#6b5fa3" /><rect x="52" y="22" width="18" height={H - 50} rx="7" fill="#ffd9a0" /><rect x="80" y="22" width="18" height={H - 50} rx="7" fill="#ffd9a0" /></>
  return <rect x="46" y="20" width="56" height={H - 46} rx="15" fill="#fff" opacity=".35" />
}

/* ---- The lot ---- */

interface Knock { car: number; x: number; y: number; n: number }
interface Slid { car: number; by: number; n: number }

function AliveLot({ style, cars, pos, goal, park, phase, drag, knock, slid, moods, looks, size, still, onDown }: {
  style: FaceStyle; cars: readonly Car[]; pos: readonly number[]; goal: number; park: boolean; phase: Phase
  drag: { car: number; px: number } | null; knock: Knock | null; slid: Slid | null
  moods: readonly Mood[]; looks: readonly (readonly [number, number])[]
  size: number; still: boolean; onDown: (i: number, e: RPointerEvent<HTMLButtonElement>) => void
}) {
  const cs = size / N, pad = 3, you = cars[0]
  const ready = phase !== 'play', leaving = phase === 'go' || phase === 'done', on = goal >= pos[0]
  const box = (c: Car, p: number) => {
    const h = c.dir === 'h'
    return { left: (h ? p : c.lane) * cs + pad, top: (h ? c.lane : p) * cs + pad, width: (h ? c.len : 1) * cs - 2 * pad, height: (h ? 1 : c.len) * cs - 2 * pad }
  }
  const bay = PALETTE[phase === 'done' ? 'mint' : 'coral'][0]
  return (
    <div className="relative mx-auto" style={{ width: size + 12 + (park ? 0 : 16), height: size + 12 }} role="group" aria-label={`Parking lot, ${cars.length} cars`}>
      <div className="absolute rounded-3xl bg-soft" style={{ left: 0, top: 0, width: size + 12, height: size + 12, boxShadow: '0 5px 0 var(--color-side)' }} />
      {!park && <>
        <div className="absolute bg-soft" style={{ left: size + 2, top: 6 + EXIT_ROW * cs + 3, width: 12, height: cs - 6 }} />
        <div className="absolute grid place-items-center" style={{ left: size + 7, top: 6 + EXIT_ROW * cs, width: 16, height: cs }} aria-hidden>
          <span className={`ta-any font-display text-xl font-bold ${ready ? 'text-mint-d' : 'text-muted'}`} style={{ animation: `ta-arrow ${ready ? 0.3 : 1.6}s infinite` }}>›</span>
        </div>
      </>}
      <div className="absolute" style={{ left: 6, top: 6, width: size, height: size }}>
        {Array.from({ length: N * N }, (_, k) => <span key={k} className="absolute block size-1.5 rounded-full bg-line" style={{ left: ((k % N) + 0.5) * cs - 3, top: (Math.floor(k / N) + 0.5) * cs - 3 }} />)}
        {park && <div className="absolute grid place-items-center rounded-xl font-display font-bold" style={{ ...box(you, goal), border: `3px solid ${bay}`, background: `${bay}33`, color: bay, fontSize: cs * 0.6 }}>P</div>}
        <Beam on={ready && phase !== 'done'} you={you} pos={pos[0]} goal={goal} park={park} cs={cs} still={still} />

        {cars.map((c, i) => {
          const h = c.dir === 'h', off = drag?.car === i ? drag.px : 0, mine = i === 0, b = box(c, leaving && mine && park ? goal : pos[i])
          const x = b.left + (h ? off : 0), y = b.top + (h ? 0 : off), out = mine && leaving && !park
          return (
            <motion.button key={i} type="button" initial={false} aria-label={mine ? 'Your car' : `${c.len === 3 ? 'Truck' : 'Car'} ${i}`}
              onPointerDown={e => onDown(i, e)} className="absolute touch-none select-none p-0"
              animate={{ x: out && !still ? size + cs * 1.2 : x, y, opacity: !out ? 1 : still ? 0 : [1, 1, 0] }}
              transition={still || drag?.car === i ? { duration: 0 }
                : out ? { duration: GO_MS / 1000, ease: [0.55, 0, 0.85, 0.5] }
                : mine && leaving ? { duration: GO_MS / 1000, ease: [0.45, 0, 0.2, 1] }
                : { type: 'spring', stiffness: 520, damping: 34 }}
              style={{ left: 0, top: 0, width: b.width, height: b.height, zIndex: mine ? 3 : drag?.car === i ? 4 : 2, cursor: 'grab' }}>
              <Body c={c} i={i} phase={phase} mood={moods[i]} knock={knock?.car === i ? knock : null} slid={slid?.car === i ? slid : null} on={on} park={park} still={still} delay={((h ? pos[i] : c.lane) * GO_MS) / 9000}>
                <Vehicle c={c} i={i} style={style} mood={moods[i]} look={looks[i]} lights={mine && ready} back={mine && ready && !on} />
              </Body>
              {mine && (phase === 'see' || phase === 'wait') && !still && <Exhaust c={c} on={on} />}
            </motion.button>
          )
        })}

        {/* What they feel, over everything: it stands above each car's face. */}
        {cars.map((c, i) => {
          if (still || (i === 0 && leaving && !park)) return null
          const b = box(c, leaving && i === 0 ? goal : pos[i]), [fx, fy] = faceAt(c), u = cs / 100, off = drag?.car === i ? drag.px : 0
          return <div key={`${i}${moods[i]}`} aria-hidden className="pointer-events-none absolute" style={{ left: b.left + fx * u + (c.dir === 'h' ? off : 0), top: b.top + (fy - 36) * u + (c.dir === 'h' ? 0 : off), zIndex: 6 }}><Emote mood={moods[i]} k={cs / 55} /></div>
        })}
      </div>
    </div>
  )
}

/**
 * How a car's body moves on top of where it is: a lift while you hold it, a nod
 * when it stops, a shove when it's bumped, a stamp when it's boxed in, a shiver
 * when one is coming at it, a hop as you drive by; and yours crouching, then
 * stretching as it goes. Played on the element, so the face keeps its place
 * from one moment to the next and glides instead of starting again.
 */
function Body({ c, i, phase, mood, knock, slid, on, park, still, delay, children }: {
  c: Car; i: number; phase: Phase; mood: Mood; knock: Knock | null; slid: Slid | null; on: boolean; park: boolean; still: boolean; delay: number; children: ReactNode
}) {
  const [ref, animate] = useAnimate<HTMLDivElement>()
  const h = c.dir === 'h', mine = i === 0, leaving = phase === 'go' || phase === 'done'
  const moment = mine && ready(phase) ? phase : leaving ? 'bye' : knock ? `k${knock.n}` : mood === 'stuck' || mood === 'held' || mood === 'brace' || mood === 'wink' || mood === 'sleepy' ? mood : slid ? `s${slid.n}` : 'rest'
  useEffect(() => {
    if (still) return
    const home = { x: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1 }
    const along = (v: number[]) => (h ? { x: v } : { y: v })
    const long = (v: number[]) => (h ? { scaleX: v, scaleY: v.map(k => 2 - k) } : { scaleY: v, scaleX: v.map(k => 2 - k) })
    const s = on ? 1 : -1
    const [frames, options]: [DOMKeyframesDefinition, AnimationOptions] =
      moment === 'see' ? [{ ...home, ...long([1, 1.05, 0.88]), ...along([0, 2 * s, -7 * s]) }, { duration: SEE_MS / 1000, ease: 'easeOut' }]
      : moment === 'go' ? [{ ...home, ...long(park ? [0.88, 1.1, 0.92, 1] : [0.88, 1.16, 1.1]), ...along([-7 * s, 0]) }, { duration: GO_MS / 1000 }]
      : moment === 'bye' ? [{ ...home, y: [0, -9, 0, -5, 0], rotate: [0, i % 2 ? 5 : -5, 0, i % 2 ? -4 : 4, 0] }, { duration: 0.6, delay }]
      : knock && moment === `k${knock.n}` ? [{ ...home, x: [0, knock.x * 7, -knock.x * 3, 0], y: [0, knock.y * 7, -knock.y * 3, 0], rotate: [0, 4, -3, 0] }, { duration: 0.34 }]
      : moment === 'stuck' ? [{ ...home, ...along([0, 3, -3, 3, -2, 0]) }, { duration: 0.34 }]
      : moment === 'brace' ? [{ ...home, scaleX: 0.95, scaleY: 0.95 }, { duration: 0.12 }]
      : moment === 'held' ? [{ ...home, scaleX: 1.06, scaleY: 1.06 }, { type: 'spring', stiffness: 600, damping: 14 }]
      : moment === 'wink' ? [{ ...home, rotate: [0, -5, 4, 0], y: [0, -4, 0] }, { duration: 0.36 }]
      : moment === 'sleepy' ? [{ ...home, scaleX: [1, 1.05, 1], scaleY: [1, 1.05, 1] }, { duration: 0.9 }]
      : slid && moment === `s${slid.n}` ? [{ ...home, ...long([1.08, 0.91, 1.03, 1]), ...along([0, Math.sign(slid.by) * 4, 0]) }, { duration: 0.36 }]
      : [home, { duration: 0.14 }]
    animate(ref.current, frames, options)
  // A moment is its name: everything else it uses is fixed while it lasts.
  }, [moment])
  const loop = still || phase === 'done' ? undefined : mine ? (phase === 'play' ? 'ta-idle .5s infinite' : 'ta-rev .09s infinite') : mood === 'doze' ? `ta-breathe 2.4s ${-i * 0.3}s infinite` : undefined
  return <div ref={ref} className="size-full"><div className="ta-any size-full" style={{ animation: loop }}>{children}</div></div>
}
const ready = (p: Phase) => p === 'see' || p === 'go'

/** Your car's headlights reach down the lane to the exit or the bay: the road is clear, and this is why it's about to go. */
function Beam({ on, you, pos, goal, park, cs, still }: { on: boolean; you: Car; pos: number; goal: number; park: boolean; cs: number; still: boolean }) {
  const h = you.dir === 'h', ahead = goal >= pos
  const from = ahead ? pos + you.len : goal, to = ahead ? (park ? goal + you.len : N) : pos
  const len = Math.max(0, to - from) * cs
  const deg = h ? (ahead ? 90 : 270) : ahead ? 180 : 0
  const color = ahead ? '#ffd84d' : '#a9ddff'
  const at: CSSProperties = h ? { left: from * cs, top: you.lane * cs + 5, width: len, height: cs - 10 } : { top: from * cs, left: you.lane * cs + 5, height: len, width: cs - 10 }
  const clip = h ? (ahead ? 'polygon(0 22%, 100% 0, 100% 100%, 0 78%)' : 'polygon(0 0, 100% 22%, 100% 78%, 0 100%)') : ahead ? 'polygon(22% 0, 78% 0, 100% 100%, 0 100%)' : 'polygon(0 0, 100% 0, 78% 100%, 22% 100%)'
  return (
    <AnimatePresence>
      {on && len > 0 && <motion.div aria-hidden className="pointer-events-none absolute"
        initial={still ? { opacity: 1 } : h ? { opacity: 0, scaleX: 0.1 } : { opacity: 0, scaleY: 0.1 }} animate={h ? { opacity: 1, scaleX: 1 } : { opacity: 1, scaleY: 1 }} exit={{ opacity: 0 }} transition={{ duration: still ? 0 : 0.2 }}
        style={{ ...at, transformOrigin: h ? (ahead ? 'left' : 'right') : ahead ? 'top' : 'bottom', clipPath: clip, background: `linear-gradient(${deg}deg, ${color}cc, ${color}33)` }} />}
    </AnimatePresence>
  )
}

/** Puffs out of the tail while your car revs. */
function Exhaust({ c, on }: { c: Car; on: boolean }) {
  const h = c.dir === 'h', back = on ? -1 : 1
  return <>{[0, 1, 2].map(k => (
    <span key={k} aria-hidden className="ta-any pointer-events-none absolute block rounded-full" style={{
      width: 13, height: 13, background: '#b9b0d6', opacity: 0,
      ...(h ? { top: `${30 + k * 12}%`, ...(on ? { left: -8 } : { right: -8 }) } : { left: `${30 + k * 12}%`, ...(on ? { top: -8 } : { bottom: -8 }) }),
      ['--px' as string]: h ? `${back * (12 + k * 4)}px` : `${(k - 1) * 6}px`, ['--py' as string]: h ? `${(k - 1) * 6}px` : `${back * (12 + k * 4)}px`,
      animation: `ta-puff .42s ${k * 0.12}s infinite`,
    }} />
  ))}</>
}

/* ---- The page ---- */

type Way = 'exit' | 'park'

/** A lot one move from a clear road (so the launch is one slide away), or from its start. */
function deal(way: Way, short: boolean): { board: Board; pos: number[] } {
  const board = way === 'park' ? parkBoard('Easy') : makeBoard('Easy')
  let pos = [...board.pos]
  while (short && board.left(pos) > 2) { const m = bestMove(board, pos); if (!m) break; pos = pos.slice(); pos[m[0]] = m[1] }
  return { board, pos }
}

/** Nothing stands between your car and the place that finishes the lot. */
const clear = (b: Board, pos: readonly number[]) => { const [lo, hi] = room(b.cars, pos, 0), d = b.goal - pos[0]; return d >= lo && d <= hi }

const ABOUT: Record<FaceStyle, string> = {
  Cast: 'Every vehicle is its own character: a grumpy cabbie, a one-eyed baby, a bus in glasses.',
  Movie: 'Huge eyes with lids and coloured irises, like cars in a cartoon film.',
  Cute: 'Small shiny eyes and pink cheeks. Soft and simple.',
  Googly: 'Stick-on eyes that swing about when a car moves, and big silly mouths.',
}
const FEELINGS: readonly { v: Mood; label: string; when: string }[] = [
  { v: 'calm', label: 'Calm', when: 'just parked' }, { v: 'curious', label: 'Curious', when: 'watching the car you hold' }, { v: 'held', label: 'Whee!', when: 'you pick it up' },
  { v: 'brace', label: 'Uh-oh', when: 'a car is about to touch it' }, { v: 'ouch', label: 'Ouch', when: 'bumped' }, { v: 'stuck', label: 'Cross', when: 'boxed in, and you tried to move it' },
  { v: 'worried', label: 'Worried', when: 'the way out would be over par' }, { v: 'wink', label: 'Wink', when: 'it just got out of your way' }, { v: 'wow', label: 'Wow!', when: 'your car sees the way out' },
  { v: 'cool', label: 'Cool', when: 'your car drives off' }, { v: 'cheer', label: 'Cheer', when: 'they see you off' }, { v: 'sleepy', label: 'Yawn', when: 'nothing has happened for a bit' }, { v: 'doze', label: 'Asleep', when: 'you left them alone' },
]
/** One of each character, for the close-up. */
const SHOW: readonly { i: number; c: Car }[] = [
  { i: 0, c: { dir: 'h', len: 2, lane: 0 } }, { i: 7, c: { dir: 'h', len: 2, lane: 0 } }, { i: 3, c: { dir: 'h', len: 2, lane: 0 } }, { i: 5, c: { dir: 'h', len: 2, lane: 0 } }, { i: 1, c: { dir: 'h', len: 3, lane: 0 } }, { i: 2, c: { dir: 'h', len: 3, lane: 0 } },
]

export default function TrafficAlive() {
  const [style, setStyle] = useState<FaceStyle>('Cast')
  const [way, setWay] = useState<Way>('exit')
  const [over, setOver] = useState(false)
  const [lot, setLot] = useState(() => ({ ...deal('exit', true), n: 0 }))
  const fresh = (w: Way, short: boolean) => setLot(l => ({ ...deal(w, short), n: l.n + 1 }))
  return (
    <div className="mx-auto max-w-md select-none">
      <style>{CSS}</style>
      <PageTitle title="Traffic faces" sub="Four face styles. Drag, bump and wait to see what they feel." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={style} onChange={setStyle} options={STYLES.map(v => ({ v, label: v }))} /></div>
      <p className="mb-3 text-center text-sm font-bold text-muted">{ABOUT[style]}</p>
      <Play key={lot.n} style={style} way={way} over={over} board={lot.board} start={lot.pos} onAgain={() => fresh(way, true)} />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Btn tone="orange" depth={5} className="px-3 text-base" onClick={() => fresh(way, true)}>One move away</Btn>
        <Btn tone="white" depth={5} className="px-3 text-base" onClick={() => fresh(way, false)}>A whole lot</Btn>
      </div>
      <CloseUp style={style} />
      <div className="mt-6 flex justify-center"><Segmented value={way} onChange={w => { setWay(w); fresh(w, true) }} options={[{ v: 'exit', label: 'One lot' }, { v: 'park', label: 'Park it' }]} /></div>
      <label className="mt-3 flex items-center gap-2 text-sm font-bold text-muted">
        <input type="checkbox" className="size-5" checked={over} onChange={e => { setOver(e.target.checked); fresh(way, true) }} />
        Rush hour, over par: your car waits for a tap, because driving out would end the run
      </label>
    </div>
  )
}

/** The feelings up close: pick one, and six of the cast show it. */
function CloseUp({ style }: { style: FaceStyle }) {
  const [mood, setMood] = useState<Mood>('calm')
  const f = FEELINGS.find(x => x.v === mood)!
  return (
    <div className="mt-6 rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
      <h2 className="font-display text-lg font-bold">Every feeling, up close</h2>
      <p className="text-sm font-bold text-muted">{f.label}: {f.when}</p>
      <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-7">
        {SHOW.map(({ i, c }) => {
          const L = c.len * 100 - 11
          return (
            <div key={i} className="relative" style={{ aspectRatio: `${L} / 89` }}>
              <Vehicle c={c} i={i} style={style} mood={mood === 'cool' && i !== 0 ? 'cheer' : mood} look={mood === 'curious' ? [-1, 0.3] : mood === 'wow' ? [1, 0] : [0, 0.1]} />
              <div key={mood} aria-hidden className="pointer-events-none absolute" style={{ left: `${((L - 53) / L) * 100}%`, top: '4%' }}><Emote mood={mood === 'cool' && i !== 0 ? 'cheer' : mood} k={1.1} /></div>
            </div>
          )
        })}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">{FEELINGS.map(x => <Chip key={x.v} on={x.v === mood} tone="lilac" onClick={() => { setMood(x.v); noise.voice(x.v, 1, 2) }}>{x.label}</Chip>)}</div>
    </div>
  )
}

function Play({ style, way, over, board: b, start, onAgain }: { style: FaceStyle; way: Way; over: boolean; board: Board; start: number[]; onAgain: () => void }) {
  const still = !!useReducedMotion(), park = way === 'park'
  const [pos, setPos] = useState(start)
  const [hist, setHist] = useState<Move[]>([])
  const [phase, setPhase] = useState<Phase>('play')
  const [drag, setDrag] = useState<{ car: number; px: number } | null>(null)
  const [knock, setKnock] = useState<Knock | null>(null)
  const [slid, setSlid] = useState<Slid | null>(null)
  /** Short feelings a car is having, over whatever it would feel otherwise. */
  const [felt, setFelt] = useState<Readonly<Record<number, Mood>>>({})
  /** Where a car glances while nothing happens. */
  const [glance, setGlance] = useState<{ car: number; at: readonly [number, number] } | null>(null)
  const [asleep, setAsleep] = useState(false)
  const [box, size] = useLotSize(360)
  const [pi, react] = usePi('think')
  const cs = size / N

  const timers = useRef<number[]>([]), feels = useRef<Record<number, number>>({})
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => () => { stop(); Object.values(feels.current).forEach(clearTimeout) }, [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  function feel(car: number, mood: Mood, ms: number) {
    clearTimeout(feels.current[car])
    setFelt(f => ({ ...f, [car]: mood })); noise.voice(mood, car, b.cars[car].len)
    feels.current[car] = window.setTimeout(() => setFelt(f => { const g = { ...f }; delete g[car]; return g }), ms)
  }

  /* While nothing happens one car at a time glances about, winks or yawns, and after a while they all nod off. */
  const touched = useRef(0)
  const touch = () => { touched.current = performance.now(); setAsleep(false); setGlance(null) }
  useEffect(() => {
    touched.current = performance.now()
    if (still || phase !== 'play') return
    const t = window.setInterval(() => {
      if (dragging.current) return
      const idle = performance.now() - touched.current
      if (idle > DOZE_MS) { setAsleep(true); return }
      const car = Math.floor(Math.random() * b.cars.length), a = Math.random() * Math.PI * 2
      if (idle > DOZE_MS * 0.6 && Math.random() < 0.7) {
        clearTimeout(feels.current[car]); setFelt(f => ({ ...f, [car]: 'sleepy' }))
        feels.current[car] = window.setTimeout(() => setFelt(f => { const g = { ...f }; delete g[car]; return g }), 1500)
      } else { setGlance({ car, at: [Math.cos(a), Math.sin(a) * 0.8] }); later(() => setGlance(null), 1100) }
    }, 2100)
    return () => clearInterval(t)
  }, [still, phase, b])

  const h0 = b.cars[0].dir === 'h', on = b.goal >= pos[0], leaving = phase === 'go' || phase === 'done'
  /** The car the one you're holding is about to touch: it braces. */
  const brace = (() => {
    if (!drag) return -1
    const [lo, hi] = room(b.cars, pos, drag.car), c = b.cars[drag.car], h = c.dir === 'h', at = drag.px / cs
    const s = hi > 0 && at > hi - 0.35 ? 1 : lo < 0 && at < lo + 0.35 ? -1 : 0
    if (!s) return -1
    const p = s > 0 ? pos[drag.car] + hi + c.len : pos[drag.car] + lo - 1
    return p < 0 || p >= N ? -1 : grid(b.cars, pos)[h ? c.lane * N + p : p * N + c.lane]
  })()
  const moods = b.cars.map((_, i): Mood =>
    leaving ? (i === 0 ? 'cool' : 'cheer')
    : i === 0 && phase === 'see' ? 'wow' : i === 0 && phase === 'wait' ? 'worried'
    : drag?.car === i ? 'held' : felt[i] ? felt[i] : brace === i ? 'brace'
    : drag ? 'curious' : phase === 'see' ? 'curious' : asleep ? 'doze' : 'calm')
  const mid = (i: number) => { const c = b.cars[i], a = pos[i] + c.len / 2 + (drag?.car === i ? drag.px / cs : 0); return c.dir === 'h' ? [a, c.lane + 0.5] : [c.lane + 0.5, a] }
  /** Your car watches whatever stands in its way; the rest look ahead, or at whoever is moving. */
  const first = blockers(b.cars, pos, b.goal).first[0]
  const looks = b.cars.map((c, i): readonly [number, number] => {
    const ahead: readonly [number, number] = h0 ? [on ? 1 : -1, 0] : [0, on ? 1 : -1]
    if (i === 0 && phase !== 'play') return ahead
    const at = drag && drag.car !== i ? drag.car : phase !== 'play' && i !== 0 ? 0 : i === 0 && !drag && first !== undefined ? first : -1
    if (at < 0) return glance?.car === i ? glance.at : c.dir === 'h' ? [0.6, 0.1] : [0, 0.6]
    const [x, y] = mid(i), [tx, ty] = mid(at), d = Math.hypot(tx - x, ty - y) || 1
    // To the nearest eighth, so eyes step along with a drag instead of redrawing on every pixel.
    return [Math.round(((tx - x) / d) * 8) / 8, Math.round(((ty - y) / d) * 8) / 8]
  })

  function launch(from: number[]) {
    setPhase('see'); setDrag(null); setFelt({})
    noise.voice('wow', 0, 2)
    if (on || b.goal >= from[0]) noise.rev(); else noise.reverse()
    later(() => {
      setPhase('go'); setHist(h => addMove(h, 0, from[0], b.goal)); buzz(20)
      if (!park) sfx.vroom()
      noise.cheer(b.cars)
      later(() => { setPhase('done'); if (park) sfx.showLift(); else sfx.par(); react('party') }, still ? 0 : GO_MS)
    }, still ? 200 : SEE_MS)
  }

  function commit(car: number, to: number) {
    const from = pos[car]
    if (from === to) return
    const np = pos.slice(); np[car] = to
    const freed = blockers(b.cars, pos, b.goal).first.includes(car) && !blockers(b.cars, np, b.goal).first.includes(car)
    setPhase('play'); setPos(np); setHist(h => addMove(h, car, from, to)); setSlid(s => ({ car, by: to - from, n: (s?.n ?? 0) + 1 }))
    sfx.slide(Math.abs(to - from)); sfx.park()
    if (freed) feel(car, 'wink', 900)
    if (!clear(b, np)) return
    // In a Rush hour run a lot out over par ends it, so there the car asks first.
    if (over) { setPhase('wait'); noise.rev() } else later(() => launch(np), still ? 0 : 160)
  }

  function undo() {
    const last = hist[hist.length - 1]
    if (!last || leaving) return
    stop(); touch(); setPhase('play'); setFelt({}); setKnock(null); setSlid(null)
    const np = pos.slice(); np[last.car] = last.from
    setPos(np); setHist(hist.slice(0, -1)); sfx.swish()
  }

  const dragging = useRef<{ car: number; start: number; lo: number; hi: number; bumped: boolean } | null>(null)
  function onDown(i: number, e: RPointerEvent<HTMLButtonElement>) {
    touch()
    if (phase === 'wait' && i === 0) { launch(pos); return }
    if ((phase !== 'play' && phase !== 'wait') || dragging.current || (phase === 'play' && clear(b, pos))) return
    const [lo, hi] = room(b.cars, pos, i), h = b.cars[i].dir === 'h'
    dragging.current = { car: i, start: h ? e.clientX : e.clientY, lo, hi, bumped: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    setKnock(null); setFelt(f => { const g = { ...f }; delete g[i]; return g })
    noise.voice('held', i, b.cars[i].len)
    const move = (ev: PointerEvent) => {
      const d = dragging.current
      if (!d) return
      const raw = (h ? ev.clientX : ev.clientY) - d.start
      if (!d.bumped && (raw < d.lo * cs - 14 || raw > d.hi * cs + 14)) {
        d.bumped = true; sfx.bump(); buzz(15)
        const s = raw > 0 ? 1 : -1, c = b.cars[i], p = s > 0 ? pos[i] + d.hi + c.len : pos[i] + d.lo - 1
        const hit = p < 0 || p >= N ? -1 : grid(b.cars, pos)[h ? c.lane * N + p : p * N + c.lane]
        if (hit >= 0) { setKnock(k => ({ car: hit, x: h ? s : 0, y: h ? 0 : s, n: (k?.n ?? 0) + 1 })); feel(hit, 'ouch', 1000) }
      }
      setDrag({ car: i, px: Math.max(d.lo * cs, Math.min(d.hi * cs, raw)) })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      const d = dragging.current
      dragging.current = null; setDrag(null); touched.current = performance.now()
      if (!d) return
      const steps = Math.max(d.lo, Math.min(d.hi, Math.round(((h ? ev.clientX : ev.clientY) - d.start) / cs)))
      if (steps) commit(i, pos[i] + steps)
      else if (!d.lo && !d.hi) { sfx.bump(); feel(i, 'stuck', 1200) }
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    setDrag({ car: i, px: 0 })
  }

  const said = phase === 'done' ? (park ? 'Parked, all by itself!' : 'Off it goes!')
    : phase === 'see' || phase === 'go' ? (park ? 'It can see the bay!' : 'It can see the way out!')
    : phase === 'wait' ? 'The road is clear, but that would be over par. Undo, or tap your car to drive out and end the run.'
    : asleep ? 'Shh, they nodded off. Touch one to wake them.'
    : park ? 'Clear the way to the bay marked P. Your car parks itself.' : 'Clear the road. Your car drives itself out.'
  return <>
    <div className="flex items-center gap-3">
      <Mascot {...pi} size={52} />
      <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold leading-snug" aria-live="polite">{said}</p>
      <span className="num font-display text-sm font-bold text-muted">{hist.length} {hist.length === 1 ? 'move' : 'moves'}</span>
    </div>
    <div ref={box} className="relative mt-3">
      <AliveLot style={style} cars={b.cars} pos={pos} goal={b.goal} park={park} phase={phase} drag={drag} knock={knock} slid={slid} moods={moods} looks={looks} size={size} still={still} onDown={onDown} />
    </div>
    <div className="mt-4 grid grid-cols-2 gap-3">
      <Btn tone="white" depth={5} className="px-3 text-base" disabled={!hist.length || leaving} onClick={undo}>Undo</Btn>
      <Btn tone="mint" depth={5} className="px-3 text-base" disabled={phase !== 'done'} onClick={onAgain}>Again</Btn>
    </div>
  </>
}
