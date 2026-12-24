import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Card, PALETTE } from './ui'
import { Fish, INK, Islander, Runner, TinyPi, WOOD, type Mood } from './BridgesAnimals'
import { cutOff, degrees, isFlat, stroll, totalOf, toward, type Net } from '../lib/bridges'
import { useTheme } from '../lib/theme'
import { sfx } from '../lib/sound'

/**
 * Bridges' look: plank bridges between islands on a sea, with an animal living
 * on each island (BridgesAnimals.tsx). A finished island turns green and grows
 * something, bunting and lanterns go up between finished neighbours, and a
 * dashed ring marks a group that is cut off. After a solve it gets dark, the
 * lanterns light and Pi walks the whole way. Shared by the page and its How to
 * play.
 */

/** One grid square, and the board's edges: enough room for ears on an outside island. */
export const S = 48
const PAD = 6, TOP = 10
export const viewOf = (w: number, h: number) => ({ w: w * S + 2 * PAD, h: h * S + TOP + 4 })
/** The middle of a square, in the board's own units, measured from its top-left corner. */
export const spot = (r: number, c: number) => ({ x: PAD + (c + 0.5) * S, y: TOP + (r + 0.5) * S })
const P = ([r, c]: readonly number[]) => ({ x: (c + 0.5) * S, y: (r + 0.5) * S })

/** A drag shorter than this (in board units) is only a tap. */
const DRAG = 18
/** How close to the next island a finger has to come to be there, along the way and to either side. */
const REACH = 18, SIDE = 24

/** Bridges in each gap, and the island each was laid from (so it grows the right way). */
export interface Laid { v: readonly number[]; from: readonly number[] }

/** The last thing that happened: who a bridge joined, who refused, which bridge was in the way, and a visit over a new bridge. */
export interface Beat { n: number; yay: readonly number[]; no: readonly number[]; gap: number; run: readonly [from: number, to: number] | null }
export const QUIET: Beat = { n: 0, yay: [], no: [], gap: -1, run: null }

/** The islanders' feelings about the last move, which pass by themselves. */
export function useBeat() {
  const [beat, setBeat] = useState(QUIET)
  useEffect(() => {
    if (!beat.yay.length && !beat.no.length && beat.gap < 0) return
    const t = window.setTimeout(() => setBeat(o => ({ ...QUIET, n: o.n })), beat.run ? 1350 : 650)
    return () => clearTimeout(t)
  }, [beat])
  return [beat, (x: Partial<Beat>) => setBeat(o => ({ ...QUIET, ...x, n: o.n + 1 }))] as const
}

/** Pi's walk over a solved board: the islands in order, seconds for each step, and when Pi first gets to each island. Quicker on a big board, so it never drags on. */
const SET_OFF = 0.5
export function marchOf(b: Net, v: readonly number[]) {
  const path = stroll(b, v), step = Math.min(0.24, 4 / path.length)
  return { path, step, at: b.isles.map((_, i) => SET_OFF + path.indexOf(i) * step), end: SET_OFF + path.length * step }
}

interface Drag {
  i: number; id: number
  /** Where the finger is on the board. */
  x: number; y: number
  /** How far it has gone since it set off, measured on the screen: the page may still be scrolling under the first drag. */
  dx: number; dy: number
  /** The screen point it set off from. */
  ox: number; oy: number
  /** Whether it has already laid a bridge and carried on. */
  ran: boolean
}

export function Sea({ b, w, h, laid, won = false, still, alive = false, beat = QUIET, ring = null, pull = null, onGap, onDrag, onHold, children }: {
  b: Net; w: number; h: number; laid: Laid; won?: boolean
  /** Reduced motion, or a How to play still: nothing hops or strolls. */
  still: boolean
  /** The islanders fidget and greet you, a boat sails by and fish jump. Off in How to play, where only the demo should move. */
  alive?: boolean
  beat?: Beat
  /** The island a hint points at. */
  ring?: number | null
  /** How to play: the island picked up, and the one being reached for. */
  pull?: readonly [number, number | null] | null
  onGap?: (k: number) => void
  /**
   * A pull or an arrow key from an island, one step up, down, left or right. `run` when the same finger has already laid
   * a bridge on the way here. False when it was refused, which ends the drag.
   */
  onDrag?: (i: number, dr: number, dc: number, run: boolean) => boolean
  /** A finger went down on an island, or came up. */
  onHold?: (held: boolean) => void
  children?: ReactNode
}) {
  const dark = useTheme() === 'dark', view = viewOf(w, h), { v, from } = laid, lively = alive && !still && !won
  const svg = useRef<SVGSVGElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  // The drag as it is this instant: two moves can arrive before the board is drawn again, and the second must not lay the same bridge twice.
  const live = useRef<Drag | null>(null)
  const grab = (d: Drag | null) => { live.current = d; setDrag(d) }
  const [tick, setTick] = useState(0)
  const [fish, setFish] = useState<{ x: number; y: number; n: number } | null>(null)
  const deg = degrees(b, v), met = b.isles.map((x, i) => deg[i] === x[2])
  const march = useMemo(() => (won ? marchOf(b, v) : null), [won, b, v])
  const cut = useMemo(() => {
    // The groups that are cut off, with everyone in them.
    const lost = new Set(cutOff(b, v))
    for (const i of lost) for (const k of b.at[i]) if (v[k]) b.gaps[k].forEach(o => lost.add(o))
    return lost
  }, [b, v])
  /** Squares that no bridge could ever cover, for the fish. */
  const open = useMemo(() => {
    const busy = new Set(b.isles.map(([r, c]) => `${r},${c}`))
    b.gaps.forEach(([p, q]) => { const [r, c] = b.isles[p], [y, x] = b.isles[q]; for (let i = r; i <= y; i++) for (let j = c; j <= x; j++) busy.add(`${i},${j}`) })
    return Array.from({ length: w * h }, (_, i) => [Math.floor(i / w), i % w]).filter(([r, c]) => !busy.has(`${r},${c}`)).map(P)
  }, [b, w, h])

  // A slow clock: each tick at most three islanders fidget, and now and then a fish jumps. Off while the page is hidden.
  useEffect(() => {
    if (!lively) return
    const t = window.setInterval(() => { if (!document.hidden) setTick(x => x + 1) }, 1800)
    return () => clearInterval(t)
  }, [lively])
  useEffect(() => { if (tick && tick % 3 === 0 && open.length) setFish({ ...open[(tick * 7) % open.length], n: tick }) }, [tick, open])
  const act = (i: number) => lively && tick > 0 && (i * 5 + tick * 7) % b.isles.length < 3

  // ---------- one finger ----------
  const at = (e: PointerEvent) => {
    const q = svg.current!.getBoundingClientRect(), k = view.w / q.width
    return { sx: e.clientX * k, sy: e.clientY * k, x: (e.clientX - q.left) * k - PAD, y: (e.clientY - q.top) * k - TOP }
  }
  /** Which way the finger has gone, once it is more than a wobble. */
  const way = (d: Drag, least: number) => (Math.max(Math.abs(d.dx), Math.abs(d.dy)) < least ? null : Math.abs(d.dx) > Math.abs(d.dy) ? [0, Math.sign(d.dx)] : [Math.sign(d.dy), 0])
  const other = (k: number, i: number) => (b.gaps[k][0] === i ? b.gaps[k][1] : b.gaps[k][0])
  const down = (i: number) => (e: PointerEvent) => {
    if (!onDrag || live.current) return
    e.stopPropagation()
    svg.current!.setPointerCapture(e.pointerId)
    const { sx, sy, x, y } = at(e)
    if (alive) sfx.islander(i, 'hi')
    onHold?.(true)
    grab({ i, id: e.pointerId, x, y, dx: 0, dy: 0, ox: sx, oy: sy, ran: false })
  }
  const letGo = () => { grab(null); onHold?.(false) }
  const move = (e: PointerEvent) => {
    const last = live.current
    if (last?.id !== e.pointerId || !onDrag) return
    const { sx, sy, x, y } = at(e), d = { ...last, x, y, dx: sx - last.ox, dy: sy - last.oy }, go = way(d, 16), k = go ? toward(b, d.i, go[0], go[1]) : -1
    if (go && k >= 0) {
      const o = other(k, d.i), a = P(b.isles[d.i]), z = P(b.isles[o]), flat = go[0] === 0
      const gone = flat ? Math.abs(x - a.x) : Math.abs(y - a.y), all = Math.abs(z.x - a.x) + Math.abs(z.y - a.y), off = flat ? Math.abs(y - a.y) : Math.abs(x - a.x)
      // Reaching the next island lays the bridge there and then, and the same finger can go on from it.
      if (gone > all - REACH && off < SIDE) {
        if (onDrag(d.i, go[0], go[1], d.ran)) grab({ ...d, i: o, dx: x - z.x, dy: y - z.y, ox: sx - (x - z.x), oy: sy - (y - z.y), ran: true }); else letGo()
        return
      }
    }
    grab(d)
  }
  const up = (e: PointerEvent) => {
    const d = live.current
    if (d?.id !== e.pointerId) return
    // A short pull builds too, but not at the end of a run, where the finger only rolls off.
    const go = d.ran ? null : way(d, DRAG)
    if (go) onDrag?.(d.i, go[0], go[1], false)
    letGo()
  }
  const keys = (i: number) => (e: KeyboardEvent) => {
    const d = ({ ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] } as Record<string, number[]>)[e.key]
    if (d && onDrag) { e.preventDefault(); onDrag(i, d[0], d[1], false) }
  }

  // The gap being pulled over, by the player or by How to play's hand.
  const going = drag && way(drag, 6), aim = drag && way(drag, 16)
  const over = pull ? b.gaps.findIndex(g => g.includes(pull[0]) && pull[1] !== null && g.includes(pull[1])) : drag && aim ? toward(b, drag.i, aim[0], aim[1]) : -1
  const held = pull?.[0] ?? drag?.i ?? -1, reached = over >= 0 ? other(over, held) : -1
  const rope = pull ? (over >= 0 ? { a: P(b.isles[held]), z: P(b.isles[reached]) } : null) : drag && going ? (() => {
    const a = P(b.isles[drag.i])
    return { a, z: { x: a.x + (going[1] ? drag.dx : 0), y: a.y + (going[0] ? drag.dy : 0) } }
  })() : null

  const moodOf = (i: number): Mood => won ? 'party' : beat.no.includes(i) ? 'no' : held === i ? 'held' : reached === i ? 'ooh' : cut.has(i) ? 'lost' : beat.yay.includes(i) ? 'yay' : met[i] ? 'glad' : act(i) && i % 2 === tick % 2 ? 'want' : 'idle'
  const gaze = (i: number) => {
    if (won || held === i) return -1
    if (!drag) return act(i) ? (i * 3 + tick) % 8 : -1
    const c = P(b.isles[i])
    return (Math.round(Math.atan2(drag.y - c.y, drag.x - c.x) / (Math.PI / 4)) + 8) % 8
  }

  return (
    <div className={`sea relative overflow-hidden rounded-3xl p-2 ${still ? 'sea-still' : ''}`} style={{ background: dark ? 'linear-gradient(#1d4a72,#12304f)' : 'linear-gradient(#a6e6ff,#58c1ee)', boxShadow: `0 6px 0 ${dark ? '#0a2138' : PALETTE.sky[1]}` }}>
      <svg aria-hidden className="isle-waves pointer-events-none absolute inset-y-0 left-0 h-full" style={{ width: 'calc(100% + 96px)' }}>
        <defs><pattern id="sea-waves" width={96} height={74} patternUnits="userSpaceOnUse"><path d="M8 16q5 -5 10 0t10 0M58 52q5 -5 10 0t10 0" fill="none" stroke="#fff" strokeOpacity={dark ? 0.16 : 0.55} strokeWidth={2.5} strokeLinecap="round" /></pattern></defs>
        <rect width="100%" height="100%" fill="url(#sea-waves)" />
      </svg>
      {alive && !still && <div aria-hidden className="isle-boat pointer-events-none absolute inset-x-0" style={{ top: `${(Math.floor(h / 2) / h) * 100}%` }}>
        <svg width={38} height={38} viewBox="-19 -24 38 38" className="-translate-y-1/2"><path d="M-12 2h24l-5 8h-14z" fill="#ff6b6b" stroke="#d64545" strokeWidth={1.2} /><path d="M0 1v-19" stroke={WOOD} strokeWidth={2} /><path d="M1.5 -17l10 14h-10z" fill="#fff" /><path d="M-1.5 -13l-8 10h8z" fill="#ffe3ae" /></svg>
      </div>}
      <div aria-hidden className="pointer-events-none absolute inset-0 transition-opacity duration-1000" style={{ background: 'linear-gradient(#5b3f9e,#24305f)', opacity: won ? 0.62 : 0 }} />
      <div className="relative">
        <svg ref={svg} viewBox={`${-PAD} ${-TOP} ${view.w} ${view.h}`} className="block w-full touch-none select-none overflow-visible" onPointerMove={move} onPointerUp={up} onPointerCancel={e => { if (live.current?.id === e.pointerId) letGo() }}
          onPointerDown={lively ? e => { const { x, y } = at(e); setFish({ x, y, n: performance.now() }) } : undefined}
          role="group" aria-label={`Sea ${w} wide and ${h} tall with ${b.isles.length} islands. Focus an island and press an arrow key to build that way.`}>
          {b.gaps.map(([a, z], k) => {
            const p = P(b.isles[a]), q = P(b.isles[z]), flat = isFlat(b.isles, b.gaps[k]), lit = over === k
            return <g key={k} data-gap={k} onPointerDown={e => e.stopPropagation()} onClick={onGap && (() => onGap(k))} style={{ cursor: onGap ? 'pointer' : undefined }}>
              <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke={lit || dark ? '#fff' : INK} strokeOpacity={lit ? 0.9 : dark ? 0.2 : 0.16} strokeWidth={lit ? 5 : 3} strokeDasharray="1 8" strokeLinecap="round" />
              <rect x={p.x + (flat ? 20 : -14)} y={p.y + (flat ? -14 : 20)} width={flat ? q.x - p.x - 40 : 28} height={flat ? 28 : q.y - p.y - 40} fill="transparent" />
            </g>
          })}
          {fish && lively && <Fish key={fish.n} x={fish.x} y={fish.y} />}
          <AnimatePresence initial={!still}>
            {b.gaps.map((_, k) => v[k] > 0 && (
              <motion.g key={k} exit={{ opacity: 0 }} transition={{ duration: 0.12 }} onPointerDown={e => e.stopPropagation()} onClick={onGap && (() => onGap(k))} style={{ cursor: onGap ? 'pointer' : undefined }}>
                <Planks b={b} k={k} n={v[k]} from={from[k]} hit={beat.gap === k ? beat.n + 1 : 0} still={still} />
              </motion.g>
            ))}
          </AnimatePresence>
          {b.gaps.map(([p, q], k) => v[k] > 0 && met[p] && met[q] && !cut.has(p) && <Trim key={k} b={b} k={k} lit={won} />)}
          {rope && <line x1={rope.a.x} y1={rope.a.y} x2={rope.z.x} y2={rope.z.y} stroke="#7b61ff" strokeWidth={8} strokeLinecap="round" opacity={0.6} />}
          {b.isles.map((x, i) => (
            <g key={i} transform={`translate(${P(x).x} ${P(x).y})`} data-isle={i} className="[&:focus:not(:focus-visible)]:outline-none" onPointerDown={down(i)} onKeyDown={keys(i)} tabIndex={onDrag ? 0 : undefined} role={onDrag ? 'button' : undefined}
              aria-label={`Row ${x[0] + 1}, column ${x[1] + 1}: wants ${x[2]}, has ${deg[i]}${cut.has(i) ? ', cut off' : ''}`} style={{ cursor: onDrag ? 'grab' : undefined, outlineOffset: -2 }}>
              <circle r={25} fill="transparent" />
              {ring === i && <Hoop key="hint" color="#7b61ff" still={still} />}
              {cut.has(i) && <Hoop key="cut" color={PALETTE.coral[0]} dash="6 5" still={still} />}
              <Islander i={i} n={x[2]} got={deg[i]} mood={moodOf(i)} g={gaze(i)} act={act(i)} delay={march ? march.at[i] : 0} beat={won ? -1e6 : beat.no.includes(i) || beat.yay.includes(i) ? beat.n : act(i) ? -tick : 0} />
            </g>
          ))}
          <AnimatePresence>{beat.run && !still && !won && <Runner key={beat.n} i={beat.run[0]} from={P(b.isles[beat.run[0]])} to={P(b.isles[beat.run[1]])} />}</AnimatePresence>
          {march && !still && (
            <motion.g initial={{ x: P(b.isles[march.path[0]]).x, y: P(b.isles[march.path[0]]).y, opacity: 0 }} animate={{ x: march.path.map(i => P(b.isles[i]).x), y: march.path.map(i => P(b.isles[i]).y), opacity: 1 }}
              transition={{ duration: (march.path.length - 1) * march.step, delay: SET_OFF, ease: 'linear', opacity: { duration: 0.1, delay: SET_OFF - 0.1 } }}><TinyPi /></motion.g>
          )}
        </svg>
        {children}
      </div>
    </div>
  )
}

/** A ring dropped round an island: the one a hint points at, or everyone in a group that is cut off. */
const Hoop = ({ color, dash, still }: { color: string; dash?: string; still: boolean }) => (
  <motion.circle r={25.5} fill="none" stroke={color} strokeWidth={dash ? 3 : 4} strokeDasharray={dash} initial={still ? false : { scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }} />
)

/** The planks over one gap, running out from the island they were laid from. A new `hit` shakes them. */
function Planks({ b, k, n, from, hit, still }: { b: Net; k: number; n: number; from: number; hit: number; still: boolean }) {
  const [p, q] = b.gaps[k], a = b.isles[from], z = b.isles[from === p ? q : p], A = P(a)
  const len = (Math.abs(z[0] - a[0]) + Math.abs(z[1] - a[1])) * S, turn = a[0] === z[0] ? (z[1] > a[1] ? 0 : 180) : z[0] > a[0] ? 90 : -90
  const count = Math.max(3, Math.round((len - 38) / 8)), wide = (len - 38) / count
  return (
    <g className={hit ? `isle-no${hit % 2}` : undefined}>
      <g transform={`translate(${A.x} ${A.y}) rotate(${turn})`}>
        {(n === 2 ? [-7, 7] : [0]).map(y => <g key={y}>
          <motion.line x1={16} x2={len - 16} y1={y} y2={y} stroke={WOOD} strokeWidth={7} initial={still ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.18 }} />
          {Array.from({ length: count }, (_, j) => (
            <motion.rect key={j} x={20 + j * wide} width={wide - 2} y={y - 5} height={10} rx={2} fill={hit ? PALETTE.coral[0] : j % 2 ? '#ffbd85' : PALETTE.orange[0]}
              initial={still ? false : { opacity: 0, scale: 0.2 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: still ? 0 : (j / count) * 0.18, type: 'spring', stiffness: 700, damping: 16 }} />
          ))}
        </g>)}
      </g>
    </g>
  )
}

const FLAGS = ['#ff6b6b', '#ffc83d', '#7b61ff', '#22c493', '#ff8fb8']
/** Strung between two finished neighbours: bunting across, lanterns down. The lights come on after the last bridge. */
function Trim({ b, k, lit }: { b: Net; k: number; lit: boolean }) {
  const p = P(b.isles[b.gaps[k][0]]), q = P(b.isles[b.gaps[k][1]]), flat = isFlat(b.isles, b.gaps[k]), len = q.x - p.x + q.y - p.y
  if (flat) {
    const n = Math.max(2, Math.floor((len - 48) / 11))
    return <g className="isle-grow">
      <path d={`M${p.x + 21} ${p.y - 15}Q${p.x + len / 2} ${p.y - 5} ${q.x - 21} ${p.y - 15}`} fill="none" stroke="#fff" strokeWidth={1.5} />
      {Array.from({ length: n }, (_, j) => { const t = (j + 1) / (n + 1), x = p.x + 21 + (len - 42) * t, y = p.y - 15 + 20 * t * (1 - t); return <path key={j} d={`M${x - 3.8} ${y}h7.600l-3.8 7.500z`} fill={FLAGS[j % 5]} stroke={lit ? '#fff' : 'none'} strokeWidth={0.8} /> })}
    </g>
  }
  const n = Math.max(1, Math.floor((len - 40) / 34))
  return <g className="isle-grow">{Array.from({ length: n }, (_, j) => { const y = p.y + 4 + ((j + 1) * (len - 4)) / (n + 1), x = p.x + (j % 2 ? 15 : -15); return <g key={j}>{lit && <circle cx={x} cy={y} r={10} fill="#ffc83d" opacity={0.35} />}<path d={`M${x} ${y - 6}v-3`} stroke={WOOD} strokeWidth={1.5} /><rect x={x - 3} y={y - 6} width={6} height={9} rx={2.5} fill={lit ? '#fff1b0' : '#ff9d7a'} stroke="#d64545" strokeWidth={1.2} /></g> })}</g>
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
