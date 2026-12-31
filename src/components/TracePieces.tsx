import { useRef, type PointerEvent } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Burst } from './Celebrate'
import { WordChip } from './HivePieces'
import { PALETTE } from './ui'
import { extend } from '../lib/trace'
import { BODY, centre, CURL_S, flight, FLY_LAND, FLY_S, heading, hop, HOP_S, leave, unroll, upDelay, type Pt } from '../lib/traceCrawl'

/**
 * Trace's pieces, shared by the game and its How to play: the board of candy
 * letter tiles, the caterpillar that is the line being traced, and the drag
 * that draws it.
 *
 * Tiles sit at fixed fractions of a square (tile k's centre is at (k + ½) / n
 * of the side), so the caterpillar's SVG and the finger's position use the
 * same coordinates: one board unit per tile. The caterpillar is drawn under
 * the tiles, one segment a letter, so it shows round the tiles it's under and
 * in the gaps between them and never covers a letter. Its sums (which way it
 * faces, how long it takes to unroll or run off) are in src/lib/traceCrawl.ts.
 */

const [VIOLET, VIOLET_SIDE] = PALETTE.violet
const [SUN, SUN_SIDE, SUN_INK] = PALETTE.sun
const [MINT, MINT_SIDE, MINT_INK] = PALETTE.mint
const [LIME, LIME_SIDE, LIME_INK] = PALETTE.lime
const [SKY] = PALETTE.sky

export type { Pt }

/**
 * A traced word leaving the board. `hop`: a good word, it curls up on its last
 * tile and runs out under the board to hop into the garden. `back`: not a word,
 * it unrolls quickly the way it came. `fly`: the hidden word, a gold chrysalis
 * that a butterfly comes out of. `k` tells one leaving from the next.
 */
export type Exit = { cells: readonly number[]; kind: 'hop' | 'back' | 'fly'; k: number }

export function TraceBoard({ letters, n, path, tip, pop, glow, hot, half, heat, exit, hurry, small, still, aim, onDown, onMove, onUp, label }: {
  letters: string; n: number
  /** The tiles traced so far, in order. */
  path: readonly number[]
  /** Where the finger is, so the caterpillar's head follows it between tiles. */
  tip?: Pt | null
  /** A word that just landed: its tiles pop one after another and flash mint. `k` replays it. */
  pop?: { cells: readonly number[]; k: number } | null
  /** The hidden word: its tiles turn gold over a gold chrysalis, with sparks at its last tile. */
  glow?: readonly number[] | null
  /** Hint 2: a ring round the tile where the most words left start. */
  hot?: number | null
  /** Hint 3: the first half of a word's path, as a dashed gold line. */
  half?: readonly number[] | null
  /** After play: how many words pass through each tile, drawn as a gold ring that thickens. */
  heat?: readonly number[] | null
  /** The word just lifted, leaving the board. */
  exit?: Exit | null
  /** The last ten seconds on the clock: the caterpillar hurries. */
  hurry?: boolean
  small?: boolean; still?: boolean
  aim?: (i: number) => (el: HTMLElement | null) => void
  onDown?: (e: PointerEvent<HTMLDivElement>) => void; onMove?: (e: PointerEvent<HTMLDivElement>) => void; onUp?: (e: PointerEvent<HTMLDivElement>) => void
  label?: string
}) {
  const reduce = useReducedMotion() || still
  const c = (i: number): Pt => centre(i, n)
  const gold = !path.length && !!glow?.length
  const shown = path.length ? path : gold ? glow! : []
  const body = [...shown.map(c), ...(tip && path.length ? [tip] : [])]
  const hmax = heat ? Math.max(1, ...heat) : 1
  const pad = small ? 0.06 : 0.07
  const end = gold ? c(glow!.at(-1)!) : null
  // A traced tile dips under the caterpillar's weight; its shadow shortens by as much, so its foot stays put.
  const depth = small ? 3 : 5, dip = small ? 2 : 3
  const back = exit?.kind === 'back' && !reduce ? exit.cells.map(c) : null
  return (
    <div className={`touch-none select-none rounded-[28px] bg-soft shadow-[inset_0_3px_0_var(--color-side)] ${small ? 'p-1.5' : 'p-2.5'}`}
      onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="img" aria-label={label}>
      <div data-board className="relative aspect-square w-full" style={{ containerType: 'inline-size' }}>
        <svg viewBox={`0 0 ${n} ${n}`} className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
          {exit && !reduce && <Leaving key={exit.k} exit={exit} n={n} />}
          {body.length > 0 && <Caterpillar pts={body} gold={gold} hurry={!!hurry && !reduce} still={!!reduce} />}
        </svg>
        {[...letters].map((ch, i) => {
          const k = path.indexOf(i), on = k >= 0, down = on && !reduce
          const g = gold && glow!.includes(i), p = pop?.cells.indexOf(i) ?? -1, popped = p >= 0
          const [face, side, ink] = g ? [SUN, SUN_SIDE, SUN_INK] : on ? [VIOLET, VIOLET_SIDE, '#fff'] : popped ? [MINT, MINT_SIDE, MINT_INK] : ['var(--color-card)', 'var(--color-side)', 'var(--color-ink)']
          const ring = heat && heat[i] ? `, inset 0 0 0 ${Math.max(1, Math.round((heat[i] / hmax) * (small ? 4 : 6)))}px ${SUN}` : ''
          const b = back ? exit!.cells.indexOf(i) : -1
          return (
            <div key={i} ref={aim?.(i)} className="absolute" style={{ left: `${((i % n) / n) * 100}%`, top: `${(Math.floor(i / n) / n) * 100}%`, width: `${100 / n}%`, height: `${100 / n}%`, padding: `${(pad * 100) / n}%` }}>
              <motion.div className={`relative grid size-full place-items-center font-display font-bold uppercase ${small ? 'rounded-xl' : 'rounded-2xl'}`}
                style={{ background: face, color: ink, boxShadow: `0 ${down ? depth - dip : depth}px 0 ${side}${ring}`, fontSize: `${46 / n}cqw` }}
                animate={popped && !reduce ? { scale: [1, 1.16, 1], y: [0, -5, 0] } : { scale: down ? 0.95 : 1, y: down ? dip : 0 }}
                // Down fast and firm; back up with a wobble, and after an unroll only once the head has gone past.
                transition={popped && !reduce ? { duration: 0.22, delay: p * 0.04 }
                  : down ? { type: 'spring', stiffness: 900, damping: 22 }
                  : { type: 'spring', stiffness: 520, damping: 11, delay: b >= 0 ? upDelay(back!, b) : 0 }}
                key={popped ? `p${pop!.k}` : 'k'}>
                {ch}
                {hot === i && <motion.span aria-hidden className="pointer-events-none absolute -inset-1 rounded-2xl border-4" style={{ borderColor: SUN }}
                  animate={reduce ? {} : { scale: [1, 1.08, 1], opacity: [1, 0.6, 1] }} transition={{ duration: 1.2, repeat: Infinity }} />}
              </motion.div>
            </div>
          )
        })}
        {half && half.length > 0 && (
          <svg viewBox={`0 0 ${n} ${n}`} className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
            <polyline points={half.map(c).map(p => `${p.x},${p.y}`).join(' ')} fill="none" stroke={SUN_SIDE} strokeWidth={0.09} strokeDasharray="0.12 0.12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
        {end && !reduce && <div className="pointer-events-none absolute" style={{ left: `${(end.x / n) * 100}%`, top: `${(end.y / n) * 100}%` }}><Burst key={pop?.k ?? 0} color={SUN} r={60} n={12} /></div>}
      </div>
    </div>
  )
}

const pointsOf = (pts: readonly Pt[]) => pts.map(p => `${p.x},${p.y}`).join(' ')
type Skin = { face: string; side: string; ink: string }
const GREEN: Skin = { face: LIME, side: LIME_SIDE, ink: LIME_INK }
const GOLD: Skin = { face: SUN, side: SUN_SIDE, ink: SUN_INK }

/**
 * The caterpillar on the line being traced: a body through the tiles' centres
 * to the finger, stripes that ripple from tail to head (faster when it
 * hurries), and a head at the finger that faces the way it's going. Gold and
 * asleep, it's the hidden word's chrysalis.
 */
function Caterpillar({ pts, gold, hurry, still }: { pts: readonly Pt[]; gold: boolean; hurry: boolean; still: boolean }) {
  const skin = gold ? GOLD : GREEN
  const line = pointsOf(pts)
  const at = pts.at(-1)!
  return (
    <g>
      <Body line={line} skin={skin} />
      {pts.length > 1 && (
        <motion.polyline points={line} fill="none" stroke={skin.side} strokeWidth={BODY - 0.1} strokeDasharray="0.07 0.29" opacity={0.5}
          animate={still ? { strokeDashoffset: 0 } : { strokeDashoffset: [0, -0.36] }}
          transition={still ? { duration: 0 } : { duration: hurry ? 0.16 : 0.55, repeat: Infinity, ease: 'linear' }} />
      )}
      <g transform={`translate(${at.x} ${at.y})`}><Face d={heading(pts)} skin={skin} asleep={gold} hurry={hurry} /></g>
    </g>
  )
}

/** The body: an outline and a fill, both round at the joints. */
function Body({ line, skin, retract }: { line: string; skin: Skin; retract?: { to: 'tail' | 'head'; s: number } }) {
  const draw = retract
    ? retract.to === 'tail'
      ? { initial: { pathLength: 1 }, animate: { pathLength: 0 }, transition: { duration: retract.s, ease: 'linear' as const } }
      : { initial: { pathLength: 1, pathOffset: 0 }, animate: { pathLength: 0, pathOffset: 1 }, transition: { duration: retract.s, ease: 'easeIn' as const } }
    : {}
  return <>
    <motion.polyline points={line} fill="none" stroke={skin.side} strokeWidth={BODY} strokeLinecap="round" strokeLinejoin="round" {...draw} />
    <motion.polyline points={line} fill="none" stroke={skin.face} strokeWidth={BODY - 0.1} strokeLinecap="round" strokeLinejoin="round" {...draw} />
  </>
}

/**
 * The head, drawn round (0, 0) and facing `d`. Its eyes sit half a tile out,
 * in the gap between tiles, so they peek out from under the board; the
 * feelers reach further. Hurrying, it bobs and sweats.
 */
function Face({ d, skin, asleep, hurry }: { d: Pt; skin: Skin; asleep?: boolean; hurry?: boolean }) {
  const at = (f: number, s: number) => ({ x: d.x * f - d.y * s, y: d.y * f + d.x * s })
  const sweat = at(-0.12, 0.46)
  return (
    <motion.g animate={hurry ? { x: [0, d.x * 0.07, 0], y: [0, d.y * 0.07, 0] } : { x: 0, y: 0 }}
      transition={hurry ? { duration: 0.18, repeat: Infinity } : { duration: 0.15 }}>
      {!asleep && [-1, 1].map(s => {
        const a = at(0.36, 0.12 * s), b = at(0.78, 0.28 * s)
        return <g key={s}>
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={skin.side} strokeWidth={0.045} strokeLinecap="round" />
          <circle cx={b.x} cy={b.y} r={0.055} fill={skin.side} />
        </g>
      })}
      <circle r={BODY / 2 + 0.06} fill={skin.face} stroke={skin.side} strokeWidth={0.05} />
      {[-1, 1].map(s => {
        const e = at(0.5, 0.15 * s)
        return asleep
          ? <path key={s} d={`M ${e.x - 0.055} ${e.y + 0.01} q 0.055 -0.06 0.11 0`} fill="none" stroke={skin.ink} strokeWidth={0.03} strokeLinecap="round" />
          : <g key={s}>
            <circle cx={e.x} cy={e.y} r={0.07} fill="#fff" stroke={skin.side} strokeWidth={0.02} />
            <circle cx={e.x + d.x * 0.025} cy={e.y + d.y * 0.025} r={0.038} fill={skin.ink} />
          </g>
      })}
      {hurry && !asleep && <path d={`M ${sweat.x} ${sweat.y - 0.09} q 0.06 0.08 0 0.12 q -0.06 -0.04 0 -0.12 z`} fill={SKY} />}
    </motion.g>
  )
}

/** The caterpillar curled up in a ball, drawn round (0, 0): a spiral and one eye. */
function Ball({ skin }: { skin: Skin }) {
  return <>
    <circle r={0.34} fill={skin.face} stroke={skin.side} strokeWidth={0.05} />
    <path d="M 0.02 0 a 0.06 0.06 0 1 0 -0.12 0 a 0.15 0.15 0 1 0 0.3 0 a 0.23 0.23 0 1 0 -0.44 0.06" fill="none" stroke={skin.side} strokeWidth={0.045} strokeLinecap="round" />
    <circle cx={0.16} cy={-0.19} r={0.045} fill={skin.ink} />
  </>
}

/**
 * A word leaving the board, under the tiles like the caterpillar. Not a word:
 * the body shortens back towards its tail while the head backs up the way it
 * came. A good word: the body curls into its last tile, and a ball (gold for
 * the hidden word, after a moment as a chrysalis) runs straight down under the
 * board to its bottom edge, where the Hopper takes over.
 */
function Leaving({ exit, n }: { exit: Exit; n: number }) {
  const pts = exit.cells.map(i => centre(i, n))
  const line = pointsOf(pts), d = heading(pts), last = pts.at(-1)!
  if (exit.kind === 'back') {
    const { dur, times } = unroll(pts), rev = [...pts].reverse()
    return (
      <motion.g initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: dur, duration: 0.08 }}>
        <Body line={line} skin={GREEN} retract={{ to: 'tail', s: dur }} />
        <motion.g initial={{ x: rev[0].x, y: rev[0].y }} animate={{ x: rev.map(p => p.x), y: rev.map(p => p.y) }} transition={{ duration: dur, times, ease: 'linear' }}>
          <Face d={d} skin={GREEN} />
        </motion.g>
      </motion.g>
    )
  }
  const fly = exit.kind === 'fly', { start, out } = leave(exit.cells.at(-1)!, n, fly)
  return (
    <g>
      {!fly && <>
        <Body line={line} skin={GREEN} retract={{ to: 'head', s: CURL_S }} />
        <motion.g initial={{ x: last.x, y: last.y, opacity: 1 }} animate={{ opacity: 0 }} transition={{ delay: CURL_S, duration: 0.04 }}>
          <Face d={d} skin={GREEN} />
        </motion.g>
      </>}
      <motion.g initial={{ x: last.x, y: last.y, opacity: 0, scale: 0.4 }}
        animate={{ y: [last.y, last.y, n], opacity: [0, 1, 1, 0], scale: 1 }}
        transition={{
          y: { duration: out, times: [0, start / out, 1], ease: 'easeIn' },
          opacity: { duration: out + 0.04, times: [0, (start * 0.7) / (out + 0.04), out / (out + 0.04), 1] },
          scale: { delay: start * 0.5, duration: start * 0.5 },
        }}>
        <Ball skin={fly ? GOLD : GREEN} />
      </motion.g>
    </g>
  )
}

/** One word on its way from under the board into the garden, in pixels of the box round the board and the garden. */
export type Hop = { id: number; kind: 'hop' | 'fly'; word: string; from: Pt; to: Pt; delay: number }

/**
 * A good word arriving in the garden, drawn over the page below the board's
 * edge, never over the board. `hop`: the curled-up caterpillar hops down with
 * the word on its back and lets go of it where the garden's newest word goes.
 * `fly`: the hidden word's butterfly carries it there and flutters off.
 */
export function Hopper({ hop: h }: { hop: Hop }) {
  if (h.kind === 'hop') {
    const k = hop(h.from, h.to), t = HOP_S + 0.14
    return (
      <motion.div className="absolute left-0 top-0" initial={{ x: k.x[0], y: k.y[0], opacity: 0 }}
        animate={{ x: k.x, y: k.y, opacity: [0, 1, 1, 0] }}
        transition={{
          x: { delay: h.delay, duration: HOP_S, times: k.times, ease: 'linear' },
          y: { delay: h.delay, duration: HOP_S, times: k.times, ease: ['easeOut', 'easeIn'] },
          opacity: { delay: h.delay, duration: t, times: [0, 0.08, HOP_S / t, 1] },
        }}>
        <div className="flex -translate-x-1/2 flex-col items-center">
          <WordChip w={h.word} />
          <svg viewBox="-0.42 -0.42 0.84 0.84" width={30} height={30} className="-mt-1.5"><Ball skin={GREEN} /></svg>
        </div>
      </motion.div>
    )
  }
  // The butterfly flies 28 px above the word it carries; both start at the board's edge, so neither goes up over it.
  const f = flight(h.from, h.to), up = 28
  const fly = { delay: h.delay, duration: FLY_S, times: f.times, ease: 'easeInOut' as const }
  return <>
    <motion.div className="absolute left-0 top-0" initial={{ x: f.x[0], y: f.y[0] + up, opacity: 0 }}
      animate={{ x: [f.x[0], f.x[1], f.x[2], f.x[2]], y: [f.y[0] + up, f.y[1] + up, f.y[2], f.y[2]], opacity: [0, 1, 1, 0] }}
      transition={{ x: fly, y: fly, opacity: { delay: h.delay, duration: FLY_S, times: [0, 0.1, FLY_LAND, Math.min(1, FLY_LAND + 0.12)] } }}>
      <div className="-translate-x-1/2"><WordChip w={h.word} /></div>
    </motion.div>
    <motion.div className="absolute left-0 top-0" initial={{ x: f.x[0], y: f.y[0], opacity: 0 }}
      animate={{ x: f.x, y: [f.y[0], f.y[1], f.y[2] - up, f.y[3] - up], opacity: [0, 1, 1, 0] }}
      transition={{ x: fly, y: fly, opacity: { delay: h.delay, duration: FLY_S, times: [0, 0.1, 0.8, 1] } }}>
      <div className="-translate-x-1/2">
        <motion.div animate={{ scaleX: [1, 0.3, 1] }} transition={{ duration: 0.22, repeat: Infinity }}><Butterfly /></motion.div>
      </div>
    </motion.div>
  </>
}

/** The hidden word's butterfly: gold wings over violet ones, a dark body and feelers. */
function Butterfly({ size = 40 }: { size?: number }) {
  return (
    <svg viewBox="-1 -1 2 2" width={size} height={size}>
      {[-1, 1].map(s => <g key={s}>
        <ellipse cx={0.36 * s} cy={0.34} rx={0.3} ry={0.28} fill={VIOLET} stroke={VIOLET_SIDE} strokeWidth={0.06} />
        <ellipse cx={0.46 * s} cy={-0.28} rx={0.44} ry={0.36} fill={SUN} stroke={SUN_SIDE} strokeWidth={0.06} />
        <circle cx={0.52 * s} cy={-0.3} r={0.12} fill="#fff" opacity={0.75} />
        <path d={`M 0 -0.45 Q ${0.12 * s} -0.8 ${0.28 * s} -0.86`} fill="none" stroke={LIME_INK} strokeWidth={0.05} strokeLinecap="round" />
        <circle cx={0.28 * s} cy={-0.86} r={0.06} fill={LIME_INK} />
      </g>)}
      <ellipse rx={0.1} ry={0.55} fill={LIME_INK} />
    </svg>
  )
}

/**
 * The drag: press on a tile to start, slide through touching tiles (back over
 * the last one undoes it), lift to check. Only the middle of a tile catches the
 * finger, so cutting a corner doesn't grab a diagonal by accident. A palm on
 * the screen is ignored once a pen has been seen, as in Sum Trail.
 */
export function useTraceDrag({ n, path, setPath, setTip, onLift, onStep, disabled }: {
  n: number; path: readonly number[]
  setPath: (p: number[]) => void; setTip: (p: Pt | null) => void
  onLift: (p: number[]) => void; onStep?: (p: number[]) => void; disabled?: boolean
}) {
  const active = useRef<number | null>(null)
  const pen = useRef(false)
  const cur = useRef<number[]>([])
  cur.current = [...path]
  const at = (e: PointerEvent<HTMLDivElement>) => {
    const r = (e.currentTarget.querySelector('[data-board]') as HTMLElement).getBoundingClientRect()
    const p = { x: ((e.clientX - r.left) / r.width) * n, y: ((e.clientY - r.top) / r.height) * n }
    const col = Math.floor(p.x), row = Math.floor(p.y)
    const inside = col >= 0 && col < n && row >= 0 && row < n && Math.hypot(p.x - col - 0.5, p.y - row - 0.5) < 0.42
    return { p, i: inside ? row * n + col : -1 }
  }
  const go = (next: number[]) => {
    if (next.join() === cur.current.join()) return
    cur.current = next; setPath(next); onStep?.(next)
  }
  return {
    onDown(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerType === 'pen') pen.current = true
      if ((e.pointerType === 'touch' && pen.current) || disabled || active.current !== null) return
      const { p, i } = at(e)
      if (i < 0) return
      e.preventDefault()
      active.current = e.pointerId
      e.currentTarget.setPointerCapture?.(e.pointerId)
      cur.current = []; setTip(p); go([i])
    },
    onMove(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerId !== active.current) return
      const { p, i } = at(e)
      setTip(p)
      if (i >= 0) go(extend(cur.current, i, n))
    },
    onUp(e: PointerEvent<HTMLDivElement>) {
      if (e.pointerId !== active.current) return
      active.current = null
      const p = cur.current
      setTip(null); setPath([]); cur.current = []
      onLift(p)
    },
  }
}
