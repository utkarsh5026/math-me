import { useCallback, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { animate, motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { bestKey, doneRows, dragCommits, dragDistance, isSolved, lineToGap, pickSums, shuffle, slide, SIZES, tileFor, xpForSolve, type Dir, type Size, type TileSet } from '../lib/slide'
import { markTried, setBest, useData } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { formatMs } from '../lib/dates'
import { buzz, sfx } from '../lib/sound'

/** Tiles take the colour of the row they belong in: face, 3D side, ink. */
const ROW_COLOURS = [
  ['#6fd3ff', '#2a9fd6', '#063a52'],
  ['#ff8fb8', '#d65a8a', '#5c0f30'],
  ['#ffc83d', '#d99a00', '#4a2c00'],
  ['#22c493', '#138a66', '#0b3d2e'],
  ['#c9b8ff', '#9a85e6', '#2a1f5c'],
]
/** Text size per board size, for plain numbers and for sums. */
const FONT: Record<TileSet, Record<number, string>> = {
  numbers: { 3: 'text-5xl', 4: 'text-4xl', 5: 'text-2xl' },
  maths: { 3: 'text-3xl', 4: 'text-xl sm:text-2xl', 5: 'text-sm sm:text-lg' },
}
/** Space between tiles in px, per board size. */
const GAP_PX: Record<number, number> = { 3: 10, 4: 8, 5: 6 }
const SPRING = { type: 'spring', stiffness: 700, damping: 34 } as const
/** A first visit opens on the gentlest board, 3×3 with plain numbers; after that, the last one you picked. */
const SIZE_KEY = 'mathme:slide:size', SET_KEY = 'mathme:slide:set'
const TILE_SETS: readonly TileSet[] = ['numbers', 'maths']

interface Game { n: Size; set: TileSet; board: number[]; sums: string[]; moves: number; startedAt: number | null; cheered: number[] }
const newGame = (n: Size, set: TileSet): Game => {
  const board = shuffle(Math.random, n)
  // rows already in place after the shuffle were not earned, so they are not celebrated
  return { n, set, board, sums: pickSums(Math.random, n), moves: 0, startedAt: null, cheered: doneRows(board, n) }
}

/**
 * One-off effects from the latest move. `k` changes on every move so each
 * tile can replay its effect: a shake for a tap that can't move, a pop for a
 * tile that just reached home, a hop for a row that just clicked into place.
 */
interface Fx { k: number; shake?: number; home: number[]; rows: number[]; delay: Record<number, number> }

/** A finger on the board: a drag of the line toward the gap, or a swipe. */
interface Touch { id: number; x0: number; y0: number; pos: number | null; line: ReturnType<typeof lineToGap>; moved: boolean; dist: number; t: number; v: number }

export default function Slide() {
  const d = useData()
  const [g, setG] = useState(() => newGame(loadPref(SIZE_KEY, 3, SIZES), loadPref(SET_KEY, 'numbers', TILE_SETS)))
  const [peek, setPeek] = useState(false)
  const [now, setNow] = useState(0)
  const [won, setWon] = useState<null | { ms: number; reward: Reward; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [fx, setFx] = useState<Fx>({ k: 0, home: [], rows: [], delay: {} })
  const [pi, react] = usePi('focus')
  const [size, setSize] = useState({ w: 0, h: 0 })
  const [drag, setDrag] = useState<null | { cells: number[]; dx: number; dy: number }>(null)
  const touch = useRef<Touch | null>(null)
  const solved = won !== null
  const maths = g.set === 'maths'
  // Home pops tell you a tile is in the right cell. On sums that would give the
  // value away, so in maths mode they only show while the values are shown.
  const reveal = !maths || peek
  useImmersive(g.startedAt !== null && !celebrate)

  const fresh = (n = g.n, set = g.set) => {
    if (g.moves > 0 && !solved) markTried('slide') // giving up on a shuffle is a try
    if (n !== g.n) savePref(SIZE_KEY, n)
    if (set !== g.set) savePref(SET_KEY, set)
    setG(newGame(n, set)); setWon(null); setCelebrate(false); setPeek(false); setDrag(null); touch.current = null
  }

  // Tick the clock while playing.
  useEffect(() => {
    if (g.startedAt === null || solved) return
    const id = window.setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(id)
  }, [g.startedAt, solved])

  const move = (pos: number | null, dragged = false) => {
    if (pos === null || solved) return
    const line = lineToGap(g.board, g.n, pos)
    const r = slide(g.board, g.n, pos)
    if (!line || !r) {
      buzz(20); sfx.bump()
      if (g.board[pos]) setFx(f => ({ k: f.k + 1, shake: g.board[pos], home: [], rows: [], delay: {} }))
      return
    }
    const t = performance.now()
    const movedTiles = line.cells.map(p => g.board[p])
    // A tapped line slides like a train: the tile nearest the gap leaves first.
    const delay = dragged ? {} : Object.fromEntries(movedTiles.map((v, i) => [v, i * 0.035]))
    const home = movedTiles.filter(v => r.board[v - 1] === v)
    const win = isSolved(r.board)
    // the solve has its own celebration, so a row finished by the last move isn't cheered separately
    const newRows = win ? [] : doneRows(r.board, g.n).filter(row => !g.cheered.includes(row))
    const next: Game = { ...g, board: r.board, moves: g.moves + r.moved, startedAt: g.startedAt ?? t, cheered: [...g.cheered, ...newRows] }
    setG(next); setNow(t)
    setFx(f => ({ k: f.k + 1, home: reveal ? home : [], rows: newRows, delay }))

    sfx.slide(r.moved)
    if (reveal && home.length) {
      // the note rises as more of the board comes together
      const inPlace = r.board.filter((v, i) => v === i + 1).length
      sfx.plink(Math.round((inPlace / (r.board.length - 1)) * 12))
    }
    if (newRows.length) { window.setTimeout(() => sfx.combo(), 120); buzz(30); react('aha') }

    if (win) {
      const ms = t - (next.startedAt ?? t)
      const newBest = setBest(bestKey(g.n, g.set), next.moves, true)
      const reward = completeOther('slide', { correct: 1, attempted: 1, durationMs: ms, score: next.moves, xp: xpForSolve(g.n, g.set, newBest), tag: `${g.n}:${g.set}` })
      setWon({ ms, reward, newBest }); setPeek(false); sfx.win(); react('party')
      window.setTimeout(() => setCelebrate(true), 1400) // let the victory wave and the last tile play first
    }
  }
  const go = (dir: Dir) => move(tileFor(g.board, g.n, dir))

  // Arrow keys (and WASD) move the tile beside the gap in that direction.
  useEffect(() => {
    const keys: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' }
    const onKey = (e: KeyboardEvent) => {
      if (celebrate || e.metaKey || e.ctrlKey || e.altKey) return
      const dir = keys[e.key]
      if (dir) { e.preventDefault(); go(dir) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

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
    if (solved || touch.current) return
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
    if (!s.moved) { move(s.pos); return } // a tap
    if (s.line) {
      if (dragCommits(s.dist, spanOf(s.line.dir), s.v)) move(s.pos, true)
      return // otherwise the line springs back by itself
    }
    const dx = e.clientX - s.x0, dy = e.clientY - s.y0
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
  }
  const onCancel = () => { touch.current = null; setDrag(null) }

  const best = d.best[bestKey(g.n, g.set)]
  if (won && celebrate) return (
    <Celebrate reward={won.reward} mood={won.newBest ? 'starstruck' : 'party'} kicker={`${g.n}×${g.n} ${g.set === 'maths' ? 'MATHS' : 'NUMBERS'} · SOLVED`} headline="Solved!"
      sub={won.newBest ? 'New best!' : `Your best is ${best} moves`} onAgain={() => fresh()} againLabel="Next puzzle"
      tiles={<>
        <PopTile label="MOVES" tone="sun">{g.moves}</PopTile>
        <PopTile label="TIME" tone="sky">{formatMs(won.ms)}</PopTile>
        <PopTile label="BEST" tone="orange">{best ?? g.moves}</PopTile>
      </>} />
  )

  const elapsed = g.startedAt === null ? 0 : (won ? won.ms : Math.max(0, now - g.startedAt))
  const tiles = Array.from({ length: n * n - 1 }, (_, i) => i + 1)
  const gapAt = g.board.indexOf(0)
  const xy = (pos: number) => ({ x: (pos % n) * (cw + gapPx), y: Math.floor(pos / n) * (ch + gapPx) })
  const inLine = (pos: number) => pos !== gapAt && (Math.floor(pos / n) === Math.floor(gapAt / n) || pos % n === gapAt % n)
  const [lastFace, lastSide, lastInk] = ROW_COLOURS[n - 1]

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Slide" sub={maths
        ? 'Slide the tiles into order by their value: smallest top-left, the gap bottom-right.'
        : `Slide the tiles back into order, 1 to ${n * n - 1}, with the gap bottom-right.`} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={n} onChange={v => fresh(v, g.set)} options={[{ v: 3, label: '3×3' }, { v: 4, label: '4×4' }, { v: 5, label: '5×5' }]} />
        <Segmented value={g.set} onChange={v => fresh(n, v)} options={[{ v: 'numbers', label: '123' }, { v: 'maths', label: 'Maths' }]} />
      </div>
      <div className="mb-6 grid grid-cols-3 gap-2.5">
        <Stat label="MOVES" face="#ffc83d" side="#d99a00" ink="#4a2c00" text="light-dark(#8a5a00, #ffc83d)" bump={g.moves}>{g.moves}</Stat>
        <Stat label="TIME" face="#6fd3ff" side="#2a9fd6" ink="#063a52" text="light-dark(#1a6f99, #6fd3ff)">{formatClock(elapsed)}</Stat>
        <Stat label="BEST" face="#ffa76b" side="#d6702e" ink="#5c2400" text="light-dark(#a4500f, #ffa76b)">{best ?? '–'}</Stat>
      </div>
      <Card className="relative p-4">
        <div className="pointer-events-none absolute -top-7 -right-2 z-10"><Mascot {...pi} size={48} /></div>
        <div role="group" aria-label={`Puzzle board, ${n} by ${n}. Tap or drag a tile in line with the gap, use the arrow keys, or swipe.`}
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel}
          className="mx-auto aspect-square w-full max-w-md touch-none select-none rounded-2xl bg-soft p-2 pb-3 shadow-[inset_0_3px_0_var(--color-side)]">
          <div ref={measure} className="relative h-full w-full">
            {size.w > 0 && <>
              {/* the gap: a soft breathing outline that shows where tiles can go */}
              {!solved && (
                <motion.div aria-hidden="true" initial={false} animate={xy(gapAt)} transition={SPRING}
                  className="pointer-events-none absolute top-0 left-0" style={{ width: cw, height: ch }}>
                  <motion.div className="h-full w-full rounded-xl border-[3px] border-dashed border-side"
                    animate={{ opacity: [0.35, 0.85, 0.35], scale: [0.94, 0.98, 0.94] }} transition={{ duration: 1.8, repeat: Infinity, ease: 'easeInOut' }} />
                </motion.div>
              )}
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
                    label={`${maths ? `${g.sums[v]}, worth ${v}` : `Tile ${v}`}, row ${Math.floor(at / n) + 1}, column ${(at % n) + 1}`}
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
              {solved && (
                <motion.div aria-hidden="true" className="absolute top-0 left-0 z-10 grid place-items-center rounded-xl"
                  style={{ ...xy(n * n - 1), width: cw, height: ch, background: lastFace, color: lastInk, boxShadow: `0 5px 0 ${lastSide}` }}
                  initial={{ opacity: 0, scale: 0.3, rotate: -40 }} animate={{ opacity: 1, scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 400, damping: 14, delay: (2 * n - 1) * 0.06 + 0.15 }}>
                  <Icon name="star" size={Math.min(cw, ch) * 0.5} />
                </motion.div>
              )}
            </>}
          </div>
        </div>
        <div className="mt-5 flex gap-3">
          {maths && <Btn tone="white" onClick={() => setPeek(p => !p)} aria-pressed={peek} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="lightbulb" size={20} className="mr-1 inline" />{peek ? 'Hide values' : 'Show values'}
          </Btn>}
          <Btn tone="violet" onClick={() => fresh()} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="refresh" size={20} className="mr-1 inline" />New shuffle
          </Btn>
        </div>
        <p className="mt-3 text-center text-sm font-bold text-muted">Tap or drag a tile · arrow keys · swipe the board</p>
      </Card>
      <Strategy mode="slide">
        <p className="mt-2 font-semibold leading-relaxed text-body">Solve it a row at a time: finish the top row, then the next, and never undo a finished row. With two rows left, switch to columns, left to right. Each tile's colour shows the row it belongs in.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">The last tile of a row is the tricky one. Park it under its spot, slide its neighbour out of the way, and bring both in together. Sliding a whole line at once counts one move per tile, so plan before you tap.</p>
      </Strategy>
    </div>
  )
}

interface TileProps {
  pos: number; x: number; y: number; w: number; h: number; dragging: boolean; delay: number
  face: string; side: string; ink: string; movable: boolean
  fxKey: number; shake: boolean; pop: boolean; hop: number | null; wave: number | null
  label: string; className: string; onKey: () => void; children: ReactNode
}

/**
 * One tile. Three layers, each with its own job so animations never fight:
 * the button slides to its cell (or follows a drag 1:1), a plain wrapper plays
 * one-off effects (shake, home pop, row hop), and the face presses down.
 */
function Tile({ pos, x, y, w, h, dragging, delay, face, side, ink, movable, fxKey, shake, pop, hop, wave, label, className, onKey, children }: TileProps) {
  const fxRef = useRef<HTMLDivElement>(null)
  const ringRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = fxRef.current, ring = ringRef.current
    if (!el || !ring || fxKey === 0) return
    if (shake) animate(el, { x: [0, -7, 7, -5, 5, 0] }, { duration: 0.35 })
    if (pop) {
      animate(el, { scale: [1, 1.12, 1] }, { duration: 0.35, delay: 0.12 })
      animate(ring, { opacity: [0.95, 0], scale: [0.9, 1.3] }, { duration: 0.55, delay: 0.12, ease: 'easeOut' })
    }
    if (hop !== null) animate(el, { y: [0, -12, 0] }, { duration: 0.42, delay: 0.15 + hop, ease: 'easeOut' })
    // only replay when a new move happens
  }, [fxKey])

  return (
    <motion.button type="button" data-pos={pos} aria-label={label} initial={false}
      animate={{ x, y }} transition={dragging ? { duration: 0 } : { ...SPRING, delay }}
      onClick={e => { if (e.detail === 0) onKey() }} // keyboard Enter/Space; pointer taps are handled by the board
      className={`absolute top-0 left-0 ${movable ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'}`}
      style={{ width: w, height: h, zIndex: dragging ? 3 : 1 }}>
      <div ref={fxRef} className="h-full w-full">
        <motion.div className={`relative grid h-full w-full place-items-center rounded-xl ${className}`}
          style={{ background: face, color: ink, boxShadow: `0 5px 0 ${side}` }}
          whileTap={{ y: 3, boxShadow: `0 2px 0 ${side}` }} transition={{ type: 'spring', stiffness: 700, damping: 30 }}>
          <motion.span animate={wave !== null ? { scale: [1, 1.18, 1], rotate: [0, -5, 0] } : { scale: 1, rotate: 0 }}
            transition={{ delay: wave ?? 0, duration: 0.45 }}>
            {children}
          </motion.span>
          <span ref={ringRef} aria-hidden="true" className="pointer-events-none absolute -inset-1 rounded-2xl border-4 border-white opacity-0" />
        </motion.div>
      </div>
    </motion.button>
  )
}

const formatClock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

function Stat({ label, face, side, ink, text, bump, children }: { label: string; face: string; side: string; ink: string; text: string; bump?: number; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl text-center" style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
      <div className="pt-1 pb-0.5 text-[11px] font-extrabold tracking-wider" style={{ color: ink }}>{label}</div>
      <div className="num mx-1 mb-1 rounded-xl bg-card py-1.5 text-xl font-bold tabular-nums" style={{ color: text }}>
        {/* the number pops each time it changes */}
        <motion.span key={bump} className="inline-block" initial={bump ? { scale: 1.35, y: -2 } : false} animate={{ scale: 1, y: 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 15 }}>{children}</motion.span>
      </div>
    </div>
  )
}
