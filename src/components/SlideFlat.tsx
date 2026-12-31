import { useCallback, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Gap, LastTile, ROW_COLOURS, Tile, TRAY } from './SlidePieces'
import { dragCommits, dragDistance, lineToGap, type Dir, type Size, type TileSet } from '../lib/slide'

/** Text size per board size, for plain numbers and for sums. */
const FONT: Record<TileSet, Record<number, string>> = {
  numbers: { 3: 'text-5xl', 4: 'text-4xl', 5: 'text-2xl' },
  maths: { 3: 'text-3xl', 4: 'text-xl sm:text-2xl', 5: 'text-sm sm:text-lg' },
}
/** Space between tiles in px, per board size. */
const GAP_PX: Record<number, number> = { 3: 10, 4: 8, 5: 6 }
/** What the board shows: `id` is another number for another shuffle, `sums` what is written on each tile in Maths mode. */
export interface SlideGame { id: number; n: Size; set: TileSet; board: number[]; sums: string[]; moves: number }
/**
 * One-off effects from the latest move. `k` changes on every move so each
 * tile can replay its effect: a shake for a tap that can't move, a pop for a
 * tile that just reached home, a hop for a row that just clicked into place.
 */
export interface Fx { k: number; shake?: number; home: number[]; rows: number[]; delay: Record<number, number> }

export interface BoardProps {
  game: SlideGame; fx: Fx; solved: boolean; newBest: boolean; peek: boolean
  /** The tile at `pos` was tapped or dragged. */
  onMove: (pos: number, dragged?: boolean) => void
  onSwipe: (dir: Dir) => void
  /** A tap after the solve: enough of the show. */
  onOver: () => void
  mascot: ReactNode
}
export const labelOf = (g: SlideGame, v: number, at: number) => `${g.set === 'maths' ? `${g.sums[v]}, worth ${v}` : `Tile ${v}`}, row ${Math.floor(at / g.n) + 1}, column ${(at % g.n) + 1}`

/** A finger on the board: a drag of the line toward the gap, or a swipe. */
interface Touch { id: number; x0: number; y0: number; pos: number | null; line: ReturnType<typeof lineToGap>; moved: boolean; dist: number; t: number; v: number }

/** Slide without 3D: while the tray is on its way, and for browsers that can't show it. */
export default function SlideFlat({ game: g, fx, solved, peek, onMove: move, onSwipe: go, onOver, mascot }: BoardProps) {
  const [size, setSize] = useState({ w: 0, h: 0 }), [drag, setDrag] = useState<null | { cells: number[]; dx: number; dy: number }>(null), touch = useRef<Touch | null>(null), maths = g.set === 'maths'
  // Board geometry, so tiles can be placed (and dragged) in pixels.
  const n = g.n, gapPx = GAP_PX[n]
  const cw = (size.w - gapPx * (n - 1)) / n, ch = (size.h - gapPx * (n - 1)) / n
  const spanOf = (dir: Dir) => (dir === 'left' || dir === 'right' ? cw : ch) + gapPx
  const signOf = (dir: Dir) => (dir === 'right' || dir === 'down' ? 1 : -1)
  const measure = useCallback((el: HTMLDivElement | null) => {
    if (!el) return
    const set = () => setSize(s => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }))
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // One pointer handles taps, drags and swipes. Pressing a tile in line with
  // the gap picks up that whole line, which then follows the finger (up to
  // one cell). Pressing anywhere else and swiping moves by direction.
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (solved) { onOver(); return }
    if (touch.current) return
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-pos]')
    const pos = el ? Number(el.dataset.pos) : null
    touch.current = { id: e.pointerId, x0: e.clientX, y0: e.clientY, pos, line: pos === null ? null : lineToGap(g.board, n, pos), moved: false, dist: 0, t: e.timeStamp, v: 0 }
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const s = touch.current
    if (!s || s.id !== e.pointerId) return
    const dx = e.clientX - s.x0, dy = e.clientY - s.y0
    if (!s.moved && Math.hypot(dx, dy) > 6) s.moved = true
    if (!s.line || !s.moved) return
    const { dir, cells } = s.line, sign = signOf(dir), horiz = dir === 'left' || dir === 'right'
    const dist = dragDistance((horiz ? dx : dy) * sign, spanOf(dir))
    const dt = Math.max(1, e.timeStamp - s.t)
    s.v = s.v * 0.4 + ((dist - s.dist) / dt) * 0.6 // smoothed speed toward the gap, px per ms
    s.dist = dist; s.t = e.timeStamp
    setDrag({ cells: cells.map(p => g.board[p]), dx: horiz ? dist * sign : 0, dy: horiz ? 0 : dist * sign })
  }
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const s = touch.current
    if (!s || s.id !== e.pointerId) return
    touch.current = null
    setDrag(null)
    if (!s.moved) { if (s.pos !== null) move(s.pos); return } // a tap
    if (s.line) {
      if (s.pos !== null && dragCommits(s.dist, spanOf(s.line.dir), s.v)) move(s.pos, true)
      return // otherwise the line springs back by itself
    }
    const dx = e.clientX - s.x0, dy = e.clientY - s.y0
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
  }
  const onCancel = () => { touch.current = null; setDrag(null) }

  const tiles = Array.from({ length: n * n - 1 }, (_, i) => i + 1)
  const gapAt = g.board.indexOf(0)
  const xy = (pos: number) => ({ x: (pos % n) * (cw + gapPx), y: Math.floor(pos / n) * (ch + gapPx) })
  const inLine = (pos: number) => pos !== gapAt && (Math.floor(pos / n) === Math.floor(gapAt / n) || pos % n === gapAt % n)

  return (
    <div className="relative mx-auto" style={{ width: 'min(100%, 28rem, 62dvh)' }}>
      <div className="pointer-events-none absolute -top-9 -right-3 z-10">{mascot}</div>
      <div         onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
        className="mx-auto aspect-square w-full touch-none select-none rounded-2xl p-2 pb-3" style={TRAY}>
        <div ref={measure} className="relative h-full w-full">
          {size.w > 0 && <>
            {/* the gap: a soft breathing outline that shows where tiles can go */}
            {!solved && <Gap at={xy(gapAt)} w={cw} h={ch} />}
            {tiles.map(v => {
              const at = g.board.indexOf(v), home = v - 1
              const [face, side, ink] = ROW_COLOURS[Math.floor(home / n)]
              const dragged = drag?.cells.includes(v) ?? false
              const p = xy(at)
              return (
                <Tile key={`${n}-${v}`} pos={at} x={p.x + (dragged ? drag!.dx : 0)} y={p.y + (dragged ? drag!.dy : 0)} w={cw} h={ch}
                  dragging={dragged} delay={fx.delay[v] ?? 0} face={face} side={side} ink={ink} movable={!solved && inLine(at)}
                  fxKey={fx.k} shake={fx.shake === v} pop={fx.home.includes(v)} hop={fx.rows.includes(Math.floor(at / n)) ? (at % n) * 0.05 : null}
                  wave={solved ? (Math.floor(home / n) + (home % n)) * 0.06 : null}
                  label={labelOf(g, v, at)}
                  className={`num font-bold leading-none ${FONT[g.set][n]}`}
                  onKey={() => move(at)}>
                  {maths ? g.sums[v] : v}
                  {maths && peek && <span className="absolute right-1 bottom-1 rounded-lg bg-white/85 px-1 text-[11px] text-deep">{v}</span>}
                </Tile>
              )
            })}
            {/* a row clicking into place: a shine sweeps across it */}
            {fx.rows.map(r => (
              <div key={`${fx.k}-${r}`} aria-hidden="true" className="pointer-events-none absolute left-0 z-20 overflow-hidden rounded-xl"
                style={{ top: r * (ch + gapPx), width: size.w, height: ch }}>
                <motion.div className="h-full w-1/2" style={{ background: 'linear-gradient(100deg, transparent, rgba(255,255,255,.85), transparent)' }}
                  initial={{ x: '-100%' }} animate={{ x: '220%' }} transition={{ duration: 0.65, delay: 0.15, ease: 'easeOut' }} />
              </div>
            ))}
            {/* solved: the missing last tile drops into the corner */}
            {solved && <LastTile n={n} at={xy(n * n - 1)} w={cw} h={ch} />}
          </>}
        </div>
      </div>
    </div>
  )
}
