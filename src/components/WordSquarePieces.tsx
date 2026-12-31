import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import Mascot from './Mascot'
import { Icon } from './icons'
import { PALETTE, type Tone } from './ui'
import { diagonalSheet } from '../lib/foldPaper'
import { cellsOf, gridOf, inTray, lineKey, linesOf, lineState, type Board, type Line, type LineState, type Placed, type SqDict } from '../lib/wordsquare'

/**
 * Word square's pieces, the "Tray" design: a small grid of candy squares
 * (given letters lilac with a dot, placed tiles sun) and a tray of sun tiles
 * underneath. A row or column that spells a word turns mint and gets a check
 * at its end; a full line that isn't a word wobbles in coral. Tiles fly
 * between the tray and the grid. Shared by the game and its How to play.
 */

/** A square size that fits an n×n grid and its check column on the screen, leaving room for Pi, the tray and the buttons. */
export function useSquareSize(n: number) {
  const [[w, h], setWH] = useState(() => (typeof window === 'undefined' ? [390, 844] : [window.innerWidth, window.innerHeight]))
  useEffect(() => { const on = () => setWH([window.innerWidth, window.innerHeight]); window.addEventListener('resize', on); return () => window.removeEventListener('resize', on) }, [])
  const across = Math.floor((Math.min(w, 448) - 40 - END - n * GAP) / n)
  const down = Math.floor((h - ROOM - n * GAP) / (n + 0.6))
  return Math.max(36, Math.min(MAX[n] ?? 52, across, down))
}
const MAX: Record<number, number> = { 3: 76, 4: 64, 5: 54 }
const END = 36, GAP = 8
/** Height kept for everything on screen but the grid: Pi's bar, the message, the tray, the buttons. */
const ROOM = 380

/** A line that just turned good (pops) or bad (wobbles); `n` counts them, so the same line can flash again. */
export type Flash = Readonly<Record<number, { n: number; kind: 'good' | 'bad' }>>

/** Per square: the flash of the newest line through it that turned good or bad. */
export function flashOf(flash: Record<number, { n: number; kind: 'good' | 'bad' }>, n: number, lines: readonly { line: Line; kind: 'good' | 'bad' }[], k: number) {
  const out = { ...flash }
  for (const { line, kind } of lines) for (const i of cellsOf(line, n)) out[i] = { n: k, kind }
  return out
}

/** Every line's state on the grid now, by key. */
export function statesOf(d: SqDict, b: Board, placed: Placed): Record<string, LineState> {
  const g = gridOf(b, placed)
  return Object.fromEntries(linesOf(b.n).map(l => [lineKey(l), lineState(d, b, g, l)]))
}

/**
 * A tile just landed on `cell`, and both its lines answer. Each line is
 * 'word' if the tile just made it a word, 'bad' if it is full and not a word
 * (that line wobbles through `flash` instead), and otherwise 'shiver'.
 * `n` counts landings, so the same square can answer again.
 */
export type WaveKind = 'shiver' | 'word' | 'bad'
export type Wave = Readonly<{ n: number; cell: number; row: WaveKind; col: WaveKind }>

/** One tile that finishes its row and its column at once: the best move in the game. */
export const isDouble = (w: Wave | null | undefined) => !!w && w.row === 'word' && w.col === 'word'

/** Milliseconds between squares as a wave runs along a line, and the hold before a double's two waves. */
export const WAVE_STEP = 38
export const FREEZE_MS = 150

/**
 * When each line's wave starts, in ms after the tile lands. Normally the row
 * answers first and the column once the row's wave has run out; a double
 * holds still for FREEZE_MS and then sends both at once.
 */
export function waveStarts(w: Wave, n: number): { row: number; col: number } {
  if (isDouble(w)) return { row: FREEZE_MS, col: FREEZE_MS }
  const c0 = w.cell % n
  return { row: 0, col: Math.max(c0, n - 1 - c0) * WAVE_STEP + 70 }
}

/** The wave for a tile that landed on `cell`, from every line's state before and after. */
export function waveOf(k: number, cell: number, n: number, before: Readonly<Record<string, LineState>>, after: Readonly<Record<string, LineState>>): Wave {
  const kind = (key: string): WaveKind => (after[key] === 'bad' ? 'bad' : after[key] === 'good' && before[key] !== 'good' ? 'word' : 'shiver')
  return { n: k, cell, row: kind(`row${Math.floor(cell / n)}`), col: kind(`col${cell % n}`) }
}

/** The finished square reading itself out: ms between lines and between letters along a line, and how long a letter stays lit. */
export const READ_LINE = 110, READ_LETTER = 40, READ_PULSE = 170
/** How long the read-out of an n×n square takes. */
export const readoutMs = (n: number) => (2 * n - 1) * READ_LINE + (n - 1) * READ_LETTER + READ_PULSE

/** How far a loose line leans once it settles, in degrees. */
const LEAN = 2.6

/**
 * The grid with its check marks. `held` means a tile is picked up, so empty
 * squares pulse to say "tap here". `hot` is the hint's tightest line, `counts`
 * the hint's count of words that still fit each line. `wave` is the newest
 * tile's two lines answering, `readout` (a count, 0 for none) the win's rows
 * read left to right and then columns top to bottom, and `fold` the Hard win's
 * fold along the diagonal in degrees. `fly` names the tiles for flying
 * between the tray and the grid (left out in the How to play, which has its
 * own copy). A full line that isn't a word wobbles and then sits crooked until
 * it's fixed; a word never leans.
 */
export function SquareGrid({ board, states, placed, size, still, held, flash, wave, readout = 0, fold = 0, hot, counts, onCell, aimCell, fly, label }: {
  board: Board; states: Readonly<Record<string, LineState>>; placed: Placed; size: number; still?: boolean; held?: boolean
  flash?: Flash; wave?: Wave | null; readout?: number; fold?: number; hot?: Line | null; counts?: Readonly<Record<string, number>> | null
  onCell?: (i: number) => void; aimCell?: (i: number) => ((el: HTMLElement | null) => void) | undefined; fly?: string; label?: string
}) {
  const n = board.n
  const grid = gridOf(board, placed)
  const pitch = size + GAP
  const mid = (n - 1) / 2
  const inLine = (l: Line | null | undefined, i: number) => !!l && (l.kind === 'row' ? Math.floor(i / n) === l.i : i % n === l.i)
  const starts = wave && !still ? waveStarts(wave, n) : null
  const double = isDouble(wave)
  const end = (l: Line) => {
    const k = lineKey(l)
    return <EndMark key={k} state={states[k]} count={counts?.[k]} hot={!!hot && lineKey(hot) === k} still={still}
      label={`${l.kind === 'row' ? 'Row' : 'Column'} ${l.i + 1}`} />
  }
  return (
    <div role="group" aria-label={label ?? 'The word square'} className="mx-auto grid w-max" style={{ gap: GAP, gridTemplateColumns: `repeat(${n}, ${size}px) ${END}px` }}>
      {Array.from({ length: n }, (_, r) => [
        ...Array.from({ length: n }, (_, c) => {
          const i = r * n + c
          const ch = grid[i]
          const given = board.given[i]
          const rs = states[`row${r}`], cs = states[`col${c}`]
          const good = rs === 'good' || cs === 'good'
          const bad = !good && (rs === 'bad' || cs === 'bad')
          const f = flash?.[i]
          const tone: Tone | null = good ? 'mint' : bad ? null : ch ? (given ? 'lilac' : 'sun') : null
          const face = tone ? PALETTE[tone][0] : bad ? 'var(--color-coral-l)' : 'var(--color-soft)'
          const side = tone ? PALETTE[tone][1] : bad ? PALETTE.coral[1] : 'transparent'
          const ink = tone ? PALETTE[tone][2] : bad ? 'var(--color-bad)' : 'var(--color-ink)'
          const open = !ch && !given
          const t = placed[i]

          // A loose line, like a shelf off its bracket: it tilts about its middle. Rows lean one way, columns the other way round.
          const sg = (rs === 'bad' ? r : c) % 2 ? 1 : -1
          const lean = !bad ? { x: 0, y: 0, rotate: 0 }
            : rs === 'bad' ? { x: 0, y: Math.sin(LEAN * sg * Math.PI / 180) * (c - mid) * pitch, rotate: LEAN * sg }
              : { x: -Math.sin(LEAN * sg * Math.PI / 180) * (r - mid) * pitch, y: 0, rotate: LEAN * sg }
          const shelf = f?.kind === 'bad' && bad && !still
          const faceAnim = shelf ? { ...lean, rotate: [0, -6 * sg, 5 * sg, -3 * sg, lean.rotate] }
            : !still && f?.kind === 'good' && good && !wave ? { ...lean, scale: [1, 1.1, 1] }
              : !still && open && held ? { ...lean, scale: [1, 1.05, 1] } : { ...lean, scale: 1 }
          const faceGo = still ? { duration: 0 } : shelf ? { duration: 0.55, rotate: { duration: 0.55, times: [0, 0.2, 0.45, 0.7, 1] } }
            : open && held ? { duration: 0.9, repeat: Infinity } : { type: 'spring' as const, stiffness: 400, damping: 22 }

          // The newest tile's lines answer: a shiver, a wave for a word, and for a double a hold and then both waves out from the tile.
          // The tile's own square goes with its row, unless only its column became a word.
          const colFirst = !!wave && wave.cell === i && wave.row !== 'word' && wave.col === 'word'
          const wr = !!wave && Math.floor(wave.cell / n) === r && !colFirst, wc = !!wave && wave.cell % n === c
          const k = wr && wave!.row !== 'bad' ? wave!.row : wc && wave!.col !== 'bad' ? wave!.col : null
          const from = wave && (wr && wave.row !== 'bad' ? starts?.row! + Math.abs(c - (wave.cell % n)) * WAVE_STEP : wc ? starts?.col! + Math.abs(r - Math.floor(wave.cell / n)) * WAVE_STEP : 0)
          const hit = !!starts && k !== null && !(bad && k === 'shiver')
          const centre = !!wave && wave.cell === i
          const waveAnim = !hit ? undefined
            : double && centre ? { scale: [1, 1.22, 1.22, 1], y: [0, -4, -4, 0] }
              : k === 'word' ? { y: [0, double ? -11 : -8, 0], scale: [1, double ? 1.15 : 1.1, 1] } : { y: [0, -3, 1, 0] }
          const waveGo = double && centre ? { duration: (FREEZE_MS + 160) / 1000, times: [0, 0.25, 0.5, 1] }
            : { duration: k === 'word' ? 0.32 : 0.24, delay: (from ?? 0) / 1000, ease: 'easeOut' as const }
          const sheen = hit && k === 'word' ? (double ? 0.55 : 0.35) : 0

          // The win reads the square: this square lights once as its row is read and once as its column is.
          const read = readout > 0 && !still
          const rowAt = (r * READ_LINE + c * READ_LETTER) / 1000, colAt = ((n + c) * READ_LINE + r * READ_LETTER) / 1000

          // The Hard win folds the square along its diagonal; this square's sheet, seen flat on.
          const sh = fold ? diagonalSheet(r, c, fold) : null
          const flap = !!sh && r > c
          const back = !!sh && sh.n[2] < 0
          const paper = sh && flap ? `matrix(${[sh.x[0], sh.x[1], sh.y[0], sh.y[1]].map(v => v.toFixed(4)).join(',')},${((sh.c[0] - c - 0.5) * pitch).toFixed(2)},${((sh.c[1] - r - 0.5) * pitch).toFixed(2)})` : undefined
          const shut = !!sh && fold >= 179.5
          return (
            <button key={i} type="button" ref={aimCell?.(i)} tabIndex={onCell && !given ? 0 : -1} onClick={() => onCell?.(i)}
              aria-label={`Row ${r + 1}, column ${c + 1}, ${ch ? ch.toUpperCase() : 'empty'}${given ? ', given' : ''}`}
              className="relative rounded-2xl outline-offset-4" style={{ width: size, height: size, zIndex: flap ? 2 : centre && double ? 1 : undefined }}>
              <div className="size-full" style={paper ? { transform: paper, filter: `brightness(${(0.72 + 0.28 * Math.abs(sh!.n[2])).toFixed(3)})` } : undefined}>
                <motion.div key={read ? `r${readout}` : 'r'} className="size-full" animate={read ? { scale: [1, 1.16, 1, 1, 1.16, 1], y: [0, -5, 0, 0, -5, 0] } : undefined}
                  transition={read ? { duration: colAt + READ_PULSE / 1000, times: keyTimes(rowAt, colAt) } : undefined}>
                  <motion.div key={hit ? `w${wave!.n}` : 'w'} className="size-full" animate={waveAnim} transition={waveGo}>
                    <motion.div key={f?.n ?? 0} initial={false} animate={faceAnim} transition={faceGo}
                      className="relative grid size-full place-items-center rounded-2xl font-display font-bold uppercase leading-none"
                      style={{
                        fontSize: size * 0.5, background: face, color: ink,
                        boxShadow: tone || bad ? `0 4px 0 ${side}` : 'none',
                        border: open ? `2px dashed ${held ? PALETTE.sun[1] : 'var(--color-line)'}` : undefined,
                        outline: inLine(hot, i) ? `3px solid ${PALETTE.sun[0]}` : shut ? `3px solid ${PALETTE.sun[0]}` : undefined, outlineOffset: 2,
                      }}>
                      {read && <motion.span aria-hidden className="absolute inset-0 rounded-2xl" style={{ background: PALETTE.sun[0] }} initial={{ opacity: 0 }}
                        animate={{ opacity: [0, 1, 0, 0, 1, 0] }} transition={{ duration: colAt + READ_PULSE / 1000, times: keyTimes(rowAt, colAt) }} />}
                      {sheen > 0 && <motion.span key={`s${wave!.n}`} aria-hidden className="absolute inset-0 rounded-2xl bg-white" initial={{ opacity: 0 }}
                        animate={{ opacity: [0, sheen, 0] }} transition={{ duration: 0.34, delay: (from ?? 0) / 1000 }} />}
                      <span className="relative grid size-full place-items-center" style={back ? { transform: 'matrix(0,1,1,0,0,0)' } : undefined}>
                        {given ? <span>{ch}</span> : (
                          <AnimatePresence initial={false}>
                            {ch && <motion.span key={t} layoutId={fly && !still ? `${fly}-t${t}` : undefined}
                              initial={still ? false : { scale: 0.6 }} animate={{ scale: 1 }} exit={fly ? undefined : { scale: 0, opacity: 0 }}
                              transition={{ type: 'spring', stiffness: 600, damping: 26 }}>{ch}</motion.span>}
                          </AnimatePresence>
                        )}
                      </span>
                      {given && <span aria-hidden className="absolute right-1.5 top-1.5 size-1.5 rounded-full" style={{ background: good ? 'rgba(0,0,0,.18)' : PALETTE.lilac[1] }} />}
                    </motion.div>
                  </motion.div>
                </motion.div>
              </div>
            </button>
          )
        }),
        end({ kind: 'row', i: r }),
      ])}
      {Array.from({ length: n }, (_, c) => end({ kind: 'col', i: c }))}
    </div>
  )
}

/** Keyframe times for two pulses, one starting `a` s in and one `b` s in, over a run that ends as the second one does. */
function keyTimes(a: number, b: number) {
  const p = READ_PULSE / 1000, T = b + p
  const ta = a / T, tb = b / T, h = p / 2 / T
  return [0, ta + h, Math.min(ta + 2 * h, tb), tb, tb + h, 1].map((x, k, xs) => (k ? Math.max(x, xs[k - 1]) : x))
}

/** What sits at the end of a row or under a column: a check once it is a word, or the hint's count of words that still fit. */
function EndMark({ state, count, hot, still, label }: { state: LineState; count?: number; hot?: boolean; still?: boolean; label: string }) {
  const show = state === 'good' ? 'word' : count !== undefined && state === 'open' ? 'count' : 'none'
  const tone: Tone = count === 0 ? 'coral' : count === 1 ? 'sun' : 'white'
  return (
    <div className="grid min-h-9 place-items-center" aria-label={show === 'word' ? `${label} is a word` : show === 'count' ? `${label}: ${count} words fit` : undefined}>
      <AnimatePresence mode="popLayout" initial={false}>
        {show === 'word' && (
          <motion.span key="w" initial={still ? false : { scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}
            className="grid size-8 place-items-center rounded-full" style={{ background: PALETTE.mint[0], color: PALETTE.mint[2], boxShadow: `0 3px 0 ${PALETTE.mint[1]}` }}>
            <Icon name="check" size={16} weight={3} />
          </motion.span>
        )}
        {show === 'count' && (
          <motion.span key={`c${count}`} initial={still ? false : { scale: 0.5, y: -6 }} animate={{ scale: hot && !still ? [1, 1.2, 1] : 1, y: 0 }}
            transition={hot && !still ? { duration: 0.8, repeat: Infinity } : { type: 'spring', stiffness: 600, damping: 20 }}
            className="num grid h-8 min-w-8 place-items-center rounded-full px-1.5 font-display text-sm font-bold"
            style={{ background: PALETTE[tone][0], color: PALETTE[tone][2], boxShadow: `0 3px 0 ${PALETTE[tone][1]}`, border: tone === 'white' ? '2px solid var(--color-line)' : undefined }}>
            {count! > 99 ? '99+' : count}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

/** The tray: every tile not on the grid. The picked-up one lifts and tilts. */
export function TileTray({ board, placed, sel, size = 48, onPick, aimTile, fly, still, empty }: {
  board: Board; placed: Placed; sel: number | null; size?: number; onPick?: (t: number) => void
  aimTile?: (t: number) => ((el: HTMLElement | null) => void) | undefined; fly?: string; still?: boolean; empty?: ReactNode
}) {
  const free = inTray(board, placed)
  return (
    <div className="flex flex-wrap content-center justify-center gap-2 rounded-3xl bg-soft p-3" style={{ minHeight: size + 28 }}>
      <AnimatePresence initial={false} mode="popLayout">
        {free.map(t => {
          const on = sel === t
          return (
            <motion.button key={t} type="button" ref={aimTile?.(t)} layoutId={fly && !still ? `${fly}-t${t}` : undefined}
              tabIndex={onPick ? 0 : -1} onClick={() => onPick?.(t)} aria-pressed={on} aria-label={`Tile ${board.tray[t].toUpperCase()}`}
              initial={fly ? false : { scale: 0 }} animate={{ y: on ? -8 : 0, rotate: on ? -4 : 0, scale: 1 }} exit={fly ? undefined : { scale: 0, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 24 }}
              className="grid place-items-center rounded-2xl font-display font-bold uppercase leading-none outline-offset-4"
              style={{ width: size, height: size, fontSize: size * 0.5, background: PALETTE.sun[0], color: PALETTE.sun[2], boxShadow: `0 ${on ? 8 : 4}px 0 ${PALETTE.sun[1]}` }}>
              {board.tray[t]}
            </motion.button>
          )
        })}
      </AnimatePresence>
      {!free.length && empty}
    </div>
  )
}

/** Pi and the bar: how many rows and columns are words. */
export function Progress({ got, total, pi, size = 52, extra }: { got: number; total: number; pi: { mood: Parameters<typeof Mascot>[0]['mood']; play?: number; rest?: Parameters<typeof Mascot>[0]['rest'] }; size?: number; extra?: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-sm items-center gap-3">
      <div className="-my-2 shrink-0"><Mascot mood={pi.mood} play={pi.play} rest={pi.rest} size={size} /></div>
      <div className="flex-1">
        <div className="flex justify-between font-display text-sm font-bold"><span>{got} of {total} lines are words</span><span className="text-muted">{extra}</span></div>
        <div className="mt-1 h-3 overflow-hidden rounded-full bg-soft">
          <motion.div className="h-full rounded-full bg-mint" initial={false} animate={{ width: `${(got / total) * 100}%` }} transition={{ type: 'spring', stiffness: 300, damping: 30 }} />
        </div>
      </div>
    </div>
  )
}
