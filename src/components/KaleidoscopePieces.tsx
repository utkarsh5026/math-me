import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { angleOf, copies as copiesOf, isFlip, isMirror, stepOf, symmetry, type Copy, type El, type PieceId, type Sides } from '../lib/kaleidoscope'

/**
 * Kaleidoscope's pieces in the Stained glass look: jewel glass held in dark
 * lead. The window (square or hexagon) is cut into 2n wedges; the tile is a
 * pink leaf, a gold dot and a blue diamond, placed so it never looks like its
 * own mirror image. New copies fold over the mirror that made them, or swing
 * round the centre for a turn.
 */

export const LEAD = '#14102b'
export const GLASS = '#2a1f5c'
const PANE = 'rgba(201,184,255,.16)'
const GLINT = '#ffffff'
const BAD = '#ff6b6b'
const GOOD = '#22c493'

/** A turn by k steps, or the mirror whose line is at k·180/n degrees, as an SVG transform. */
export function elTransform(n: Sides, e: El) {
  return e < n ? `rotate(${(e * 360) / n})` : `rotate(${((e - n) * 360) / n}) scale(1 -1)`
}
const tanOf = (n: Sides) => Math.tan(Math.PI / n)
/** The tile's own wedge: from the centre, between the line at 0° and the line at 180/n degrees. */
const wedge = (n: Sides) => `0,0 1,0 1,${tanOf(n).toFixed(4)}`
/** The window's outline: a regular n-gon whose edges sit 1 from the centre. */
function outline(n: Sides) {
  const R = 1 / Math.cos(Math.PI / n)
  return Array.from({ length: n }, (_, k) => { const a = ((2 * k + 1) * Math.PI) / n; return `${(R * Math.cos(a)).toFixed(4)},${(R * Math.sin(a)).toFixed(4)}` }).join(' ')
}

/** The tile: a leaf, a dot and a diamond, squeezed into a narrower wedge on the hexagon. */
export function Tile({ n, ghost }: { n: Sides; ghost?: boolean }) {
  const p = ghost
    ? { fill: 'none', stroke: '#f1ecff', strokeWidth: 0.02, strokeDasharray: '0.04 0.03', opacity: 0.6 }
    : { stroke: LEAD, strokeWidth: 0.025 }
  return <g transform={`scale(1 ${tanOf(n).toFixed(4)})`}>
    <path d="M 0.26 0.07 Q 0.55 0.0 0.84 0.1 Q 0.56 0.27 0.26 0.07 Z" fill={ghost ? 'none' : '#ff8fb8'} {...p} />
    <circle cx={0.88} cy={0.5} r={0.09} fill={ghost ? 'none' : '#ffc83d'} {...p} />
    <path d="M 0.56 0.36 L 0.7 0.42 L 0.66 0.6 L 0.52 0.48 Z" fill={ghost ? 'none' : '#6fd3ff'} {...p} />
  </g>
}

/** Progress 0..1 on requestAnimationFrame, starting after `delay` seconds (−1 before it starts). Read on mount only. */
function useTween(on: boolean, delay: number, dur: number) {
  const [p, setP] = useState(on ? -1 : 1)
  const args = useRef({ on, delay, dur })
  useEffect(() => {
    const { on, delay, dur } = args.current
    if (!on) return
    let raf = 0
    const t0 = performance.now() + delay * 1000
    const loop = (now: number) => { const x = (now - t0) / (dur * 1000); setP(x < 0 ? -1 : Math.min(1, x)); if (x < 1) raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])
  return p
}
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/** One copy arriving: folding over its mirror from the copy it came from, or swinging round the centre for a turn. */
function CopyArt({ n, c, fresh, delay, still }: { n: Sides; c: Copy; fresh: boolean; delay: number; still: boolean }) {
  const p = useTween(fresh && !still && !!c.via, delay, 0.34)
  const fade = useTween(fresh && still, delay, 0.2)
  if (p < 0 || fade < 0) return null
  let transform = elTransform(n, c.e)
  if (p < 1 && c.via) {
    const a = angleOf(n, c.via), e = ease(p)
    transform = isMirror(c.via)
      ? `rotate(${a}) scale(1 ${1 - 2 * e}) rotate(${-a}) ${elTransform(n, c.from)}`
      : `rotate(${a * e}) ${elTransform(n, c.from)}`
  }
  return <g transform={transform} opacity={fade}><Tile n={n} /></g>
}

/** A piece drawn at the centre: a mirror's line across the window, or a turn pin's curved arrow (size scales it). */
export function PieceIcon({ n, p, color, size = 1 }: { n: Sides; p: PieceId; color: string; size?: number }) {
  if (isMirror(p)) {
    const r = (angleOf(n, p) * Math.PI) / 180, L = 1.2 * size
    return <line x1={-L * Math.cos(r)} y1={-L * Math.sin(r)} x2={L * Math.cos(r)} y2={L * Math.sin(r)} stroke={color} strokeWidth={0.06 * size} strokeLinecap="round" />
  }
  const R = 0.2 * size, er = (angleOf(n, p) * Math.PI) / 180, ex = R * Math.cos(er), ey = R * Math.sin(er), big = angleOf(n, p) > 180 ? 1 : 0
  // The arrow head points along the turn at its end.
  const tx = -Math.sin(er), ty = Math.cos(er), h = 0.08 * size
  return <g>
    <path d={`M ${R} 0 A ${R} ${R} 0 ${big} 1 ${ex.toFixed(3)} ${ey.toFixed(3)}`} fill="none" stroke={color} strokeWidth={0.05 * size} strokeLinecap="round" />
    <path d={`M ${(ex - h * tx + h * 0.6 * Math.cos(er)).toFixed(3)} ${(ey - h * ty + h * 0.6 * Math.sin(er)).toFixed(3)} L ${ex.toFixed(3)} ${ey.toFixed(3)} L ${(ex - h * tx - h * 0.6 * Math.cos(er)).toFixed(3)} ${(ey - h * ty - h * 0.6 * Math.sin(er)).toFixed(3)}`}
      fill="none" stroke={color} strokeWidth={0.05 * size} strokeLinecap="round" strokeLinejoin="round" />
    <circle r={0.05 * size} fill={color} />
  </g>
}

/** The pieces' copies on screen: which ones are new since the last change, and when each lands. */
export function useArrivals(n: Sides, placed: readonly PieceId[], still: boolean) {
  const copies = useMemo(() => copiesOf(n, placed), [n, placed])
  const prev = useRef(new Set<El>([0]))
  const arrivals = useMemo(() => {
    const fresh = new Set(copies.filter(c => !prev.current.has(c.e)).map(c => c.e))
    const d0 = Math.min(...copies.filter(c => fresh.has(c.e)).map(c => c.depth))
    const delays = new Map(copies.filter(c => fresh.has(c.e)).map(c => [c.e, still ? 0 : (c.depth - d0) * 0.3]))
    return { copies, fresh, delays }
  }, [copies, still])
  useEffect(() => { prev.current = new Set(copies.map(c => c.e)) }, [copies])
  return arrivals
}

export interface WindowProps {
  n: Sides
  copies: readonly Copy[]
  /** New copies (they animate in) and their delays in seconds. */
  fresh?: ReadonlySet<El>
  delays?: ReadonlyMap<El, number>
  placed: readonly PieceId[]
  /** The target: copies it lacks show red, copies it still needs show as dashed ghosts. Leave out on the target card. */
  target?: readonly El[]
  /** After a match, draw every mirror line in the pattern and how many ways it turns onto itself. */
  reveal?: boolean
  still?: boolean
  label: string
}

/** The stained-glass window: lead lines between the 2n panes, the copies, laid pieces, and the reveal. */
export function Window({ n, copies, fresh, delays, placed, target, reveal, still, label }: WindowProps) {
  const reduce = !!useReducedMotion() || !!still
  const clip = `k${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const want = new Set(target ?? copies.map(c => c.e)), have = new Set(copies.map(c => c.e))
  const all = useMemo(() => copiesOf(n, ['m0', 'm1']), [n])
  const sym = symmetry(n, copies.map(c => c.e))
  const R = 1 / Math.cos(Math.PI / n)
  return (
    <svg viewBox={`${-R - 0.08} ${-R - 0.08} ${2 * R + 0.16} ${2 * R + 0.16}`} className="block w-full select-none" style={{ aspectRatio: '1' }} role="img" aria-label={label}>
      <defs><clipPath id={clip}><polygon points={outline(n)} /></clipPath></defs>
      <polygon points={outline(n)} fill={GLASS} stroke={LEAD} strokeWidth={0.1} strokeLinejoin="round" />
      <g clipPath={`url(#${clip})`}>
        {all.map(c => <polygon key={c.e} points={wedge(n)} transform={elTransform(n, c.e)} fill={PANE} stroke={LEAD} strokeWidth={0.035} strokeLinejoin="round" />)}
        {target && copies.filter(c => !want.has(c.e)).map(c => <polygon key={`x${c.e}`} points={wedge(n)} transform={elTransform(n, c.e)} fill={BAD} opacity={0.45} />)}
        {target && target.filter(e => !have.has(e)).map(e => <g key={`g${e}`} transform={elTransform(n, e)}><Tile n={n} ghost /></g>)}
        {copies.map(c => <CopyArt key={c.e} n={n} c={c} fresh={!!fresh?.has(c.e)} delay={delays?.get(c.e) ?? 0} still={reduce} />)}
        {placed.filter(isMirror).map(p => (
          <motion.g key={p} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: reduce ? 0.8 : [0, 1, 0.8] }} transition={{ duration: 0.4 }}>
            <PieceIcon n={n} p={p} color={GLINT} size={R} />
          </motion.g>
        ))}
        {reveal && sym.mirrors.map((p, i) => (
          <motion.g key={`r${p}`} initial={reduce ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: reduce ? 0 : 0.5 + i * 0.12 }} strokeDasharray="0.07 0.05">
            <PieceIcon n={n} p={p} color={GOOD} size={R} />
          </motion.g>
        ))}
      </g>
      {placed.filter(p => !isMirror(p)).map((p, i) => (
        <motion.g key={p} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
          <g transform={`translate(${i * 0.07} ${i * 0.07})`}>
            <circle r={0.3} fill={LEAD} stroke={GLINT} strokeWidth={0.03} />
            <PieceIcon n={n} p={p} color={GLINT} size={1.1} />
          </g>
        </motion.g>
      ))}
      {reveal && (
        <motion.g initial={reduce ? false : { scale: 0 }} animate={{ scale: reduce ? 1 : [0, 1.25, 1] }} transition={{ delay: reduce ? 0 : 0.5 + sym.mirrors.length * 0.12, duration: 0.35 }}>
          <circle r={0.22} fill={GOOD} stroke="#138a66" strokeWidth={0.03} />
          <text y={0.08} textAnchor="middle" fontSize={0.2} fontWeight={800} fill="#0b3d2e" className="font-display">×{sym.turns}</text>
        </motion.g>
      )}
    </svg>
  )
}

/** The target card: the pattern to rebuild, small, with how many panes it has and how many are flipped. */
export function TargetCard({ n, target, matched }: { n: Sides; target: readonly El[]; matched: boolean }) {
  const copies = useMemo(() => target.map(e => ({ e, from: e, via: null, depth: 0 })), [target])
  return (
    <motion.div animate={matched ? { scale: [1, 1.1, 1] } : {}} className="w-24 shrink-0 rounded-2xl p-1.5"
      style={{ background: matched ? GOOD : 'var(--color-card)', boxShadow: `0 4px 0 ${matched ? '#138a66' : 'var(--color-side)'}` }}>
      <Window n={n} copies={copies} placed={[]} still label={`Target: ${target.length} panes, ${target.filter(e => isFlip(n, e)).length} flipped`} />
      <div className="text-center font-display text-xs font-bold" style={{ color: matched ? '#0b3d2e' : 'var(--color-muted)' }}>Target</div>
    </motion.div>
  )
}

/** The tray: one button per piece the board offers. Pressed pieces are on the window. */
export function Tray({ n, tray, placed, onToggle, mark, glow, disabled, aim }: {
  n: Sides; tray: readonly PieceId[]; placed: readonly PieceId[]; onToggle: (p: PieceId) => void
  /** After a right "Can't be done": which pieces fit the target (green) and which don't (crossed). */
  mark?: (p: PieceId) => 'fit' | 'misfit' | undefined
  /** The piece a hint points at. */
  glow?: PieceId | null
  disabled?: boolean
  aim?: (p: PieceId) => ((el: HTMLElement | null) => void) | undefined
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${Math.min(tray.length, 6)}, minmax(0, 1fr))` }}>
      {tray.map(p => {
        const on = placed.includes(p), m = mark?.(p)
        const face = m === 'fit' ? GOOD : m === 'misfit' ? 'var(--color-soft)' : on ? '#7b61ff' : 'var(--color-card)'
        const side = m === 'fit' ? '#138a66' : on && !m ? '#4a2fc4' : 'var(--color-side)'
        return (
          <motion.button key={p} ref={aim?.(p)} type="button" disabled={disabled} onClick={() => onToggle(p)} whileTap={{ scale: 0.9 }} aria-pressed={on}
            aria-label={isMirror(p) ? `Mirror at ${angleOf(n, p)} degrees` : `Turn by ${angleOf(n, p)} degrees`}
            animate={glow === p ? { y: [0, -4, 0] } : { y: 0 }} transition={glow === p ? { repeat: Infinity, duration: 0.9 } : { duration: 0.2 }}
            className="relative flex aspect-square items-center justify-center rounded-2xl"
            style={{ background: face, boxShadow: `0 4px 0 ${side}`, outline: glow === p ? '3px solid #ffc83d' : 'none' }}>
            <svg viewBox="-0.6 -0.6 1.2 1.2" className="h-3/4 w-3/4">
              <PieceIcon n={n} p={p} color={on && !m ? '#ffffff' : 'var(--color-ink)'} size={isMirror(p) ? 0.42 : 1.8} />
            </svg>
            {!isMirror(p) && <span className="num absolute bottom-0.5 right-1.5 text-[10px] font-extrabold" style={{ color: on && !m ? '#fff' : 'var(--color-muted)' }}>{stepOf(p) * 2 === n ? '½' : `1/${n / stepOf(p)}`}</span>}
            {m === 'misfit' && <svg viewBox="0 0 10 10" className="absolute inset-2 opacity-70"><path d="M1 1 L9 9 M9 1 L1 9" stroke={BAD} strokeWidth={1.2} strokeLinecap="round" /></svg>}
          </motion.button>
        )
      })}
    </div>
  )
}
