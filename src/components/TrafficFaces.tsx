import { useEffect, useRef, useState, useId, type CSSProperties } from 'react'
import { blockers, touches, type Car } from '../lib/traffic'
import { sfx } from '../lib/sound'
import './traffic.css'

/**
 * Traffic's faces (hook traffic-4): stick-on googly eyes whose pupils swing
 * about, over a big mouth.
 *
 * A feeling is a set of numbers (how wide the eyes are, how far the lids come
 * down, where the brows sit, the shape of the mouth), so a face glides from
 * one feeling to the next instead of swapping pictures. Every feeling answers
 * something that just happened on the lot, and none says which car to move.
 */

export type Mood = 'calm' | 'curious' | 'held' | 'brace' | 'ouch' | 'stuck' | 'worried' | 'wink' | 'wow' | 'cool' | 'cheer' | 'sleepy' | 'doze'
/** Which way a face looks, each way from -1 to 1. */
export type Gaze = readonly [number, number]

interface Feel {
  /** Which eyes show: open, closed in sleep, screwed shut, stars, or one closed for a wink. */
  eyes: 'open' | 'nap' | 'shut' | 'star' | 'wink'
  /** Eye size, and pupil size. */
  size: number; pupil: number
  /** How far the lid is down, 0 to 1, and its slant (inner end down is cross, up is worried). */
  lid: number; slant: number
  /** Brow height (more negative is higher) and slant. Left out when the feeling needs no brows. */
  brow?: readonly [number, number]
  /** Mouth: half its width, its corners' height, and how far its top and bottom lips bend down. */
  mouth: readonly [number, number, number, number]
  /** `round` opens the mouth into an O instead of a smile's points. */
  round?: boolean; tongue?: boolean; teeth?: boolean
}

const FEEL: Record<Mood, Feel> = {
  calm: { eyes: 'open', size: 1, pupil: 1, lid: 0.1, slant: 0, mouth: [8, 0, 7, 8] },
  curious: { eyes: 'open', size: 1.08, pupil: 1.05, lid: 0, slant: 0, mouth: [5, 1, 2, 5] },
  held: { eyes: 'open', size: 1.14, pupil: 1.15, lid: 0, slant: 0, mouth: [11, -3, 1, 24], tongue: true },
  brace: { eyes: 'open', size: 1.2, pupil: 0.55, lid: 0, slant: 0, brow: [-31, -20], mouth: [10, 2, -6, 11], teeth: true, round: true },
  ouch: { eyes: 'shut', size: 1, pupil: 1, lid: 0, slant: 0, brow: [-31, 14], mouth: [9, 5, -9, 9], round: true },
  stuck: { eyes: 'open', size: 1, pupil: 0.8, lid: 0.36, slant: 20, brow: [-30, 24], mouth: [9, 5, -7, -6] },
  worried: { eyes: 'open', size: 1.08, pupil: 0.85, lid: 0.14, slant: -14, brow: [-31, -22], mouth: [7, 4, -4, -2] },
  wink: { eyes: 'wink', size: 1.05, pupil: 1.1, lid: 0, slant: 0, mouth: [10, -1, 8, 15] },
  wow: { eyes: 'open', size: 1.3, pupil: 0.8, lid: 0, slant: 0, mouth: [6, 4, -9, 18], round: true },
  cool: { eyes: 'open', size: 1, pupil: 1, lid: 0.3, slant: 6, mouth: [12, -3, 3, 18], teeth: true },
  cheer: { eyes: 'star', size: 1.15, pupil: 1, lid: 0, slant: 0, mouth: [12, -4, 1, 28], tongue: true },
  sleepy: { eyes: 'open', size: 0.98, pupil: 0.9, lid: 0.55, slant: -4, mouth: [5, 2, -7, 15], round: true },
  doze: { eyes: 'nap', size: 0.95, pupil: 0.9, lid: 1, slant: 0, mouth: [4, 3, 2, 6] },
}

const INK = '#2a1f5c'
const STAR = 'M0 -13 L3.8 -4.4 L13 -3.6 L6 2.6 L8.2 11.8 L0 6.8 L-8.2 11.8 L-6 2.6 L-13 -3.6 L-3.8 -4.4 Z'
const line = { fill: 'none', stroke: INK, strokeWidth: 5, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
/** Eye size, how far apart they are, and how far a pupil can swing. */
const R = 17, GAP = 17.5, REACH = 7
/** Every part of a face glides on the same quick curve, with a little bounce. */
const glide = (css: CSSProperties, bounce = true): CSSProperties => ({ ...css, transition: `transform .22s ${bounce ? 'cubic-bezier(.3,1.7,.5,1)' : 'ease-out'}, opacity .12s, d .18s ease-out` })

/** Always the same two curves, so one mouth can bend into any other. */
function mouthPath({ mouth: [w, c, t, b], round }: Feel) {
  const k = 1.35, x = w * k, n = x * (round ? 1.05 : 0.36), up = c + t * k * 0.67, down = c + b * k * 0.67
  return `M${-x} ${c} C${-n} ${up} ${n} ${up} ${x} ${c} C${n} ${down} ${-n} ${down} ${-x} ${c} Z`
}

/** A face about 70 units wide, its middle at (x, y). `lid` is the eyelids' colour and `seed` sets when it blinks. `shades`: sunglasses that drop over its eyes when it feels cool. */
export function Face({ x, y, scale, mood, look, seed, lid, shades }: { x: number; y: number; scale: number; mood: Mood; look: Gaze; seed: number; lid: string; shades: boolean }) {
  const f = FEEL[mood], id = useId().replace(/[^a-zA-Z0-9]/g, ''), mouth = mouthPath(f)
  return (
    <g transform={`translate(${x} ${y}) scale(${scale})`}>
      <g transform="translate(0 13)">
        <clipPath id={`m${id}`}><path d={mouth} /></clipPath>
        <path d={mouth} fill={f.teeth ? '#ffffff' : '#7a1f45'} stroke={INK} strokeWidth="4" strokeLinejoin="round" style={glide({ ['d' as string]: `path("${mouth}")` })} />
        {f.tongue && <ellipse cx="0" cy={(f.mouth[1] + f.mouth[3] * 0.46) * 1.35} rx="8.8" ry="5.4" fill="#ff7fa5" clipPath={`url(#m${id})`} />}
      </g>
      {[-1, 1].map(e => {
        const show = f.eyes === 'wink' ? (e < 0 ? 'arc' : 'open') : f.eyes, inner = -e, arc = show === 'arc' || show === 'nap'
        return (
          <g key={e} transform={`translate(${e * GAP} -13)`}>
            <g style={glide({ transform: `scale(${show === 'open' ? f.size : 0.4})`, opacity: show === 'open' ? 1 : 0 })}>
              <g className="car-blink" style={{ animationDelay: `${-((seed * 1.37) % 4.6)}s` }}>
                <clipPath id={`e${id}${e + 1}`}><circle r={R} /></clipPath>
                <circle r={R} fill="#ffffff" />
                <g clipPath={`url(#e${id}${e + 1})`}>
                  {/* The pupil overshoots and swings back, like a stick-on eye. */}
                  <g style={{ transform: `translate(${look[0] * REACH}px, ${look[1] * REACH}px)`, transition: 'transform .5s cubic-bezier(.3,2.6,.4,1)' }}>
                    <circle r={9 * f.pupil} fill={INK} style={{ transition: 'r .18s' }} /><circle cx="2.8" cy="-3.2" r="2.6" fill="#ffffff" />
                  </g>
                  <g style={glide({ transform: `translateY(${-2 * R + f.lid * 2 * R}px) rotate(${f.slant * inner}deg)` }, false)}>
                    <rect x={-R * 1.8} y={-R * 2} width={R * 3.6} height={R * 3} fill={lid} /><path d={`M${-R * 1.8} ${R} H${R * 1.8}`} stroke={INK} strokeWidth="3" />
                  </g>
                </g>
                <circle r={R} fill="none" stroke={INK} strokeWidth="3" />
              </g>
            </g>
            <path {...line} d="M-11 4 Q0 -13 11 4" style={glide({ transform: show === 'arc' ? 'scale(1)' : show === 'nap' ? 'translateY(1px) scale(1, -.7)' : 'scale(.3)', opacity: arc ? 1 : 0 })} />
            <path {...line} d={`M${-7 * inner} -8 L${6 * inner} 0 L${-7 * inner} 8`} style={glide({ transform: `scale(${show === 'shut' ? 1 : 0.3})`, opacity: show === 'shut' ? 1 : 0 })} />
            <path d={STAR} fill="#ffc83d" stroke={INK} strokeWidth="2.6" strokeLinejoin="round" style={glide({ transform: `scale(${show === 'star' ? 1.3 : 0.2}) rotate(${show === 'star' ? 0 : -90}deg)`, opacity: show === 'star' ? 1 : 0 })} />
          </g>
        )
      })}
      {[-1, 1].map(e => (
        <g key={e} style={glide({ transform: `translate(${e * GAP}px, ${f.brow?.[0] ?? -26}px) rotate(${-(f.brow?.[1] ?? 0) * e}deg)`, opacity: f.brow ? 1 : 0 })}>
          <path d="M-10 0 Q0 -3 10 0" fill="none" stroke={INK} strokeWidth="5.5" strokeLinecap="round" />
        </g>
      ))}
      {shades && (
        <g style={glide({ transform: mood === 'cool' ? 'translateY(-13px) scale(1.2)' : 'translateY(-40px) scale(.72)', opacity: mood === 'cool' ? 1 : 0 })}>
          <path d="M-33 -9 H33 L30 5 C28 14 9 14 6 4 L4 -1 H-4 L-6 4 C-9 14 -28 14 -30 5 Z" fill="#1b1438" stroke="#1b1438" strokeWidth="3" strokeLinejoin="round" />
          <path d="M-25 -4 l7 0 l-6 9 z M11 -4 l7 0 l-6 9 z" fill="#8f86c9" />
        </g>
      )}
    </g>
  )
}

const SHAPE = {
  star: [STAR, '#ffc83d'],
  heart: ['M0 11 C-19 -3 -10 -16 0 -6 C10 -16 19 -3 0 11 Z', '#ff5d8f'],
  drop: ['M0 -12 C7 -2 9 2 9 5 A9 8 0 0 1 -9 5 C-9 2 -7 -2 0 -12 Z', '#4ab8f5'],
  puff: ['M-9 5 A6 6 0 0 1 -6 -5 A7 7 0 0 1 6 -5 A6 6 0 0 1 9 5 Z', '#c9c2e6'],
  cross: ['M-10 -4 H-4 V-10 M4 -10 V-4 H10 M10 4 H4 V10 M-4 10 V4 H-10', 'none'],
} as const
/** One little shape or letter, `at` this far from the face's top and drifting `x` as it goes. */
function Bit({ kind, size, run, at = [0, 0], x = 0 }: { kind: keyof typeof SHAPE | '!' | 'z'; size: number; run: string; at?: readonly [number, number]; x?: number }) {
  const place: CSSProperties = { left: at[0] - size / 2, top: at[1] - size / 2, animation: run, ['--x' as string]: `${x}px` }
  if (kind === '!' || kind === 'z') return <span className="absolute block font-display font-bold leading-none" style={{ ...place, left: at[0] - size / 3, fontSize: size, color: kind === '!' ? '#ff6b6b' : '#7b61ff', WebkitTextStroke: '3px #ffffff', paintOrder: 'stroke fill' }}>{kind}</span>
  const [d, fill] = SHAPE[kind], cross = kind === 'cross'
  return <svg viewBox="-15 -15 30 30" width={size} height={size} className="absolute block" style={place}><path d={d} fill={fill} stroke={cross ? '#e8344e' : INK} strokeWidth={cross ? 4.5 : 2} strokeLinecap="round" strokeLinejoin="round" /></svg>
}

/** What pops out above a face for a big feeling: stars round a bumped head, steam, sweat, hearts, a "!" or Zs. `k` scales it with the lot. */
export function Emote({ mood, k }: { mood: Mood; k: number }) {
  switch (mood) {
    case 'wow': return <Bit kind="!" size={26 * k} run="car-pop .9s both" at={[0, -10 * k]} />
    case 'ouch': return <>{[0, 1, 2].map(j => <Bit key={j} kind="star" size={12 * k} run={`car-orbit .8s ${-j * 0.267}s linear infinite`} />)}</>
    case 'stuck': return <><Bit kind="cross" size={16 * k} run="car-pop .8s both" at={[14 * k, 0]} />{[-1, 1].map(j => <Bit key={j} kind="puff" size={13 * k} run={`car-float .6s ${j > 0 ? 0.15 : 0}s infinite both`} at={[j * 17 * k, 8 * k]} x={j * 14} />)}</>
    case 'brace': case 'worried': return <Bit kind="drop" size={12 * k} run="car-drip .7s infinite" at={[20 * k, 6 * k]} />
    case 'cheer': return <><Bit kind="heart" size={13 * k} run="car-float .8s infinite both" at={[-9 * k, 0]} x={-10} /><Bit kind="star" size={13 * k} run="car-float .8s .3s infinite both" at={[9 * k, 0]} x={10} /></>
    case 'wink': return <Bit kind="star" size={13 * k} run="car-pop .8s both" at={[18 * k, 0]} />
    case 'held': return <Bit kind="heart" size={12 * k} run="car-float .9s infinite both" at={[12 * k, 0]} x={9} />
    case 'sleepy': case 'doze': return <>{[0, 1].map(j => <Bit key={j} kind="z" size={(j ? 13 : 17) * k} run={`car-float 1.8s ${j * 0.9}s infinite both`} at={[14 * k, 0]} x={12} />)}</>
    default: return null
  }
}

/* ---- What each car feels ---- */

/**
 * Where your car is on its way out. play: the road isn't clear. see: it has
 * just noticed that it is. wait: it is, but driving out would end a Rush hour
 * run, so it's your call. go: driving. done: out, or in its bay.
 */
export type Phase = 'play' | 'see' | 'wait' | 'go' | 'done'

/** The moods and gazes of a lot nobody is playing with (How to play), and the base every other feeling lies over. */
export function lotFeelings(cars: readonly Car[], pos: readonly number[], phase: Phase, goal: number, sad = false): { moods: Mood[]; looks: Gaze[] } {
  const you = cars[0], s = goal >= pos[0] ? 1 : -1, leaving = phase === 'go' || phase === 'done'
  const first = phase === 'play' ? blockers(cars, pos, goal).first[0] : undefined
  return {
    moods: cars.map((_, i) => leaving ? (sad ? 'worried' : i ? 'cheer' : 'cool') : phase === 'see' ? (i ? 'curious' : 'wow') : phase === 'wait' && !i ? 'worried' : 'calm'),
    // Your car watches what's in its way, then the way out; the others look ahead until it's off, then at it.
    looks: cars.map((c, i) => i === 0
      ? (first !== undefined ? toward(cars, pos, 0, first) : you.dir === 'h' ? [s, 0] : [0, s])
      : phase === 'play' ? (c.dir === 'h' ? [0.6, 0.1] : [0, 0.6]) : toward(cars, pos, i, 0)),
  }
}

/** From car i to car j, to the nearest eighth, so eyes step along with a drag instead of redrawing on every pixel. `off` is how far j has been dragged, in cells. */
function toward(cars: readonly Car[], pos: readonly number[], i: number, j: number, off = 0): Gaze {
  const mid = (k: number, by: number) => { const c = cars[k], a = pos[k] + c.len / 2 + by; return c.dir === 'h' ? [a, c.lane + 0.5] : [c.lane + 0.5, a] }
  const [x, y] = mid(i, 0), [u, v] = mid(j, off), d = Math.hypot(u - x, v - y) || 1
  return [Math.round(((u - x) / d) * 8) / 8, Math.round(((v - y) / d) * 8) / 8]
}

/** Nothing touched for this long, and the lot nods off. */
const DOZE_MS = 14000

/**
 * What every car on a lot in play feels and where it looks. `feel` gives a car
 * a short feeling of its own, and `touch` says the player did something, which
 * wakes a lot that nodded off. While nothing happens, one car at a time
 * glances about or yawns. With `still` (reduced motion) none of that runs.
 */
export function useLotFeelings({ cars, pos, goal, phase, drag, sad, still }: {
  cars: readonly Car[]; pos: readonly number[]; goal: number; phase: Phase
  /** The car in the player's hand and how far it has been pulled, in cells. */
  drag: { car: number; by: number; lo: number; hi: number } | null
  /** Your car left, but over par in a run. */
  sad: boolean; still: boolean
}) {
  const [felt, setFelt] = useState<Readonly<Record<number, Mood>>>({})
  const [glance, setGlance] = useState<{ car: number; at: Gaze } | null>(null)
  const [asleep, setAsleep] = useState(false)
  const touched = useRef(0), holding = useRef(false), timers = useRef<Record<number, number>>({})
  holding.current = !!drag

  const forget = (car: number) => setFelt(f => { if (!(car in f)) return f; const g = { ...f }; delete g[car]; return g })
  const hold = (car: number, mood: Mood, ms: number) => {
    clearTimeout(timers.current[car])
    setFelt(f => ({ ...f, [car]: mood }))
    timers.current[car] = window.setTimeout(() => forget(car), ms)
  }
  const feel = (car: number, mood: 'ouch' | 'stuck' | 'wink', ms: number) => { hold(car, mood, ms); sfx.carVoice(mood, car, cars[car].len === 3) }
  const touch = () => { touched.current = performance.now(); setAsleep(false); setGlance(null) }

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), [])
  useEffect(() => {
    touched.current = performance.now()
    if (still || phase !== 'play') return
    let back = 0
    const t = window.setInterval(() => {
      if (holding.current) { touched.current = performance.now(); return }
      const idle = performance.now() - touched.current
      if (idle > DOZE_MS) { setAsleep(true); return }
      const car = Math.floor(Math.random() * cars.length), a = Math.random() * Math.PI * 2
      if (idle > DOZE_MS * 0.6 && Math.random() < 0.7) hold(car, 'sleepy', 1500)
      else { setGlance({ car, at: [Math.cos(a), Math.sin(a) * 0.8] }); back = window.setTimeout(() => setGlance(null), 1100) }
    }, 2100)
    return () => { clearInterval(t); clearTimeout(back) }
  }, [still, phase, cars])

  const base = lotFeelings(cars, pos, phase, goal, sad)
  if (phase !== 'play' && phase !== 'wait') return { ...base, asleep: false, feel, touch, forget }
  // The car that the one in your hand is about to touch braces itself.
  const way = !drag ? 0 : drag.hi > 0 && drag.by > drag.hi - 0.35 ? 1 : drag.lo < 0 && drag.by < drag.lo + 0.35 ? -1 : 0
  const brace = drag && way ? touches(cars, pos, drag.car, way) : -1
  return {
    moods: base.moods.map((m, i): Mood => drag?.car === i ? 'held' : felt[i] ?? (brace === i ? 'brace' : drag ? 'curious' : asleep && phase === 'play' ? 'doze' : m)),
    looks: base.looks.map((g, i): Gaze => drag && drag.car !== i ? toward(cars, pos, i, drag.car, drag.by) : glance?.car === i && i !== 0 ? glance.at : g),
    asleep, feel, touch, forget,
  }
}
