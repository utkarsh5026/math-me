import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Card, PALETTE } from './ui'
import { cutOff, degrees, isFlat, stroll, totalOf, type Net } from '../lib/bridges'
import { useTheme } from '../lib/theme'
import { sfx } from '../lib/sound'

/**
 * Bridges' look: plank bridges between islands on a sea. A sandy island turns
 * green and grows a palm once its number is met, a dashed ring marks a group
 * that is cut off, and Pi strolls across the lot after a solve. Shared by the
 * page and its How to play.
 */

/** One grid square, and the board's edges: enough room for a palm on an outside island. */
export const S = 48
const PAD = 6, TOP = 10
export const viewOf = (w: number, h: number) => ({ w: w * S + 2 * PAD, h: h * S + TOP + 4 })
/** The middle of a square, in the board's own units, measured from its top-left corner. */
export const spot = (r: number, c: number) => ({ x: PAD + (c + 0.5) * S, y: TOP + (r + 0.5) * S })

const INK = '#2a1f5c', WOOD = '#8a3f12', CUT = PALETTE.coral[0]
/** A drag shorter than this (in board units) is only a tap. */
const DRAG = 18

/** Bridges in each gap, and the island each was laid from (so it grows the right way). */
export interface Laid { v: readonly number[]; from: readonly number[] }
export interface Shake { isles: readonly number[]; gap: number; n: number }
export const NO_SHAKE: Shake = { isles: [], gap: -1, n: 0 }

export function Sea({ b, w, h, laid, won = false, still, shake = NO_SHAKE, ring = null, pull = null, onGap, onDrag, children }: {
  b: Net; w: number; h: number; laid: Laid; won?: boolean
  /** Reduced motion, or a How to play still: nothing hops or strolls. */
  still: boolean
  shake?: Shake
  /** The island a hint points at. */
  ring?: number | null
  /** How to play: an unfinished drag between two islands. */
  pull?: readonly [number, number] | null
  onGap?: (k: number) => void
  /** A drag or an arrow key from an island, one step up, down, left or right. */
  onDrag?: (i: number, dr: number, dc: number) => void
  children?: ReactNode
}) {
  const dark = useTheme() === 'dark', view = viewOf(w, h), { v, from } = laid
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<{ i: number; id: number; x: number; y: number; dx: number; dy: number } | null>(null)
  const deg = degrees(b, v), walk = useMemo(() => stroll(b, v), [b, v])
  const cut = useMemo(() => {
    // The groups that are cut off, with everyone in them.
    const lost = new Set(cutOff(b, v))
    for (const i of lost) for (const k of b.at[i]) if (v[k]) b.gaps[k].forEach(o => lost.add(o))
    return lost
  }, [b, v])
  const order = useMemo(() => [...new Set(walk)], [walk])
  const P = ([r, c]: readonly number[]) => ({ x: (c + 0.5) * S, y: (r + 0.5) * S })

  // Measured on the screen, not the board: the page may still be scrolling under the first drag.
  const at = (e: PointerEvent) => { const k = view.w / svg.current!.getBoundingClientRect().width; return [e.clientX * k, e.clientY * k] }
  const down = (i: number) => (e: PointerEvent) => {
    if (!onDrag || drag) return
    const [x, y] = at(e)
    svg.current!.setPointerCapture(e.pointerId)
    setDrag({ i, id: e.pointerId, x, y, dx: 0, dy: 0 })
  }
  const move = (e: PointerEvent) => { if (drag?.id !== e.pointerId) return; const [x, y] = at(e); setDrag({ ...drag, dx: x - drag.x, dy: y - drag.y }) }
  const up = (e: PointerEvent) => {
    if (drag?.id !== e.pointerId) return
    const { i, dx, dy } = drag
    setDrag(null)
    if (Math.max(Math.abs(dx), Math.abs(dy)) < DRAG) return
    if (Math.abs(dx) > Math.abs(dy)) onDrag?.(i, 0, Math.sign(dx)); else onDrag?.(i, Math.sign(dy), 0)
  }
  const keys = (i: number) => (e: KeyboardEvent) => {
    const d = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, number[]>)[e.key]
    if (d && onDrag) { e.preventDefault(); onDrag(i, d[0], d[1]) }
  }
  const rope = pull ? { a: P(b.isles[pull[0]]), z: P(b.isles[pull[1]]) } : drag && Math.max(Math.abs(drag.dx), Math.abs(drag.dy)) > 6 ? (() => {
    const a = P(b.isles[drag.i]), wide = Math.abs(drag.dx) > Math.abs(drag.dy)
    return { a, z: { x: a.x + (wide ? drag.dx : 0), y: a.y + (wide ? 0 : drag.dy) } }
  })() : null

  return (
    <div className="relative rounded-3xl p-2" style={{ background: dark ? '#143a5c' : '#bdeaff', boxShadow: `0 6px 0 ${dark ? '#0a2138' : PALETTE.sky[1]}` }}>
      <div className="relative">
        <svg ref={svg} viewBox={`${-PAD} ${-TOP} ${view.w} ${view.h}`} className="block w-full touch-none select-none overflow-visible" onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}
          role="group" aria-label={`Sea ${w} wide and ${h} tall with ${b.isles.length} islands. Focus an island and press an arrow key to build that way.`}>
          {b.isles.map((x, i) => <circle key={i} cx={P(x).x} cy={P(x).y + 2} r={24} fill="#fff" opacity={dark ? 0.1 : 0.55} />)}
          {b.gaps.map(([a, z], k) => {
            const p = P(b.isles[a]), q = P(b.isles[z]), flat = isFlat(b.isles, b.gaps[k])
            return <g key={k} data-gap={k} onClick={onGap && (() => onGap(k))} style={{ cursor: onGap ? 'pointer' : undefined }}>
              <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={dark ? '#fff' : INK} strokeOpacity={dark ? 0.2 : 0.14} strokeWidth={3} strokeDasharray="1 8" strokeLinecap="round" />
              <rect x={p.x + (flat ? 20 : -14)} y={p.y + (flat ? -14 : 20)} width={flat ? q.x - p.x - 40 : 28} height={flat ? 28 : q.y - p.y - 40} fill="transparent" />
            </g>
          })}
          <AnimatePresence initial={!still}>
            {b.gaps.map((_, k) => v[k] > 0 && (
              <motion.g key={k} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} onClick={onGap && (() => onGap(k))} style={{ cursor: onGap ? 'pointer' : undefined }}>
                <Span b={b} k={k} n={v[k]} from={from[k]} shake={shake} still={still} />
              </motion.g>
            ))}
          </AnimatePresence>
          {rope && <line x1={rope.a.x} y1={rope.a.y} x2={rope.z.x} y2={rope.z.y} stroke="#7b61ff" strokeWidth={8} strokeLinecap="round" opacity={0.6} />}
          {b.isles.map((x, i) => {
            const n = x[2], hit = shake.isles.includes(i), met = deg[i] === n
            const hop = won && !still
            return (
              <g key={i} transform={`translate(${P(x).x} ${P(x).y})`} data-isle={i} className="[&:focus:not(:focus-visible)]:outline-none" onPointerDown={down(i)} onKeyDown={keys(i)} tabIndex={onDrag ? 0 : undefined} role={onDrag ? 'button' : undefined}
                aria-label={`Row ${x[0] + 1}, column ${x[1] + 1}: wants ${n}, has ${deg[i]}${cut.has(i) ? ', cut off' : ''}`} style={{ cursor: onDrag ? 'grab' : undefined, outlineOffset: -2 }}>
                <circle r={24} fill="transparent" />
                <motion.g key={hit ? `s${shake.n}` : hop ? 'hop' : 'rest'} initial={false}
                  animate={hit ? { x: [0, -5, 5, -3, 0] } : hop ? { y: [0, -12, 0] } : { x: 0, y: 0 }}
                  transition={hit ? { duration: 0.3 } : { duration: 0.35, delay: hop ? HOP_START + order.indexOf(i) * HOP : 0 }}>
                  {ring === i && <motion.circle r={24} fill="none" stroke="#7b61ff" strokeWidth={4} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }} />}
                  {cut.has(i) && <motion.circle r={23} fill="none" stroke={CUT} strokeWidth={3} strokeDasharray="6 5" initial={{ scale: 1.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }} />}
                  <circle cy={4} r={20} fill={PALETTE[met ? 'mint' : 'sun'][1]} /><circle r={20} fill={PALETTE[met ? 'mint' : 'sun'][0]} />
                  <Rim n={n} got={deg[i]} />
                  <text y={6} textAnchor="middle" fontSize={18} fontWeight={700} fill={INK} className="num pointer-events-none">{n}</text>
                  {met && <Palm still={still} />}
                </motion.g>
              </g>
            )
          })}
          {won && !still && <Walker at={walk.map(i => P(b.isles[i]))} wait={waveTime(b.isles.length)} />}
        </svg>
        {children}
      </div>
    </div>
  )
}

/** The winning wave: when the first island hops, and the gap between hops. */
export const HOP_START = 0.25, HOP = 0.07
export const waveTime = (n: number) => HOP_START + n * HOP + 0.2

/** The planks over one gap, running out from the island they were laid from. */
function Span({ b, k, n, from, shake, still }: { b: Net; k: number; n: number; from: number; shake: Shake; still: boolean }) {
  const [p, q] = b.gaps[k], a = b.isles[from], z = b.isles[from === p ? q : p]
  const len = (Math.abs(z[0] - a[0]) + Math.abs(z[1] - a[1])) * S
  const turn = a[0] === z[0] ? (z[1] > a[1] ? 0 : 180) : z[0] > a[0] ? 90 : -90
  const hit = shake.gap === k, planks = Math.max(3, Math.round((len - 38) / 8)), wide = (len - 38) / planks
  return (
    <motion.g key={hit ? shake.n : 0} initial={false} animate={hit ? { x: [0, -4, 4, -2, 0] } : { x: 0 }} transition={{ duration: 0.3 }}>
      <g transform={`translate(${(a[1] + 0.5) * S} ${(a[0] + 0.5) * S}) rotate(${turn})`}>
        {(n === 2 ? [-7, 7] : [0]).map(y => (
          <g key={y}>
            <motion.line x1={16} x2={len - 16} y1={y} y2={y} stroke={WOOD} strokeWidth={7} initial={still ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.18 }} />
            {Array.from({ length: planks }, (_, j) => (
              <motion.rect key={j} x={20 + j * wide} width={wide - 2} y={y - 5} height={10} rx={2} fill={hit ? CUT : PALETTE.orange[0]}
                initial={still ? false : { opacity: 0, scale: 0.2 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: still ? 0 : (j / planks) * 0.2, type: 'spring', stiffness: 700, damping: 18 }} />
            ))}
          </g>
        ))}
      </g>
    </motion.g>
  )
}

/** Dots round the rim, one for each bridge wanted, filled in as they land. */
const Rim = ({ n, got }: { n: number; got: number }) => <>{Array.from({ length: n }, (_, i) => {
  const a = (i / n) * 2 * Math.PI - Math.PI / 2
  return <motion.circle key={i} cx={Math.cos(a) * 15.5} cy={Math.sin(a) * 15.5} initial={false} animate={{ r: i < got ? 2.7 : 1.9 }} fill={INK} fillOpacity={i < got ? 1 : 0.3} />
})}</>

const Palm = ({ still }: { still: boolean }) => (
  <motion.g initial={still ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 11 }} style={{ transformOrigin: '15px -10px' }} fill="none" strokeLinecap="round">
    <path d="M15 -9Q17 -16 15 -21" stroke={WOOD} strokeWidth={3} />
    <path d="M15 -21q-8 -4 -10 2M15 -21q8 -4 10 2M15 -21q-3 -8 -8 -6M15 -21q3 -8 8 -6" stroke={PALETTE.mint[1]} strokeWidth={3.2} />
  </motion.g>
)

/** Pi's token strolls over the bridges, quicker on a big board so it never drags on. */
function Walker({ at, wait }: { at: { x: number; y: number }[]; wait: number }) {
  return (
    <motion.g initial={{ opacity: 0, x: at[0].x, y: at[0].y }} animate={{ opacity: 1, x: at.map(p => p.x), y: at.map(p => p.y) }}
      transition={{ duration: Math.min(4, at.length * 0.22), delay: wait, ease: 'linear', opacity: { duration: 0.1, delay: wait } }}>
      <circle r={13} fill="#7b61ff" stroke="#fff" strokeWidth={2.5} /><text y={6} textAnchor="middle" fontSize={18} fontWeight={700} fill="#fff">π</text>
    </motion.g>
  )
}

/** Why an odd total can't be done: pair the bridge ends up, two to a bridge, and one is left over. */
export function OddProof({ b, reduce, children }: { b: Net; reduce: boolean; children?: ReactNode }) {
  const total = totalOf(b.isles), pairs = Math.floor(total / 2), step = reduce ? 0 : 0.06
  useEffect(() => {
    if (reduce) { sfx.odd(); return }
    const ids = Array.from({ length: pairs }, (_, i) => window.setTimeout(() => sfx.tick(), i * step * 1000))
    ids.push(window.setTimeout(() => sfx.odd(), pairs * step * 1000 + 250))
    return () => ids.forEach(clearTimeout)
  }, [pairs, step, reduce])
  return (
    <Card className="text-center">
      <p className="font-display text-lg font-bold">{b.isles.map(x => x[2]).join(' + ')} = {total}</p>
      <div className="my-3 flex flex-wrap items-center justify-center gap-2" aria-hidden>
        {Array.from({ length: pairs }, (_, i) => (
          <motion.span key={i} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * step, type: 'spring', stiffness: 600, damping: 16 }} className="flex items-center">
            <i className="size-4 rounded-full bg-mint" /><i className="h-1.5 w-3 bg-mint-d" /><i className="size-4 rounded-full bg-mint" />
          </motion.span>
        ))}
        <motion.span initial={reduce ? false : { scale: 0 }} animate={reduce ? { scale: 1.2 } : { scale: [0, 1.6, 1.2], rotate: [0, -20, 20, 0] }} transition={{ delay: pairs * step + (reduce ? 0 : 0.25), duration: 0.45 }} className="ml-1 size-4 rounded-full bg-coral" />
      </div>
      <p className="font-semibold text-body">Every bridge has 2 ends, so the numbers must add up to an even total. With {total} ends, one is always left over.</p>
      {children}
    </Card>
  )
}
