import { useEffect, useRef, useState, type SVGProps } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useTheme } from '../lib/theme'
import { PALETTE } from './ui'
import type { Feel } from './buddies/body'
import { BuddyFace } from './buddies/Buddy'
import { SITE } from './buddies/site'
import { useBuddies } from './buddies/useBuddies'
import { formatValue, GROUND, has, W, type Drawing, type Who } from '../lib/cut'
import { fallDone, LETGO, LIFE, MAX_BITS, MAX_DUST, SAW, startFall, stepFall, toSeg, type Fall } from '../lib/cutFall'
import { buzz, sfx } from '../lib/sound'
import './cut.css'

/**
 * Cut's board in the Building site look: painted wooden beams bolted together
 * on a dirt lot, with a crane behind. Yours are sun yellow, Ip's purple. The
 * drawing stays flat, because what's joined to what is the whole puzzle;
 * everything gets weight instead.
 *
 * - Standing beams sway a hair from the ground up, so a taller tower sways more.
 * - A finger on one of your beams bows it, and what hangs from it trembles in
 *   your colour (Ip's aim does the same in purple, with a chalk line).
 * - A cut: two strokes of the saw, a 60 ms freeze, a crack, and each beam comes
 *   down on its own (src/lib/cutFall.ts): it spins, hits the dirt, bounces, and
 *   some stand on their end before they sink away. Every landing raises dust and
 *   shakes the site by how hard it hit. Fallen beams and dust are drawn behind
 *   the standing beams, so they never hide one.
 * - Ip, in 3D, works on the front of the lot in a hard hat and walks to its beam with
 *   its own saw. Whoever can't cut saws at nothing, twice. When you win, the
 *   crane comes for Ip.
 *
 * With reduced motion nothing sways, bends, trembles, shakes or walks, and cut
 * beams fade. Shared by the game and its How to play (CutHowTo.tsx).
 */

const PAINT: Record<Who, { face: string; edge: string; grain: string }> = {
  you: { face: PALETTE.sun[0], edge: '#b87c08', grain: '#e0a01c' },
  pi: { face: '#927bff', edge: '#4a30c4', grain: '#745af0' },
}
const STEEL = { face: '#cdd3dd', edge: '#7d8592' }
/** The lot reaches well below the drawing, so Ip can stand on its front without covering a beam. */
const VB_H = SITE.h
/** How far a beam under a finger bows, at its middle. */
const BOW = 5
const BEND = { type: 'spring', stiffness: 340, damping: 13 } as const

export type Falling = {
  key: number; mask: number; at?: number; who?: Who
  /** A big fall: a moment of slow motion and a word. */
  timber?: boolean
}
export type Label = { piece: number; v: number }
/** Ip on the front of the lot. */
export type SiteIp = {
  /** Where it stands or is walking to, in the board's points. */
  x: number; feel: Feel
  /** Which way it looks: -1 left to 1 right, 0 at you. */
  look?: number
  /** Its saw is up. */
  raised?: boolean
  /** A new number: it saws at nothing, twice. */
  snap?: number
  /** A new number: its hard hat hops. */
  hat?: number
  /** It won, and swaps the hat for the crown. */
  crown?: boolean
  /** The crane has it. */
  lifted?: boolean
  /** You're waiting for Ip, so it runs. */
  quick?: boolean
}

type Props = {
  d: Drawing
  /** The sticks standing. */
  mask: number
  /** Sticks on their way down. */
  falling?: Falling[]
  /** Sticks lifted together: what a cut would bring down. */
  lit?: number
  litWho?: Who
  /** The stick under a finger (yours) or Ip's aim: it bends. */
  bend?: number | null
  /** Ip's stick, marked just before Ip cuts it. */
  aiming?: number | null
  /** Pi's coaching: the cut Pi would make in your place glows. */
  coach?: number | null
  /** It's your turn: your sticks are buttons. */
  live?: boolean
  /** A tap on any standing stick while it's your turn. Without it the board only shows. */
  onTap?: (i: number) => void
  /** A tap anywhere on the site while it isn't your turn. */
  onHurry?: () => void
  onHover?: (i: number | null) => void
  /** A stick that isn't yours to cut was tapped: it knocks. A new `n` knocks again. */
  nope?: { i: number; n: number } | null
  /** The duel is over: the winner's sticks left to cut, lit as they are counted. */
  spare?: number
  /** "Show the numbers": a value chip over each separate piece. */
  labels?: Label[]
  still?: boolean
  /** Ip on the lot. Left out, the board has no Ip. */
  cast?: SiteIp
  /** Ip alive in 3D. Left out, a still picture stands in (How to play). */
  alive?: boolean
  /** Something covers the page, so Ip can stop. */
  held?: boolean
  onIp?: () => void
  /** You couldn't cut: your saw goes through nothing. A new number saws again. */
  youSnap?: number
  /** The beams swing in when the board first shows. */
  build?: boolean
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
  d, mask, falling = [], lit = 0, litWho = 'you', bend = null, aiming = null, coach = null, live = false, onTap, onHurry, onHover, nope = null, spare = 0,
  labels = [], still = false, cast, alive = false, held = false, onIp, youSnap = 0, build = false, sound = false, anchor,
}: Props) {
  const reduce = !!(useReducedMotion() || still)
  const root = useRef<HTMLDivElement>(null), site = useRef<SVGGElement>(null)
  // Someone playing with the keyboard gets the focus back on one of their beams when it's their turn again.
  const keyed = useRef(false)
  useEffect(() => {
    if (!live || !keyed.current) return
    keyed.current = false
    if (!document.activeElement || document.activeElement === document.body) root.current?.querySelector<SVGGElement>('[role="button"]')?.focus()
  }, [live])
  // A landing shakes the whole site, by how hard it hit.
  const shake = (hard: number) => {
    if (reduce || hard < 0.3) return
    const k = 4 * hard
    site.current?.animate?.([0, k, -k * 0.6, k * 0.3, 0].map(y => ({ transform: `translateY(${y}px)` })), { duration: 240, easing: 'ease-out' })
    if (sound) buzz(8 + 22 * hard)
  }
  const at = (k: number) => d.sticks.flatMap((s, i) => (has(mask, i) && (s.a === k || s.b === k) ? [i] : []))
  // A bolted plate wherever a standing stick ends above the ground; it lifts when every stick at it would fall.
  const joints = d.nodes.flatMap((n, k) => {
    const on = n.ground ? [] : at(k)
    return on.length ? [{ k, lifted: on.every(i => has(lit, i)), cheer: on.every(i => has(spare, i)) }] : []
  })
  const feet = d.nodes.flatMap((n, k) => (n.ground && at(k).length ? [k] : []))
  // Low beams go up first.
  const wait = (y: number) => (build && !reduce ? { animationDelay: `${Math.round(((GROUND - y) / 200) * 480)}ms` } : undefined)
  const built = build && !reduce ? 'cut-build' : undefined
  return (
    <div ref={root} className="cut-site relative overflow-hidden rounded-2xl" onKeyDown={() => { keyed.current = true }} onPointerDown={() => { keyed.current = false }}
      onClick={live ? undefined : onHurry}>
      <svg viewBox={`0 0 ${W} ${VB_H}`} className="block w-full touch-manipulation select-none" role="group" aria-label="The beams on the building site">
        <defs>
          {/* Fallen beams sink into the dirt: nothing of them shows below it. */}
          <clipPath id="cut-above-dirt"><rect x={-200} y={-400} width={W + 400} height={400 + GROUND + 9} /></clipPath>
        </defs>
        <Backdrop reduce={reduce} />
        <g ref={site}>
          <Dirt />
          {feet.map(k => (
            <g key={k}>
              <rect x={d.nodes[k].x - 14} y={GROUND - 2} width={28} height={11} rx={2.5} fill="#8e939e" />
              <rect x={d.nodes[k].x - 14} y={GROUND - 4} width={28} height={10} rx={2.5} fill="#b8bcc6" />
            </g>
          ))}
          {/* Fallen beams go behind the standing ones, so they never hide one you need to see. */}
          <g clipPath="url(#cut-above-dirt)" style={{ pointerEvents: 'none' }}>
            <AnimatePresence>
              {falling.map(f => <Tumble key={f.key} d={d} f={f} left={mask} reduce={reduce} sound={sound} onLand={shake} />)}
            </AnimatePresence>
          </g>
          <g className={reduce ? undefined : 'cut-sway'}>
            {d.sticks.map((s, i) => has(mask, i) && (
              <g key={i} className={built} style={wait(Math.max(d.nodes[s.a].y, d.nodes[s.b].y))}>
                <Beam d={d} i={i} lit={has(lit, i) ? litWho : null} bent={!reduce && bend === i} trembles={!reduce && has(lit, i) && bend !== i}
                  aimed={aiming === i} coached={coach === i} spare={has(spare, i)} nope={nope?.i === i ? nope.n : 0} reduce={reduce}
                  mine={live && s.who === 'you'} onTap={live && onTap ? () => onTap(i) : undefined} onHover={on => onHover?.(on ? i : null)} />
              </g>
            ))}
            {joints.map(({ k, lifted, cheer }) => {
              const p = d.nodes[k]
              return (
                <g key={k} className={built} style={wait(p.y)}>
                  <motion.g animate={{ y: cheer ? -5 : lifted ? -3 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }} style={{ pointerEvents: 'none' }}>
                    <polygon points={hex(p.x, p.y + 2, 9)} fill={STEEL.edge} />
                    <polygon points={hex(p.x, p.y, 9)} fill={STEEL.face} />
                    <circle cx={p.x} cy={p.y} r={3.2} fill={STEEL.edge} />
                    <circle cx={p.x - 0.8} cy={p.y - 0.9} r={1.1} fill="#fff" fillOpacity={0.8} />
                  </motion.g>
                </g>
              )
            })}
          </g>
          {!reduce && falling.map(f => f.at !== undefined && <SawCut key={`saw${f.key}`} d={d} i={f.at} who={f.who ?? d.sticks[f.at].who} />)}
          {labels.map(l => <Chip key={l.piece} d={d} piece={l.piece} v={l.v} />)}
          {youSnap > 0 && (
            <g key={`you${youSnap}`} transform={`translate(${emptySpot(d, mask).x - 20} ${emptySpot(d, mask).y}) scale(1.6)`} style={{ pointerEvents: 'none' }}>
              <Saw who="you" script="air" reduce={reduce} />
            </g>
          )}
          {falling.map(f => f.timber && <Timber key={`word${f.key}`} {...emptySpot(d, mask)} reduce={reduce} />)}
        </g>
      </svg>
      {cast && (alive ? <LiveIp ip={cast} held={held} reduce={reduce} /> : <StillIp ip={cast} reduce={reduce} />)}
      {/* A finger on Ip, only as high as the dirt: a beam above it is never in the way. */}
      {cast && onIp && <span aria-hidden className="absolute bottom-0 h-[22%] w-[17%] -translate-x-1/2 cursor-pointer" style={{ left: `${(cast.x / W) * 100}%` }} onClick={onIp} />}
      {anchor && d.sticks.map((_, i) => {
        const m = mid(d, i)
        return <span key={i} ref={anchor(i)} className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(m.x / W) * 100}%`, top: `${(m.y / VB_H) * 100}%` }} />
      })}
    </div>
  )
}

const hex = (x: number, y: number, r: number) => Array.from({ length: 6 }, (_, k) => {
  const a = (k * Math.PI) / 3 + Math.PI / 6
  return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`
}).join(' ')

/** The word for a big fall, in the emptiest part of the sky. */
function Timber({ x, y, reduce }: { x: number; y: number; reduce: boolean }) {
  return (
    <motion.text x={Math.max(80, Math.min(W - 80, x))} y={y + 10} textAnchor="middle" className="font-display" fontWeight={700} fontSize={32}
      fill="#ffffff" stroke="#5c2400" strokeWidth={7} strokeLinejoin="round" paintOrder="stroke" style={{ transformBox: 'fill-box', transformOrigin: 'center', pointerEvents: 'none' }}
      initial={reduce ? { opacity: 0 } : { scale: 0.3, rotate: -10, opacity: 0 }} animate={reduce ? { opacity: [0, 1, 1, 0] } : { scale: [0.3, 1.12, 1, 1], rotate: -5, opacity: [0, 1, 1, 0] }}
      transition={{ duration: 1.1, times: [0, 0.18, 0.75, 1], delay: LETGO }}>TIMBER!</motion.text>
  )
}

/** Room for a word or a saw with nothing to cut: the spot in the sky farthest from every standing beam. */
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

/** One painted beam along `path`: a darker side for depth, the face, and the grain of the wood. */
function BeamBody({ path, who, animate = false }: { path: string; who: Who; animate?: boolean }) {
  const p = PAINT[who]
  return <>
    <g transform="translate(0 3.5)">{bendy(animate, path, { stroke: p.edge, strokeWidth: 14 })}</g>
    {bendy(animate, path, { stroke: p.face, strokeWidth: 14 })}
    <g transform="translate(-2.5 -2.5)">{bendy(animate, path, { stroke: p.grain, strokeWidth: 1.6, strokeDasharray: '16 5 4 9' })}</g>
    <g transform="translate(2.5 2.5)">{bendy(animate, path, { stroke: p.grain, strokeWidth: 1.4, strokeDasharray: '7 11 12 6' })}</g>
  </>
}

function Beam({ d, i, lit, bent, trembles, aimed, coached, spare, nope, mine, reduce, onTap, onHover }: {
  d: Drawing; i: number; lit: Who | null; bent: boolean; trembles: boolean; aimed: boolean; coached: boolean; spare: boolean; nope: number; mine: boolean; reduce: boolean
  onTap?: () => void; onHover: (on: boolean) => void
}) {
  const path = curve(d, i, bent ? BOW : 0), m = mid(d, i), who = d.sticks[i].who
  // Pointer events, so a finger held on a beam shows what it would bring down before it lets go.
  return (
    <motion.g role={mine ? 'button' : undefined} tabIndex={mine ? 0 : undefined} aria-label={mine ? `Saw your beam ${i + 1}` : undefined}
      onClick={onTap} onPointerEnter={() => onHover(true)} onPointerLeave={() => onHover(false)} onPointerCancel={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)}
      onKeyDown={ev => { if (mine && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); onTap?.() } }}
      animate={{ y: spare ? -5 : lit && !bent ? -3 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: spare ? 11 : 20 }}
      className="outline-none focus-visible:[filter:drop-shadow(0_0_4px_var(--color-ink))]"
      style={{ cursor: mine ? 'pointer' : 'default' }}>
      <g className={trembles ? 'cut-tremble' : undefined} style={trembles ? { animationDelay: `${-((i * 37) % 120)}ms` } : undefined}>
        <g key={nope} className={nope && !reduce ? 'cut-nope' : undefined}>
          {(lit || spare) && bendy(!reduce, path, { stroke: PAINT[lit ?? who].face, strokeOpacity: spare ? 0.6 : 0.45, strokeWidth: 26, strokeLinecap: 'round' })}
          {coached && (
            <motion.path d={path} stroke={PALETTE.mint[0]} strokeWidth={28} strokeLinecap="round" fill="none"
              animate={reduce ? { strokeOpacity: 0.7 } : { strokeOpacity: [0.3, 0.85, 0.3] }} transition={reduce ? undefined : { duration: 0.9, repeat: Infinity }} />
          )}
          <BeamBody path={path} who={who} animate={!reduce} />
        </g>
      </g>
      {/* A wide band nobody sees, so a finger can hit a beam. */}
      <path d={curve(d, i)} stroke="transparent" strokeWidth={30} strokeLinecap="round" fill="none" />
      {aimed && <g transform={`translate(${m.x} ${m.y}) rotate(${tilt(d, i) + 90})`}><path d="M-11 0H11" stroke="#fff" strokeWidth={3.5} strokeDasharray="4 2.5" /></g>}
    </motion.g>
  )
}

/** Which way stick i runs, in degrees. */
const tilt = (d: Drawing, i: number) => {
  const s = d.sticks[i], a = d.nodes[s.a], b = d.nodes[s.b]
  return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI
}

/** A beam drawn flat along the x axis, centred on 0, for the falling ones. */
const flat = (len: number) => `M${-len / 2} 0L${len / 2} 0`

/**
 * The beams a cut brought down, each its own body (src/lib/cutFall.ts). One
 * animation frame loop moves them by setting transforms, so React draws them
 * once. With reduced motion they fade where they stood.
 */
function Tumble({ d, f, left, reduce, sound, onLand }: { d: Drawing; f: Falling; left: number; reduce: boolean; sound: boolean; onLand: (hard: number) => void }) {
  const idx = d.sticks.flatMap((_, i) => (has(f.mask, i) ? [i] : []))
  const [fall] = useState<Fall>(() => startFall(d, f.mask, left & ~f.mask, f.at ?? idx[0] ?? 0, (Math.random() * 2 ** 32) >>> 0))
  const bodies = useRef<(SVGGElement | null)[]>([])
  const sides = useRef<(SVGGElement | null)[]>([])
  const clods = useRef<(SVGCircleElement | null)[]>([])
  const dust = useRef<(SVGCircleElement | null)[]>([])
  const pool = Math.max(0, Math.min(24, MAX_BITS - fall.beams.length))
  const land = useRef(onLand)
  useEffect(() => { land.current = onLand })

  useEffect(() => {
    if (reduce) return
    let raf = 0, last = performance.now(), heard = -1
    const paint = () => {
      fall.beams.forEach((c, k) => {
        const g = bodies.current[k], s = sides.current[k]
        if (!g || !s) return
        g.setAttribute('transform', `translate(${c.x} ${c.y + c.sunk * 30}) rotate(${(c.a * 180) / Math.PI})`)
        g.setAttribute('opacity', c.phase === 'gone' ? '0' : String(c.alpha))
        // The darker side always hangs below, whichever way the beam has turned.
        s.setAttribute('transform', `translate(${3.5 * Math.sin(c.a)} ${3.5 * Math.cos(c.a)})`)
      })
      clods.current.forEach((el, k) => {
        if (!el) return
        const b = fall.clods[k]
        if (!b) { el.setAttribute('opacity', '0'); return }
        el.setAttribute('cx', String(b.x)); el.setAttribute('cy', String(b.y))
        el.setAttribute('fill', ['#a8703d', '#e8c98f', '#7d4f28'][b.tone])
        el.setAttribute('opacity', String(1 - b.age / b.life))
      })
      dust.current.forEach((el, k) => {
        if (!el) return
        const p = fall.dust[k]
        if (!p) { el.setAttribute('opacity', '0'); return }
        const t = p.age / p.life
        el.setAttribute('cx', String(p.x)); el.setAttribute('cy', String(GROUND - 3 - t * 12)); el.setAttribute('r', String(p.size * (0.35 + 0.65 * Math.sqrt(t))))
        el.setAttribute('opacity', String(0.6 * (1 - t)))
      })
    }
    const frame = (now: number) => {
      // A big fall hangs for a moment as it lets go.
      const slow = f.timber && fall.t > LETGO && fall.t < LETGO + 0.16 ? 0.4 : 1
      const dt = Math.min(0.1, (now - last) / 1000) * slow
      last = now
      const ev = stepFall(fall, dt)
      if (ev.length && fall.t - heard > 0.045) {
        heard = fall.t
        const e = ev.reduce((a, b) => (b.hard > a.hard ? b : a))
        land.current(e.hard)
        if (!sound) { /* How to play is quiet. */ } else if (e.kind === 'stick') sfx.cutStick(); else sfx.cutLand(e.hard, e.len)
      }
      paint()
      if (!fallDone(fall) && fall.t < LIFE + 0.5) raf = requestAnimationFrame(frame)
    }
    paint()
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [fall, f.timber, reduce, sound])

  if (reduce) return (
    <motion.g initial={{ opacity: 1 }} animate={{ opacity: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
      {idx.map(i => <BeamBody key={i} path={curve(d, i)} who={d.sticks[i].who} />)}
    </motion.g>
  )
  return (
    <g>
      {fall.beams.map((c, k) => {
        const paint = PAINT[d.sticks[c.i].who], p = flat(c.len)
        return (
          <g key={c.i} ref={el => { bodies.current[k] = el }} transform={`translate(${c.x} ${c.y}) rotate(${(c.a * 180) / Math.PI})`}>
            <g ref={el => { sides.current[k] = el }} transform="translate(0 3.5)"><path d={p} stroke={paint.edge} strokeWidth={14} /></g>
            <path d={p} stroke={paint.face} strokeWidth={14} />
            <path d={p} stroke={paint.grain} strokeWidth={1.6} strokeDasharray="16 5 4 9" transform="translate(0 -3)" />
            <path d={p} stroke={paint.grain} strokeWidth={1.4} strokeDasharray="7 11 12 6" transform="translate(0 3)" />
          </g>
        )
      })}
      {Array.from({ length: MAX_DUST }, (_, k) => <circle key={`d${k}`} ref={el => { dust.current[k] = el }} opacity={0} fill="var(--cut-dust)" />)}
      {Array.from({ length: pool }, (_, k) => <circle key={`c${k}`} ref={el => { clods.current[k] = el }} r={2.6} opacity={0} />)}
    </g>
  )
}

/** The cut itself: two strokes of the saw across the beam, a hold through the freeze, sawdust, and a crack as it lets go. */
function SawCut({ d, i, who }: { d: Drawing; i: number; who: Who }) {
  const m = mid(d, i)
  // Keep the saw the right way up, its handle on whichever side that leaves.
  const turn = ((tilt(d, i) + 90 + 270) % 180) - 90
  return (
    <g transform={`translate(${m.x} ${m.y})`} style={{ pointerEvents: 'none' }}>
      <g transform={`rotate(${turn}) scale(1.35) translate(-17 0)`}><Saw who={who} script="cut" reduce={false} /></g>
      {Array.from({ length: 9 }, (_, k) => (
        <motion.circle key={k} r={1.9} fill="#f0d8a4" stroke="#b98d4a" strokeWidth={0.5} initial={{ x: 0, y: 0, opacity: 1 }}
          animate={{ x: (k - 4) * 5, y: [0, -8 - (k % 3) * 4, 20], opacity: [1, 1, 0] }} transition={{ duration: 0.45, delay: 0.02 * k }} />
      ))}
      <g className="cut-crack" style={{ animationDelay: `${Math.round(LETGO * 1000)}ms` }}>
        <path d="M0 -13L3 -3L13 0L3 3L0 13L-3 3L-13 0L-3 -3Z" fill="#ffffff" />
        <circle r={4} fill={PAINT[who].face} />
      </g>
    </g>
  )
}

/**
 * A hand saw, its handle at 0,0 in the owner's colour and its blade along +x.
 * "cut" makes two strokes over SAW, holds through the freeze and fades; "air"
 * makes two slow ones at nothing and fades. (Ip carries its own, in 3D.)
 */
function Saw({ who, script, reduce }: { who: Who; script: 'cut' | 'air'; reduce: boolean }) {
  const whole = useRef<SVGGElement | null>(null)
  useEffect(() => {
    const set = (x: number, fade = 1) => { whole.current?.setAttribute('transform', `translate(${x} 0)`); whole.current?.setAttribute('opacity', String(fade)) }
    set(0)
    if (reduce) return
    let raf = 0
    const t0 = performance.now(), strokes = script === 'cut' ? SAW : 0.44, rest = script === 'cut' ? LETGO + 0.05 : 0.6
    const frame = (now: number) => {
      const t = (now - t0) / 1000
      set(t < strokes ? 8 * Math.sin((t / strokes) * 4 * Math.PI) : 0, Math.max(0, Math.min(1, 1 - (t - rest) / 0.22)))
      if (t < rest + 0.3) raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [script, reduce])
  return (
    <g ref={whole}>
      <path d={SAW_TEETH} fill={STEEL.edge} />
      <path d="M3 -6L33 -3.5V3L3 5Z" fill="#eef2f8" stroke={STEEL.edge} strokeWidth={1} strokeLinejoin="round" />
      <rect x={-9} y={-7} width={14} height={14} rx={4.5} fill={PAINT[who].face} stroke={PAINT[who].edge} strokeWidth={2} />
      <rect x={-5} y={-3} width={6} height={6} rx={2} fill="#fff" fillOpacity={0.85} />
    </g>
  )
}
const SAW_TEETH = `M5 4${Array.from({ length: 9 }, (_, k) => `L${6.5 + k * 3} 8L${8 + k * 3} 4`).join('')}Z`

/** Ip as a picture: for How to play, and wherever the live one can't be drawn. */
function StillIp({ ip, reduce }: { ip: SiteIp; reduce: boolean }) {
  return (
    <motion.div className="pointer-events-none absolute bottom-0 aspect-square w-[23%] -translate-x-1/2" initial={false} animate={{ left: `${(ip.x / W) * 100}%`, y: ip.lifted && !reduce ? -500 : 0 }}
      transition={reduce ? { duration: 0 } : { left: { type: 'tween', ease: 'easeInOut', duration: ip.quick ? 0.17 : 0.45 }, y: { duration: 0.75, delay: 0.42, ease: 'easeIn' } }}>
      <BuddyFace who="ip" feel={ip.feel} size="100%" />
    </motion.div>
  )
}

/** Ip on the front of the lot, in 3D over the whole site (SiteShow in buddies/shows.ts). It never takes a tap from a beam. */
function LiveIp({ ip, held, reduce }: { ip: SiteIp; held: boolean; reduce: boolean }) {
  const dark = useTheme() === 'dark', { canvas, show, live } = useBuddies(b => new b.SiteShow(), { dark, held, now: true })
  const { x, feel, look = 0, raised = false, snap = 0, hat = 0, crown = false, lifted = false, quick = false } = ip
  useEffect(() => { show?.walk(x, quick ? 0.17 : 0.45) }, [show, x, quick])
  useEffect(() => { show?.feel(feel) }, [show, feel])
  useEffect(() => { show?.aimSaw(raised) }, [show, raised])
  useEffect(() => { show?.crown(crown) }, [show, crown])
  useEffect(() => { if (show) show.at = look ? [look, 0.35] : null }, [show, look])
  useEffect(() => { if (snap) show?.saw() }, [show, snap])
  useEffect(() => { if (hat) show?.hop() }, [show, hat])
  useEffect(() => { if (lifted) show?.lift() }, [show, lifted])
  return <>
    {!live && <StillIp ip={ip} reduce={reduce} />}
    <canvas ref={canvas} role="img" aria-label={`Ip: ${feel}`} className={`pointer-events-none absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />
  </>
}

/** Behind everything: a pale town and a tower crane, thin and washed out so nothing there reads as a beam. */
function Backdrop({ reduce }: { reduce: boolean }) {
  return <g style={{ pointerEvents: 'none' }}>
    <rect width={W} height={VB_H} fill="var(--cut-sky)" />
    <path d="M0 250V206H34V188H70V222H104V198H150V228H196V210H232V184H262V216H306V194H338V212H360V264H0Z" fill="var(--cut-far)" />
    <g stroke="var(--cut-crane)" fill="none" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M322 250V20M334 250V20M322 250L334 230L322 210L334 190L322 170L334 150L322 130L334 110L322 90L334 70L322 50L334 34" />
      <path d="M180 34H358M180 34L322 26M328 12L200 32M328 12L354 33" />
    </g>
    <rect x={344} y={34} width={14} height={14} rx={2} fill="var(--cut-crane)" />
    <circle cx={328} cy={11} r={3} fill="var(--cut-lamp)" />
    <g className={reduce ? undefined : 'cut-hook'} stroke="var(--cut-crane)" fill="none" strokeWidth={2} strokeLinecap="round"><path d="M212 34V62m0 0v4a4 4 0 1 1 -4 4" /></g>
  </g>
}

/** The lot: dirt with a darker edge and a few stones. */
function Dirt() {
  return <g style={{ pointerEvents: 'none' }}>
    <rect x={-10} y={GROUND} width={W + 20} height={VB_H - GROUND + 12} fill="var(--cut-dirt)" />
    <rect x={-10} y={GROUND} width={W + 20} height={5} fill="var(--cut-dirt-top)" />
    {Array.from({ length: 16 }, (_, k) => <ellipse key={k} cx={((k * 53) % W) + 8} cy={GROUND + 15 + ((k * 17) % 38)} rx={3 + (k % 3)} ry={2} fill="var(--cut-stone)" />)}
  </g>
}

/** A value chip over a piece: sun when it's yours (above 0), purple when it's Ip's. */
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
