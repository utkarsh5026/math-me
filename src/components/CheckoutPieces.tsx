import { useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Card } from './ui'
import { centre, FINISH, hitAt, ORDER, proof, R, ringBand, TWO, TWO_MAX, type Dart } from '../lib/checkout'

/**
 * Checkout's pieces, shared by the page and its How to play: the candy
 * dartboard, the tray of the visit's three darts, and the proof card for a
 * score with no checkout. The rules behind them are in src/lib/checkout.ts.
 */

/** A dart on the board: what it scored and where it stuck (board units). */
export interface Thrown { d: Dart; x: number; y: number }

const rad = (deg: number) => (deg * Math.PI) / 180
const pt = (r: number, deg: number) => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))]
function sector(r1: number, r2: number, a1: number, a2: number) {
  const [x1, y1] = pt(r2, a1), [x2, y2] = pt(r2, a2), [x3, y3] = pt(r1, a2), [x4, y4] = pt(r1, a1)
  return `M${x1} ${y1}A${r2} ${r2} 0 0 1 ${x2} ${y2}L${x3} ${y3}A${r1} ${r1} 0 0 0 ${x4} ${y4}Z`
}

/** Singles alternate card white and lilac; trebles and doubles alternate coral and mint. */
const FACE = ['var(--color-card)', '#c9b8ff']
const BAND = ['#ff6b6b', '#22c493']
/** The board is drawn in a box 2 × edge wide and 6 units taller, for its shadow. */
const W = R.edge * 2, H = R.edge * 2 + 6

/** Where a board point sits in the drawn box, in percent: for things laid over the board. */
export const pctOf = (x: number, y: number) => ({ left: `${((x + R.edge) / W) * 100}%`, top: `${((y + R.edge) / H) * 100}%` })

/** The lit segment for a dart: yellow, like a highlighter. */
function Lit({ d, inner }: { d: Dart; inner: boolean }) {
  if (d.n === 25) return <circle r={d.ring === 'D' ? R.bull : R.outer} fill="#ffc83d" fillOpacity={0.6} stroke="#d99a00" strokeWidth={2} />
  const c = centre(ORDER.indexOf(d.n)), [a, b] = ringBand(d.ring, inner)
  return <path d={sector(a, b, c - 9, c + 9)} fill="#ffc83d" fillOpacity={0.75} stroke="#d99a00" strokeWidth={2} />
}

/**
 * The dartboard. Press to aim (the segment lights up and a label shows its
 * score), slide to adjust, let go to throw. `marks` lays invisible spots over
 * segments for How to play's hand to point at; `lit` lights a segment.
 */
export function Board({ thrown, onThrow, disabled, small, still, lit, marks }: {
  thrown: readonly Thrown[]; onThrow?: (t: Thrown) => void; disabled?: boolean; small?: boolean; still?: boolean
  lit?: Dart | null; marks?: { key: string; x: number; y: number; ref: (el: HTMLElement | null) => void }[]
}) {
  const reduce = useReducedMotion() || still
  const svg = useRef<SVGSVGElement>(null)
  const [aim, setAim] = useState<{ d: Dart; inner: boolean } | null>(null)
  const live = !!onThrow && !disabled

  const at = (e: PointerEvent<SVGSVGElement>) => {
    const b = svg.current!.getBoundingClientRect()
    const x = ((e.clientX - b.left) / b.width) * W - R.edge, y = ((e.clientY - b.top) / b.height) * H - R.edge
    const h = hitAt(x, y)
    return h ? { ...h, x, y } : null
  }
  const down = (e: PointerEvent<SVGSVGElement>) => { if (!live) return; e.currentTarget.setPointerCapture?.(e.pointerId); setAim(at(e)) }
  const move = (e: PointerEvent<SVGSVGElement>) => { if (live && aim) setAim(at(e)) }
  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (!live || !aim) return
    const h = at(e)
    setAim(null)
    if (h) onThrow!({ d: h.d, x: h.x, y: h.y })
  }
  const shown = aim ?? (lit ? { d: lit, inner: false } : null)

  return (
    <div className={`relative mx-auto w-full ${small ? 'max-w-[230px]' : 'max-w-[340px]'}`}>
      <AnimatePresence>
        {aim && (
          <motion.div key="aim" initial={{ opacity: 0, y: 6, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }}
            transition={{ type: 'spring', stiffness: 700, damping: 30 }} aria-live="polite"
            className="pointer-events-none absolute -top-3 left-1/2 z-10 -translate-x-1/2 rounded-2xl bg-sun px-3 py-1 font-display text-lg font-bold text-deep shadow-[0_4px_0_#d99a00]">
            <span className="num">{aim.d.label}</span> <span className="text-sm opacity-70">· {aim.d.v}</span>
          </motion.div>
        )}
      </AnimatePresence>
      <svg ref={svg} viewBox={`${-R.edge} ${-R.edge} ${W} ${H}`} className={`w-full select-none ${live ? 'cursor-crosshair touch-none' : ''}`}
        role="img" aria-label="Dartboard" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setAim(null)}>
        <circle cy={6} r={R.edge} fill="#2a1f5c" />
        <circle r={R.edge} fill="#4a2fc4" />
        {ORDER.map((n, i) => {
          const c = centre(i), a1 = c - 9, a2 = c + 9
          const [tx, ty] = pt(R.num, c)
          return <g key={n}>
            <path d={sector(R.outer, R.tIn, a1, a2)} fill={FACE[i % 2]} />
            <path d={sector(R.tIn, R.tOut, a1, a2)} fill={BAND[i % 2]} />
            <path d={sector(R.tOut, R.dIn, a1, a2)} fill={FACE[i % 2]} />
            <path d={sector(R.dIn, R.dOut, a1, a2)} fill={BAND[i % 2]} />
            <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" className="font-display" fontWeight={700} fontSize={11} fill="#fff">{n}</text>
          </g>
        })}
        {ORDER.map((_, i) => { const [x1, y1] = pt(R.outer, centre(i) - 9), [x2, y2] = pt(R.dOut, centre(i) - 9); return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#2a1f5c" strokeOpacity={0.25} strokeWidth={0.6} /> })}
        <circle r={R.outer} fill="#22c493" />
        <circle r={R.bull} fill="#ff6b6b" />
        {shown && <Lit d={shown.d} inner={shown.inner} />}
        {thrown.map((t, i) => (
          <motion.g key={i} initial={reduce ? { opacity: 1, x: t.x, y: t.y } : { opacity: 0, x: t.x + 22, y: t.y - 22 }} animate={{ opacity: 1, x: t.x, y: t.y }}
            transition={{ type: 'spring', stiffness: 700, damping: 30 }}>
            <path d="M0 0L9 -9M6 -9L11 -14M9 -6L14 -11" stroke="#2a1f5c" strokeWidth={2} strokeLinecap="round" />
            <path d="M9 -9L10 -16L13 -12L16 -10L9 -9Z" fill="#ffc83d" stroke="#2a1f5c" strokeWidth={0.8} />
            <circle r={3.2} fill="#fff" stroke="#2a1f5c" strokeWidth={1.6} />
          </motion.g>
        ))}
      </svg>
      {marks?.map(m => <span key={m.key} ref={m.ref} aria-hidden className="pointer-events-none absolute size-4 -translate-x-1/2 -translate-y-1/2" style={pctOf(m.x, m.y)} />)}
    </div>
  )
}

/** Three slots for the visit's darts: each shows its name and what it took off. */
export function Tray({ darts }: { darts: readonly Dart[] }) {
  return (
    <div className="flex justify-center gap-2">
      {[0, 1, 2].map(i => {
        const d = darts[i]
        return (
          <div key={i} className={`grid h-12 w-[4.6rem] place-items-center rounded-2xl font-display font-bold ${d ? 'bg-card shadow-[0_4px_0_var(--color-side)]' : 'border-2 border-dashed border-line text-muted'}`}>
            <AnimatePresence mode="popLayout">
              {d
                ? <motion.div key={d.label + i} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }} className="text-center leading-none">
                    <div className={`num text-lg ${d.ring === 'D' ? 'text-mint-d' : d.ring === 'T' ? 'text-pink-d' : ''}`}>{d.label}</div>
                    <div className="num text-xs text-muted">−{d.v}</div>
                  </motion.div>
                : <span className="text-sm">·</span>}
            </AnimatePresence>
          </div>
        )
      })}
    </div>
  )
}

/**
 * The proof for a score with no checkout. The last dart must be a double, so
 * try each: most leave more than two darts can make (120); the one or two that
 * don't land in a gap on the strip of two-dart totals.
 */
export function ProofCard({ score, still, compact }: { score: number; still?: boolean; compact?: boolean }) {
  const reduce = useReducedMotion() || still
  const { close, far } = proof(score)
  const need = new Set(close.map(r => r.left))
  const strip = Array.from({ length: TWO_MAX - 99 }, (_, i) => 100 + i)
  const top = FINISH.reduce((a, b) => (b.v > a.v ? b : a))
  return (
    <Card className={compact ? '!p-3' : 'mt-3'}>
      <div className="text-[11px] font-extrabold tracking-widest text-mint-d">PROVED</div>
      <div className={`font-display font-bold ${compact ? 'text-lg' : 'text-2xl'}`}>{score} has no checkout</div>
      {!compact && <p className="mt-1 text-sm font-semibold text-body">The last dart has to be a double. Two darts before it make {TWO_MAX} at most (T20 T20), so only the biggest doubles are worth a look:</p>}
      <ul className="mt-2 grid gap-1 text-sm font-bold">
        {close.map(r => <li key={r.d.label}><span className="num text-mint-d">{r.d.label}</span> leaves <span className="num">{r.left}</span>, and no two darts add up to {r.left}.</li>)}
        {far && !compact && <li><span className="num text-mint-d">{far.d.label}</span> or less leaves <span className="num">{far.left}</span> or more: too much for two darts.</li>}
        {close.length === 0 && <li>Even the {top.label} leaves too much for two darts.</li>}
      </ul>
      <div className="mt-3 text-[11px] font-extrabold tracking-widest text-muted">WHAT TWO DARTS CAN MAKE, 100 TO {TWO_MAX}</div>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {strip.map((t, i) => {
          const ok = TWO.has(t), needed = need.has(t)
          return (
            <motion.div key={t} initial={reduce ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: reduce ? 0 : i * 0.035, type: 'spring', stiffness: 500, damping: 22 }}
              className={`num relative grid place-items-center rounded-xl text-sm font-bold ${compact ? 'h-7' : 'h-9'} ${ok ? 'bg-mint text-deep shadow-[0_3px_0_#138a66]' : 'bg-soft text-muted'}`}
              style={needed ? { outline: '3px solid #ff6b6b', outlineOffset: 1 } : undefined}>
              {t}
              {needed && <motion.span initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: reduce ? 0 : 0.9, type: 'spring', stiffness: 600, damping: 18 }}
                className="absolute -right-1 -top-1.5 grid size-4 place-items-center rounded-full bg-coral text-[10px] text-white">✕</motion.span>}
            </motion.div>
          )
        })}
      </div>
      {!compact && <p className="mt-2 text-xs font-bold text-muted">Green: totals two darts can make. Ringed: what {score} would need. They fall in the gaps.</p>}
    </Card>
  )
}
