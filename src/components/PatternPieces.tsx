import { useMemo, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { rcOf, tuneOrder, type Pattern } from '../lib/pattern'

/**
 * Pattern's pieces, shared by the game (src/pages/Pattern.tsx) and its How to
 * play sheet: the light-up music pad and the line that shows the hidden shape.
 *
 * Every row of pads has its own candy colour. A pad sits dim until it lights:
 * then it glows and plays its note, and the pattern lights in tune order (left
 * to right), so you can hear it as well as see it. A pad you find lights again;
 * a wrong one goes coral and shakes; after a miss the pads you didn't find get
 * a dashed ring. After a clear or a miss, the shape the pattern hid is drawn on
 * top: a mirror line, the turn's centre, the knight's path, or a box round each
 * copy of a repeated shape.
 */

/** One candy colour per row. */
export const ROW_TONES: Tone[] = ['pink', 'orange', 'sun', 'lime', 'mint', 'sky', 'lilac', 'coral', 'violet']
/** Time between two pads lighting in the tune, in ms. */
export const NOTE_GAP = 90

export type PadState = 'off' | 'lit' | 'found' | 'missed' | 'wrong'

/** What a pad shows: lit while the pattern is up, found once tapped, wrong for the bad tap, missed for pads not found after a miss. */
export function padState(x: number, p: { cells: readonly number[]; lit: boolean; found: readonly number[]; wrong: number | null; missed: boolean }): PadState {
  if (x === p.wrong) return 'wrong'
  if (p.found.includes(x)) return 'found'
  if (!p.cells.includes(x)) return 'off'
  return p.lit ? 'lit' : p.missed ? 'missed' : 'off'
}

const shake = { x: [0, -5, 5, -3, 3, 0], transition: { duration: 0.36 } }

/**
 * The pad. `lit` shows the pattern; `found` lights the pads tapped so far;
 * `wrong` and `missed` show how a run ended; `cheer` bounces the found pads in
 * tune order (a clear); `shape` draws the hidden shape on top. Taps go to
 * `onTap` only while `active`.
 */
export function PadBoard({ pat, lit = false, found = [], wrong = null, missed = false, cheer = false, shape = false, active = false, onTap, still = false, aim, children }: {
  pat: Pattern; lit?: boolean; found?: readonly number[]; wrong?: number | null; missed?: boolean; cheer?: boolean; shape?: boolean
  active?: boolean; onTap?: (x: number) => void; still?: boolean; aim?: (x: number) => ((el: HTMLElement | null) => void) | undefined; children?: ReactNode
}) {
  const reduce = !!useReducedMotion() || still
  const n = pat.n
  const order = useMemo(() => tuneOrder(pat), [pat])
  const label = lit ? `Pattern showing: ${pat.cells.length} lit pads` : active ? `Tap the ${pat.cells.length} pads that lit, ${found.length} found` : `${n} by ${n} pads`
  return (
    <div className="rounded-3xl p-3" style={{ background: '#2a1f5c', boxShadow: '0 5px 0 #1a1240' }}>
      <div className="relative mx-auto aspect-square w-full max-w-[360px]" role="group" aria-label={label}>
        <div className="absolute inset-0 grid" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
          {Array.from({ length: n * n }, (_, x) => {
            const s = padState(x, { cells: pat.cells, lit, found, wrong, missed }), [r, c] = rcOf(x, n)
            const [face, side] = s === 'wrong' ? PALETTE.coral : PALETTE[ROW_TONES[r % ROW_TONES.length]]
            const on = s === 'lit' || s === 'found'
            return (
              <div key={x} className="p-[6%]">
                <motion.button type="button" ref={aim?.(x)} aria-label={`Row ${r + 1}, column ${c + 1}${s === 'found' ? ', found' : ''}`}
                  disabled={!active} onClick={() => onTap?.(x)} tabIndex={active ? 0 : -1}
                  className="relative h-full w-full rounded-[18%] outline-offset-2 disabled:cursor-default"
                  initial={false}
                  animate={s === 'wrong' && !reduce ? { ...shake, opacity: 1, scale: 1 }
                    : cheer && s === 'found' && !reduce ? { scale: [1, 1.14, 1], opacity: 1, transition: { delay: order.indexOf(x) * 0.05, duration: 0.3 } }
                    : { opacity: on || s === 'wrong' ? 1 : s === 'missed' ? 0.55 : 0.28, scale: 1 }}
                  whileTap={active && !reduce ? { scale: 0.9, opacity: 1 } : undefined}
                  transition={{ duration: 0.12, delay: s === 'lit' && !reduce ? order.indexOf(x) * (NOTE_GAP / 1000) : 0 }}
                  style={{ background: face, boxShadow: on ? `0 4px 0 ${side}, 0 0 22px ${face}` : `0 4px 0 ${side}` }}>
                  {on && <span aria-hidden className="absolute inset-[18%] rounded-[30%] bg-white/45 blur-[3px]" />}
                  {s === 'missed' && <span aria-hidden className="absolute inset-[6%] rounded-[18%] border-[3px] border-dashed border-white" />}
                </motion.button>
              </div>
            )
          })}
        </div>
        {shape && <ShapeLine pat={pat} still={reduce} />}
        {children}
      </div>
    </div>
  )
}

/**
 * The shape a pattern hid, drawn in grid units (each pad is 1×1): a dashed
 * mirror line, the turn's centre with an arrow and spokes to each pad, the
 * knight's path, or a dashed box round each copy of the repeated shape.
 * Nothing for a random pattern.
 */
export function ShapeLine({ pat, still = false, color = '#ffffff' }: { pat: Pattern; still?: boolean; color?: string }) {
  const { n, shape } = pat
  const draw = (delay = 0.25) => (still ? {} : { initial: { pathLength: 0, opacity: 0 }, animate: { pathLength: 1, opacity: 1 }, transition: { duration: 0.55, delay, ease: 'easeOut' as const } })
  const ctr = (i: number) => { const [r, c] = rcOf(i, n); return [c + 0.5, r + 0.5] as const }
  const stroke = { stroke: color, strokeWidth: 0.09, strokeLinecap: 'round' as const, fill: 'none' }
  if (shape.k === 'random') return null
  return (
    <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 ${n} ${n}`}>
      {shape.k === 'mirror' && (() => {
        const [x1, y1, x2, y2] = shape.axis === 'v' ? [n / 2, 0.1, n / 2, n - 0.1] : shape.axis === 'h' ? [0.1, n / 2, n - 0.1, n / 2] : shape.axis === 'd' ? [0.1, 0.1, n - 0.1, n - 0.1] : [n - 0.1, 0.1, 0.1, n - 0.1]
        return <motion.line x1={x1} y1={y1} x2={x2} y2={y2} {...stroke} strokeDasharray="0.25 0.18" {...draw()} />
      })()}
      {shape.k === 'turn' && <>
        {pat.cells.map(i => { const [x, y] = ctr(i); return <motion.line key={i} x1={n / 2} y1={n / 2} x2={x} y2={y} stroke={color} strokeWidth={0.035} strokeDasharray="0.08 0.1" {...draw()} /> })}
        <motion.circle cx={n / 2} cy={n / 2} r={0.14} fill={color} initial={still ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 }} />
        <motion.path d={`M ${n / 2 + 0.9} ${n / 2} A 0.9 0.9 0 1 1 ${n / 2} ${n / 2 - 0.9}`} {...stroke} {...draw()} />
        <motion.path d={`M ${n / 2 - 0.15} ${n / 2 - 1.1} L ${n / 2} ${n / 2 - 0.9} L ${n / 2 - 0.2} ${n / 2 - 0.72}`} {...stroke} {...draw()} />
      </>}
      {shape.k === 'knight' && <motion.polyline points={shape.path.map(i => ctr(i).join(',')).join(' ')} {...stroke} strokeLinejoin="round" {...draw()} />}
      {shape.k === 'repeat' && shape.copies.map((cp, j) => {
        const rs = cp.map(i => rcOf(i, n)[0]), cs = cp.map(i => rcOf(i, n)[1])
        const x = Math.min(...cs) + 0.04, y = Math.min(...rs) + 0.04, w = Math.max(...cs) - Math.min(...cs) + 0.92, h = Math.max(...rs) - Math.min(...rs) + 0.92
        return <motion.rect key={j} x={x} y={y} width={w} height={h} rx={0.22} {...stroke} strokeWidth={0.07} strokeDasharray="0.2 0.14" {...draw(0.25 + j * 0.15)} />
      })}
    </svg>
  )
}
