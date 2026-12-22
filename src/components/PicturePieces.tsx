import { memo, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Card, Chip, PALETTE, type Tone } from './ui'
import { Icon } from './icons'
import { CROSS, FILL, lineState, overlap, packed, pushBar, showLine, type Board, type Cell, type Line, type LineState, type Tool } from '../lib/picture'
import { buzz, sfx } from '../lib/sound'

/**
 * Picture logic's pieces, the "Jelly" look: candy squares that pop in, the
 * numbers beside each line (mint when it matches, coral when it can't fit any
 * more), the workbench where a line's numbers are bars you can push about, and
 * the overlap card shown after a solve. The game (src/pages/Picture.tsx) and
 * its How to play draw with the same pieces.
 */

/** Boards wider than this use the small cells and numbers. */
const BIG = 10
/** The colour-in wave after a solve: seconds for it to cross the board, and for each cell's hop. */
export const WAVE_S = 0.7, HOP_S = 0.38

type CellProps = { i: number; x: number; y: number; c: Cell; tone: Tone; won: boolean; wave: number; lit: boolean; big: boolean; tab: boolean; still: boolean; aim?: (el: HTMLElement | null) => void }

const JellyCell = memo(function JellyCell({ i, x, y, c, tone, won, wave, lit, big, tab, still, aim }: CellProps) {
  const on = c === FILL, [face, side] = PALETTE[tone], look = { backgroundColor: face, boxShadow: `inset 0 ${big ? -2 : -4}px 0 ${side}` }
  // Every other block of 5 is a shade darker, so long runs are easy to count.
  const dark = (Math.floor(x / 5) + Math.floor(y / 5)) % 2 === 1
  return (
    <button ref={aim} type="button" data-i={i} tabIndex={tab ? 0 : -1} aria-label={`Row ${y + 1}, column ${x + 1}, ${on ? 'filled' : c === CROSS ? 'crossed' : 'blank'}`}
      className={`relative aspect-square min-w-0 ${big ? 'rounded-[4px] p-[0.5px]' : 'rounded-lg p-[1.5px]'}`} style={{ gridColumn: x + 2, gridRow: y + 2 }}>
      <span className={`block size-full transition-colors duration-300 ${big ? 'rounded-[3px]' : 'rounded-md'}`}
        style={{ background: won ? 'transparent' : lit ? `color-mix(in srgb, ${PALETTE.sun[0]} 45%, var(--color-card))` : dark ? 'color-mix(in srgb, var(--color-line) 88%, var(--color-ink))' : 'var(--color-line)' }} />
      <AnimatePresence initial={false}>
        {on && <motion.span key="jelly" className={`absolute ${big ? 'inset-[0.5px] rounded-[4px]' : 'inset-[1.5px] rounded-md'}`}
          initial={still ? false : { scale: 0.3, ...look }} exit={{ scale: 0, opacity: 0, transition: { duration: still ? 0 : 0.1 } }}
          animate={won && !still ? { scale: 1, y: [0, big ? -6 : -9, 0], ...look, transition: { delay: wave, duration: HOP_S } } : { scale: 1, y: 0, ...look, transition: still ? { duration: 0 } : { type: 'spring', stiffness: 650, damping: 18 } }}>
          <span className="absolute left-[16%] top-[12%] h-[16%] w-[34%] rounded-full bg-white/50" />
        </motion.span>}
        {c === CROSS && !won && <motion.span key="cross" aria-hidden className="absolute inset-0 grid place-items-center text-muted"
          initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ duration: still ? 0 : 0.09 }}>
          <Icon name="x" size={big ? 9 : 14} />
        </motion.span>}
      </AnimatePresence>
    </button>
  )
})

const STATE_WORD: Record<LineState, string> = { open: '', done: ', matches', broken: ', cannot fit any more' }

/** A line's numbers. Tapping them is up to the page. */
const Clue = memo(function Clue({ line, state, hot, big, won, still, onTap }: { line: Line; state: LineState; hot: boolean; big: boolean; won: boolean; still: boolean; onTap?: (l: Line) => void }) {
  return (
    <motion.button type="button" onClick={() => onTap?.(line)} aria-label={`${line.name}: ${line.clue.join(' ') || 0}${STATE_WORD[state]}`}
      initial={false} animate={{ opacity: won ? 0 : 1, x: state === 'broken' && !still ? [0, -3, 3, -2, 0] : 0, scale: state === 'done' && !still ? [1, 1.18, 1] : 1 }} transition={{ duration: still ? 0 : 0.25 }}
      className={`num flex items-center justify-end font-bold leading-none transition-colors ${line.row ? `rounded-l-lg pl-1.5 pr-1.5 ${big ? 'gap-[7px]' : 'gap-2.5'}` : `flex-col rounded-t-lg pb-1.5 pt-1 ${big ? 'gap-[3px]' : 'gap-1.5'}`} ${big ? 'text-[11px]' : 'text-[15px]'} ${state === 'done' ? 'bg-mint text-deep' : state === 'broken' ? 'bg-coral text-deep' : hot ? 'bg-sun text-deep' : 'text-ink'}`}
      style={line.row ? { gridColumn: 1, gridRow: line.n + 2 } : { gridColumn: line.n + 2, gridRow: 1 }}>
      {(line.clue.length ? line.clue : [0]).map((c, i) => <span key={i}>{c}</span>)}
    </motion.button>
  )
})

/** The board: numbers along the top and left, jelly cells, and the finished picture's colours once `won`. */
export function PictureGrid({ board: b, cells, won = false, lit = null, hot, focus = -1, onLine, aim, still = false, className = '' }: {
  board: Board; cells: readonly Cell[]; won?: boolean
  /** A line to light up: the one on the workbench, or where a hint points. */
  lit?: Line | null
  /** The cell under a fresh stroke; its row and column numbers light up. */
  hot?: number
  focus?: number; onLine?: (l: Line) => void; aim?: (i: number) => (el: HTMLElement | null) => void; still?: boolean; className?: string
}) {
  const big = b.w > BIG
  return (
    <div className={`grid w-full select-none rounded-3xl bg-card p-2.5 shadow-[0_6px_0_var(--color-side)] ${className}`} style={{ gridTemplateColumns: `auto repeat(${b.w}, minmax(0, 1fr))` }}>
      {b.lines.map(l => <Clue key={l.name} line={l} state={lineState(l, cells)} hot={l === lit || (hot !== undefined && l.idx.includes(hot))} big={big} won={won} still={still} onTap={onLine} />)}
      {cells.map((c, i) => {
        const x = i % b.w, y = Math.floor(i / b.w)
        return <JellyCell key={i} i={i} x={x} y={y} c={c} tone={won ? b.art[i] ?? 'violet' : 'violet'} won={won} wave={((x + b.h - y) * WAVE_S) / (b.w + b.h)} lit={!!lit?.idx.includes(i)} big={big} tab={i === focus} still={still} aim={aim?.(i)} />
      })}
    </div>
  )
}

/** A run as a solid bar, `len` cells of `n` long, starting at cell `at`. */
function Bar({ len, n, at, slow, still }: { len: number; n: number; at: number; slow?: boolean; still?: boolean }) {
  return (
    <motion.span className="absolute inset-y-1 block px-[2px]" style={{ width: `${(len / n) * 100}%` }} initial={false} animate={{ left: `${(at / n) * 100}%` }}
      transition={still ? { duration: 0 } : { type: 'spring', stiffness: slow ? 160 : 700, damping: slow ? 20 : 34 }}>
      <span className="num grid size-full place-items-center rounded-xl text-lg font-bold" style={{ background: PALETTE.lilac[0], color: PALETTE.lilac[2], boxShadow: `inset 0 -5px 0 ${PALETTE.lilac[1]}` }}>{len}</span>
    </motion.span>
  )
}

const noop = () => {}

/**
 * The workbench: one line, big, with its numbers as real bars. They slide, stop
 * at the ends and push each other, but nothing is marked for the player:
 * seeing which cells stay covered is their job.
 */
export function Bench({ line, cells, onCell, onClose, end, aim, still = false }: {
  line: Line; cells: readonly Cell[]; onCell?: (i: number) => void; onClose?: () => void
  /** How to play drives the bars from outside. */
  end?: 'left' | 'right'; aim?: (t: 'left' | 'right') => (el: HTMLElement | null) => void; still?: boolean
}) {
  const n = line.idx.length, box = useRef<HTMLDivElement>(null), demo = end !== undefined
  const [own, setAt] = useState(() => packed(line.clue, n)), at = demo ? packed(line.clue, n, end === 'right') : own
  const drag = useRef<{ k: number; x: number; from: number[] } | null>(null)
  const move = (next: number[], k: number) => { if (next.join() !== at.join()) { sfx.plink(next[k]); buzz(4); setAt(next) } }
  const shove = (right: boolean) => { const p = packed(line.clue, n, right); if (p.join() !== at.join()) { sfx.bump(); setAt(p) } }
  return (
    <Card className="!p-3">
      <div className="mb-2 flex items-center gap-2">
        <span className="flex-1 font-display text-lg font-bold">{line.name}</span>
        <span ref={aim?.('left')}><Chip on={false} tone="lilac" onClick={demo ? noop : () => shove(false)}>Push {line.row ? 'left' : 'up'}</Chip></span>
        <span ref={aim?.('right')}><Chip on={false} tone="lilac" onClick={demo ? noop : () => shove(true)}>Push {line.row ? 'right' : 'down'}</Chip></span>
        {onClose && <button type="button" aria-label="Put the bars away" onClick={onClose} className="grid size-9 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="x" size={18} /></button>}
      </div>
      <div ref={box} className="relative h-12 touch-none select-none rounded-2xl bg-soft">
        {line.clue.length === 0 && <span className="grid h-full place-items-center text-sm font-bold text-muted">0: nothing goes in this line</span>}
        {line.clue.map((c, k) => <Bar key={k} len={c} n={n} at={at[k]} still={still} />)}
        {/* The handles sit on top of the bars, so a spring never lags behind the finger. */}
        {!demo && line.clue.map((c, k) => (
          <span key={k} role="slider" tabIndex={0} aria-label={`Bar of ${c}`} aria-valuemin={1} aria-valuemax={n - c + 1} aria-valuenow={at[k] + 1}
            className="absolute inset-y-0 cursor-grab touch-none rounded-xl" style={{ width: `${(c / n) * 100}%`, left: `${(at[k] / n) * 100}%` }}
            onKeyDown={e => { const d = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0; if (d) { e.preventDefault(); move(pushBar(line.clue, n, at, k, at[k] + d), k) } }}
            onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); drag.current = { k, x: e.clientX, from: at } }}
            onPointerMove={e => { const d = drag.current; if (d && box.current) move(pushBar(line.clue, n, d.from, d.k, d.from[d.k] + Math.round(((e.clientX - d.x) * n) / box.current.clientWidth)), d.k) }}
            onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }} />
        ))}
      </div>
      <div className="mt-2 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {line.idx.map((i, j) => {
          const c = cells[i], [face, side] = PALETTE.violet
          return (
            <button key={i} type="button" onClick={() => onCell?.(i)} aria-label={`${line.name}, cell ${j + 1}, ${c === FILL ? 'filled' : c === CROSS ? 'crossed' : 'blank'}`} className={`${demo ? 'h-8' : 'h-12'} px-[2px]`}>
              <motion.span key={c} initial={still ? false : { scale: 0.7 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 650, damping: 20 }} className="grid size-full place-items-center rounded-lg text-muted"
                style={c === FILL ? { background: face, boxShadow: `inset 0 -4px 0 ${side}` } : { background: 'var(--color-line)' }}>{c === CROSS && <Icon name="x" size={n > BIG ? 12 : 16} />}</motion.span>
            </button>
          )
        })}
      </div>
    </Card>
  )
}

/** The tool switch: what a tap or drag puts down. */
export function ToolSwitch({ tool, onTool, aimCross, still }: { tool: Tool; onTool: (t: Tool) => void; aimCross?: (el: HTMLElement | null) => void; still?: boolean }) {
  return (
    <div className="grid grid-cols-2 rounded-2xl bg-soft p-1" role="radiogroup" aria-label="What a drag does">
      {([FILL, CROSS] as const).map(t => (
        <button key={t} ref={t === CROSS ? aimCross : undefined} type="button" role="radio" aria-checked={tool === t} onClick={() => { sfx.tap(); onTool(t) }}
          className={`relative min-h-12 font-display text-lg font-bold ${tool === t ? 'text-deep' : 'text-ink'}`}>
          {tool === t && <motion.span layoutId={aimCross ? 'picture-tool-demo' : 'picture-tool'} className="absolute inset-0 rounded-xl bg-sky shadow-[0_3px_0_#2a9fd6]" transition={still ? { duration: 0 } : { type: 'spring', stiffness: 600, damping: 32 }} />}
          <span className="relative flex items-center justify-center gap-2">{t === FILL ? <span className="size-4 rounded bg-violet" /> : <Icon name="x" size={18} />}{t === FILL ? 'Fill' : 'Cross'}</span>
        </button>
      ))}
    </div>
  )
}

const OVERLAP_MS = 1100

/** After a solve: the board's own line slides both ways, and the cells it never leaves were certain from the start. */
export function OverlapCard({ board }: { board: Board }) {
  const reduce = !!useReducedMotion(), line = showLine(board)
  const [right, setRight] = useState(false)
  useEffect(() => { if (reduce) return; const t = window.setInterval(() => setRight(r => !r), OVERLAP_MS); return () => clearInterval(t) }, [reduce])
  if (!line) return null
  const { spare, sure } = overlap(line), n = line.idx.length, at = packed(line.clue, n, right), one = line.clue.length === 1
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">You never had to guess</h2>
      <p className="mt-1 font-semibold leading-relaxed text-body">{line.name} says <b className="text-ink">{line.clue.join(' ')}</b> in {n} cells{one ? '' : ', and gaps need room too'}. That leaves only <b className="text-ink">{spare}</b> to spare, so slide {one ? 'it' : 'them'} as far as you like:</p>
      <div className="relative mt-3 h-12">{line.clue.map((c, k) => <Bar key={k} len={c} n={n} at={at[k]} slow still={reduce} />)}</div>
      <div className="mt-1 grid" style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
        {line.idx.map((i, j) => <span key={i} className="h-8 px-[2px]"><span className="block size-full rounded-lg" style={sure.includes(j) ? { background: PALETTE.sun[0], boxShadow: `inset 0 -4px 0 ${PALETTE.sun[1]}` } : { background: 'var(--color-line)' }} /></span>)}
      </div>
      <p className="mt-3 font-semibold leading-relaxed text-body">
        {one ? `The middle ${sure.length === 1 ? 'one is' : `${sure.length} are`} covered every time: ${line.clue[0]} − ${spare} = ${sure.length}.` : `A run longer than ${spare} never leaves its middle: its length − ${spare} cells stay covered.`} Gold cells were certain before you filled anything.
      </p>
    </Card>
  )
}

/** The finished picture on its own, for the results screen. */
export function PictureArt({ board: b, size = 150 }: { board: Board; size?: number }) {
  return (
    <div role="img" aria-label={`The picture: ${b.name}`} className="mx-auto grid gap-px" style={{ width: size, gridTemplateColumns: `repeat(${b.w}, 1fr)` }}>
      {b.art.map((a, i) => <span key={i} className="aspect-square rounded-[20%]" style={a ? { background: PALETTE[a][0], boxShadow: `inset 0 -1.5px 0 ${PALETTE[a][1]}` } : undefined} />)}
    </div>
  )
}
