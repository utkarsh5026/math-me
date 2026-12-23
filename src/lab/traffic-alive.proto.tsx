import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion, type TargetAndTransition, type Transition } from 'motion/react'
import { Btn, PageTitle, PALETTE, Segmented } from '../components/ui'
import { toneOf, useLotSize } from '../components/TrafficPieces'
import Mascot, { usePi } from '../components/Mascot'
import { addMove, bestMove, EXIT_ROW, grid, makeBoard, N, parkBoard, room, type Board, type Car, type Move } from '../lib/traffic'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * PROTOTYPE (hook traffic-4): a Traffic lot with some life in it, and a car
 * that drives itself out. The moment your car can see all the way to the exit
 * (or to its bay in Park it) its lights come on, it crouches, revs and goes.
 * That drive is the same one move as dragging it, so par and stars don't move.
 *
 * Three looks, all with the self-launch:
 *  - Faces: the cars are characters. They watch the car you hold, wince when
 *    they're bumped, sulk when they're boxed in and wave you off.
 *  - Road: a tarmac car park. Tyre marks, brake lights, headlight beams, and a
 *    barrier with a traffic light that turns green for you.
 *  - Street: the lot is on a street. Pigeons land in the empty spots and fly
 *    off when a car comes, Pi minds the gate, and you turn out into traffic.
 */

const LOOKS = ['Faces', 'Road', 'Street'] as const
type Look = (typeof LOOKS)[number]

/** play: your turn. wait: the road is clear but driving out would end a run. see: your car has noticed. go: it's driving. done: it's out, or in its bay. */
type Phase = 'play' | 'wait' | 'see' | 'go' | 'done'

/** The beat between the road clearing and your car moving: long enough to see why, too short to wait for. */
const SEE_MS = 520
const GO_MS: Record<Look, number> = { Faces: 620, Road: 680, Street: 1150 }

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
const noise = {
  /** Your car sees the way out: two quick blips on the throttle. */
  rev() { tone(90, 0, 0.16, 'sawtooth', 0.045, 190); tone(100, 0.2, 0.26, 'sawtooth', 0.05, 260) },
  /** Your car backing into its bay. */
  reverse() { [0, 0.24, 0.48].forEach(t => tone(980, t, 0.11, 'square', 0.022)) },
  /** A bumped car's horn: every car has its own note, trucks an octave down. */
  honk(i: number, len: number) { const f = [523, 587, 659, 698, 784][i % 5] / (len === 3 ? 2 : 1); tone(f, 0, 0.1, 'square', 0.03); tone(f * 1.26, 0, 0.1, 'square', 0.02) },
  /** Pigeons taking off. */
  flap() { for (let k = 0; k < 5; k++) tone(520 + k * 60, k * 0.05, 0.035, 'triangle', 0.035, 300) },
}

/* ---- Loops that run while nothing happens. CSS, on opacity and transform only, so a phone's compositor does them. ---- */

const CSS = `
@keyframes ta-blink { 0%, 94%, 100% { transform: none } 97% { transform: scaleY(.08) } }
@keyframes ta-idle { 0%, 100% { transform: none } 50% { transform: translateY(-.6px) } }
@keyframes ta-rev { 0%, 100% { transform: translate(0, 0) } 25% { transform: translate(.8px, -.8px) } 75% { transform: translate(-.8px, .8px) } }
@keyframes ta-peck { 0%, 70%, 100% { transform: none } 76%, 88% { transform: rotate(24deg) } 82% { transform: rotate(4deg) } }
@keyframes ta-down { from { transform: translateY(-20%) } to { transform: translateY(620%) } }
@keyframes ta-up { from { transform: translateY(620%) } to { transform: translateY(-20%) } }
@keyframes ta-arrow { 0%, 100% { transform: none; opacity: .5 } 50% { transform: translateX(3px); opacity: 1 } }
@keyframes ta-puff { 0% { transform: scale(.3); opacity: 0 } 20% { opacity: .55 } 100% { transform: translate(var(--px), var(--py)) scale(1.3); opacity: 0 } }
.ta-blink { transform-box: fill-box; transform-origin: center; animation: ta-blink 4.6s infinite }
@media (prefers-reduced-motion: reduce) { .ta-any, .ta-blink { animation: none !important } }
`

/* ---- The vehicles ---- */

export type Mood = 'calm' | 'held' | 'wow' | 'ouch' | 'stuck' | 'happy'

/**
 * A car or truck, drawn once facing right and turned for the lanes that go up
 * and down (they face down, as they do in the game today). A cell is 100 units.
 * With `face`, its windscreen has eyes: always upright, whichever way it's
 * going. `look` is where they look, each way from -1 to 1.
 */
export function Vehicle({ c, i, face, mood = 'calm', look = [0, 0], lights = false, brake = false, back = false }: {
  c: Car; i: number; face: boolean; mood?: Mood; look?: readonly [number, number]
  lights?: boolean; brake?: boolean; back?: boolean
}) {
  const L = c.len * 100 - 11, H = 89, h = c.dir === 'h', t = toneOf(i, c)
  const [paint, side] = PALETTE[t]
  // The candy "side" is always at the bottom of the screen, whichever way the car is turned.
  const top = h ? { x: 3, y: 5, width: L - 6, height: H - 16 } : { x: 3, y: 5, width: L - 12, height: H - 10 }
  const glass = '#e8f8ff', dark = '#2a2440'
  const fx = h ? L - 50 : H / 2, fy = h ? H / 2 - 4 : L - 50
  return (
    <svg viewBox={h ? `0 0 ${L} ${H}` : `0 0 ${H} ${L}`} className="block size-full overflow-visible" preserveAspectRatio="none" aria-hidden>
      <g transform={h ? undefined : `translate(${H} 0) rotate(90)`}>
        {[0.17, 0.71].map(f => [0, H - 13].map(y => <rect key={`${f}${y}`} x={L * f} y={y} width="30" height="13" rx="5" fill={dark} />))}
        <rect x="3" y="5" width={L - 6} height={H - 10} rx="25" fill={side} />
        <rect {...top} rx="24" fill={paint} />
        {/* Lamps: headlights at the nose, brake lights at the tail (white when it backs up). */}
        {[17, H - 29].map(y => <rect key={y} x={L - 14} y={y} width="9" height="14" rx="4.5" fill={lights ? '#fff6c2' : '#ffe9a8'} stroke={lights ? '#ffc83d' : 'none'} strokeWidth="3" />)}
        {[17, H - 29].map(y => <rect key={y} x="5" y={y} width="7" height="14" rx="3.5" fill={back ? '#ffffff' : brake ? '#ff2d2d' : '#b8324a'} />)}
        <g transform={face && c.len === 2 ? 'translate(-9 0)' : undefined}><Extras i={i} c={c} L={L} H={H} side={side} /></g>
        {!face && <>
          <rect x={L - 62} y="15" width="24" height={H - 34} rx="9" fill={glass} />
          <path d={`M${L - 55} ${H - 28} l10 -20`} stroke="#fff" strokeWidth="5" strokeLinecap="round" />
          {c.len === 2 && i !== 0 && t !== 'orange' && <rect x="24" y="19" width="14" height={H - 42} rx="6" fill={glass} opacity=".8" />}
        </>}
      </g>
      {face && <Face x={fx} y={fy} mood={mood} look={look} i={i} />}
      {i === 0 && <text x={h ? 50 : H / 2} y={h ? H / 2 + 5 : 58} textAnchor="middle" fontSize="25" fontWeight="700" fill="#fff" style={{ fontFamily: 'var(--font-display)' }}>YOU</text>}
    </svg>
  )
}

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

/** Eyes and a mouth on the windscreen. */
function Face({ x, y, mood, look, i }: { x: number; y: number; mood: Mood; look: readonly [number, number]; i: number }) {
  const ink = '#2a1f5c', big = mood === 'wow' || mood === 'held'
  const line = { fill: 'none', stroke: ink, strokeWidth: 5, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const }
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect x="-37" y="-27" width="74" height="52" rx="19" fill="#e8f8ff" />
      {[-16, 16].map(e => {
        if (mood === 'happy') return <path key={e} {...line} d={`M${e - 9} -3 q9 -14 18 0`} />
        if (mood === 'ouch') return <path key={e} {...line} d={e < 0 ? `M${e - 7} -13 l12 7 l-12 7` : `M${e + 7} -13 l-12 7 l12 7`} />
        return (
          <g key={e} className="ta-blink" style={{ animationDelay: `${-((i * 1.37) % 4.6)}s` }}>
            <circle cx={e} cy="-6" r={big ? 15 : 12.5} fill="#fff" stroke={ink} strokeWidth="3" />
            <g style={{ transform: `translate(${look[0] * 5}px, ${look[1] * 5}px)`, transition: 'transform .16s ease-out' }}><circle cx={e} cy="-6" r={mood === 'wow' ? 5.5 : 7} fill={ink} /><circle cx={e + 2.5} cy="-9" r="2.4" fill="#fff" /></g>
            {mood === 'stuck' && <path d={e < 0 ? `M${e - 14} -22 L${e + 13} -13` : `M${e + 14} -22 L${e - 13} -13`} stroke={ink} strokeWidth="6" strokeLinecap="round" />}
          </g>
        )
      })}
      {mood === 'wow' ? <ellipse cx="0" cy="17" rx="5" ry="6" fill={ink} />
        : mood === 'happy' || mood === 'held' ? <path d="M-9 11 q9 13 18 0 z" fill={ink} stroke={ink} strokeWidth="3" strokeLinejoin="round" />
        : <path {...line} strokeWidth={4} d={mood === 'stuck' ? 'M-8 17 q8 -7 16 0' : mood === 'ouch' ? 'M-9 15 l5 -4 l5 4 l5 -4' : 'M-7 12 q7 7 14 0'} />}
    </g>
  )
}

/* ---- The lot ---- */

interface Knock { car: number; x: number; y: number; n: number }
interface Skid { car: number; from: number; to: number; n: number }

/** Pigeons sit on up to three empty spots, spread out, never on your road. */
function perches(cars: readonly Car[], pos: readonly number[]): number[] {
  const g = grid(cars, pos), out: number[] = []
  for (const k of [31, 4, 24, 8, 35, 0, 27, 10, 19, 22, 29, 6, 1, 33]) {
    if (out.length < 3 && g[k] < 0 && Math.floor(k / N) !== EXIT_ROW && out.every(o => Math.abs(o % N - k % N) + Math.abs(Math.floor(o / N) - Math.floor(k / N)) > 2)) out.push(k)
  }
  return out
}

function AliveLot({ look, cars, pos, goal, park, phase, drag, knock, stuck, skid, birds, size, still, onDown }: {
  look: Look; cars: readonly Car[]; pos: readonly number[]; goal: number; park: boolean; phase: Phase
  drag: { car: number; px: number } | null; knock: Knock | null; stuck: number | null; skid: Skid | null; birds: readonly number[]
  size: number; still: boolean; onDown: (i: number, e: RPointerEvent<HTMLButtonElement>) => void
}) {
  const cs = size / N, pad = 3, you = cars[0]
  // Street: a strip of pavement for Pi, then the road.
  const walk = look === 'Street' ? Math.round(cs * 0.5) : 0, street = walk ? Math.round(cs * 1.15) : 0
  const ready = phase !== 'play', leaving = phase === 'go' || phase === 'done'
  const on = goal >= pos[0]
  const box = (c: Car, p: number) => {
    const h = c.dir === 'h'
    return { left: (h ? p : c.lane) * cs + pad, top: (h ? c.lane : p) * cs + pad, width: (h ? c.len : 1) * cs - 2 * pad, height: (h ? 1 : c.len) * cs - 2 * pad }
  }
  const mid = (i: number) => { const b = box(cars[i], pos[i]); return [b.left + b.width / 2, b.top + b.height / 2] }
  /** Where car i looks: at the car you hold, else your car once it's off, else ahead. */
  const gaze = (i: number): [number, number] => {
    const far: [number, number] = cars[i].dir === 'h' ? [0.8, 0.1] : [0, 0.8]
    const at = drag && drag.car !== i ? mid(drag.car) : ready && i !== 0 ? mid(0) : null
    if (i === 0 && ready) return you.dir === 'h' ? [on ? 1 : -1, 0] : [0, on ? 1 : -1]
    if (!at) return far
    const [x, y] = mid(i), dx = at[0] - x, dy = at[1] - y, d = Math.hypot(dx, dy) || 1
    return [dx / d, dy / d]
  }
  const mood = (i: number): Mood =>
    leaving ? 'happy' : i === 0 && ready ? 'wow' : drag?.car === i ? 'held' : knock?.car === i ? 'ouch' : stuck === i ? 'stuck' : 'calm'

  const tarmac = look === 'Road', ground = tarmac ? '#5b5670' : 'var(--color-soft)', edge = tarmac ? '#3b3650' : 'var(--color-side)'
  const outX = street ? size + 6 + walk + street * 0.33 - cs : size + cs * 1.2

  return (
    <div className="relative mx-auto" style={{ width: size + 12 + (walk + street || (park ? 0 : 16)), height: size + 12, overflow: street ? 'hidden' : undefined, borderRadius: 24 }}
      role="group" aria-label={`Parking lot, ${cars.length} cars`}>
      {street > 0 && <StreetStrip left={size - 20} walk={walk + 32} width={walk + street + 32} height={size + 12} cs={cs} quiet={leaving} />}
      <div className="absolute rounded-3xl" style={{ left: 0, top: 0, width: size + 12, height: size + 12, background: ground, boxShadow: street ? `inset 0 -5px 0 ${edge}` : `0 5px 0 ${edge}` }} />
      {!park && <>
        <div className="absolute" style={{ left: size + 2, top: 6 + EXIT_ROW * cs + 3, width: street ? walk + 10 : 12, height: cs - 6, background: ground }} />
        <Gate look={look} open={ready} go={leaving} top={6 + EXIT_ROW * cs} left={size + 7} cs={cs} still={still} />
      </>}
      <div className="absolute" style={{ left: 6, top: 6, width: size, height: size }}>
        {tarmac
          ? Array.from({ length: (N - 1) * N }, (_, k) => <span key={k} className="absolute block rounded-full" style={{ left: ((k % N) + 0.5) * cs - 1, top: (Math.floor(k / N) + 1) * cs - 5, width: 2.5, height: 10, background: '#ffffff', opacity: 0.32 }} />)
          : Array.from({ length: N * N }, (_, k) => <span key={k} className="absolute block size-1.5 rounded-full bg-line" style={{ left: ((k % N) + 0.5) * cs - 3, top: (Math.floor(k / N) + 0.5) * cs - 3 }} />)}
        {park && <div className="absolute grid place-items-center rounded-xl font-display font-bold" style={{ ...box(you, goal), border: `3px solid ${PALETTE[phase === 'done' ? 'mint' : 'coral'][0]}`, background: `${PALETTE[phase === 'done' ? 'mint' : 'coral'][0]}33`, color: PALETTE.coral[0], fontSize: cs * 0.6 }}>P</div>}
        {tarmac && skid && !still && <Tracks key={skid.n} c={cars[skid.car]} from={skid.from} to={skid.to} cs={cs} />}
        {look === 'Street' && birds.map((k, j) => <Pigeon key={j} x={(k % N) * cs} y={Math.floor(k / N) * cs} cs={cs} up={leaving || cars.some((c, i) => near(c, i, pos, drag, cs, k))} still={still} flip={j % 2 === 1} />)}
        <Beam on={ready && phase !== 'done'} you={you} pos={pos[0]} goal={goal} park={park} cs={cs} still={still} strong={tarmac} />

        {cars.map((c, i) => {
          const h = c.dir === 'h', off = drag?.car === i ? drag.px : 0, b = box(c, leaving && i === 0 && park ? goal : pos[i])
          const x = b.left + (h ? off : 0), y = b.top + (h ? 0 : off), mine = i === 0
          const out = mine && leaving && !park
          const s = GO_MS[look] / 1000
          const go = !out ? { x, y, rotate: 0, opacity: 1 }
            : still ? { x, y, rotate: 0, opacity: 0 }
            : street ? { x: [x, outX - 10, outX, outX], y: [y, y, y + cs * 0.5, y + cs * 4.5], rotate: [0, 0, 90, 90], opacity: 1 }
            : { x: outX, y, rotate: 0, opacity: [1, 1, 0] }
          return (
            <motion.button key={i} type="button" initial={false}
              aria-label={mine ? 'Your car' : `${c.len === 3 ? 'Truck' : 'Car'} ${i}`}
              onPointerDown={e => onDown(i, e)}
              className="absolute touch-none select-none p-0"
              animate={go}
              transition={still || drag?.car === i ? { duration: 0 }
                : out ? (street ? { duration: s, times: [0, 0.45, 0.62, 1], ease: ['easeIn', 'linear', 'easeIn'] } : { duration: s, ease: [0.55, 0, 0.85, 0.5] })
                : mine && leaving ? { duration: s, ease: [0.45, 0, 0.2, 1] }
                : { type: 'spring', stiffness: 520, damping: 34 }}
              style={{ left: 0, top: 0, width: b.width, height: b.height, zIndex: mine ? 3 : 2, cursor: 'grab' }}>
              <Body c={c} i={i} phase={phase} held={drag?.car === i} knock={knock?.car === i ? knock : null} stuck={stuck === i} settle={skid?.car === i ? skid : null} on={on} park={park} still={still} delay={((c.dir === 'h' ? pos[i] : c.lane) * GO_MS[look]) / 9000}>
                <Vehicle c={c} i={i} face={look === 'Faces'} mood={mood(i)} look={gaze(i)}
                  lights={(mine && ready) || (tarmac && drag?.car === i)} brake={tarmac && skid?.car === i && drag?.car !== i} back={mine && ready && !on} />
              </Body>
              {mine && (phase === 'see' || phase === 'wait') && !still && <Exhaust c={c} on={on} />}
            </motion.button>
          )
        })}
      </div>
      {look === 'Street' && !park && <PiGuard x={size + 12} y={6 + EXIT_ROW * cs - cs * 0.86} size={cs * 0.78} wave={ready} />}
    </div>
  )
}

/** A car close enough to a perch to scare the bird off it. */
function near(c: Car, i: number, pos: readonly number[], drag: { car: number; px: number } | null, cs: number, k: number) {
  const row = Math.floor(k / N), col = k % N, along = c.dir === 'h' ? col : row, lane = c.dir === 'h' ? row : col
  if (c.lane !== lane) return false
  const p = pos[i] + (drag?.car === i ? drag.px / cs : 0)
  return along > p - 0.95 && along < p + c.len - 0.05
}

/**
 * How a car's body moves on top of where it is: a lift while you hold it, a nod
 * when it stops, a shove when it's bumped, a shake when it's boxed in, a hop as
 * you drive by; and yours crouching, then stretching as it goes.
 */
function Body({ c, i, phase, held, knock, stuck, settle, on, park, still, delay, children }: {
  c: Car; i: number; phase: Phase; held: boolean; knock: Knock | null; stuck: boolean; settle: Skid | null; on: boolean; park: boolean; still: boolean; delay: number
  children: ReactNode
}) {
  const h = c.dir === 'h', mine = i === 0, leaving = phase === 'go' || phase === 'done'
  // Which way it points along its lane when it stretches or crouches.
  const long = (v: number) => (h ? { scaleX: v, scaleY: 2 - v } : { scaleY: v, scaleX: 2 - v })
  const shift = (v: number) => (h ? { x: v } : { y: v })
  const s = on ? 1 : -1, rest = { x: 0, y: 0, rotate: 0, scaleX: 1, scaleY: 1 }
  const [key, animate, transition]: [string, TargetAndTransition, Transition] =
    still ? ['still', {}, {}]
    : mine && phase === 'see' ? ['see', { ...shift(-5 * s), ...long(0.92) }, { duration: SEE_MS / 1000, ease: 'easeOut' }]
    : mine && phase === 'go' ? ['go', park ? { ...(h ? { scaleX: [0.92, 1.06, 0.95, 1] } : { scaleY: [0.92, 1.06, 0.95, 1] }) } : { ...long(1.1), ...shift(0) }, { duration: 0.55 }]
    : leaving && !mine ? ['bye', { y: [0, -7, 0], rotate: [0, i % 2 ? 4 : -4, 0] }, { duration: 0.3, delay }]
    : knock ? [`k${knock.n}`, { x: [0, knock.x * 6, -knock.x * 2, 0], y: [0, knock.y * 6, -knock.y * 2, 0] }, { duration: 0.28 }]
    : stuck ? ['stuck', h ? { x: [0, 3, -3, 2, 0] } : { y: [0, 3, -3, 2, 0] }, { duration: 0.26 }]
    : held ? ['held', { scaleX: 1.05, scaleY: 1.05 }, { duration: 0.12 }]
    : settle ? [`s${settle.n}`, h ? { scaleX: [1.05, 0.94, 1], x: [0, Math.sign(settle.to - settle.from) * 3, 0] } : { scaleY: [1.05, 0.94, 1], y: [0, Math.sign(settle.to - settle.from) * 3, 0] }, { duration: 0.3 }]
    : ['rest', { scaleX: 1, scaleY: 1 }, { duration: 0.12 }]
  // Each moment is a fresh key, and it needs a real `initial`: with initial={false} motion skips the animation on mount.
  const from = mine && phase === 'go' && !still ? { ...rest, ...shift(-5 * s), ...long(0.92) } : rest
  return (
    <motion.div key={key} className="size-full" initial={from} animate={animate} transition={transition}>
      <div className="ta-any size-full" style={mine && !still && phase !== 'done' ? { animation: phase === 'play' ? 'ta-idle .5s infinite' : 'ta-rev .09s infinite' } : undefined}>{children}</div>
    </motion.div>
  )
}

/** Your car's headlights reach down the lane to the exit or the bay: the road is clear, and this is why it's about to go. */
function Beam({ on, you, pos, goal, park, cs, still, strong }: { on: boolean; you: Car; pos: number; goal: number; park: boolean; cs: number; still: boolean; strong: boolean }) {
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
        style={{ ...at, transformOrigin: h ? (ahead ? 'left' : 'right') : ahead ? 'top' : 'bottom', clipPath: clip, background: `linear-gradient(${deg}deg, ${color}${strong ? 'e6' : 'cc'}, ${color}${strong ? '40' : '33'})` }} />}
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

/** Road: the two dark tyre tracks a slide leaves, fading away. */
function Tracks({ c, from, to, cs }: { c: Car; from: number; to: number; cs: number }) {
  const h = c.dir === 'h', a = Math.min(from, to), len = (Math.abs(to - from) + c.len) * cs - 16
  return <>{[0.2, 0.72].map(f => (
    <motion.span key={f} aria-hidden className="absolute block rounded-full" initial={{ opacity: 0.55 }} animate={{ opacity: 0 }} transition={{ duration: 1.8, delay: 0.3 }}
      style={h ? { left: a * cs + 8, top: (c.lane + f) * cs, width: len, height: 4, background: '#2b2640' } : { top: a * cs + 8, left: (c.lane + f) * cs, height: len, width: 4, background: '#2b2640' }} />
  ))}</>
}

/** The way out. Faces: a sign whose arrow wakes up. Road and Street: a striped barrier that lifts (seen from above, it gets short), and on Road a traffic light. */
function Gate({ look, open, go, top, left, cs, still }: { look: Look; open: boolean; go: boolean; top: number; left: number; cs: number; still: boolean }) {
  if (look === 'Faces') return (
    <div className="absolute grid place-items-center" style={{ left, top, width: 16, height: cs }} aria-hidden>
      <span className={`ta-any font-display text-xl font-bold ${open ? 'text-mint-d' : 'text-muted'}`} style={{ animation: still ? undefined : `ta-arrow ${open ? 0.3 : 1.6}s infinite` }}>›</span>
    </div>
  )
  const lamp = go ? 2 : open ? 1 : 0
  return <>
    <motion.div aria-hidden className="absolute rounded-full" initial={false} animate={{ scaleY: open ? 0.16 : 1 }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 260, damping: 16 }}
      style={{ left: left - 1, top: top + 2, width: 7, height: cs - 4, transformOrigin: '50% 0', zIndex: 4, background: 'repeating-linear-gradient(180deg, #ff6b6b 0 8px, #ffffff 8px 16px)', boxShadow: '0 0 0 1.5px #2a244033' }} />
    {look === 'Road' && <div aria-hidden className="absolute grid justify-items-center rounded-lg" style={{ left: left - 3, top: top - cs * 0.92, width: 17, height: cs * 0.86, padding: '4px 0', background: '#2a2440', zIndex: 4 }}>
      {['#ff5a5a', '#ffc83d', '#3ee6a8'].map((c, k) => <span key={c} className="block rounded-full" style={{ width: 10, height: 10, background: c, opacity: lamp === k ? 1 : 0.22, boxShadow: lamp === k ? `0 0 8px ${c}` : undefined }} />)}
    </div>}
  </>
}

/** Street: the road outside, with cars going by until yours pulls out. */
function StreetStrip({ left, walk, width, height, cs, quiet }: { left: number; walk: number; width: number; height: number; cs: number; quiet: boolean }) {
  const car = (tone: 'pink' | 'sky', up: boolean, delay: number, dur: number) => (
    <div className="ta-any absolute" style={{ left: up ? '54%' : '18%', width: '30%', height: cs * 1.15, top: 0, animation: `${up ? 'ta-up' : 'ta-down'} ${dur}s ${delay}s linear infinite` }}>
      <div className="size-full rounded-lg" style={{ background: PALETTE[tone][0], boxShadow: `inset 0 -3px 0 ${PALETTE[tone][1]}` }}><div className="absolute rounded" style={{ left: '18%', right: '18%', height: '20%', ...(up ? { top: '20%' } : { bottom: '20%' }), background: '#e8f8ff' }} /></div>
    </div>
  )
  return (
    <div aria-hidden className="absolute overflow-hidden" style={{ left, top: 0, width, height, background: '#cfc6ea', borderRadius: '0 24px 24px 0' }}>
     <div className="absolute" style={{ left: walk, right: 0, top: 0, bottom: 0, background: '#5b5670', boxShadow: 'inset 3px 0 0 #9a90bd' }}>
      <div className="absolute" style={{ left: '50%', top: 0, bottom: 0, width: 3, background: 'repeating-linear-gradient(180deg, #ffffff 0 12px, transparent 12px 24px)', opacity: 0.6 }} />
      <div style={{ opacity: quiet ? 0 : 1, transition: 'opacity .15s' }}>{car('sky', false, -2, 5.5)}{car('pink', true, -4.4, 7)}</div>
     </div>
    </div>
  )
}

/** Street: a pigeon on an empty spot. It pecks about, and goes when a car comes. */
function Pigeon({ x, y, cs, up, still, flip }: { x: number; y: number; cs: number; up: boolean; still: boolean; flip: boolean }) {
  return (
    <motion.div aria-hidden className="pointer-events-none absolute" initial={false} animate={up ? { x: x + (flip ? -50 : 50), y: y - 90, opacity: 0, scale: 1.4 } : { x, y, opacity: 1, scale: 1 }} transition={{ duration: still ? 0 : up ? 0.55 : 0.4 }}
      style={{ left: 0, top: 0, width: cs, height: cs, zIndex: up ? 5 : 1 }}>
      <svg viewBox="0 0 100 100" className="size-full" style={{ transform: flip ? 'scaleX(-1)' : undefined }}>
        <path d="M44 74 v9 M56 74 v9" stroke="#ff8a5c" strokeWidth="4" strokeLinecap="round" />
        <g className="ta-any" style={{ transformOrigin: '50px 62px', animation: up || still ? undefined : `ta-peck ${flip ? 3.1 : 2.4}s infinite` }}>
          <path d="M18 60 q14 -22 36 -14 q10 -22 24 -12 q8 8 0 20 q-4 22 -28 22 q-20 0 -32 -16z" fill="#a9b4cf" />
          <path d="M26 60 q18 -10 30 4 q-14 10 -30 -4z" fill="#7f8bab" /><path d="M58 44 q10 8 20 2" stroke="#4fc9a4" strokeWidth="6" fill="none" />
          <circle cx="71" cy="38" r="3.6" fill="#2a1f5c" /><path d="M80 40 l11 4 l-11 4z" fill="#ffc83d" />
        </g>
      </svg>
    </motion.div>
  )
}

/** Street: Pi minds the gate, and cheers when your road is clear. */
function PiGuard({ x, y, size, wave }: { x: number; y: number; size: number; wave: boolean }) {
  return <div className="pointer-events-none absolute" style={{ left: x - size * 0.12, top: y, zIndex: 5 }}><Mascot mood={wave ? 'cheer' : 'idle'} size={size} /></div>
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

export default function TrafficAlive() {
  const [look, setLook] = useState<Look>('Faces')
  const [way, setWay] = useState<Way>('exit')
  const [over, setOver] = useState(false)
  const [lot, setLot] = useState(() => ({ ...deal('exit', true), n: 0 }))
  const fresh = (w: Way, short: boolean) => setLot(l => ({ ...deal(w, short), n: l.n + 1 }))
  return (
    <div className="mx-auto max-w-md select-none">
      <style>{CSS}</style>
      <PageTitle title="Traffic, alive" sub="Clear the road and let go: your car sees the way out and drives itself." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS.map(v => ({ v, label: v }))} /></div>
      <div className="mb-3 flex justify-center"><Segmented value={way} onChange={w => { setWay(w); fresh(w, true) }} options={[{ v: 'exit', label: 'One lot' }, { v: 'park', label: 'Park it' }]} /></div>
      <Play key={`${lot.n}-${look}`} look={look} way={way} over={over} board={lot.board} start={lot.pos} onAgain={() => fresh(way, true)} />
      <div className="mt-3 grid grid-cols-2 gap-3">
        <Btn tone="orange" depth={5} className="px-3 text-base" onClick={() => fresh(way, true)}>One move away</Btn>
        <Btn tone="white" depth={5} className="px-3 text-base" onClick={() => fresh(way, false)}>A whole lot</Btn>
      </div>
      <label className="mt-4 flex items-center gap-2 text-sm font-bold text-muted">
        <input type="checkbox" className="size-5" checked={over} onChange={e => { setOver(e.target.checked); fresh(way, true) }} />
        Rush hour, over par: your car waits instead, because driving out would end the run
      </label>
    </div>
  )
}

function Play({ look, way, over, board: b, start, onAgain }: { look: Look; way: Way; over: boolean; board: Board; start: number[]; onAgain: () => void }) {
  const still = !!useReducedMotion(), park = way === 'park'
  const [pos, setPos] = useState(start)
  const [hist, setHist] = useState<Move[]>([])
  const [phase, setPhase] = useState<Phase>('play')
  const [drag, setDrag] = useState<{ car: number; px: number } | null>(null)
  const [knock, setKnock] = useState<Knock | null>(null)
  const [stuck, setStuck] = useState<number | null>(null)
  const [skid, setSkid] = useState<Skid | null>(null)
  const [box, wide] = useLotSize(360)
  // Street gives a fifth of its width to the road, so its lot is a little smaller.
  const size = look === 'Street' ? Math.floor((wide + 18) / 1.29) : wide
  const [pi, react] = usePi('think')
  const birds = useMemo(() => perches(b.cars, start), [b, start])
  const timers = useRef<number[]>([])
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => stop, [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }

  function launch(from: number[]) {
    setPhase('see'); setDrag(null)
    if (b.goal >= from[0]) noise.rev(); else noise.reverse()
    later(() => {
      setPhase('go'); setHist(h => addMove(h, 0, from[0], b.goal)); buzz(20)
      if (!park) sfx.vroom()
      later(() => { setPhase('done'); if (park) sfx.showLift(); else sfx.par(); react('party') }, still ? 0 : GO_MS[look])
    }, still ? 200 : SEE_MS)
  }

  function commit(car: number, to: number) {
    const from = pos[car]
    if (from === to) return
    const np = pos.slice(); np[car] = to
    setPhase('play'); setPos(np); setHist(h => addMove(h, car, from, to)); setSkid(s => ({ car, from, to, n: (s?.n ?? 0) + 1 }))
    sfx.slide(Math.abs(to - from)); sfx.park()
    if (look === 'Street' && birds.some(k => near(b.cars[car], car, np, null, 1, k) && !near(b.cars[car], car, pos, null, 1, k))) noise.flap()
    if (!clear(b, np)) return
    // In a Rush hour run a lot out over par ends it, so there the car asks first.
    if (over) { setPhase('wait'); noise.rev() } else launch(np)
  }

  function undo() {
    const last = hist[hist.length - 1]
    if (!last || phase === 'go' || phase === 'done') return
    stop(); setPhase('play')
    const np = pos.slice(); np[last.car] = last.from
    setPos(np); setHist(hist.slice(0, -1)); setSkid(null); setKnock(null); setStuck(null); sfx.swish()
  }

  const dragging = useRef<{ car: number; start: number; lo: number; hi: number; bumped: boolean } | null>(null)
  function onDown(i: number, e: RPointerEvent<HTMLButtonElement>) {
    if (phase === 'wait' && i === 0) { launch(pos); return }
    if (phase !== 'play' && phase !== 'wait') return
    if (dragging.current) return
    const [lo, hi] = room(b.cars, pos, i), h = b.cars[i].dir === 'h', cs = size / N
    dragging.current = { car: i, start: h ? e.clientX : e.clientY, lo, hi, bumped: false }
    e.currentTarget.setPointerCapture?.(e.pointerId)
    sfx.tap(); setKnock(null); setStuck(null)
    const move = (ev: PointerEvent) => {
      const d = dragging.current
      if (!d) return
      const raw = (h ? ev.clientX : ev.clientY) - d.start
      if (!d.bumped && (raw < d.lo * cs - 14 || raw > d.hi * cs + 14)) {
        d.bumped = true; sfx.bump(); buzz(15)
        const s = raw > 0 ? 1 : -1, c = b.cars[i], p = s > 0 ? pos[i] + d.hi + c.len : pos[i] + d.lo - 1
        const hit = p < 0 || p >= N ? -1 : grid(b.cars, pos)[h ? c.lane * N + p : p * N + c.lane]
        if (hit >= 0) { setKnock(k => ({ car: hit, x: h ? s : 0, y: h ? 0 : s, n: (k?.n ?? 0) + 1 })); noise.honk(hit, b.cars[hit].len); later(() => setKnock(null), 650) }
      }
      setDrag({ car: i, px: Math.max(d.lo * cs, Math.min(d.hi * cs, raw)) })
    }
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up)
      const d = dragging.current
      dragging.current = null; setDrag(null)
      if (!d) return
      const steps = Math.max(d.lo, Math.min(d.hi, Math.round(((h ? ev.clientX : ev.clientY) - d.start) / cs)))
      if (steps) commit(i, pos[i] + steps)
      else if (!d.lo && !d.hi) { sfx.bump(); setStuck(i); later(() => setStuck(null), 900) }
    }
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }

  const said = phase === 'done' ? (park ? 'Parked, all by itself!' : 'Off it goes!')
    : phase === 'see' || phase === 'go' ? (park ? 'It can see the bay!' : 'It can see the way out!')
    : phase === 'wait' ? 'The road is clear, but that would be over par. Undo, or tap your car to drive out and end the run.'
    : park ? 'Clear the way to the bay marked P. Your car parks itself.' : 'Clear the road. Your car drives itself out.'
  return <>
    <div className="flex items-center gap-3">
      <Mascot {...pi} size={52} />
      <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold leading-snug" aria-live="polite">{said}</p>
      <span className="num font-display text-sm font-bold text-muted">{hist.length} {hist.length === 1 ? 'move' : 'moves'}</span>
    </div>
    <div ref={box} className="relative mt-3">
      <AliveLot look={look} cars={b.cars} pos={pos} goal={b.goal} park={park} phase={phase} drag={drag} knock={knock} stuck={stuck} skid={skid} birds={birds} size={size} still={still} onDown={onDown} />
    </div>
    <div className="mt-4 grid grid-cols-2 gap-3">
      <Btn tone="white" depth={5} className="px-3 text-base" disabled={!hist.length || phase === 'go' || phase === 'done'} onClick={undo}>Undo</Btn>
      <Btn tone="mint" depth={5} className="px-3 text-base" disabled={phase !== 'done'} onClick={onAgain}>Again</Btn>
    </div>
  </>
}
