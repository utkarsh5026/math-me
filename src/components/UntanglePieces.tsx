import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { meet, R, SIZE, type Edge, type Pt, type Proof } from '../lib/untangle'

/**
 * Untangle's pieces, in the Bands look: candy dots with faces on rubber bands.
 * Bands thin as they stretch and wobble when let go, crossings pulse coral and
 * pop when they come undone, and each dot's face shows how it feels (calm,
 * worried while its lines are tangled, excited while held, relieved when its
 * crossings clear, happy on a win). The page (src/pages/Untangle.tsx) and How
 * to play (UntangleHowTo.tsx) both draw with `Net`.
 */

export type Face = 'calm' | 'worried' | 'held' | 'relief' | 'happy' | 'sheepish'

/** What a band shows: plain, tangled, part of a win, counted in the proof (within the limit or past it), or faded because the proof isn't about it. */
type BandState = 'idle' | 'bad' | 'won' | 'counted' | 'over' | 'faded'

const CANDY: Tone[] = ['violet', 'mint', 'sun', 'pink', 'sky', 'orange', 'lime', 'lilac', 'coral']
const BAND: Record<BandState, [string, string]> = {
  idle: ['#a48ff0', '#7d68d6'],
  faded: ['#a48ff0', '#7d68d6'],
  bad: [PALETTE.coral[0], PALETTE.coral[1]],
  won: [PALETTE.mint[0], PALETTE.mint[1]],
  counted: [PALETTE.sun[0], PALETTE.sun[1]],
  over: [PALETTE.coral[0], PALETTE.coral[1]],
}
const INK = '#2a1f5c'
const BLUSH = '#ff8fb8'
/** Delay between one ring of the win wave and the next, in seconds. */
export const WAVE = 0.11

const len = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
/** A band from a to b, bowed sideways by `off` at its middle (for the wobble). */
function bent(a: Pt, b: Pt, off: number) {
  if (!off) return `M${a.x} ${a.y}L${b.x} ${b.y}`
  const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy) || 1
  return `M${a.x} ${a.y}Q${mx - (dy / l) * off * 2} ${my + (dx / l) * off * 2} ${b.x} ${b.y}`
}

/** A wobble on the bands of the dot just let go: a quick damped swing, off with reduced motion. */
function useWobble(twang: { v: number; n: number } | null | undefined, off: boolean) {
  const [t, setT] = useState(1)
  useEffect(() => {
    if (!twang || off) return
    const t0 = performance.now()
    let id = 0
    const step = () => { const e = (performance.now() - t0) / 1000; setT(e); if (e < 0.5) id = requestAnimationFrame(step) }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [twang, off])
  return (e: Edge) => (twang && !off && t < 0.5 && (e[0] === twang.v || e[1] === twang.v) ? 32 * Math.exp(-t / 0.12) * Math.sin(t * 42) : 0)
}

/** One rubber band: a darker underside, the candy face and a shiny streak. Thins as it stretches; `k` thins it more on a board with small dots. */
function Band({ a, b, k, state, off, delay, deal, still, label }: {
  a: Pt; b: Pt; k: number; state: BandState; off: number; delay: number; deal: number | null; still: boolean; label?: number
}) {
  const w = Math.max(11, Math.min(26, (26 * 220) / Math.max(len(a, b), 1))) * k
  const [face, side] = BAND[state]
  const d = bent(a, b, off)
  const trans = { transition: `stroke 220ms ${delay}ms` }
  const draw = deal !== null && !still
  const p = (stroke: string, width: number, dy: number, opacity = 1) => (
    <motion.path d={d} transform={dy ? `translate(0 ${dy})` : undefined} fill="none" stroke={stroke} strokeWidth={width} strokeLinecap="round" opacity={opacity} style={trans}
      initial={draw ? { pathLength: 0 } : false} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: deal ?? 0, ease: 'easeOut' }} />
  )
  return (
    <g opacity={state === 'faded' ? 0.2 : 1} style={{ transition: 'opacity 400ms' }}>
      {p(side, w, w * 0.35)}
      {p(face, w, 0)}
      {p('#fff', w * 0.28, -w * 0.17, 0.45)}
      {label !== undefined && (
        <motion.g initial={still ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
          <circle cx={(a.x + b.x) / 2} cy={(a.y + b.y) / 2} r={30} fill={state === 'over' ? PALETTE.coral[1] : '#fff'} stroke={face} strokeWidth={6} />
          <text x={(a.x + b.x) / 2} y={(a.y + b.y) / 2 + 11} textAnchor="middle" fontSize={32} fontWeight={800} fill={state === 'over' ? '#fff' : INK} className="num">{label}</text>
        </motion.g>
      )}
    </g>
  )
}

/** A heart, about 40 units across, centred on 0,0. */
const HEART = 'M0 14C-22-2-24-18-12-22-5-24 0-18 0-14 0-18 5-24 12-22 24-18 22-2 0 14Z'
/** A four-point sparkle. */
const SPARK = 'M0-22L5-5 22 0 5 5 0 22-5 5-22 0-5-5Z'

/** A dot's face. Drawn around 0,0 at dot size R; `look` nudges the pupils toward a point. */
function DotFace({ face, look, blink, still }: { face: Face; look: Pt; blink: number; still: boolean }) {
  const ex = 14, ey = -5
  const eyes = (r: number) => (
    <motion.g style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
      animate={still || face === 'held' ? undefined : { scaleY: [1, 1, 0.12, 1] }}
      transition={{ duration: 3 + blink, times: [0, 0.93, 0.965, 1], repeat: Infinity, delay: blink }}>
      {[-ex, ex].map(x => <g key={x}>
        <ellipse cx={x + look.x} cy={ey + look.y} rx={r * 0.8} ry={r} fill={INK} />
        <circle cx={x + look.x + r * 0.3} cy={ey + look.y - r * 0.4} r={r * 0.35} fill="#fff" />
      </g>)}
    </motion.g>
  )
  const arcs = (up: boolean) => [-ex, ex].map(x => <path key={x} d={up ? `M${x - 7} ${ey + 2}Q${x} ${ey - 8} ${x + 7} ${ey + 2}` : `M${x - 7} ${ey - 2}Q${x} ${ey + 6} ${x + 7} ${ey - 2}`} fill="none" stroke={INK} strokeWidth={4.5} strokeLinecap="round" />)
  const blush = (o: number) => [-22, 22].map(x => <ellipse key={x} cx={x} cy={9} rx={7.5} ry={4.5} fill={BLUSH} opacity={o} />)
  const sweat = <motion.path d="M31-26C27-19 26-15 30-13 34-12 36-16 31-26Z" fill="#9fe3ff" stroke="#2a9fd6" strokeWidth={1.5}
    animate={still ? undefined : { y: [0, 3, 0] }} transition={{ duration: 1.2, repeat: Infinity }} />
  switch (face) {
    case 'worried': return <>
      {blush(0.25)}{eyes(5.5)}
      <path d="M-22-14L-9-19M22-14L9-19" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      <path d="M-10 14q5-6 10 0t10 0" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      {sweat}
    </>
    case 'held': return <>
      {blush(0.55)}{eyes(7.5)}
      <path d="M-11 7Q0 25 11 7Z" fill={INK} /><path d="M-6 13Q0 20 6 13Z" fill={BLUSH} />
    </>
    case 'relief': return <>
      {blush(0.45)}{arcs(false)}
      <path d="M-8 10Q0 16 8 10" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
    </>
    case 'happy': return <>
      {blush(0.75)}{arcs(true)}
      <path d="M-13 6Q0 27 13 6Z" fill={INK} /><path d="M-7 14Q0 22 7 14Z" fill={BLUSH} />
    </>
    case 'sheepish': return <>
      {blush(0.7)}{eyes(5)}
      <path d="M-9 12q4.5-4 9 0t9 0" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
      {sweat}
    </>
    default: return <>
      {blush(0.35)}{eyes(6)}
      <path d="M-9 8Q0 17 9 8" fill="none" stroke={INK} strokeWidth={4} strokeLinecap="round" />
    </>
  }
}

/** A crossing coming undone: a ring and a few candy sparks flying out. */
function Pop({ at, k, still }: { at: Pt; k: number; still: boolean }) {
  if (still) return null
  return (
    <g transform={`translate(${at.x} ${at.y}) scale(${k})`} pointerEvents="none">
      <motion.circle r={60} fill="none" stroke={PALETTE.mint[0]} strokeWidth={10} initial={{ scale: 0.2, opacity: 0.9 }} animate={{ scale: 1, opacity: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }} />
      {Array.from({ length: 6 }, (_, i) => {
        const a = (i / 6) * Math.PI * 2
        return <motion.circle key={i} r={9} fill={[PALETTE.sun[0], PALETTE.mint[0], PALETTE.pink[0]][i % 3]}
          initial={{ cx: 0, cy: 0, opacity: 1 }} animate={{ cx: Math.cos(a) * 70, cy: Math.sin(a) * 70, opacity: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }} />
      })}
    </g>
  )
}

/** Many crossings at once: plain coral beads, drawn as one path so a crowded board stays quick to drag. */
function Knots({ at, k }: { at: readonly Pt[]; k: number }) {
  return <path d={at.map(p => `M${p.x} ${p.y}h0`).join('')} fill="none" stroke={PALETTE.coral[0]} strokeWidth={24 * k} strokeLinecap="round" opacity={0.85} pointerEvents="none" />
}

/** On a board with small dots, a finger this close to a dot's middle picks it up (about 26 px on a phone). */
const REACH = 80
/** Past this many crossings the markers stop pulsing: a hundred of them would be noise, and slow on a phone. */
const PULSE_MAX = 24

export interface NetProps {
  edges: readonly Edge[]
  pos: readonly Pt[]
  /** Each dot's face. */
  faces: readonly Face[]
  /** Lines in a tangle (drawn coral), crossing pairs (by line index, for the markers) and dots a line runs over (ringed). */
  bad?: ReadonlySet<number>
  pairs?: readonly (readonly [number, number])[]
  over?: ReadonlySet<number>
  /** The dot being held: it lifts, and the other dots look at it. */
  held?: number | null
  /** The last dot let go, so its bands wobble. `n` changes on every drop. */
  twang?: { v: number; n: number } | null
  /** Crossings that just came undone. */
  pops?: readonly { id: number; at: Pt }[]
  /** The win: the dot it started from and how many lines each dot is from it, for the wave. */
  won?: { from: number; hops: readonly number[] } | null
  /** The proof: how many lines are counted so far, the limit, the two teams when that is the reason, and the dots and lines it is about when that isn't all of them. */
  count?: { n: number; limit: number; teams: readonly number[] | null; part?: Proof['part'] } | null
  /** Play the deal-in: dots pop up and bands draw in, one after another. */
  deal?: boolean
  /** A dot's radius. Below R the bands thin to match, and a finger that lands near a dot still grabs it. */
  r?: number
  /** No motion: How to play's still frame, or reduced motion. */
  still?: boolean
  /** Dragging: called with the dot and where it should go, in board units. Leave out for a picture. */
  onGrab?: (v: number) => void
  onMove?: (p: Pt) => void
  onDrop?: () => void
  onKey?: (v: number, dx: number, dy: number) => void
  className?: string
  children?: ReactNode
}

/** The board: bands, crossing markers and candy dots with faces, on a square that scales to its box. */
export function Net(props: NetProps) {
  const { edges, pos, faces, bad, pairs = [], over, held = null, twang, pops = [], won, count, deal = false, r = R, className = '', children } = props
  /** Everything on a dot is drawn for radius R, then scaled by this. */
  const k = r / R
  const reduce = !!useReducedMotion()
  const still = !!props.still || reduce
  const wob = useWobble(twang, still)
  const ref = useRef<SVGSVGElement>(null)
  const grip = useRef<Pt>({ x: 0, y: 0 })
  const live = !!props.onGrab

  const toBoard = (e: { clientX: number; clientY: number }): Pt => {
    const box = ref.current!.getBoundingClientRect()
    return { x: ((e.clientX - box.left) / box.width) * SIZE, y: ((e.clientY - box.top) / box.height) * SIZE }
  }
  /** Picks up dot v. The pointer stays with the board from here on. */
  const take = (e: PointerEvent<SVGElement>, v: number) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    const b = toBoard(e)
    grip.current = { x: pos[v].x - b.x, y: pos[v].y - b.y }
    props.onGrab?.(v)
  }
  /** A near miss on a board with small dots: the nearest dot in reach. */
  const near = (e: PointerEvent<SVGElement>) => {
    const b = toBoard(e), d = pos.map(p => len(p, b)), v = d.indexOf(Math.min(...d))
    if (d[v] <= REACH) take(e, v)
  }
  const lookAt = (v: number): Pt => {
    if (held === null || held === v) return { x: 0, y: 0 }
    const dx = pos[held].x - pos[v].x, dy = pos[held].y - pos[v].y, l = Math.hypot(dx, dy) || 1
    return { x: (dx / l) * 3.5, y: (dy / l) * 3.5 }
  }
  /** A line's place in the proof's count, from 0, or −1 when the proof isn't about it. */
  const nth = (i: number) => (count?.part ? count.part.at.indexOf(i) : i)
  const bandState = (i: number): BandState => {
    if (won) return 'won'
    if (!count) return bad?.has(i) ? 'bad' : 'idle'
    const at = nth(i)
    return at < 0 ? 'faded' : at >= count.n ? 'idle' : at >= count.limit ? 'over' : 'counted'
  }
  /** Where a crossing pair of lines meets. */
  const knot = ([i, j]: readonly [number, number]) => meet(pos[edges[i][0]], pos[edges[i][1]], pos[edges[j][0]], pos[edges[j][1]])
  const wave = (i: number) => (won && !still ? Math.min(won.hops[edges[i][0]], won.hops[edges[i][1]]) * WAVE * 1000 : 0)

  return (
    <motion.div className={`relative aspect-square w-full ${className}`}
      animate={won && !still ? { scale: [1, 1.035, 0.99, 1] } : { scale: 1 }} transition={{ duration: 0.6, delay: 0.15 }}>
      <svg ref={ref} viewBox={`0 0 ${SIZE} ${SIZE}`} className="block size-full touch-none select-none overflow-visible"
        onPointerDown={live && r < R ? near : undefined}
        onPointerMove={live ? e => { if (held !== null) props.onMove?.({ x: toBoard(e).x + grip.current.x, y: toBoard(e).y + grip.current.y }) } : undefined}
        onPointerUp={live ? () => props.onDrop?.() : undefined} onPointerCancel={live ? () => props.onDrop?.() : undefined}>
        {won && !still && (
          <motion.circle cx={pos[won.from].x} cy={pos[won.from].y} fill="none" stroke={PALETTE.mint[0]} pointerEvents="none"
            initial={{ r, opacity: 0.7, strokeWidth: 40 }} animate={{ r: 1300, opacity: 0, strokeWidth: 4 }} transition={{ duration: 1.1, ease: 'easeOut' }} />
        )}
        {edges.map((e, i) => (
          <Band key={i} a={pos[e[0]]} b={pos[e[1]]} k={k} state={bandState(i)} off={wob(e)} delay={wave(i)} still={still}
            deal={deal ? 0.25 + i * 0.03 : null} label={count && nth(i) >= 0 && nth(i) < count.n ? nth(i) + 1 : undefined} />
        ))}
        {!won && !count && pairs.length > PULSE_MAX && <Knots at={pairs.map(knot)} k={k} />}
        {!won && !count && pairs.length <= PULSE_MAX && pairs.map(([i, j]) => {
          const at = knot([i, j])
          return (
            <g key={`${i}-${j}`} transform={`translate(${at.x} ${at.y}) scale(${k})`} pointerEvents="none">
              <motion.circle r={26} fill="none" stroke={PALETTE.coral[0]} strokeWidth={8}
                initial={{ scale: 0.4, opacity: 0 }} animate={still ? { scale: 1, opacity: 0.9 } : { scale: [1, 1.35, 1], opacity: [0.9, 0.45, 0.9] }}
                transition={still ? { duration: 0 } : { duration: 1.1, repeat: Infinity }} />
              <circle r={11} fill={PALETTE.coral[0]} />
            </g>
          )
        })}
        {pops.map(p => <Pop key={p.id} at={p.at} k={k} still={still} />)}
        {pos.map((p, v) => {
          const team = count?.teams?.[v] ?? -1, faded = !!count?.part && !count.part.dots.includes(v)
          const tone: Tone = team >= 0 ? (team ? 'orange' : 'sky') : CANDY[v % CANDY.length]
          const [face, side] = PALETTE[tone]
          const lift = held === v
          const hop = won ? won.hops[v] * WAVE : 0
          return (
            <motion.g key={v}
              tabIndex={live ? 0 : undefined} role={live ? 'button' : undefined} aria-label={live ? `Dot ${v + 1}. Drag it, or use the arrow keys.` : undefined}
              onPointerDown={live ? e => take(e, v) : undefined}
              onKeyDown={live ? (e: KeyboardEvent<SVGGElement>) => {
                const k: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
                const d = k[e.key]
                if (d) { e.preventDefault(); const s = e.shiftKey ? 75 : 25; props.onKey?.(v, d[0] * s, d[1] * s) }
              } : undefined}
              className={live ? 'outline-none' : undefined}
              style={{ cursor: live ? (lift ? 'grabbing' : 'grab') : undefined, filter: faded ? 'saturate(0.3) opacity(0.35)' : undefined, transformBox: 'view-box', transformOrigin: `${p.x}px ${p.y}px` }}
              initial={deal && !still ? { scale: 0, opacity: 0 } : false}
              animate={won && !still ? { scale: [1, 1.2, 0.95, 1], y: [0, -70, 0, -18, 0], opacity: 1 } : { scale: lift ? 1.2 : 1, y: 0, opacity: 1 }}
              transition={won && !still ? { duration: 0.75, delay: hop, ease: 'easeOut' } : { type: 'spring', stiffness: 600, damping: 20, delay: deal && !still ? v * 0.06 : 0 }}>
              <g transform={`translate(${p.x} ${p.y}) scale(${k})`}>
                {live && <circle r={R + 16} fill="none" stroke={PALETTE.violet[0]} strokeWidth={6} strokeDasharray="14 10" className="opacity-0 [:focus-visible>g>&]:opacity-100" />}
                <ellipse cy={R + (lift ? 26 : 10)} rx={R * (lift ? 0.8 : 0.9)} ry={lift ? 10 : 12} fill={INK} opacity={lift ? 0.12 : 0.16} />
                <circle cy={10} r={R} fill={side} />
                <circle r={R} fill={face} stroke={over?.has(v) && !won ? PALETTE.coral[0] : 'none'} strokeWidth={9} />
                <ellipse cx={-16} cy={-22} rx={12} ry={7} fill="#fff" opacity={0.45} transform="rotate(-30 -16 -22)" />
                <g transform="translate(0 4)">
                  <motion.g key={faces[v]} initial={still ? false : { scale: 0.6, opacity: 0.4 }} animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 700, damping: 22 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}>
                    <DotFace face={faces[v]} look={lookAt(v)} blink={(v * 0.73) % 2.2} still={still} />
                  </motion.g>
                </g>
              </g>
              {won && !still && (
                <motion.path d={v % 2 ? SPARK : HEART} fill={v % 2 ? PALETTE.sun[0] : PALETTE.pink[0]} pointerEvents="none"
                  initial={{ x: p.x, y: p.y - r, scale: 0, opacity: 0 }} animate={{ x: p.x + (v % 3 - 1) * 24, y: p.y - r - 120, scale: [0, 1.3, 1], opacity: [0, 1, 0] }}
                  transition={{ duration: 1, delay: hop + 0.2, ease: 'easeOut' }} />
              )}
            </motion.g>
          )
        })}
      </svg>
      {children}
    </motion.div>
  )
}

/** How much of the board the lens shows, in board units, and how wide it is, in px: about twice life size on a phone. */
const LENS_VIEW = 210, LENS = 132

/**
 * The big levels' magnifier: a round window that floats over a dragged dot and
 * shows what the finger hides, twice as large. It sits above the finger, or
 * beside it near the top of the board, and never slides off the sides. Goes
 * inside `Net`, whose box it is placed in.
 */
export function Lens({ edges, pos, faces, r, v, bad, pairs }: Required<Pick<NetProps, 'edges' | 'pos' | 'faces' | 'r' | 'bad' | 'pairs'>> & { v: number }) {
  const at = pos[v], k = r / R
  // A gap between the two switches, so the lens doesn't dither on the line between them.
  const beside = useRef(at.y < 420)
  if (at.y < 380) beside.current = true
  if (at.y > 460) beside.current = false
  const near = (p: Pt, by: number) => Math.abs(p.x - at.x) < LENS_VIEW / 2 + by && Math.abs(p.y - at.y) < LENS_VIEW / 2 + by
  const knots = pairs.map(([i, j]) => meet(pos[edges[i][0]], pos[edges[i][1]], pos[edges[j][0]], pos[edges[j][1]])).filter(p => near(p, r))
  return (
    <div className="pointer-events-none absolute z-20" aria-hidden="true"
      style={{ left: `clamp(${LENS / 2}px, ${(at.x / SIZE) * 100}%, calc(100% - ${LENS / 2}px))`, top: `${(at.y / SIZE) * 100}%` }}>
      <motion.div className="absolute overflow-hidden rounded-full bg-card"
        style={{ width: LENS, height: LENS, left: -LENS / 2, top: -LENS / 2, boxShadow: `0 0 0 5px #fff, 0 0 0 9px ${PALETTE.violet[0]}, 0 10px 22px rgb(42 31 92 / .35)` }}
        initial={{ scale: 0.2, opacity: 0, x: 0, y: 0 }} animate={{ scale: 1, opacity: 1, x: beside.current ? (at.x < SIZE / 2 ? 118 : -118) : 0, y: beside.current ? 0 : -112 }}
        transition={{ type: 'spring', stiffness: 500, damping: 28 }}>
        <svg viewBox={`${at.x - LENS_VIEW / 2} ${at.y - LENS_VIEW / 2} ${LENS_VIEW} ${LENS_VIEW}`} className="block size-full">
          {edges.map(([a, b], i) => <line key={i} x1={pos[a].x} y1={pos[a].y} x2={pos[b].x} y2={pos[b].y} stroke={BAND[bad.has(i) ? 'bad' : 'idle'][0]} strokeWidth={16 * k} strokeLinecap="round" />)}
          <Knots at={knots} k={k} />
          {pos.map((p, w) => {
            if (!near(p, r)) return null
            const [face, side] = PALETTE[CANDY[w % CANDY.length]]
            return (
              <g key={w} transform={`translate(${p.x} ${p.y}) scale(${k})`}>
                <circle cy={10} r={R} fill={side} />
                <circle r={R} fill={face} />
                <DotFace face={faces[w]} look={{ x: 0, y: 0 }} blink={0} still />
              </g>
            )
          })}
        </svg>
      </motion.div>
    </div>
  )
}

/** The words for the proof, under the counted lines. `part`: it is about the n lit dots, not the whole network. */
export function proofWords(lines: number, n: number, limit: number, teams: boolean, part = false): string {
  if (part) return `${teams ? `Look at the ${n} lit dots: every line between them joins a blue one to an orange one. That makes` : `The ${n} lit dots have`} ${lines} lines between them, and room for only ${limit} with no crossings. They can't lie flat, so the whole network can't.`
  return teams
    ? `Every line joins a blue dot to an orange one. Two teams of ${n} dots have room for only ${limit} lines with no crossings, and this network has ${lines}.`
    : `${n} dots have room for only ${limit} lines with no crossings, and this network has ${lines}. Some line always has to cross.`
}
