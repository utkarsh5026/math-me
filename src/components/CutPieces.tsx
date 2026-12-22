import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PALETTE } from './ui'
import { formatValue, GROUND, H, has, W, type Drawing, type Who } from '../lib/cut'

/**
 * Cut's board in the Candy look: striped candy canes standing on a cake with
 * pink frosting, gumdrops where sticks meet. Yours are sun yellow, Pi's
 * purple. Hover or focus one of your canes and everything that would fall
 * with it lifts; Pi's cane wobbles and lights up before Pi cuts it. Cut canes
 * hop and tumble off the cake (with reduced motion they fade). Shared by the
 * game and its How to play (CutHowTo.tsx).
 */

const FACE: Record<Who, readonly [string, string]> = { you: [PALETTE.sun[0], PALETTE.sun[1]], pi: [PALETTE.violet[0], PALETTE.violet[1]] }
const RING: Record<Who, string> = { you: PALETTE.sun[0], pi: PALETTE.violet[0] }

export type Falling = { key: number; mask: number }
export type Label = { piece: number; v: number }

type Props = {
  d: Drawing
  /** The sticks standing. */
  mask: number
  /** Sticks on their way off the cake. */
  falling?: Falling[]
  /** Sticks lifted together: what a cut would bring down. */
  lit?: number
  litWho?: Who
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
  /** How to play: where the ghost hand points for stick i. */
  anchor?: (i: number) => ((el: HTMLElement | null) => void) | undefined
}

const mid = (d: Drawing, i: number) => {
  const s = d.sticks[i], a = d.nodes[s.a], b = d.nodes[s.b]
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }
}
const line = (d: Drawing, i: number) => {
  const s = d.sticks[i], a = d.nodes[s.a], b = d.nodes[s.b]
  return `M${a.x} ${a.y}L${b.x} ${b.y}`
}

export function CutBoard({ d, mask, falling = [], lit = 0, litWho = 'you', aiming = null, coach = null, onTap, onHover, labels = [], still = false, anchor }: Props) {
  const reduce = useReducedMotion() || still
  // A gumdrop wherever a standing stick ends above the ground; it lifts when every stick at it would fall.
  const joints = d.nodes.flatMap((n, k) => {
    if (n.ground) return []
    const at = d.sticks.flatMap((s, i) => (has(mask, i) && (s.a === k || s.b === k) ? [i] : []))
    return at.length ? [{ k, lifted: at.every(i => has(lit, i)) }] : []
  })
  return (
    <div className="relative overflow-hidden rounded-2xl bg-soft">
      <svg viewBox={`0 0 ${W} ${H}`} className="block w-full touch-manipulation select-none" role="group" aria-label="The drawing on the cake">
        <Cake />
        {d.sticks.map((s, i) => has(mask, i) && (
          <Cane key={i} d={d} i={i} lit={has(lit, i) ? litWho : null} aimed={aiming === i} coached={coach === i} reduce={reduce}
            mine={!!onTap && s.who === 'you'} onTap={() => onTap?.(i)} onHover={on => onHover?.(on ? i : null)} />
        ))}
        {joints.map(({ k, lifted }) => {
          const p = d.nodes[k]
          return (
            <motion.g key={k} animate={{ y: lifted ? -4 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }} style={{ pointerEvents: 'none' }}>
              <circle cx={p.x} cy={p.y + 2} r={9} fill={PALETTE.pink[1]} />
              <circle cx={p.x} cy={p.y} r={9} fill={PALETTE.pink[0]} />
              <circle cx={p.x - 3} cy={p.y - 3} r={2.5} fill="#fff" fillOpacity={0.7} />
            </motion.g>
          )
        })}
        <AnimatePresence>
          {falling.map(f => <Tumble key={f.key} d={d} mask={f.mask} reduce={reduce} />)}
        </AnimatePresence>
        {labels.map(l => <Chip key={l.piece} d={d} piece={l.piece} v={l.v} />)}
      </svg>
      {anchor && d.sticks.map((_, i) => {
        const m = mid(d, i)
        return <span key={i} ref={anchor(i)} className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(m.x / W) * 100}%`, top: `${(m.y / H) * 100}%` }} />
      })}
    </div>
  )
}

/** One candy cane: a darker side for depth, the face, white stripes and a shine. */
function CaneBody({ d, i }: { d: Drawing; i: number }) {
  const [face, side] = FACE[d.sticks[i].who], path = line(d, i)
  return <>
    <path d={path} stroke={side} strokeWidth={15} strokeLinecap="round" transform="translate(0 3)" />
    <path d={path} stroke={face} strokeWidth={14} strokeLinecap="round" />
    <path d={path} stroke="#ffffff" strokeOpacity={0.75} strokeWidth={14} strokeDasharray="5 9" />
    <path d={path} stroke="#ffffff" strokeOpacity={0.45} strokeWidth={3} strokeLinecap="round" transform="translate(-3 -2)" />
  </>
}

function Cane({ d, i, lit, aimed, coached, mine, reduce, onTap, onHover }: {
  d: Drawing; i: number; lit: Who | null; aimed: boolean; coached: boolean; mine: boolean; reduce: boolean; onTap: () => void; onHover: (on: boolean) => void
}) {
  const path = line(d, i), m = mid(d, i)
  return (
    <motion.g role={mine ? 'button' : undefined} tabIndex={mine ? 0 : undefined} aria-label={mine ? `Cut your cane ${i + 1}` : undefined}
      onClick={mine ? onTap : undefined} onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)} onFocus={() => onHover(true)} onBlur={() => onHover(false)}
      onKeyDown={ev => { if (mine && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); onTap() } }}
      animate={{ y: lit ? -4 : 0, rotate: aimed && !reduce ? [0, -3, 3, 0] : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }}
      className="outline-none focus-visible:[filter:drop-shadow(0_0_4px_var(--color-ink))]"
      style={{ cursor: mine ? 'pointer' : 'default', transformBox: 'fill-box', transformOrigin: 'center' }}>
      {lit && <path d={path} stroke={RING[lit]} strokeOpacity={0.45} strokeWidth={24} strokeLinecap="round" />}
      {coached && (
        <motion.path d={path} stroke={PALETTE.mint[0]} strokeWidth={26} strokeLinecap="round"
          animate={reduce ? { strokeOpacity: 0.6 } : { strokeOpacity: [0.25, 0.75, 0.25] }} transition={reduce ? undefined : { duration: 0.9, repeat: Infinity }} />
      )}
      <CaneBody d={d} i={i} />
      {/* A wide band nobody sees, so a finger can hit a cane. */}
      <path d={path} stroke="transparent" strokeWidth={30} strokeLinecap="round" />
      {aimed && <circle cx={m.x} cy={m.y} r={7} fill={PALETTE.violet[0]} stroke="#fff" strokeWidth={2} />}
    </motion.g>
  )
}

/** Cut canes hop and tumble off the cake with a spin; with reduced motion they fade. */
function Tumble({ d, mask, reduce }: { d: Drawing; mask: number; reduce: boolean }) {
  const idx = d.sticks.flatMap((_, i) => (has(mask, i) ? [i] : []))
  const spin = (idx[0] % 2 ? 1 : -1) * 28
  return (
    <motion.g initial={{ y: 0, rotate: 0, opacity: 1 }} exit={{ opacity: 0 }}
      animate={reduce ? { opacity: 0 } : { y: [0, -10, H + 40], rotate: [0, spin * 0.2, spin], opacity: [1, 1, 0.9] }}
      transition={reduce ? { duration: 0.3 } : { duration: 0.85, ease: 'easeIn' as const, times: [0, 0.18, 1] }}
      style={{ pointerEvents: 'none', transformBox: 'fill-box', transformOrigin: 'center' }}>
      {idx.map(i => <CaneBody key={i} d={d} i={i} />)}
    </motion.g>
  )
}

/** The cake: a sponge with a pink frosting top that drips a little, and sprinkles. */
function Cake() {
  return <g>
    <rect x={0} y={GROUND} width={W} height={H - GROUND} fill={PALETTE.sun[0]} />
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
