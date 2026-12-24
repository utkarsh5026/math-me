import { useEffect, useRef, type ReactNode } from 'react'
import { PALETTE } from '../components/ui'
import type { Grid, Way } from './gears-rules'

/**
 * The drawings shared by the Gears prototypes: one size of gear, the motor, a
 * cast of riders with moods, and the cat who is asleep. A step between two
 * holes is 100 units. A gear's colour says which way it turns, so two
 * neighbours are always different colours when the machine works.
 */
export const U = 100
const INK = '#2a1f5c'
export const CW = PALETTE.sky, CCW = PALETTE.sun, BAD = PALETTE.coral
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
export function TurnArrow({ way, color, r = 37 }: { way: Way; color: string; r?: number }) {
  return (
    <g transform={way < 0 ? 'scale(-1 1)' : undefined}>
      <path d={`M${-r * 0.8} ${-r * 0.6}A${r} ${r} 0 0 1 ${r * 0.8} ${-r * 0.6}`} fill="none" stroke="#fff" strokeWidth="11" strokeLinecap="round" />
      <path d={`M${-r * 0.8} ${-r * 0.6}A${r} ${r} 0 0 1 ${r * 0.8} ${-r * 0.6}`} fill="none" stroke={color} strokeWidth="6.5" strokeLinecap="round" />
      <path d={`M${r * 0.8 + 11} ${-r * 0.6 - 9}L${r * 0.8 + 7} ${-r * 0.6 + 12}L${r * 0.8 - 12} ${-r * 0.6 + 4}Z`} fill={color} stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
    </g>
  )
}

export type Look = 'cw' | 'ccw' | 'idle' | 'bad' | 'motor'
/** A jammed gear is redder the more jams it is in. */
const HEAT = ['#ffd9d6', '#ffc2be', '#ffa9a5', '#ff908c', '#ff7a77', '#ff6464'] as const
const paint = (l: Look, heat: number): readonly [string, string] => (l === 'cw' ? [CW[0], CW[1]] : l === 'ccw' ? [CCW[0], CCW[1]] : l === 'bad' ? [HEAT[Math.min(5, Math.max(0, heat - 1))], BAD[1]] : l === 'motor' ? [PALETTE.violet[0], PALETTE.violet[1]] : STEEL)

/** One gear at the origin. `spin` hands its turning part to useSpin. */
export function GearArt({ look, heat = 6, plate, spin, still }: { look: Look; heat?: number; plate?: boolean; spin?: (el: SVGGElement | null) => void; still?: boolean }) {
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

/** wait: nothing turns them. stuck: the machine is jammed. ride: spinning their way. dizzy: the wrong way. ouch: you tried to take them out. lost: cut off from the motor. */
export type Mood = 'wait' | 'stuck' | 'ride' | 'dizzy' | 'ouch' | 'lost'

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
  if (mood === 'wait') return both(x => line(`M${x - 5} ${EY}q5 4.5 10 0`, 3.4))
  if (mood === 'ride') return both(x => line(`M${x - 5.5} ${EY + 2.5}q5.5-9 11 0`, 3.8))
  if (mood === 'stuck') return both(x => line(x < 0 ? `M${x - 5} ${EY - 4.5}l9 4.5-9 4.5` : `M${x + 5} ${EY - 4.5}l-9 4.5 9 4.5`, 3.6))
  if (mood === 'dizzy') return both(x => <g transform={`translate(${x} ${EY})`}><circle r="8" fill="#fff" /><g className="gx-whirl"><path d="M0 0a1.5 1.5 0 0 1 3 0a3 3 0 0 1-6 0a4.5 4.5 0 0 1 9 0a6 6 0 0 1-9.5 4.8" fill="none" stroke={INK} strokeWidth="1.9" strokeLinecap="round" /></g></g>)
  const big = mood === 'ouch' ? 8.5 : 7.5
  return both(x => <><circle cx={x} cy={EY} r={big} fill="#fff" stroke={who === 6 ? '#8c83ad' : 'none'} strokeWidth="1" /><circle cx={x} cy={EY + (mood === 'lost' ? 2 : 0)} r={mood === 'ouch' ? 2.6 : 4} fill={INK} /></>)
}
const Mouth = ({ mood, low }: { mood: Mood; low: boolean }) => {
  const y = low ? 14 : 9
  if (mood === 'ride') return <><path d={`M-9 ${y - 2}h18q-1 12-9 12t-9-12z`} fill={INK} /><path d={`M-5 ${y + 6}q5-4 10 0-1.5 4-5 4t-5-4z`} fill="#ff6b8b" /></>
  if (mood === 'stuck') return <><rect x="-8" y={y - 2} width="16" height="7.5" rx="3" fill="#fff" stroke={INK} strokeWidth="2.2" />{line(`M-3 ${y - 1}v5M3 ${y - 1}v5`, 1.5)}</>
  if (mood === 'dizzy') return line(`M-9 ${y + 2}q3-5 6 0t6 0t6 0`, 3)
  if (mood === 'ouch') return <ellipse cy={y + 2} rx="4.5" ry="5.5" fill={INK} />
  if (mood === 'lost') return line(`M-6 ${y + 4}q6-6 12 0`, 3.2)
  return <ellipse cy={y + 1} rx="3" ry="2.6" fill={INK} />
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
      {mood === 'wait' && <text className="gx-z" x="17" y="-22" fontSize="17" fontWeight="700" fontFamily="Fredoka, sans-serif" fill="var(--color-muted)">z</text>}
      {mood === 'stuck' && <path className="gx-sweat" d="M25-17q-5 8 0 11q5-3 0-11z" fill="#6fd3ff" />}
      {mood === 'lost' && <text x="17" y="-20" fontSize="24" fontWeight="700" fontFamily="Fredoka, sans-serif" fill="#ff6b6b">?</text>}
    </g>
  )
}

/** Moe the motor: a face with a bolt, who strains when the machine is stuck. */
export function MotorFace({ jam, run }: { jam: boolean; run: boolean }) {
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

/** The cat who must be left alone, curled up on a cushion; `up` when a gear came too close. */
export function Cat({ up }: { up: boolean }) {
  const fur = '#b9aee0', side = '#7d70b5'
  return (
    <g>
      <ellipse cy="24" rx="44" ry="16" fill="#d65a8a" /><ellipse cy="19" rx="44" ry="16" fill="#ff8fb8" />
      <g className={up ? 'gx-startle' : 'gx-breathe'}>
        {up ? <path d="M22 14q24-4 18-34" fill="none" stroke={side} strokeWidth="11" strokeLinecap="round" /> : <path d="M20 17q22 4 18-10" fill="none" stroke={side} strokeWidth="10" strokeLinecap="round" />}
        <ellipse cy="4" rx="32" ry="20" fill={fur} stroke={side} strokeWidth="2.5" />
        {ear('M-24-6L-25-25-10-15z', fur, side)}{ear('M8-6L10-25-5-15z', fur, side)}
        <ellipse cx="-8" cy="0" rx="19" ry="16" fill={fur} stroke={side} strokeWidth="2.5" />
        {up ? <>{[-15, -1].map(x => <g key={x}><circle cx={x} cy="-3" r="6" fill="#fff" /><circle cx={x} cy="-3" r="2" fill={INK} /></g>)}<path d="M-13 6q5 9 10 0z" fill={INK} /></>
          : <>{line('M-19-1q4 4 8 0M-5-1q4 4 8 0', 3)}{line('M-11 6q3 3 3-1q0 4 3 1', 2.4)}</>}
      </g>
      {up ? <text x="22" y="-24" fontSize="30" fontWeight="700" fontFamily="Fredoka, sans-serif" fill="#ff6b6b">!</text>
        : <><text className="gx-z" x="16" y="-18" fontSize="18" fontWeight="700" fontFamily="Fredoka, sans-serif" fill="var(--color-muted)">z</text><text className="gx-z gx-late" x="29" y="-28" fontSize="23" fontWeight="700" fontFamily="Fredoka, sans-serif" fill="var(--color-muted)">z</text></>}
    </g>
  )
}

/** A gear's place in the middle of three that can't turn. */
export const Clash = () => <g className="gx-clash"><path d="M0-19l5 9 10-4-4 10 9 5-9 5 4 10-10-4-5 9-5-9-10 4 4-10-9-5 9-5-4-10 10 4z" fill="#ff6b6b" stroke="#fff" strokeWidth="3" strokeLinejoin="round" /></g>

/**
 * Turns every gear. All gears are the same size, so one angle does for the
 * whole machine: gears going one way show it as it is and the others mirror it,
 * half a tooth on, which keeps the teeth interlocked. Speed eases in and out,
 * so a machine that has just come free winds up.
 */
export function useSpin(way: readonly number[], speed: number, still: boolean) {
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

/** The view that fits a grid, never so tight that three gears fill the screen. */
export function viewOf(g: Grid) {
  const xs = g.cells.map(c => c.x * U), ys = g.cells.map(c => c.y * U)
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
  const w = Math.max(430, x1 - x0 + 150), h = Math.max(330, y1 - y0 + 165)
  return { x: (x0 + x1) / 2 - w / 2, y: (y0 + y1) / 2 - h / 2 - 5, w, h }
}

export const CSS = `
.gx-pop{animation:gx-pop .32s cubic-bezier(.3,1.7,.5,1) both}
.gx-fall{animation:gx-fall .75s cubic-bezier(.45,0,.9,.6) both;pointer-events:none}
.gx-fly{animation:gx-fly .8s cubic-bezier(.5,-.3,.7,1) both;pointer-events:none}
.gx-shake{animation:gx-shake .16s linear infinite}
.gx-hop{animation:gx-hop .5s ease-in-out infinite alternate}
.gx-wait{animation:gx-nod 2.6s ease-in-out infinite}
.gx-stuck{animation:gx-shake .2s linear infinite}
.gx-ride{animation:gx-sway .7s ease-in-out infinite alternate}
.gx-dizzy{animation:gx-reel 1.3s ease-in-out infinite}
.gx-ouch{animation:gx-jolt .4s ease-out}
.gx-whirl{animation:gx-turn 1s linear infinite reverse}
.gx-strain{animation:gx-shake .11s linear infinite}
.gx-steam{animation:gx-steam .9s ease-out infinite}.gx-late{animation-delay:.45s}
.gx-sweat{animation:gx-drip 1s ease-in infinite}
.gx-z{animation:gx-z 2.6s ease-in-out infinite}
.gx-breathe{animation:gx-breathe 2.8s ease-in-out infinite}
.gx-startle{animation:gx-startle .45s ease-out}
.gx-clash{animation:gx-clash .5s ease-in-out infinite alternate}
.gx-jamtri{animation:gx-glow .5s ease-in-out infinite alternate}
.gx-next{animation:gx-glow 1s ease-in-out infinite alternate}
.gx-minus{animation:gx-minus .9s ease-out both}
.gx-in{animation:gx-in .4s cubic-bezier(.3,1.5,.5,1) both}
@keyframes gx-pop{from{transform:scale(.2);opacity:0}}
@keyframes gx-in{from{transform:translateY(-120px) scale(.6);opacity:0}}
@keyframes gx-fall{20%{transform:translate(0,-34px) scale(1.15)}to{transform:translate(var(--dx,30px),420px) rotate(var(--rot,220deg)) scale(.7);opacity:0}}
@keyframes gx-fly{25%{transform:translateY(16px) scale(1.15,.85)}to{transform:translate(var(--dx,20px),-560px) rotate(var(--rot,40deg)) scale(.9);opacity:0}}
@keyframes gx-shake{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(2deg)}}
@keyframes gx-hop{from{transform:translateY(3px) scale(1.06,.94)}to{transform:translateY(-15px) scale(.97,1.04)}}
@keyframes gx-nod{0%,100%{transform:translateY(0)}50%{transform:translateY(3px) rotate(4deg)}}
@keyframes gx-sway{from{transform:rotate(-9deg) translateY(1px)}to{transform:rotate(9deg) translateY(-3px)}}
@keyframes gx-reel{0%,100%{transform:rotate(-13deg)}50%{transform:rotate(13deg) translateX(3px)}}
@keyframes gx-jolt{0%{transform:scale(1)}30%{transform:scale(1.22) translateY(-6px)}60%{transform:rotate(-10deg)}80%{transform:rotate(8deg)}}
@keyframes gx-turn{to{transform:rotate(360deg)}}
@keyframes gx-steam{from{transform:translate(0,0) scale(.4);opacity:.9}to{transform:translate(14px,-22px) scale(1.2);opacity:0}}
@keyframes gx-drip{from{transform:translateY(-4px);opacity:1}to{transform:translateY(14px);opacity:0}}
@keyframes gx-z{0%,100%{transform:translate(0,4px);opacity:.25}50%{transform:translate(3px,-4px);opacity:1}}
@keyframes gx-breathe{0%,100%{transform:scale(1)}50%{transform:scale(1.03,.95) translateY(1px)}}
@keyframes gx-startle{0%{transform:scale(1)}35%{transform:translateY(-26px) scale(.92,1.15)}}
@keyframes gx-clash{from{transform:scale(.8) rotate(-8deg)}to{transform:scale(1.12) rotate(8deg)}}
@keyframes gx-glow{from{opacity:.55}to{opacity:1}}
@keyframes gx-minus{0%{transform:translateY(0) scale(.5);opacity:0}25%{transform:translateY(-14px) scale(1.25);opacity:1}to{transform:translateY(-52px);opacity:0}}
@media (prefers-reduced-motion:reduce){[class*="gx-"]{animation:none!important}.gx-fall,.gx-fly,.gx-minus{opacity:0}}
`
