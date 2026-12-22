import { motion } from 'motion/react'
import type { CSSProperties, ReactNode } from 'react'
import Mascot, { type Mood } from './Mascot'
import { doorSide, type Maze } from '../lib/chaser'

/**
 * Chaser's pieces, in the Candy look: a pink baking tray with sprinkles,
 * licorice-stick walls that wobble when Pi bumps them, a sky-blue shop door,
 * you as a mint gumdrop, and Pi in a bib, hopping with squash and stretch and
 * dropping crumbs where it passed. Shared by the game and its How to play.
 *
 * Everything sits on a square of n × n cells: an HTML piece is one cell big
 * and moved with a translate of whole cells (x: 100% is one cell), and the
 * SVG layer uses 100 units per cell.
 */

const FLOOR = ['#ffe3ee', '#ffd3e4'] as const
const LICORICE = '#3b1f2b', LICORICE_SIDE = '#1c0d14', STRIPE = '#ff6b6b'
/** Some sprinkles, in fixed spots so a board doesn't flicker between renders. */
const SPRINKLE = ['#7b61ff', '#22c493', '#ffc83d', '#6fd3ff']

/** A one-cell box at a cell, as a translate. */
export const cellAt = (n: number, cell: number) => ({ x: `${(cell % n) * 100}%`, y: `${Math.floor(cell / n) * 100}%` })
const box = (n: number): CSSProperties => ({ width: `${100 / n}%`, height: `${100 / n}%` })

/** The tray: a card with a pink inner square that holds the board. */
export function Tray({ children, className = '', style, label, over }: { children: ReactNode; className?: string; style?: CSSProperties; label?: string; over?: ReactNode }) {
  return (
    <div className={`relative mx-auto aspect-square w-full max-w-[400px] rounded-3xl bg-card p-3 shadow-[0_6px_0_var(--color-side)] ${className}`} style={style} role={label ? 'img' : undefined} aria-label={label}>
      <div className="relative h-full w-full select-none">{children}</div>
      {over}
    </div>
  )
}

/** The SVG layer, a little bigger than the board so walls on the edge aren't cut off. */
function Layer({ n, children }: { n: number; children: ReactNode }) {
  const pad = 12
  return (
    <svg viewBox={`${-pad} ${-pad} ${n * 100 + 2 * pad} ${n * 100 + 2 * pad}`} className="pointer-events-none absolute overflow-visible"
      style={{ left: `-${pad / n}%`, top: `-${pad / n}%`, width: `${100 + (2 * pad) / n}%`, height: `${100 + (2 * pad) / n}%` }} aria-hidden>
      {children}
    </svg>
  )
}

/** The tray's checked floor and sprinkles. */
export function Floor({ n }: { n: number }) {
  const dots: ReactNode[] = []
  let s = 3
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280)
  for (let i = 0; i < n * n * 2; i++) {
    const x = rnd() * n * 100, y = rnd() * n * 100, a = rnd() * 180
    dots.push(<rect key={i} x={x - 6} y={y - 2.5} width={12} height={5} rx={2.5} fill={SPRINKLE[i % SPRINKLE.length]} opacity={0.5} transform={`rotate(${a} ${x} ${y})`} />)
  }
  return (
    <Layer n={n}>
      <rect x={0} y={0} width={n * 100} height={n * 100} rx={14} fill={FLOOR[0]} />
      {Array.from({ length: n * n }, (_, i) => ((i % n) + Math.floor(i / n)) % 2 ? <rect key={i} x={(i % n) * 100} y={Math.floor(i / n) * 100} width={100} height={100} fill={FLOOR[1]} /> : null)}
      {dots}
    </Layer>
  )
}

type Seg = { cell: number; d: number; x1: number; y1: number; x2: number; y2: number }

/** Every wall stick to draw: the border (minus the door's side) and each inner wall once. */
export function wallSegs(m: Maze): Seg[] {
  const { n, walls, exit } = m, door = doorSide(n, exit), out: Seg[] = []
  for (let cell = 0; cell < n * n; cell++) {
    const r = Math.floor(cell / n), c = cell % n, w = walls[cell], open = (d: number) => cell === exit && d === door
    if (w & 1 && r === 0 && !open(0)) out.push({ cell, d: 0, x1: c * 100, y1: 0, x2: c * 100 + 100, y2: 0 })
    if (w & 8 && c === 0 && !open(3)) out.push({ cell, d: 3, x1: 0, y1: r * 100, x2: 0, y2: r * 100 + 100 })
    if (w & 2 && !open(1)) out.push({ cell, d: 1, x1: c * 100 + 100, y1: r * 100, x2: c * 100 + 100, y2: r * 100 + 100 })
    if (w & 4 && !open(2)) out.push({ cell, d: 2, x1: c * 100, y1: r * 100 + 100, x2: c * 100 + 100, y2: r * 100 + 100 })
  }
  return out
}

/** Whether a drawn stick is the wall on side d of `cell` (seen from either side). */
function isWall(n: number, s: Seg, at: { cell: number; d: number } | null) {
  if (!at) return false
  if (s.cell === at.cell && s.d === at.d) return true
  const r = Math.floor(at.cell / n), c = at.cell % n
  const other = at.d === 0 ? (r > 0 ? at.cell - n : -1) : at.d === 1 ? (c < n - 1 ? at.cell + 1 : -1) : at.d === 2 ? (r < n - 1 ? at.cell + n : -1) : c > 0 ? at.cell - 1 : -1
  return other === s.cell && (at.d + 2) % 4 === s.d
}

/**
 * The licorice walls. The wall Pi just bumped (`bump`, with an id so the same
 * wall can wobble twice) wobbles; `glow` lights the wall of hint 2.
 */
export function Licorice({ maze, bump, glow, reduce }: { maze: Maze; bump: { cell: number; d: number; id: number } | null; glow: { cell: number; d: number } | null; reduce: boolean }) {
  const { n } = maze
  return (
    <Layer n={n}>
      <g strokeLinecap="round">
        {wallSegs(maze).map((s, i) => {
          const hit = isWall(n, s, bump), lit = isWall(n, s, glow)
          const cx = (s.x1 + s.x2) / 2, cy = (s.y1 + s.y2) / 2
          return (
            <motion.g key={`${i}-${hit ? bump!.id : 0}`} style={{ originX: `${cx}px`, originY: `${cy}px` }}
              animate={hit && !reduce ? { rotate: [0, -6, 5, -3, 0], scale: [1, 1.08, 1] } : undefined} transition={{ duration: 0.4 }}>
              {lit && <motion.line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke="#ffc83d" strokeWidth={30} initial={{ opacity: 0.3 }} animate={{ opacity: reduce ? 0.7 : [0.35, 0.8, 0.35] }} transition={{ repeat: Infinity, duration: 1.4 }} />}
              <line x1={s.x1} y1={s.y1 + 4} x2={s.x2} y2={s.y2 + 4} stroke={LICORICE_SIDE} strokeWidth={16} />
              <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={LICORICE} strokeWidth={16} />
              <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} stroke={STRIPE} strokeWidth={4} strokeDasharray="8 10" />
            </motion.g>
          )
        })}
      </g>
    </Layer>
  )
}

/** The sky-blue shop door on its edge cell. */
export function Door({ n, exit, open = false }: { n: number; exit: number; open?: boolean }) {
  return (
    <motion.div className="pointer-events-none absolute left-0 top-0 p-[6%]" style={{ ...box(n), ...cellPos(n, exit) }}>
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible">
        <rect x="18" y="10" width="64" height="84" rx="12" fill="#2a9fd6" />
        <motion.g style={{ originX: '18px', originY: '50px' }} initial={false} animate={{ scaleX: open ? 0.25 : 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}>
          <rect x="18" y="6" width="64" height="84" rx="12" fill="#6fd3ff" stroke="#2a9fd6" strokeWidth="5" />
          <rect x="30" y="18" width="40" height="22" rx="6" fill="#ffffff" opacity=".7" />
          <circle cx="68" cy="56" r="5" fill="#2a9fd6" />
        </motion.g>
      </svg>
    </motion.div>
  )
}
const cellPos = (n: number, cell: number): CSSProperties => ({ transform: `translate(${(cell % n) * 100}%, ${Math.floor(cell / n) * 100}%)` })

/** Crumbs on the cells Pi hopped through, fading in just after the hop. */
export function Crumbs({ n, cells }: { n: number; cells: readonly { cell: number; id: number }[] }) {
  return <>
    {cells.map(p => (
      <motion.div key={p.id} className="pointer-events-none absolute left-0 top-0 grid place-items-center" style={{ ...box(n), ...cellAt(n, p.cell) }}
        initial={{ opacity: 0, scale: 0.4 }} animate={{ opacity: 0.75, scale: 1 }} transition={{ delay: 0.15, duration: 0.2 }}>
        <svg viewBox="0 0 100 100" className="h-1/2 w-1/2" aria-hidden>
          {[[30, 40], [60, 30], [50, 62], [72, 64]].map(([x, y], i) => <rect key={i} x={x} y={y} width="10" height="10" rx="2" fill="#d99a00" transform={`rotate(${i * 30} ${x} ${y})`} />)}
        </svg>
      </motion.div>
    ))}
  </>
}

/** Hint 1: dashed rings where Pi would hop if you waited. */
export function Ghost({ n, cells }: { n: number; cells: readonly number[] }) {
  return (
    <Layer n={n}>
      {cells.map((c, i) => <circle key={i} cx={(c % n) * 100 + 50} cy={Math.floor(c / n) * 100 + 50} r={18 + i * 6} fill="none" stroke="#ff6b6b" strokeWidth={5} strokeDasharray="7 7" />)}
    </Layer>
  )
}

/** Hint 3: a mint arrow from you to the best next cell (or a ring on you for "wait"). */
export function StepArrow({ n, from, to }: { n: number; from: number; to: number }) {
  const x1 = (from % n) * 100 + 50, y1 = Math.floor(from / n) * 100 + 50, x2 = (to % n) * 100 + 50, y2 = Math.floor(to / n) * 100 + 50
  return (
    <Layer n={n}>
      {from === to
        ? <circle cx={x1} cy={y1} r={44} fill="none" stroke="#22c493" strokeWidth={8} />
        : <g stroke="#22c493" strokeWidth={14} strokeLinecap="round" opacity={0.85}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} />
          <circle cx={x2} cy={y2} r={14} fill="#22c493" />
        </g>}
    </Layer>
  )
}

export type YouMood = 'ok' | 'scared' | 'happy'

/** You: a mint gumdrop. It hops on a spring and shrinks through the door when you escape. */
export function Gumdrop({ n, cell, mood, escaped, reduce, tokenRef }: { n: number; cell: number; mood: YouMood; escaped: boolean; reduce: boolean; tokenRef?: (el: HTMLDivElement | null) => void }) {
  const eyeY = mood === 'scared' ? 44 : 46, r = mood === 'scared' ? 6 : 5
  return (
    <motion.div ref={tokenRef} className="pointer-events-none absolute left-0 top-0 p-[8%]" style={box(n)} initial={false}
      animate={{ ...cellAt(n, cell), scale: escaped && !reduce ? [1, 1.25, 0] : 1 }}
      transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 500, damping: 26, scale: { duration: 0.5, delay: 0.15 } }}>
      <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden>
        <ellipse cx="50" cy="86" rx="28" ry="5" fill="#000" opacity=".12" />
        <path d="M18 80c0-40 14-58 32-58s32 18 32 58z" fill="#22c493" stroke="#138a66" strokeWidth="4" />
        <path d="M30 42c6-6 14-8 20-8" stroke="#ffffff" strokeWidth="5" strokeLinecap="round" opacity=".7" fill="none" />
        <circle cx="40" cy={eyeY} r={r} fill="#0b3d2e" /><circle cx="60" cy={eyeY} r={r} fill="#0b3d2e" />
        {mood === 'happy' ? <path d="M40 58c5 7 15 7 20 0" stroke="#0b3d2e" strokeWidth="4" fill="none" strokeLinecap="round" />
          : mood === 'scared' ? <ellipse cx="50" cy="61" rx="5" ry="6" fill="#0b3d2e" />
            : <path d="M43 59h14" stroke="#0b3d2e" strokeWidth="4" strokeLinecap="round" />}
      </svg>
    </motion.div>
  )
}

/** How long Pi's two hops take, in seconds. */
export const HOP_S = 0.28

/**
 * Pi in its bib. `path` is where Pi was at the start of the move and after
 * each hop; changing `hop` replays the hops through those cells with a squash
 * and stretch. With reduced motion Pi just appears where it ends up.
 */
export function PiToken({ n, path, hop, mood, rest, play, pounce, reduce }: { n: number; path: readonly number[]; hop: number; mood: Mood; rest: 'smug' | 'focus'; play: number; pounce: boolean; reduce: boolean }) {
  const keys = path.map(c => cellAt(n, c)), moved = path.some(c => c !== path[0])
  const animate = reduce || !moved
    ? { ...keys[keys.length - 1], scale: pounce ? 1.3 : 1 }
    : { x: keys.map(k => k.x), y: keys.map(k => k.y), scaleY: path.length > 2 ? [1, 1.15, 0.85, 1.15, 0.85, 1] : [1, 1.15, 0.85, 1], scale: pounce ? 1.3 : 1 }
  return (
    <motion.div key={hop} className="pointer-events-none absolute left-0 top-0" style={box(n)} initial={keys[0]} animate={animate}
      transition={{ duration: reduce || !moved ? 0 : HOP_S, delay: reduce ? 0 : 0.08, ease: 'easeInOut', scale: { type: 'spring', stiffness: 400, damping: 14 } }}>
      <div className="relative h-full w-full">
        <div className="absolute inset-[4%]"><Mascot mood={mood} rest={rest} play={play} size={200} className="h-full w-full" /></div>
        <svg viewBox="0 0 100 50" className="absolute -bottom-[10%] left-[20%] w-[60%]" aria-hidden>
          <path d="M10 6h80l-8 34c-2 7-62 7-64 0z" fill="#ffffff" stroke="#d65a8a" strokeWidth="3" />
          <circle cx="50" cy="24" r="6" fill="#ff8fb8" />
        </svg>
      </div>
    </motion.div>
  )
}
