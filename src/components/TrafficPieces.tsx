import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useAnimate, type AnimationOptions, type DOMKeyframesDefinition } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { Icon } from './icons'
import type { Aim } from './HowTo'
import { Emote, Face, type Gaze, type Mood, type Phase } from './TrafficFaces'
import { EXIT_ROW, GOAL, N, RUSH_START, RUSH_TOP, type Car } from '../lib/traffic'

/**
 * Traffic's pieces: the cars and trucks, each with its own look and a face
 * (TrafficFaces.tsx), and the lot they stand in (a 6 × 6 board with a gap in
 * the right wall where your row leaves, or a marked bay and no gap in Park
 * it). The page and the How to play sheet both draw with them.
 */

const TONES: Tone[] = ['sun', 'sky', 'mint', 'lilac', 'pink', 'lime', 'orange']
/** Your car is always coral; trucks are violet, sky or mint; cars take the rest of the palette in turn. */
export const toneOf = (i: number, c: Car): Tone => (i === 0 ? 'coral' : c.len === 3 ? (['violet', 'sky', 'mint'] as Tone[])[i % 3] : TONES[i % TONES.length])

/** Where a face sits on a car, in the car's own 100-to-a-cell units: towards its nose, always upright. */
const faceAt = (c: Car): [number, number] => { const L = c.len * 100 - 11; return c.dir === 'h' ? [L - 53, 42] : [44.5, L - 52] }

interface VehicleProps { c: Car; i: number; mood: Mood; look: Gaze; /** Its headlights are on. */ lights?: boolean; /** It's backing up: white lamps at the tail. */ back?: boolean }
/**
 * One car or truck, seen from above: wheels, paint with the app's darker side,
 * lamps, something on the roof that makes it itself, and its face. Drawn once
 * facing right (a cell is 100 units) and turned to face down in the lanes that
 * go up and down. Yours says YOU. It redraws only when its feeling or its gaze
 * changes, not on every pixel of a drag.
 */
export const Vehicle = memo(function Vehicle({ c, i, mood, look, lights = false, back = false }: VehicleProps) {
  const L = c.len * 100 - 11, H = 89, h = c.dir === 'h'
  const tone = toneOf(i, c), [paint, side] = PALETTE[tone], [fx, fy] = faceAt(c)
  // The candy "side" is always at the bottom of the screen, whichever way the car is turned.
  const top = h ? { x: 3, y: 5, width: L - 6, height: H - 16 } : { x: 3, y: 5, width: L - 12, height: H - 10 }
  return (
    <svg viewBox={h ? `0 0 ${L} ${H}` : `0 0 ${H} ${L}`} className="block size-full overflow-visible" preserveAspectRatio="none" aria-hidden>
      <g transform={h ? undefined : `translate(${H} 0) rotate(90)`}>
        {[0.17, 0.71].map(f => [0, H - 13].map(y => <rect key={`${f}${y}`} x={L * f} y={y} width="30" height="13" rx="5" fill="#2a2440" />))}
        <rect x="3" y="5" width={L - 6} height={H - 10} rx="25" fill={side} />
        <rect {...top} rx="24" fill={paint} />
        {[17, H - 29].map(y => <g key={y}>
          <rect x={L - 14} y={y} width="9" height="14" rx="4.5" fill={lights ? '#fff6c2' : '#ffe9a8'} stroke={lights ? '#ffc83d' : 'none'} strokeWidth="3" />
          <rect x="5" y={y} width="7" height="14" rx="3.5" fill={back ? '#ffffff' : '#b8324a'} />
        </g>)}
        <g transform={c.len === 3 || tone === 'orange' ? 'translate(-6 0)' : i === 0 ? undefined : 'translate(-20 0)'}><Extras i={i} c={c} L={L} H={H} side={side} /></g>
      </g>
      <Face x={fx} y={fy} scale={h ? 1.15 : 1.02} mood={mood} look={look} seed={i} lid={side} shades={i === 0} />
      {i === 0 && <text x={h ? 45 : H / 2} y={h ? H / 2 + 5 : 50} textAnchor="middle" fontSize="24" fontWeight="700" fill={PALETTE.coral[2]} style={{ fontFamily: 'var(--font-display)' }}>YOU</text>}
    </svg>
  )
}, (a, b) => a.c === b.c && a.i === b.i && a.mood === b.mood && a.look[0] === b.look[0] && a.look[1] === b.look[1] && a.lights === b.lights && a.back === b.back)

/** What makes each one itself: a taxi, a pickup with crates, an open-top, an ice cream van, a bus, a lorry of melons. */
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

/** A ring round a car: `first` on your road, `second` in the way of one that is, `hint` the car to move next. */
export type Glow = 'first' | 'second' | 'hint' | null
const GLOW: Record<Exclude<Glow, null>, string> = { first: '#ffa76b', second: '#c9b8ff', hint: '#22c493' }

export type CarTarget = `c${number}`

/** The car another one just knocked into, and which way it was pushed; `n` counts knocks, so two in a row both show. */
export interface Knock { car: number; x: number; y: number; n: number }
/** The car that just slid, and how far; `n` counts slides. */
export interface Slid { car: number; by: number; n: number }

/**
 * The bay, painted on the ground so other cars drive over it: the two cells
 * your car has to fill, marked P, on a round plate that turns slowly. Once
 * your car is in, it goes green and spins up for the show lift.
 */
function BayMark({ left, top, width, height, cs, parked, still }: { left: number; top: number; width: number; height: number; cs: number; parked: boolean; still: boolean }) {
  const color = PALETTE[parked ? 'mint' : 'coral'][0], r = cs * 0.98
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" aria-hidden>
      <motion.div key={parked ? 'fast' : 'slow'} className="absolute rounded-full" initial={{ rotate: 0 }} style={{ left: left + width / 2 - r, top: top + height / 2 - r, width: 2 * r, height: 2 * r, border: `4px dashed ${color}`, background: `${color}1f` }}
        animate={still ? { rotate: 0 } : { rotate: 360 }} transition={still ? { duration: 0 } : { duration: parked ? 2 : 14, repeat: Infinity, ease: 'linear' }} />
      <div className="absolute grid place-items-center rounded-xl font-display font-bold" style={{ left, top, width, height, border: `3px solid ${color}`, background: `${color}33`, color, fontSize: cs * 0.6 }}>P</div>
    </div>
  )
}

/** How long your car takes to notice the road is clear and rev up, and then to drive off. */
export const SEE_S = 0.56, DRIVE_S = 0.64

export function Lot({ cars, pos, phase, bay, moods, looks, knock, slid, glow, ghost, onGhost, drag, onDown, onKey, aim, size, still }: {
  cars: readonly Car[]; pos: readonly number[]
  /** Where your car is on its way out. */
  phase: Phase
  /** Park it: the bay's place on your car's lane. A lot with a bay has no exit. */
  bay?: number
  /** What each car feels and where it looks (TrafficFaces.tsx). */
  moods: readonly Mood[]; looks: readonly Gaze[]
  knock?: Knock | null
  slid?: Slid | null
  glow?: (i: number) => Glow
  /** A dashed outline of where a car should go (the last hint); tap it to slide the car there. */
  ghost?: { car: number; at: number } | null
  onGhost?: (car: number, at: number) => void
  /** The car being dragged and how far it has been pulled, in pixels. */
  drag?: { car: number; px: number } | null
  onDown?: (i: number, e: RPointerEvent<HTMLButtonElement>) => void
  onKey?: (i: number, e: KeyboardEvent<HTMLButtonElement>) => void
  aim?: Aim<CarTarget>
  size: number
  /** No motion: for reduced motion and the How to play still frame. */
  still?: boolean
}) {
  const cs = size / N, pad = 3, park = bay !== undefined, goal = bay ?? GOAL
  const spring = still ? { duration: 0 } : { type: 'spring' as const, stiffness: 520, damping: 34 }
  const ready = phase !== 'play', leaving = phase === 'go' || phase === 'done', parked = park && phase === 'done'
  // Your car goes backwards only into a bay behind it. It's at the goal once it drives, so the way it faces is kept from before.
  const last = useRef(1)
  if (!leaving) last.current = goal >= pos[0] ? 1 : -1
  const s = last.current
  const box = (c: Car, p: number) => {
    const h = c.dir === 'h'
    return { left: (h ? p : c.lane) * cs + pad, top: (h ? c.lane : p) * cs + pad, width: (h ? c.len : 1) * cs - 2 * pad, height: (h ? 1 : c.len) * cs - 2 * pad }
  }
  return (
    <div className="relative mx-auto" style={{ width: size + (park ? 12 : 28), height: size + 12 }} role="group" aria-label={`Parking lot, ${cars.length} cars. ${park ? bayWords(cars[0], bay) : 'The exit is on the right of your row.'}`}>
      <div className="absolute rounded-3xl bg-soft" style={{ left: 0, top: 0, width: size + 12, height: size + 12, boxShadow: '0 5px 0 var(--color-side)' }} />
      {!park && <>
        <div className="absolute bg-soft" style={{ left: size + 4, top: 6 + EXIT_ROW * cs + 4, width: 10, height: cs - 8 }} />
        {/* The way out's arrow nudges now and then, and hurries once your road is clear. */}
        <div className={`absolute font-display text-lg font-bold leading-none ${ready ? 'text-mint-d' : 'text-muted'} ${still ? '' : `car-arrow ${ready ? 'go' : ''}`}`} style={{ left: size + 13, top: 6 + EXIT_ROW * cs + cs / 2 - 10 }} aria-hidden>›</div>
      </>}
      <div className="absolute" style={{ left: 6, top: 6, width: size, height: size }}>
        {Array.from({ length: N * N }, (_, k) => (
          <span key={k} className="absolute block size-1.5 rounded-full bg-line" style={{ left: (k % N) * cs + cs / 2 - 3, top: Math.floor(k / N) * cs + cs / 2 - 3 }} />
        ))}
        {park && <BayMark {...box(cars[0], bay)} cs={cs} parked={parked} still={!!still} />}
        <Beam on={ready && !leaving} you={cars[0]} pos={pos[0]} goal={goal} park={park} cs={cs} still={!!still} />
        {ghost && (
          <button type="button" aria-label="Slide it here" onClick={() => onGhost?.(ghost.car, ghost.at)}
            className="absolute rounded-xl border-2 border-dashed"
            style={{ ...box(cars[ghost.car], ghost.at), borderColor: PALETTE[toneOf(ghost.car, cars[ghost.car])][1], background: `${PALETTE[toneOf(ghost.car, cars[ghost.car])][0]}33` }} />
        )}
        {cars.map((c, i) => {
          const h = c.dir === 'h', mine = i === 0, off = drag?.car === i ? drag.px : 0, drives = mine && leaving, out = drives && !park
          const b = box(c, pos[i])
          const g = glow?.(i) ?? null
          return (
            <motion.button key={i} type="button" ref={aim?.(`c${i}`)}
              aria-label={mine ? `Your car, slides ${h ? 'left and right' : 'up and down'}` : `${c.len === 3 ? 'Truck' : 'Car'} ${i}, slides ${h ? 'left and right' : 'up and down'}`}
              onPointerDown={onDown ? e => onDown(i, e) : undefined} onKeyDown={onKey ? e => onKey(i, e) : undefined}
              className="absolute touch-none select-none p-0 focus-visible:outline-3 focus-visible:outline-violet"
              initial={false}
              animate={{ x: out ? size + cs * 0.6 : b.left + (h ? off : 0), y: b.top + (h ? 0 : off), opacity: !out ? 1 : still ? 0 : [1, 1, 0] }}
              transition={drag?.car === i || still ? { duration: 0 } : out ? { duration: DRIVE_S, ease: [0.55, 0, 0.85, 0.5] } : drives ? { duration: DRIVE_S, ease: [0.45, 0, 0.2, 1] } : spring}
              style={{ left: 0, top: 0, width: b.width, height: b.height, cursor: onDown ? 'grab' : 'default', zIndex: mine ? 3 : drag?.car === i ? 4 : 2,
                filter: g ? `drop-shadow(0 0 6px ${GLOW[g]})` : undefined }}>
              <CarMotion c={c} i={i} phase={phase} park={park} s={s} mood={moods[i]} knock={knock?.car === i ? knock : null} slid={slid?.car === i ? slid : null} still={!!still} delay={((h ? pos[i] : c.lane) * DRIVE_S) / 9}>
                <Vehicle c={c} i={i} mood={moods[i]} look={looks[i]} lights={mine && ready && !parked} back={mine && ready && !parked && s < 0} />
              </CarMotion>
              {mine && ready && !leaving && !still && <Exhaust h={h} s={s} />}
              {g && <span className="pointer-events-none absolute -inset-1 rounded-2xl border-3" style={{ borderColor: GLOW[g], borderStyle: g === 'second' ? 'dashed' : 'solid' }} />}
            </motion.button>
          )
        })}
        {/* What they feel, over everything, above each car's face. */}
        {!still && cars.map((c, i) => {
          if (moods[i] === 'calm' || moods[i] === 'curious' || (i === 0 && leaving)) return null
          const b = box(c, pos[i]), [fx, fy] = faceAt(c), u = cs / 100, off = drag?.car === i ? drag.px : 0, h = c.dir === 'h'
          return <div key={`${i}${moods[i]}`} aria-hidden className="pointer-events-none absolute" style={{ left: b.left + fx * u, top: b.top + (fy - 36) * u, transform: `translate(${h ? off : 0}px, ${h ? 0 : off}px)`, zIndex: 6 }}><Emote mood={moods[i]} k={cs / 55} /></div>
        })}
      </div>
    </div>
  )
}

/** Where the bay is, in words. */
const bayWords = (you: Car, at: number) =>
  you.dir === 'h' ? `Your bay is in row ${you.lane + 1}, columns ${at + 1} and ${at + 2}.` : `Your bay is in column ${you.lane + 1}, rows ${at + 1} and ${at + 2}.`

/** How long the show lift takes: up, once round, and down. */
export const LIFT_S = 1.5

/**
 * How a car's body moves on top of where it is: a lift while you hold it, a nod
 * when it stops, a shove when it's bumped, a stamp when it's boxed in, a flinch
 * when one is coming at it, and a hop as you leave. Yours crouches and then
 * stretches as it goes, and in Park it the plate lifts it, turns it once and
 * sets it down. Each is played on the element, so the face keeps its place from
 * one moment to the next and glides instead of starting again.
 */
function CarMotion({ c, i, phase, park, s, mood, knock, slid, still, delay, children }: {
  c: Car; i: number; phase: Phase; park: boolean
  /** Which way your car is off to: 1 forwards, -1 backing into its bay. */
  s: number
  mood: Mood; knock: Knock | null; slid: Slid | null; still: boolean; delay: number; children: ReactNode
}) {
  const [el, animate] = useAnimate<HTMLDivElement>()
  const h = c.dir === 'h', mine = i === 0, leaving = phase === 'go' || phase === 'done'
  const moment = mine && (phase === 'see' || leaving) ? (park && phase === 'done' ? 'lift' : leaving ? 'go' : 'see')
    // In Park it the others wait for the plate before they hop, and nobody hops when a run ends.
    : leaving ? (mood === 'worried' || (park && phase === 'go') ? 'rest' : 'bye')
    : mood === 'held' || mood === 'stuck' || mood === 'brace' || mood === 'wink' || mood === 'sleepy' ? mood
    : knock ? `k${knock.n}` : slid ? `s${slid.n}` : 'rest'
  useEffect(() => {
    if (still) return
    const home = { x: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1, boxShadow: '0 0px 0px rgb(0 0 0 / 0)' }
    const along = (v: number[]) => (h ? { x: v } : { y: v })
    const long = (v: number[]) => (h ? { scaleX: v, scaleY: v.map(k => 2 - k) } : { scaleY: v, scaleX: v.map(k => 2 - k) })
    const [frames, options]: [DOMKeyframesDefinition, AnimationOptions] =
      moment === 'see' ? [{ ...home, ...long([1, 1.05, 0.88]), ...along([0, 2 * s, -7 * s]) }, { duration: SEE_S, ease: 'easeOut' }]
      : moment === 'go' ? [{ ...home, ...long(park ? [0.88, 1.1, 0.92, 1] : [0.88, 1.16, 1.1]), ...along([-7 * s, 0]) }, { duration: DRIVE_S }]
      : moment === 'lift' ? [{ ...home, scaleX: [1, 1.28, 1.28, 1], scaleY: [1, 1.28, 1.28, 1], rotate: [0, 0, 360, 360], boxShadow: ['0 0px 0px rgb(0 0 0 / 0)', '0 14px 22px rgb(0 0 0 / .35)', '0 14px 22px rgb(0 0 0 / .35)', '0 0px 0px rgb(0 0 0 / 0)'] }, { duration: LIFT_S, times: [0, 0.2, 0.8, 1], ease: 'easeInOut' }]
      : moment === 'bye' ? [{ ...home, y: [0, -9, 0, -5, 0], rotate: [0, i % 2 ? 5 : -5, 0, i % 2 ? -4 : 4, 0] }, { duration: 0.6, delay: park ? 0.4 + (i % 5) * 0.12 : delay }]
      : knock && moment === `k${knock.n}` ? [{ ...home, x: [0, knock.x * 7, -knock.x * 3, 0], y: [0, knock.y * 7, -knock.y * 3, 0], rotate: [0, 4, -3, 0] }, { duration: 0.34 }]
      : moment === 'stuck' ? [{ ...home, ...along([0, 3, -3, 3, -2, 0]) }, { duration: 0.34 }]
      : moment === 'brace' ? [{ ...home, scaleX: 0.95, scaleY: 0.95 }, { duration: 0.12 }]
      : moment === 'held' ? [{ ...home, scaleX: 1.06, scaleY: 1.06 }, { type: 'spring', stiffness: 600, damping: 14 }]
      : moment === 'wink' ? [{ ...home, rotate: [0, -5, 4, 0], y: [0, -4, 0] }, { duration: 0.36 }]
      : moment === 'sleepy' ? [{ ...home, scaleX: [1, 1.05, 1], scaleY: [1, 1.05, 1] }, { duration: 0.9 }]
      : slid && moment === `s${slid.n}` ? [{ ...home, ...long([1.08, 0.91, 1.03, 1]), ...along([0, Math.sign(slid.by) * 4, 0]) }, { duration: 0.36 }]
      : [home, { duration: 0.14 }]
    animate(el.current, frames, options)
  // A moment is its name: everything else it uses is fixed while it lasts.
  }, [moment, still])
  const loop = still || leaving ? '' : mine ? (phase === 'play' ? 'car-idle' : 'car-rev') : mood === 'doze' ? 'car-breathe' : ''
  return <div ref={el} className="size-full rounded-3xl"><div className={`size-full ${loop}`}>{children}</div></div>
}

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

/** Puffs out of your car's tail while it revs. */
function Exhaust({ h, s }: { h: boolean; s: number }) {
  return <>{[0, 1, 2].map(k => {
    const side = `${30 + k * 12}%`, far = -s * (12 + k * 4), drift = (k - 1) * 6
    const at: CSSProperties = h ? { top: side, ...(s > 0 ? { left: -8 } : { right: -8 }) } : { left: side, ...(s > 0 ? { top: -8 } : { bottom: -8 }) }
    return <span key={k} aria-hidden className="pointer-events-none absolute block size-3 rounded-full bg-muted opacity-0"
      style={{ ...at, ['--x' as string]: `${h ? far : drift}px`, ['--y' as string]: `${h ? drift : far}px`, animation: `car-puff .42s ${k * 0.12}s infinite` }} />
  })}</>
}

/** The lot's side in pixels: as wide as its box allows (less room for the exit arrow), up to `max`. */
export function useLotSize(max: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [w, setW] = useState(max)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(([e]) => setW(Math.min(max, Math.floor(e.contentRect.width) - 30)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [max])
  return [ref, w] as const
}

/**
 * Rush hour's road: one marker per lot with its par, a tick on each lot
 * cleared at par, your car on the lot you're on (coral when that lot ended the
 * run) and a trophy at your best run. It shows the last three lots cleared and
 * the next ones, so the climb in par is always in view. `start` is the first
 * lot's par (the How to play sheet starts lower).
 */
export function RushRoad({ cleared, best, missed = false, start = RUSH_START, still = false }: { cleared: number; best: number; missed?: boolean; start?: number; still?: boolean }) {
  const first = Math.max(0, cleared - 3), shown = Array.from({ length: 6 }, (_, k) => first + k)
  const parAt = (i: number) => Math.min(start + i, RUSH_TOP)
  const [coral, coralSide] = PALETTE.coral
  return (
    <div className="rounded-3xl bg-card px-3 pb-2 pt-3 shadow-[0_5px_0_var(--color-side)]" role="group"
      aria-label={`Rush hour: ${cleared} ${cleared === 1 ? 'lot' : 'lots'} at par in a row, best ${Math.max(best, cleared)}. ${missed ? 'Run over' : `This lot is par ${parAt(cleared)}`}.`}>
      <div className="relative flex items-end justify-between" aria-hidden>
        <div className="absolute inset-x-1 bottom-[18px] h-1.5 rounded-full bg-line" />
        {shown.map(i => {
          const done = i < cleared, here = i === cleared, flag = !here && i === best - 1 && best > 0
          return (
            <div key={i} className="relative z-10 flex w-11 flex-col items-center">
              <div className="grid h-7 place-items-center">
                {here && <motion.div layoutId="rush-car" transition={still ? { duration: 0 } : { type: 'spring', stiffness: 420, damping: 30 }}
                  className="h-5 w-9 rounded-md" style={{ background: coral, boxShadow: `inset 0 -3px 0 ${coralSide}` }} />}
                {flag && <span className="text-lilac-d"><Icon name="trophy" size={20} /></span>}
              </div>
              <motion.div initial={false} animate={{ scale: here ? 1.12 : 1 }} transition={still ? { duration: 0 } : undefined}
                className={`num grid size-9 place-items-center rounded-xl font-display text-sm font-bold ${here && missed ? 'bg-coral text-white' : done ? 'bg-mint text-deep' : here ? 'bg-sun text-deep' : 'bg-soft text-muted'}`}>
                {done ? <Icon name="check" size={16} /> : parAt(i)}
              </motion.div>
            </div>
          )
        })}
      </div>
      <div className="mt-1 flex justify-between px-1 text-xs font-extrabold text-muted">
        <span>{cleared} at par in a row</span><span>best {Math.max(best, cleared)}</span>
      </div>
    </div>
  )
}
