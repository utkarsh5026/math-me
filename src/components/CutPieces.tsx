import { useEffect, useRef, useState, type SVGProps } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PALETTE } from './ui'
import Mascot, { type Mood } from './Mascot'
import { formatValue, GROUND, H, has, W, type Drawing, type Who } from '../lib/cut'
import { fallDone, LETGO, LIFE, MAX_BITS, SNIP, startFall, stepFall, toSeg, type Fall } from '../lib/cutFall'
import { sfx } from '../lib/sound'
import './cut.css'

/**
 * Cut's board in the Candy look: striped candy canes standing on a cake with
 * pink frosting, gumdrops where sticks meet. Yours are sun yellow, Pi's
 * purple. The drawing stays flat, because what's joined to what is the whole
 * puzzle; everything gets weight instead.
 *
 * - Standing canes sway a hair from the cake up, so a taller tower sways more.
 * - A finger on one of your canes bends it, and what hangs from it trembles in
 *   your colour (Pi's aim does the same in purple).
 * - A cut: scissors close, a 60 ms freeze, a crack, and each cane comes down on
 *   its own (src/lib/cutFall.ts): it spins, hits the frosting, bounces, and some
 *   stick in the cake upside down before they sink away. Fallen canes are drawn
 *   behind the standing ones, so they never hide one.
 * - Pi lives on the front of the cake and walks to its cane with its own
 *   scissors. Whoever can't cut snaps their scissors at nothing, twice.
 *
 * With reduced motion nothing sways, bends, trembles or walks, and cut canes
 * fade. Shared by the game and its How to play (CutHowTo.tsx).
 */

const FACE: Record<Who, readonly [string, string]> = { you: [PALETTE.sun[0], PALETTE.sun[1]], pi: [PALETTE.violet[0], PALETTE.violet[1]] }
const RING: Record<Who, string> = { you: PALETTE.sun[0], pi: PALETTE.violet[0] }
/** The cake reaches a little below the drawing, so Pi can stand on its front without covering a cane. */
const EXTRA = 20
const VB_H = H + EXTRA
const PI_SIZE = 46
/** How far a cane under a finger bows, at its middle. */
const BOW = 5
const BEND = { type: 'spring', stiffness: 340, damping: 13 } as const

export type Falling = { key: number; mask: number; at?: number; who?: Who }
export type Label = { piece: number; v: number }
/** Pi on the front of the cake: where it stands, its face, how far it leans to watch, whether it's walking or has its scissors up, and a number that snaps them. */
export type CakePi = { x: number; mood: Mood; lean: number; walk: boolean; raised: boolean; snap: number }

type Props = {
  d: Drawing
  /** The sticks standing. */
  mask: number
  /** Sticks on their way off the cake. */
  falling?: Falling[]
  /** Sticks lifted together: what a cut would bring down. */
  lit?: number
  litWho?: Who
  /** The stick under a finger (yours) or Pi's aim: it bends. */
  bend?: number | null
  /** Pi's stick, lit just before Pi cuts it. */
  aiming?: number | null
  /** Pi's coaching: the cut Pi would make in your place glows. */
  coach?: number | null
  /** Tap one of your sticks. Without it the board only shows. */
  onTap?: (i: number) => void
  onHover?: (i: number | null) => void
  /** "Show the numbers": a value chip over each separate piece. */
  labels?: Label[]
  still?: boolean
  /** Pi standing on the cake. Left out, the board has no Pi (How to play shows Pi beside it). */
  cast?: CakePi
  /** You couldn't cut: your scissors snap at nothing. A new number snaps again. */
  youSnap?: number
  /** Play the landings' sounds. */
  sound?: boolean
  /** How to play: where the ghost hand points for stick i. */
  anchor?: (i: number) => ((el: HTMLElement | null) => void) | undefined
}

const mid = (d: Drawing, i: number) => {
  const s = d.sticks[i], a = d.nodes[s.a], b = d.nodes[s.b]
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}
/** Stick i as a curve with its middle pushed `bow` to one side (0 is straight). Same shape either way, so it animates. */
const curve = (d: Drawing, i: number, bow = 0) => {
  const s = d.sticks[i], a = d.nodes[s.a], b = d.nodes[s.b]
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1
  const cx = (a.x + b.x) / 2 + ((a.y - b.y) / len) * bow * 2, cy = (a.y + b.y) / 2 + ((b.x - a.x) / len) * bow * 2
  return `M${a.x} ${a.y}Q${cx} ${cy} ${b.x} ${b.y}`
}

export function CutBoard({
  d, mask, falling = [], lit = 0, litWho = 'you', bend = null, aiming = null, coach = null, onTap, onHover, labels = [], still = false,
  cast, youSnap = 0, sound = false, anchor,
}: Props) {
  const reduce = !!(useReducedMotion() || still)
  // A gumdrop wherever a standing stick ends above the ground; it lifts when every stick at it would fall.
  const joints = d.nodes.flatMap((n, k) => {
    if (n.ground) return []
    const at = d.sticks.flatMap((s, i) => (has(mask, i) && (s.a === k || s.b === k) ? [i] : []))
    return at.length ? [{ k, lifted: at.every(i => has(lit, i)) }] : []
  })
  return (
    <div className="relative overflow-hidden rounded-2xl bg-soft">
      <svg viewBox={`0 0 ${W} ${VB_H}`} className="block w-full touch-manipulation select-none" role="group" aria-label="The drawing on the cake">
        <defs>
          {/* Fallen canes sink into the frosting: nothing of them shows below it. */}
          <clipPath id="cut-above-frosting"><rect x={-200} y={-400} width={W + 400} height={400 + GROUND + 9} /></clipPath>
        </defs>
        <Cake />
        {/* Fallen canes go behind the standing ones, so they never hide one you need to see. */}
        <g clipPath="url(#cut-above-frosting)" style={{ pointerEvents: 'none' }}>
          <AnimatePresence>
            {falling.map(f => <Tumble key={f.key} d={d} f={f} left={mask} reduce={reduce} sound={sound} />)}
          </AnimatePresence>
        </g>
        <g className={reduce ? undefined : 'cut-sway'}>
          {d.sticks.map((s, i) => has(mask, i) && (
            <Cane key={i} d={d} i={i} lit={has(lit, i) ? litWho : null} bent={!reduce && bend === i} trembles={!reduce && has(lit, i) && bend !== i}
              aimed={aiming === i} coached={coach === i} reduce={reduce}
              mine={!!onTap && s.who === 'you'} onTap={() => onTap?.(i)} onHover={on => onHover?.(on ? i : null)} />
          ))}
          {joints.map(({ k, lifted }) => {
            const p = d.nodes[k]
            return (
              <motion.g key={k} animate={{ y: lifted ? -3 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }} style={{ pointerEvents: 'none' }}>
                <circle cx={p.x} cy={p.y + 2} r={9} fill={PALETTE.pink[1]} />
                <circle cx={p.x} cy={p.y} r={9} fill={PALETTE.pink[0]} />
                <circle cx={p.x - 3} cy={p.y - 3} r={2.5} fill="#fff" fillOpacity={0.7} />
              </motion.g>
            )
          })}
        </g>
        {!reduce && falling.map(f => f.at !== undefined && <Snip key={`snip${f.key}`} d={d} i={f.at} who={f.who ?? d.sticks[f.at].who} />)}
        {labels.map(l => <Chip key={l.piece} d={d} piece={l.piece} v={l.v} />)}
        {youSnap > 0 && (
          <g key={`you${youSnap}`} transform={`translate(${emptySpot(d, mask).x} ${emptySpot(d, mask).y}) scale(1.6)`} style={{ pointerEvents: 'none' }}>
            <Scissors who="you" script="air" reduce={reduce} />
          </g>
        )}
        {cast && <OnCake pi={cast} reduce={reduce} />}
      </svg>
      {anchor && d.sticks.map((_, i) => {
        const m = mid(d, i)
        return <span key={i} ref={anchor(i)} className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(m.x / W) * 100}%`, top: `${(m.y / VB_H) * 100}%` }} />
      })}
    </div>
  )
}

/** Where to snap scissors at nothing: the spot in the sky farthest from every standing cane. */
function emptySpot(d: Drawing, mask: number) {
  const spots = [{ x: 60, y: 50 }, { x: 160, y: 50 }, { x: 260, y: 50 }, { x: 60, y: 130 }, { x: 260, y: 130 }, { x: 160, y: 130 }]
  const near = (p: { x: number; y: number }) => Math.min(Infinity, ...d.sticks.flatMap((s, i) => {
    const a = d.nodes[s.a], b = d.nodes[s.b]
    return has(mask, i) ? [toSeg(p.x, p.y, { ax: a.x, ay: a.y, bx: b.x, by: b.y })] : []
  }))
  return spots.reduce((best, p) => (near(p) > near(best) ? p : best))
}

/** A path that springs to its new shape when `animate` is on, and is drawn plain otherwise. */
function bendy(animate: boolean, d: string, p: SVGProps<SVGPathElement>) {
  const { d: _d, ...rest } = p
  return animate
    ? <motion.path initial={false} animate={{ d }} transition={BEND} fill="none" {...(rest as object)} />
    : <path d={d} fill="none" {...rest} />
}

/** One candy cane along `path`: a darker side for depth, the face, white stripes and a shine. */
function CaneBody({ path, who, animate = false }: { path: string; who: Who; animate?: boolean }) {
  const [face, side] = FACE[who]
  return <>
    <g transform="translate(0 3)">{bendy(animate, path, { stroke: side, strokeWidth: 15, strokeLinecap: 'round' })}</g>
    {bendy(animate, path, { stroke: face, strokeWidth: 14, strokeLinecap: 'round' })}
    {bendy(animate, path, { stroke: '#ffffff', strokeOpacity: 0.75, strokeWidth: 14, strokeDasharray: '5 9' })}
    <g transform="translate(-3 -2)">{bendy(animate, path, { stroke: '#ffffff', strokeOpacity: 0.45, strokeWidth: 3, strokeLinecap: 'round' })}</g>
  </>
}

function Cane({ d, i, lit, bent, trembles, aimed, coached, mine, reduce, onTap, onHover }: {
  d: Drawing; i: number; lit: Who | null; bent: boolean; trembles: boolean; aimed: boolean; coached: boolean; mine: boolean; reduce: boolean
  onTap: () => void; onHover: (on: boolean) => void
}) {
  const path = curve(d, i, bent ? BOW : 0), m = mid(d, i)
  return (
    <motion.g role={mine ? 'button' : undefined} tabIndex={mine ? 0 : undefined} aria-label={mine ? `Cut your cane ${i + 1}` : undefined}
      onClick={mine ? onTap : undefined} onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)}
      onKeyDown={ev => { if (mine && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); onTap() } }}
      animate={{ y: lit && !bent ? -3 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }}
      className="outline-none focus-visible:[filter:drop-shadow(0_0_4px_var(--color-ink))]"
      style={{ cursor: mine ? 'pointer' : 'default' }}>
      <g className={trembles ? 'cut-tremble' : undefined} style={trembles ? { animationDelay: `${-((i * 37) % 120)}ms` } : undefined}>
        {lit && bendy(!reduce, path, { stroke: RING[lit], strokeOpacity: 0.45, strokeWidth: 24, strokeLinecap: 'round' })}
        {coached && (
          <motion.path d={path} stroke={PALETTE.mint[0]} strokeWidth={26} strokeLinecap="round" fill="none"
            animate={reduce ? { strokeOpacity: 0.6 } : { strokeOpacity: [0.25, 0.75, 0.25] }} transition={reduce ? undefined : { duration: 0.9, repeat: Infinity }} />
        )}
        <CaneBody path={path} who={d.sticks[i].who} animate={!reduce} />
      </g>
      {/* A wide band nobody sees, so a finger can hit a cane. */}
      <path d={curve(d, i)} stroke="transparent" strokeWidth={30} strokeLinecap="round" fill="none" />
      {aimed && <circle cx={m.x} cy={m.y} r={7} fill={PALETTE.violet[0]} stroke="#fff" strokeWidth={2} />}
    </motion.g>
  )
}

/** A cane drawn flat along the x axis, centred on 0, for the falling ones. */
const flat = (len: number) => `M${-len / 2} 0L${len / 2} 0`

/**
 * The canes a cut brought down, each its own body (src/lib/cutFall.ts). One
 * animation frame loop moves them by setting transforms, so React draws them
 * once. With reduced motion they fade where they stood.
 */
function Tumble({ d, f, left, reduce, sound }: { d: Drawing; f: Falling; left: number; reduce: boolean; sound: boolean }) {
  const idx = d.sticks.flatMap((_, i) => (has(f.mask, i) ? [i] : []))
  const [fall] = useState<Fall>(() => startFall(d, f.mask, left & ~f.mask, f.at ?? idx[0] ?? 0, (Math.random() * 2 ** 32) >>> 0))
  const bodies = useRef<(SVGGElement | null)[]>([])
  const sides = useRef<(SVGGElement | null)[]>([])
  const crumbs = useRef<(SVGCircleElement | null)[]>([])
  const pool = Math.max(0, Math.min(24, MAX_BITS - fall.canes.length))

  useEffect(() => {
    if (reduce) return
    let raf = 0, last = performance.now(), heard = -1
    const paint = () => {
      fall.canes.forEach((c, k) => {
        const g = bodies.current[k], s = sides.current[k]
        if (!g || !s) return
        g.setAttribute('transform', `translate(${c.x} ${c.y + c.sunk * 30}) rotate(${(c.a * 180) / Math.PI})`)
        g.setAttribute('opacity', c.phase === 'gone' ? '0' : String(c.alpha))
        // The darker side always hangs below, whichever way the cane has turned.
        s.setAttribute('transform', `translate(${3 * Math.sin(c.a)} ${3 * Math.cos(c.a)})`)
      })
      crumbs.current.forEach((el, k) => {
        if (!el) return
        const b = fall.crumbs[k]
        if (!b) { el.setAttribute('opacity', '0'); return }
        el.setAttribute('cx', String(b.x)); el.setAttribute('cy', String(b.y))
        el.setAttribute('fill', [PALETTE.pink[0], '#ffffff', PALETTE.pink[1]][b.tone])
        el.setAttribute('opacity', String(1 - b.age / b.life))
      })
    }
    const frame = (now: number) => {
      const dt = Math.min(0.1, (now - last) / 1000)
      last = now
      const ev = stepFall(fall, dt)
      if (sound && ev.length && fall.t - heard > 0.04) {
        heard = fall.t
        const e = ev.reduce((a, b) => (b.hard > a.hard ? b : a))
        if (e.kind === 'stick') sfx.cutStick(); else sfx.cutLand(e.hard, e.len)
      }
      paint()
      if (!fallDone(fall) && fall.t < LIFE + 0.5) raf = requestAnimationFrame(frame)
    }
    paint()
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [fall, reduce, sound])

  if (reduce) return (
    <motion.g initial={{ opacity: 1 }} animate={{ opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
      {idx.map(i => <CaneBody key={i} path={curve(d, i)} who={d.sticks[i].who} />)}
    </motion.g>
  )
  return (
    <g>
      {fall.canes.map((c, k) => {
        const [face, side] = FACE[d.sticks[c.i].who], p = flat(c.len)
        return (
          <g key={c.i} ref={el => { bodies.current[k] = el }} transform={`translate(${c.x} ${c.y}) rotate(${(c.a * 180) / Math.PI})`}>
            <g ref={el => { sides.current[k] = el }} transform="translate(0 3)"><path d={p} stroke={side} strokeWidth={15} strokeLinecap="round" /></g>
            <path d={p} stroke={face} strokeWidth={14} strokeLinecap="round" />
            <path d={p} stroke="#ffffff" strokeOpacity={0.75} strokeWidth={14} strokeDasharray="5 9" />
            <path d={p} stroke="#ffffff" strokeOpacity={0.45} strokeWidth={3} strokeLinecap="round" transform="translate(0 -2.5)" />
          </g>
        )
      })}
      {Array.from({ length: pool }, (_, k) => <circle key={`c${k}`} ref={el => { crumbs.current[k] = el }} r={2.6} opacity={0} />)}
    </g>
  )
}

/** The cut itself: the scissors close across the cane, hold through the freeze, and a crack flashes as it lets go. */
function Snip({ d, i, who }: { d: Drawing; i: number; who: Who }) {
  const m = mid(d, i), s = d.sticks[i], a = d.nodes[s.a], b = d.nodes[s.b]
  const deg = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
  return (
    <g transform={`translate(${m.x} ${m.y})`} style={{ pointerEvents: 'none' }}>
      <g transform={`rotate(${deg + 90}) scale(1.3) translate(-9 0)`}><Scissors who={who} script="snip" reduce={false} /></g>
      <g className="cut-crack" style={{ animationDelay: `${Math.round(LETGO * 1000)}ms` }}>
        <path d="M0 -13L3 -3L13 0L3 3L0 13L-3 3L-13 0L-3 -3Z" fill="#ffffff" />
        <circle r={4} fill={RING[who]} />
      </g>
    </g>
  )
}

/**
 * A pair of candy scissors, pivot at 0,0, blades pointing along +x, handles
 * in the owner's colour. "snip" closes once, holds through the freeze and
 * fades; "air" snaps at nothing, twice, and fades; "hold" stays half open in
 * a hand, and snaps twice whenever `snap` changes.
 */
function Scissors({ who, script, reduce, snap = 0 }: { who: Who; script: 'snip' | 'air' | 'hold'; reduce: boolean; snap?: number }) {
  const top = useRef<SVGGElement | null>(null), low = useRef<SVGGElement | null>(null), whole = useRef<SVGGElement | null>(null)
  useEffect(() => {
    const set = (open: number, fade = 1) => {
      top.current?.setAttribute('transform', `rotate(${-open})`)
      low.current?.setAttribute('transform', `rotate(${open})`)
      whole.current?.setAttribute('opacity', String(fade))
    }
    if (reduce) { set(script === 'hold' ? 10 : 2); return }
    if (script === 'hold' && !snap) { set(10); return }
    let raf = 0
    const t0 = performance.now()
    const frame = (now: number) => {
      const t = (now - t0) / 1000
      if (script === 'snip') {
        // Open wide, close over SNIP, hold shut through the freeze, then fade.
        const k = Math.min(1, t / SNIP)
        set(24 * (1 - k * k) + 1, t < LETGO + 0.05 ? 1 : Math.max(0, 1 - (t - LETGO - 0.05) / 0.22))
        if (t < LETGO + 0.3) raf = requestAnimationFrame(frame)
      } else {
        // Snap shut twice at nothing, 0.22 s apart.
        const beat = (x: number) => (x < 0 || x > 0.2 ? 0 : Math.sin((x / 0.2) * Math.PI))
        const shut = Math.max(beat(t), beat(t - 0.22))
        const wide = script === 'hold' ? 22 : 26
        set(wide * (1 - shut) + 1, script === 'air' && t > 0.55 ? Math.max(0, 1 - (t - 0.55) / 0.3) : 1)
        if (t < 0.9) raf = requestAnimationFrame(frame)
        else if (script === 'hold') set(10)
      }
    }
    set(script === 'snip' ? 25 : 10)
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [script, reduce, snap])
  const blade = <path d="M0 -2.2L21 -0.6Q23 0 21 0.6L0 2.2Z" fill="#e9eef6" stroke="#8f9bb0" strokeWidth={1} />
  const ring = (cy: number) => <ellipse cx={-10} cy={cy} rx={6} ry={4.4} fill="none" stroke={FACE[who][0]} strokeWidth={3.2} />
  return (
    <g ref={whole}>
      <g ref={top}>{blade}<path d="M0 0L-6 -4" stroke={FACE[who][1]} strokeWidth={3} strokeLinecap="round" />{ring(-6)}</g>
      <g ref={low}>{blade}<path d="M0 0L-6 4" stroke={FACE[who][1]} strokeWidth={3} strokeLinecap="round" />{ring(6)}</g>
      <circle r={2.2} fill={FACE[who][1]} />
    </g>
  )
}

/** Pi on the front of the cake: walks to its cane, leans to watch canes fall, snaps its scissors when it can't cut. */
function OnCake({ pi, reduce }: { pi: CakePi; reduce: boolean }) {
  return (
    <motion.g initial={false} animate={{ x: pi.x }} transition={reduce ? { duration: 0 } : { type: 'tween', ease: 'easeInOut', duration: 0.45 }}
      style={{ pointerEvents: 'none' }}>
      <g transform={`translate(0 ${VB_H})`}>
        <g className={pi.walk && !reduce ? 'cut-walk' : undefined}>
          <motion.g initial={false} animate={{ rotate: reduce ? 0 : pi.lean }} transition={{ type: 'spring', stiffness: 200, damping: 16 }}>
            <ellipse cx={0} cy={-2} rx={15} ry={2.5} className="fill-side" />
            <g transform={`translate(${-PI_SIZE / 2} ${-PI_SIZE})`}>
              <Mascot mood={pi.mood} size={PI_SIZE} />
            </g>
            <g transform={`translate(${PI_SIZE * 0.5} ${-PI_SIZE * 0.45})`}>
              <motion.g initial={false} animate={{ rotate: pi.raised && !reduce ? -75 : -10 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }}>
                <g transform="scale(0.7)"><Scissors key={pi.snap} who="pi" script="hold" reduce={reduce} snap={pi.snap} /></g>
              </motion.g>
            </g>
          </motion.g>
        </g>
      </g>
    </motion.g>
  )
}

/** The cake: a sponge with a pink frosting top that drips a little, and sprinkles. */
function Cake() {
  return <g>
    <rect x={0} y={GROUND} width={W} height={VB_H - GROUND} fill={PALETTE.sun[0]} />
    <rect x={0} y={GROUND + 22} width={W} height={4} fill={PALETTE.pink[0]} fillOpacity={0.6} />
    <rect x={0} y={GROUND - 4} width={W} height={12} fill={PALETTE.pink[0]} />
    {Array.from({ length: 13 }, (_, k) => <circle key={k} cx={14 + k * 28} cy={GROUND + 8} r={k % 3 ? 5 : 7} fill={PALETTE.pink[0]} />)}
    {Array.from({ length: 9 }, (_, k) => (
      <rect key={`s${k}`} x={20 + k * 38} y={GROUND - 1} width={6} height={3} rx={1.5} fill={[PALETTE.sky[0], PALETTE.lime[0], '#ffffff'][k % 3]}
        transform={`rotate(${k % 2 ? 25 : -20} ${23 + k * 38} ${GROUND})`} />
    ))}
  </g>
}

/** A value chip over a piece: sun when it's yours (above 0), purple when it's Pi's. */
function Chip({ d, piece, v }: { d: Drawing; piece: number; v: number }) {
  const pts = d.sticks.flatMap((s, i) => (has(piece, i) ? [d.nodes[s.a], d.nodes[s.b]] : []))
  const x = (Math.min(...pts.map(p => p.x)) + Math.max(...pts.map(p => p.x))) / 2
  const y = Math.max(22, Math.min(...pts.map(p => p.y)) - 30)
  const text = formatValue(v), w = 16 + text.length * 10
  const [face, side, ink] = v > 0 ? PALETTE.sun : v < 0 ? PALETTE.violet : PALETTE.white
  return (
    <motion.g initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
      style={{ transformBox: 'fill-box', transformOrigin: 'center', pointerEvents: 'none' }}>
      <rect x={x - w / 2} y={y - 10} width={w} height={26} rx={10} fill={side} />
      <rect x={x - w / 2} y={y - 13} width={w} height={26} rx={10} fill={face} />
      <text x={x} y={y + 6} textAnchor="middle" className="num font-display" fontWeight={700} fontSize={17} fill={ink}>{text}</text>
    </motion.g>
  )
}
