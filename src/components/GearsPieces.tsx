import { useEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent as RKeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from 'react'
import { PALETTE } from './ui'
import { spot, type Board, type Hole, type Machine, type Way } from '../lib/gears'
import './gears.css'

/**
 * Gears' pieces: one size of gear, Moe the motor, a cast of friends with moods,
 * and the board that puts them together. Shared by the page (src/pages/Gears.tsx)
 * and its How to play (GearsHowTo.tsx). The rules live in src/lib/gears.ts;
 * this file only draws. Movement is in gears.css.
 *
 * A step between two holes is 100 units. A gear's colour says which way it
 * turns (sky clockwise, sun anticlockwise), so touching gears are always
 * different colours when the machine runs. A jammed gear is redder the more
 * jams it is in.
 */
const U = 100
const INK = '#2a1f5c'
const CW = PALETTE.sky, CCW = PALETTE.sun, BAD = PALETTE.coral
/** A gear nothing turns yet. */
const STEEL = ['#d9d3ee', '#a79dcb'] as const

const TEETH = 12
const GEAR = (() => {
  const p = (2 * Math.PI) / TEETH, at = (a: number, d: number) => `${(d * Math.cos(a)).toFixed(1)} ${(d * Math.sin(a)).toFixed(1)}`
  let s = ''
  for (let i = 0; i < TEETH; i++) {
    const c = i * p
    s += `${i ? 'L' : 'M'}${at(c - 0.27 * p, 43)}L${at(c - 0.14 * p, 56)}L${at(c + 0.14 * p, 56)}L${at(c + 0.27 * p, 43)}`
  }
  return `${s}Z`
})()

const line = (d: string, w = 4, c = INK) => <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" />

/** Curved arrow showing a way to turn, drawn round a head. */
function TurnArrow({ way, color, r = 37 }: { way: Way; color: string; r?: number }) {
  return (
    <g transform={way < 0 ? 'scale(-1 1)' : undefined}>
      <path d={`M${-r * 0.8} ${-r * 0.6}A${r} ${r} 0 0 1 ${r * 0.8} ${-r * 0.6}`} fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" />
      <path d={`M${-r * 0.8} ${-r * 0.6}A${r} ${r} 0 0 1 ${r * 0.8} ${-r * 0.6}`} fill="none" stroke={color} strokeWidth="6.5" strokeLinecap="round" />
      <path d={`M${r * 0.8 + 11} ${-r * 0.6 - 9}L${r * 0.8 + 7} ${-r * 0.6 + 12}L${r * 0.8 - 12} ${-r * 0.6 + 4}Z`} fill={color} stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
    </g>
  )
}

type Look = 'cw' | 'ccw' | 'idle' | 'bad' | 'motor'
/** A jammed gear is redder the more jams it is in. */
const HEAT = ['#ffd9d6', '#ffc2be', '#ffa9a5', '#ff908c', '#ff7a77', '#ff6464'] as const
const paint = (l: Look, heat: number): readonly [string, string] => (l === 'cw' ? [CW[0], CW[1]] : l === 'ccw' ? [CCW[0], CCW[1]] : l === 'bad' ? [HEAT[Math.min(5, Math.max(0, heat - 1))], BAD[1]] : l === 'motor' ? [PALETTE.violet[0], PALETTE.violet[1]] : STEEL)

/** One gear at the origin. `spin` hands its turning part to useSpin. */
function GearArt({ look, heat = 6, plate, spin, still }: { look: Look; heat?: number; plate?: boolean; spin?: (el: SVGGElement | null) => void; still?: boolean }) {
  const [face, side] = paint(look, heat)
  return <>
    <path d={GEAR} transform="translate(0 7)" fill={side} />
    <g ref={spin}>
      <path d={GEAR} fill={face} stroke={side} strokeWidth="3" strokeLinejoin="round" />
      {/* Marks near the rim, so the eye can follow the turn. */}
      {[0, 120, 240].map(a => <circle key={a} cx="34" r="5" transform={`rotate(${a})`} fill={side} />)}
    </g>
    {plate ? <circle r="28" fill={side} opacity=".35" /> : <><circle r="13" fill={side} /><circle r="5" fill={face} /></>}
    {still && look !== 'idle' && look !== 'bad' && !plate && <TurnArrow way={look === 'ccw' ? -1 : 1} color={INK} r={27} />}
  </>
}

// ---------------------------------------------------------------- riders

/** stuck: in a jam. hope: free, but the machine is still jammed. ride: spinning their way. dizzy: the wrong way. ouch: you tried to take them out. lost: cut off from the motor. */
export type Mood = 'stuck' | 'hope' | 'ride' | 'dizzy' | 'ouch' | 'lost'

interface Rider { name: string; skin: string; side: string; back?: ReactNode; front?: ReactNode; snout?: ReactNode }
const ear = (d: string, skin: string, side: string) => <path d={d} fill={skin} stroke={side} strokeWidth="2.5" strokeLinejoin="round" />
/** Eight riders, each with their own head. */
export const RIDERS: readonly Rider[] = [
  { name: 'Bun', skin: '#ffd3e3', side: '#d65a8a', back: <>{ear('M-13-18C-24-42-19-55-12-53S-1-36-3-20z', '#ffd3e3', '#d65a8a')}{ear('M13-18C24-42 19-55 12-53S1-36 3-20z', '#ffd3e3', '#d65a8a')}</>, snout: <path d="M-3 3h6l-3 4z" fill="#d65a8a" /> },
  { name: 'Croak', skin: '#9be36a', side: '#5fa336', back: <>{[-14, 14].map(x => <circle key={x} cx={x} cy="-21" r="12" fill="#9be36a" stroke="#5fa336" strokeWidth="2.5" />)}</> },
  { name: 'Chip', skin: '#ffe07a', side: '#d99a00', back: line('M-7-24Q-10-36-17-35M0-25V-39M7-24Q10-36 17-35', 5, '#d99a00'), snout: <path d="M-7 3L0 0l7 3-7 7z" fill="#ff8a3d" stroke="#c75a16" strokeWidth="1.5" strokeLinejoin="round" /> },
  { name: 'Bruno', skin: '#c98d5e', side: '#87552c', back: <>{[-20, 20].map(x => <g key={x}><circle cx={x} cy="-19" r="10.5" fill="#c98d5e" stroke="#87552c" strokeWidth="2.5" /><circle cx={x} cy="-19" r="4.5" fill="#87552c" /></g>)}</>, snout: <><ellipse cy="9" rx="13" ry="10" fill="#f0d3b8" /><ellipse cy="3.5" rx="4.5" ry="3" fill="#4a2c12" /></> },
  { name: 'Pippa', skin: '#4d5fb3', side: '#2c3a80', front: <path d="M0-14C9-24 23-16 22-1 21 15 10 24 0 24S-21 15-22-1C-23-16-9-24 0-14z" fill="#fff" />, snout: <path d="M-6 3h12l-6 7z" fill="#ffa23d" stroke="#c75a16" strokeWidth="1.5" strokeLinejoin="round" /> },
  { name: 'Inky', skin: '#ff9b8a', side: '#cf5644', back: <>{[-20, -7, 7, 20].map(x => <path key={x} d={`M${x} 12q${x > 0 ? 9 : -9} 9 ${x > 0 ? 3 : -3} 20`} fill="none" stroke="#cf5644" strokeWidth="9" strokeLinecap="round" />)}</>, front: <>{[[-16, -14], [-9, -21], [15, -15]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.6" fill="#cf5644" />)}</> },
  { name: 'Moo', skin: '#ffffff', side: '#8c83ad', back: <>{ear('M-18-20C-28-24-27-37-20-39-20-30-14-28-9-25z', '#ffe9b8', '#c79a3f')}{ear('M18-20C28-24 27-37 20-39 20-30 14-28 9-25z', '#ffe9b8', '#c79a3f')}{ear('M-24-10L-39-7-26 1z', '#fff', '#8c83ad')}{ear('M24-10L39-7 26 1z', '#fff', '#8c83ad')}</>, front: <path d="M4-26C16-28 27-17 26-3 15-2 6-12 4-26z" fill="#5a5170" />, snout: <><ellipse cy="10" rx="14" ry="9" fill="#ffc2d4" /><circle cx="-5" cy="7" r="1.8" fill="#a34a6b" /><circle cx="5" cy="7" r="1.8" fill="#a34a6b" /></> },
  { name: 'Bolt', skin: '#8fe0d2', side: '#2f8f80', back: <>{line('M0-24V-38', 4, '#2f8f80')}<circle cy="-41" r="5" fill="#ff6b6b" stroke="#c93f3f" strokeWidth="2" />{[-29, 29].map(x => <rect key={x} x={x - 4} y="-7" width="8" height="14" rx="3" fill="#2f8f80" />)}</> },
]

const EX = 10.5, EY = -5
function Eyes({ mood, who }: { mood: Mood; who: number }) {
  const both = (f: (x: number) => ReactNode) => <>{[-EX, EX].map(x => <g key={x}>{f(x)}</g>)}</>
  if (mood === 'ride') return both(x => line(`M${x - 5.5} ${EY + 2.5}q5.5-9 11 0`, 3.8))
  if (mood === 'stuck') return both(x => line(x < 0 ? `M${x - 5} ${EY - 4.5}l9 4.5-9 4.5` : `M${x + 5} ${EY - 4.5}l-9 4.5 9 4.5`, 3.6))
  if (mood === 'dizzy') return both(x => <g transform={`translate(${x} ${EY})`}><circle r="8" fill="#fff" /><g className="gx-whirl"><path d="M0 0a1.5 1.5 0 0 1 3 0a3 3 0 0 1-6 0a4.5 4.5 0 0 1 9 0a6 6 0 0 1-9.5 4.8" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" /></g></g>)
  const big = mood === 'ouch' ? 8.5 : 7.5
  return both(x => <><circle cx={x} cy={EY} r={big} fill="#fff" stroke={who === 6 ? '#8c83ad' : 'none'} strokeWidth="1" /><circle cx={x} cy={EY + (mood === 'lost' ? 2 : mood === 'hope' ? -1.5 : 0)} r={mood === 'ouch' ? 2.6 : 4} fill={INK} /></>)
}
const Mouth = ({ mood, low }: { mood: Mood; low: boolean }) => {
  const y = low ? 14 : 9
  if (mood === 'ride') return <><path d={`M-9 ${y - 2}h18q-1 12-9 12t-9-12z`} fill={INK} /><path d={`M-5 ${y + 6}q5-4 10 0-1.5 4-5 4t-5-4z`} fill="#ff6b8b" /></>
  if (mood === 'stuck') return <><rect x="-8" y={y - 2} width="16" height="7.5" rx="3" fill="#fff" stroke={INK} strokeWidth="2.2" />{line(`M-3 ${y - 1}v5M3 ${y - 1}v5`, 1.5)}</>
  if (mood === 'dizzy') return line(`M-9 ${y + 2}q3-5 6 0t6 0t6 0`, 3)
  if (mood === 'ouch') return <ellipse cy={y + 2} rx="4.5" ry="5.5" fill={INK} />
  if (mood === 'lost') return line(`M-6 ${y + 4}q6-6 12 0`, 3.2)
  return line(`M-6 ${y + 1}q6 5 12 0`, 3)
}

/** A rider's head at the origin, about 27 units across the middle. */
export function Head({ who, mood }: { who: number; mood: Mood }) {
  const c = RIDERS[who % RIDERS.length], sick = mood === 'dizzy'
  return (
    <g className={`gx-head gx-${mood}`}>
      {c.back}
      <ellipse cy="2.5" rx="27" ry="25.5" fill={c.side} />
      <ellipse rx="27" ry="25" fill={c.skin} />
      {c.front}
      {sick && <ellipse rx="27" ry="25" fill="#7ccf5a" opacity=".45" />}
      {mood === 'ride' && [-19, 19].map(x => <ellipse key={x} cx={x} cy="5" rx="4.5" ry="3" fill="#ff6b8b" opacity=".55" />)}
      <Eyes mood={mood} who={who} />
      {c.snout}
      <Mouth mood={mood} low={!!c.snout} />
      {mood === 'stuck' && <path className="gx-sweat" d="M25-17q-5 8 0 11q5-3 0-11z" fill="#6fd3ff" />}
      {mood === 'lost' && <text x="17" y="-20" fontSize="24" fontWeight="700" fontFamily="Fredoka, sans-serif" fill="#ff6b6b">?</text>}
    </g>
  )
}

/** Moe the motor: a face with a bolt, who strains when the machine is stuck. */
function MotorFace({ jam, run }: { jam: boolean; run: boolean }) {
  return (
    <g className={jam ? 'gx-strain' : ''}>
      <circle r="29" cy="2.5" fill="#4a2fc4" /><circle r="29" fill={jam ? '#e0507a' : '#8f78ff'} />
      <path d="M3-29L-7-14h6l-3 11L8-19H1z" transform="translate(0 -3) scale(.72)" fill="#ffc83d" stroke="#4a2fc4" strokeWidth="1.5" strokeLinejoin="round" />
      {[-10, 10].map(x => <g key={x}><circle cx={x} cy="0" r="7" fill="#fff" /><circle cx={x} cy={jam ? -1 : 0} r="3.4" fill={INK} /></g>)}
      {jam ? <>{line('M-18-9l12 4M18-9l-12 4', 3.4)}<rect x="-9" y="11" width="18" height="8" rx="3" fill="#fff" stroke={INK} strokeWidth="2.2" />{line('M-3 12v6M3 12v6', 1.5)}</>
        : run ? <path d="M-10 10h20q-1 11-10 11t-10-11z" fill={INK} /> : line('M-7 13q7 5 14 0', 3.4)}
      {jam && [-1, 1].map(s => <g key={s} transform={`scale(${s} 1)`}><circle className="gx-steam" cx="35" cy="-13" r="6" fill="var(--color-line)" /><circle className="gx-steam gx-late" cx="42" cy="-19" r="8" fill="var(--color-line)" /></g>)}
    </g>
  )
}

/** The burst in the middle of three gears that can't turn. */
const Clash = () => <g className="gx-clash"><path d="M0-19l5 9 10-4-4 10 9 5-9 5 4 10-10-4-5 9-5-9-10 4 4-10-9-5 9-5-4-10 10 4z" fill="#ff6b6b" stroke="#fff" strokeWidth="3" strokeLinejoin="round" /></g>

/**
 * Turns every gear. All gears are the same size, so one angle does for the
 * whole machine: gears going one way show it as it is and the others mirror it,
 * half a tooth on, which keeps the teeth interlocked. Speed eases in and out,
 * so a machine that has just come free winds up.
 */
function useSpin(way: readonly number[], speed: number, still: boolean) {
  const els = useRef(new Map<number, SVGGElement>())
  const now = useRef({ way, speed })
  now.current = { way, speed }
  const refs = useRef(new Map<number, (el: SVGGElement | null) => void>())
  useEffect(() => {
    let raf = 0, last = 0, a = 0, v = 0
    const step = (t: number) => {
      const dt = Math.min(0.05, last ? (t - last) / 1000 : 0)
      last = t
      v += (now.current.speed - v) * Math.min(1, dt * 4)
      if (!still) a = (a + v * dt) % 360
      els.current.forEach((el, i) => { const w = now.current.way[i]; el.setAttribute('transform', `rotate(${w > 0 ? a : w < 0 ? 15 - a : 0})`) })
      raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [still])
  return (i: number) => {
    let f = refs.current.get(i)
    if (!f) { f = el => { if (el) els.current.set(i, el); else els.current.delete(i) }; refs.current.set(i, f) }
    return f
  }
}

/** The view that fits the holes, never so tight that three gears fill the screen. */
function viewOf(holes: readonly Hole[]) {
  const at = holes.map(spot), xs = at.map(c => c.x * U), ys = at.map(c => c.y * U)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const w = Math.max(430, x1 - x0 + 150), h = Math.max(330, y1 - y0 + 165)
  return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2 - 5, w, h }
}

/** A gear on its way off the board. */
export interface Gone { id: number; at: number; way: Way | 0 }

export interface GearsBoardProps {
  board: Board
  m: Machine
  /** Who sits in which friend's seat (an index into RIDERS), in the order of board.friends. */
  who: readonly number[]
  moods: readonly Mood[]
  /** Gears falling off. */
  gone?: readonly Gone[]
  /** Degrees a second. */
  speed: number
  still: boolean
  /** Everyone hops: the board is done. */
  party?: boolean
  /** The first hint: the motor and the friends who mind show the colour they will turn. */
  colours?: boolean
  /** The second hint: a ring round a jam to look at. */
  look?: readonly number[] | null
  /** The last hint: a ring on the hole to tap. */
  hint?: number | null
  /** Jams broken by the last tap, floating up from where it was. */
  plus?: { id: number; at: number; n: number } | null
  onTap?: (i: number) => void
  /** What a tap on a hole does, for keyboards and screen readers; null for a hole there is nothing to do with. */
  label?: (i: number) => string | null
  /** For How to play: an element over each hole the ghost hand points at. */
  aim?: (i: number) => (el: HTMLElement | null) => void
  aimAt?: readonly number[]
}

/** The machine on its holes. */
export function GearsBoard({ board, m, who, moods, gone = [], speed, still, party, colours, look, hint, plus, onTap, label, aim, aimAt }: GearsBoardProps) {
  const svg = useRef<SVGSVGElement>(null)
  const at = useMemo(() => board.holes.map(h => { const s = spot(h); return { x: s.x * U, y: s.y * U } }), [board])
  const v = useMemo(() => viewOf(board.holes), [board])
  const ways = m.jam ? m.way.map(() => 0) : m.way
  const spin = useSpin(ways, speed, still)
  const seat = new Map(board.friends.map((f, k) => [f.at, k]))
  const lookOf = (i: number): Look => (i === board.motor ? 'motor' : m.jam ? (m.bad.some(t => t.includes(i)) ? 'bad' : 'idle') : m.way[i] > 0 ? 'cw' : m.way[i] < 0 ? 'ccw' : 'idle')
  const xy = (i: number) => `translate(${at[i].x} ${at[i].y})`
  const ring = (t: readonly number[]) => `${t.map((i, k) => `${k ? 'L' : 'M'}${at[i].x} ${at[i].y}`).join('')}Z`

  const tap = (e: RPointerEvent) => {
    const el = svg.current, ctm = el?.getScreenCTM()
    if (!el || !ctm) return
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
    let best = -1, d = 58
    at.forEach((c, i) => { const k = Math.hypot(c.x - p.x, c.y - p.y); if (k < d) { d = k; best = i } })
    if (best >= 0) onTap?.(best)
  }
  const key = (e: RKeyboardEvent, i: number) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap?.(i) } }

  return (
    <div className="overflow-hidden rounded-3xl bg-card shadow-[0_6px_0_var(--color-side)]">
      <div className="relative">
        <svg ref={svg} viewBox={`${v.x} ${v.y} ${v.w} ${v.h}`} className={`mx-auto block max-h-[56vh] w-full select-none ${onTap ? 'touch-none' : ''}`}
          role="group" aria-label={m.jam ? `The machine, jammed in ${m.bad.length} ${m.bad.length === 1 ? 'place' : 'places'}` : 'The machine, running'} onPointerDown={onTap ? tap : undefined}>
          {board.holes.map((_, i) => <g key={i} transform={xy(i)}><circle r="17" fill="var(--color-soft)" stroke="var(--color-line)" strokeWidth="4" /><circle r="5" fill="var(--color-line)" /></g>)}

          {/* Gears first, so no head is under a neighbour's teeth */}
          {board.holes.map((_, i) => m.on[i] && (
            <g key={i} transform={xy(i)}>
              <g className="gx-pop"><g className={m.jam && m.way[i] ? 'gx-shake' : undefined}>
                <GearArt look={lookOf(i)} heat={m.bad.filter(t => t.includes(i)).length} plate={i === board.motor || seat.has(i)} spin={spin(i)} still={still} />
              </g></g>
            </g>
          ))}

          {/* What is stuck: every three that all touch, or an odd ring. With many jams the lines would hide the gears, so only the bursts stay. */}
          {m.bad.map(t => {
            const odd = t.length > 3
            return (
              <g key={t.join()} pointerEvents="none">
                {(odd || m.bad.length < 5) && <path className="gx-glow" d={ring(t)} fill={odd ? 'none' : BAD[0]} fillOpacity=".28" stroke={BAD[1]} strokeWidth="7" strokeLinejoin="round" strokeDasharray={odd ? '14 12' : undefined} />}
                <g transform={`translate(${t.reduce((s, i) => s + at[i].x, 0) / t.length} ${t.reduce((s, i) => s + at[i].y, 0) / t.length})`}><Clash /></g>
              </g>
            )
          })}
          {look && <path d={ring(look)} fill="none" stroke="#fff" strokeWidth="18" strokeLinejoin="round" strokeDasharray="2 17" strokeLinecap="round" pointerEvents="none" />}
          {look && <path className="gx-glow" d={ring(look)} fill="none" stroke={PALETTE.violet[0]} strokeWidth="10" strokeLinejoin="round" strokeDasharray="2 17" strokeLinecap="round" pointerEvents="none" />}

          {colours && [{ at: board.motor, way: 1 }, ...board.friends].map(f => f.way !== 0 && <circle key={f.at} transform={xy(f.at)} r="33" fill="none" stroke={f.way > 0 ? CW[0] : CCW[0]} strokeWidth="9" />)}
          <g transform={xy(board.motor)}><MotorFace jam={m.jam} run={!m.jam && ways.some((w, i) => w && i !== board.motor)} /><TurnArrow way={1} color={CW[1]} /></g>
          {board.friends.map((f, k) => (
            <g key={f.at} transform={xy(f.at)}><g className={party ? 'gx-hop' : undefined} style={party ? { animationDelay: `${k * 0.13}s` } : undefined}>
              <Head who={who[k]} mood={moods[k]} />
              {f.way !== 0 && <TurnArrow way={f.way} color={moods[k] === 'dizzy' ? BAD[0] : f.way > 0 ? CW[1] : CCW[1]} />}
            </g></g>
          ))}

          {hint != null && <circle className="gx-glow" transform={xy(hint)} r="60" fill="none" stroke={PALETTE.violet[0]} strokeWidth="10" strokeDasharray="22 14" pointerEvents="none" />}

          {gone.map(p => (
            <g key={p.id} transform={xy(p.at)}>
              <g className="gx-fall" style={{ '--dx': `${(p.id % 5) * 22 - 44}px`, '--rot': `${p.id % 2 ? 260 : -260}deg` } as CSSProperties}><GearArt look={p.way > 0 ? 'cw' : p.way < 0 ? 'ccw' : 'idle'} /></g>
            </g>
          ))}
          {plus && <g key={plus.id} transform={xy(plus.at)} pointerEvents="none"><text className="gx-minus" textAnchor="middle" fontSize={40 + Math.min(plus.n, 6) * 5} fontWeight="700" fontFamily="Fredoka, sans-serif" fill="var(--color-ink)" stroke="var(--color-card)" strokeWidth="9" paintOrder="stroke">−{plus.n}</text></g>}

          {/* Keyboard: a ring to move to for every hole something can be done with */}
          {onTap && label && board.holes.map((_, i) => { const l = label(i); return l && <circle key={i} transform={xy(i)} r="54" fill="transparent" className="gx-key" tabIndex={0} role="button" aria-label={l} onKeyDown={e => key(e, i)} /> })}
        </svg>
        {aim && aimAt?.map(i => <span key={i} ref={aim(i)} className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2" style={{ left: `${((at[i].x - v.x) / v.w) * 100}%`, top: `${((at[i].y - v.y) / v.h) * 100}%` }} />)}
      </div>
    </div>
  )
}

/** The mood of every friend for a machine; `ouch` is the hole of a friend who was just tapped. */
export const moodsOf = (board: Board, m: Machine, ouch: number | null = null): Mood[] => board.friends.map(f =>
  ouch === f.at ? 'ouch' : !m.way[f.at] ? 'lost' : m.jam ? (m.bad.some(t => t.includes(f.at)) ? 'stuck' : 'hope') : f.way === 0 || m.way[f.at] === f.way ? 'ride' : 'dizzy')

/** The strip above the board: jams left, gears taken out, and par. */
export function JamStrip({ m, out, par, won, children }: { m: Machine; out: number; par: number; won: boolean; children?: ReactNode }) {
  const n = m.bad.length
  return (
    <div className="flex items-center gap-2.5 font-display font-bold">
      <span key={m.jam ? 'jam' : 'free'} className="gx-pop num rounded-2xl px-3.5 py-1.5 text-lg" style={m.jam ? { background: BAD[0], color: '#fff', boxShadow: `0 4px 0 ${BAD[1]}` } : { background: PALETTE.mint[0], color: PALETTE.mint[2], boxShadow: `0 4px 0 ${PALETTE.mint[1]}` }}>
        {m.jam ? `${n} ${n === 1 ? 'jam' : 'jams'}` : won ? 'It runs!' : 'No jams'}
      </span>
      <span className="num text-muted">Out <b className="text-lg text-ink">{out}</b> · par {par}</span>
      {children}
    </div>
  )
}
