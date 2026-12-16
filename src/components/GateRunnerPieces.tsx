import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { PALETTE, type Tone } from './ui'
import { canMove, label, type Board, type Gate as GateT, type OpKind, type State } from '../lib/gateRunner'

/**
 * Gate Runner's pieces, shared by the page and its How to play demo: the
 * candy gates, the crowd of little Pis, the boss wall, and the track that lays
 * them out (rows bottom to top, the wall at the top, the crowd standing in the
 * gap above the gate it just ran through).
 */

/** Gate colours: growing gates cool and bright, shrinking ones warm, n² pink. */
export const GATE_TONE: Record<OpKind, Tone> = { '+': 'sky', x: 'sun', '^': 'pink', '-': 'coral', '/': 'orange' }

export type GateLook = 'open' | 'locked' | 'passed' | 'taken' | 'ahead'
export type Kind = 'grow' | 'shrink' | 'square' | null
export type WallState = 'up' | 'broken' | 'held'

/** What a gate did to the crowd, for the sound and the crowd's animation. */
export const kindOf = (from: number, to: number, g: GateT): Kind => (to > from ? (g[0] === '^' ? 'square' : 'grow') : to < from ? 'shrink' : null)

/** A gate: a candy arch with its operation on it and a darker side, like the 3D buttons. Open gates bob gently. */
export function Gate({ gate, look, badge, onClick, w = 74, h = 48 }: { gate: GateT; look: GateLook; badge?: number; onClick?: () => void; w?: number; h?: number }) {
  const [face, side, text] = PALETTE[GATE_TONE[gate[0]]]
  const reduce = useReducedMotion()
  const open = look === 'open'
  return (
    <motion.button type="button" onClick={onClick} disabled={!open} tabIndex={open ? 0 : -1} aria-label={`Gate ${label(gate)}`}
      whileTap={open ? { y: 4, boxShadow: `0 1px 0 ${side}` } : undefined}
      animate={open && !reduce ? { y: [0, -2, 0] } : { y: 0 }}
      transition={open && !reduce ? { y: { repeat: Infinity, duration: 1.6, ease: 'easeInOut' } } : { type: 'spring', stiffness: 700, damping: 30 }}
      className="num relative grid place-items-center font-bold"
      style={{
        width: w, height: h, borderRadius: `${w / 2}px ${w / 2}px 14px 14px`, background: face, color: text, fontSize: Math.round(h * 0.46),
        boxShadow: `0 5px 0 ${side}`, opacity: look === 'locked' ? 0.3 : look === 'passed' ? 0.35 : 1,
        filter: look === 'locked' || look === 'passed' ? 'saturate(.5)' : undefined,
        outline: look === 'taken' ? '3px solid var(--color-ink)' : undefined, outlineOffset: 2,
      }}>
      <span className="absolute inset-x-2.5 bottom-0 top-2.5 rounded-t-full" style={{ background: 'rgba(255,255,255,.22)' }} />
      <span className="relative">{label(gate)}</span>
      {badge ? <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-ink text-sm text-bg">{badge}</span> : null}
    </motion.button>
  )
}

/** The crowd: little Pis around the count, more of them as it grows (by its log, so a big crowd still fits). */
export function Crowd({ n, pulse, kind, still }: { n: number; pulse: number; kind: Kind; still?: boolean }) {
  const reduce = useReducedMotion() || still
  const dots = Math.max(1, Math.min(12, Math.round(Math.log2(n + 1) * 1.5)))
  const [pink, pinkSide] = PALETTE.pink
  return (
    <div className="relative grid h-[36px] w-[64px] place-items-center" aria-label={`Crowd of ${n}`}>
      {Array.from({ length: dots }, (_, i) => {
        const a = (i / dots) * Math.PI * 2 + 0.4
        return <motion.span key={i} initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 18, delay: reduce ? 0 : i * 0.015 }}
          className="absolute size-[12px] rounded-full" style={{ left: 32 + Math.cos(a) * 27 - 6, top: 18 + Math.sin(a) * 13 - 6, background: pink, boxShadow: `inset 0 -2px 0 ${pinkSide}` }} />
      })}
      <AnimatePresence>{kind === 'square' && !reduce && (
        <motion.span key={`sq${pulse}`} initial={{ scale: 0.5, opacity: 0.9 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: 0.4 }} className="absolute inset-0 rounded-full border-4 border-pink" />
      )}</AnimatePresence>
      <AnimatePresence>{kind === 'shrink' && !reduce && Array.from({ length: 4 }, (_, i) => (
        <motion.span key={`dr${pulse}-${i}`} initial={{ x: (i - 1.5) * 12, y: 6, opacity: 1 }} animate={{ x: (i - 1.5) * 20, y: 34, opacity: 0 }} transition={{ duration: 0.4, ease: 'easeIn' }}
          className="absolute size-[10px] rounded-full" style={{ background: pink }} />
      ))}</AnimatePresence>
      <motion.span key={pulse} initial={reduce ? false : { scale: kind === 'shrink' ? 0.8 : 1.3 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
        className="num relative z-10 rounded-full bg-card px-2 py-px text-base font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{n.toLocaleString()}</motion.span>
    </div>
  )
}

/** The boss wall: chunky violet bricks and the crowd it needs. Its bricks fly apart when broken; it shakes when it holds. */
export function Wall({ need, state, still }: { need: number; state: WallState; still?: boolean }) {
  const reduce = useReducedMotion() || still
  const [face, side] = PALETTE.violet
  return (
    <motion.div animate={state === 'held' && !reduce ? { x: [0, -8, 7, -5, 3, 0] } : { x: 0 }} transition={{ duration: 0.4 }} className="relative h-14 w-full">
      <div className="absolute inset-0 grid grid-cols-4 gap-1">
        {Array.from({ length: 8 }, (_, i) => (
          <motion.span key={i} className="rounded-lg" style={{ background: face, boxShadow: `inset 0 -4px 0 ${side}` }} initial={false}
            animate={state === 'broken' ? (reduce ? { opacity: 0.15 } : { x: ((i % 4) - 1.5) * 40, y: i < 4 ? -50 : -20, rotate: (i % 2 ? 1 : -1) * 40, opacity: 0 }) : { x: 0, y: 0, rotate: 0, opacity: 1 }}
            transition={{ type: 'spring', stiffness: 220, damping: 16 }} />
        ))}
      </div>
      <div className="absolute inset-0 grid place-items-center">
        <span className="num rounded-full bg-card px-3 py-0.5 text-lg font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
          {state === 'broken' ? 'Smashed!' : <>Wall <span className="text-violet-d">{need.toLocaleString()}</span></>}
        </span>
      </div>
    </motion.div>
  )
}

const TOP = 12, WALLH = 56, START = 64

/** The track's measurements for a board, squeezed to fit `maxH` on short screens (each row 74–92 px). */
export function trackSize(rows: number, maxH = Infinity) {
  const per = Math.max(74, Math.min(92, Math.floor((maxH - TOP - WALLH - START) / rows)))
  const gate = Math.round(per * 0.56)
  return { per, gate, gap: per - gate, H: TOP + WALLH + rows * per + START }
}

export interface Floater { id: number; text: string; tone: Tone }

/**
 * The whole run on one track: lanes, the wall, every row of gates (rows still
 * to come in full colour, so the whole run can be planned), the start line and
 * the crowd.
 */
export function Track({ board, s, wall, kind, pulse, floater, onTap, aim, pi, maxH, still, label: aria }: {
  board: Board; s: State; wall: WallState; kind: Kind; pulse: number; floater?: Floater | null
  onTap?: (j: number) => void
  /** Ref for the How to play hand: row r, gate j. */
  aim?: (r: number, j: number) => (el: HTMLElement | null) => void
  pi?: ReactNode; maxH?: number; still?: boolean; label?: string
}) {
  const reduce = useReducedMotion() || still
  const n = board.rows.length
  const { per, gate, gap, H } = trackSize(n, maxH)
  const laneX = (j: number) => (board.lanes === 3 ? [16.7, 50, 83.3][j] : [27, 73][j])
  const band = (i: number) => TOP + WALLH + (n - 1 - i) * per
  const gateY = (i: number) => band(i) + gap + gate / 2
  const gapY = (i: number) => band(i) + gap / 2
  const done = s.r >= n || s.x <= 0
  // The crowd waits at the start, then in the gap above the gate it just ran through.
  const crowdY = s.r === 0 ? H - START / 2 : gapY(s.r - 1)
  const lookOf = (i: number, j: number): GateLook => {
    const row = board.rows[i], c = s.path[i]
    if (i < s.r) return c !== undefined && (typeof c === 'number' ? c === j : c.includes(j)) ? 'taken' : 'passed'
    if (i > s.r || done) return 'ahead'
    if (row.pick2) return s.first === j ? 'taken' : 'open'
    return canMove(board, s.lane, j) ? 'open' : 'locked'
  }
  const badgeOf = (i: number, j: number) => {
    if (!board.rows[i].pick2) return 0
    if (i === s.r && s.first === j) return 1
    const c = s.path[i]
    return c !== undefined && typeof c !== 'number' ? c.indexOf(j) + 1 : 0
  }

  return (
    <div className="relative mx-auto w-full max-w-[380px] select-none overflow-hidden rounded-3xl bg-soft shadow-[inset_0_0_0_2px_var(--color-line)]" style={{ height: H }} role="group" aria-label={aria}>
      {Array.from({ length: board.lanes - 1 }, (_, i) => (
        <div key={i} className="absolute bottom-3 top-3 border-l-[3px] border-dashed border-line" style={{ left: `${board.lanes === 3 ? (i + 1) * 33.33 : 50}%` }} />
      ))}
      <div className="absolute inset-x-3" style={{ top: TOP }}><Wall need={board.wall} state={wall} still={still} /></div>
      {board.rows.map((row, i) => (
        <div key={i}>
          {row.pick2 && (
            <>
              <div className="pointer-events-none absolute inset-x-2 rounded-2xl border-2 border-dashed border-ink/40" style={{ top: band(i) + gap - 6, height: gate + 12 }} />
              <span className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink px-2 py-0.5 text-[10px] font-extrabold tracking-wider text-bg" style={{ left: '33.3%', top: band(i) + gap - 6 }}>PICK 2</span>
            </>
          )}
          {row.gates.map((g, j) => (
            <div key={j} ref={aim?.(i, j)} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${laneX(j)}%`, top: gateY(i) }}>
              <Gate gate={g} look={lookOf(i, j)} badge={badgeOf(i, j)} h={gate - 4} onClick={() => i === s.r && onTap?.(j)} />
            </div>
          ))}
        </div>
      ))}
      <div className="absolute inset-x-3 border-t-[3px] border-line" style={{ top: H - START + 6 }} />
      {pi && <div className="pointer-events-none absolute bottom-1 left-1">{pi}</div>}
      <motion.div className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2" initial={false}
        animate={{ left: `${laneX(s.lane)}%`, top: wall === 'broken' && !reduce ? TOP - 40 : wall === 'broken' ? TOP + WALLH / 2 : crowdY }}
        transition={reduce ? { duration: 0 } : wall === 'broken' ? { duration: 0.5, ease: 'easeIn' } : { type: 'spring', stiffness: 420, damping: 28 }}>
        <Crowd n={s.x} pulse={pulse} kind={kind} still={still} />
      </motion.div>
      <AnimatePresence>
        {floater && !reduce && (
          <motion.div key={floater.id} initial={{ opacity: 0, y: 0 }} animate={{ opacity: [0, 1, 1, 0], y: -26 }} transition={{ duration: 0.75 }}
            className="num pointer-events-none absolute z-30 -translate-x-1/2 whitespace-nowrap rounded-full px-2 py-0.5 text-sm font-bold"
            style={{ left: `${laneX(s.lane)}%`, top: crowdY - 40, background: PALETTE[floater.tone][0], color: PALETTE[floater.tone][2] }}>
            {floater.text}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
