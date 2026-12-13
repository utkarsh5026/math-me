import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { bestKey, isSolved, pickSums, shuffle, slide, tileFor, xpForSolve, type Dir, type Size, type TileSet } from '../lib/slide'
import { setBest, useData } from '../lib/storage'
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
const GAP: Record<number, string> = { 3: 'gap-2.5', 4: 'gap-2', 5: 'gap-1.5' }

interface Game { n: Size; set: TileSet; board: number[]; sums: string[]; moves: number; startedAt: number | null }
const newGame = (n: Size, set: TileSet): Game => ({ n, set, board: shuffle(Math.random, n), sums: pickSums(Math.random, n), moves: 0, startedAt: null })

export default function Slide() {
  const d = useData()
  const [g, setG] = useState(() => newGame(4, 'maths'))
  const [peek, setPeek] = useState(false)
  const [now, setNow] = useState(0)
  const [won, setWon] = useState<null | { ms: number; reward: Reward; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const swipe = useRef<{ x: number; y: number } | null>(null)
  const swiped = useRef(false)
  const solved = won !== null
  useImmersive(g.startedAt !== null && !celebrate)

  const fresh = (n = g.n, set = g.set) => { setG(newGame(n, set)); setWon(null); setCelebrate(false); setPeek(false) }

  // Tick the clock while playing.
  useEffect(() => {
    if (g.startedAt === null || solved) return
    const id = window.setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(id)
  }, [g.startedAt, solved])

  const move = (pos: number | null) => {
    if (pos === null || solved) return
    const r = slide(g.board, g.n, pos)
    if (!r) { buzz(20); return }
    sfx.tap()
    const t = performance.now()
    const next: Game = { ...g, board: r.board, moves: g.moves + r.moved, startedAt: g.startedAt ?? t }
    setG(next); setNow(t)
    if (isSolved(r.board)) {
      const ms = t - (next.startedAt ?? t)
      const newBest = setBest(bestKey(g.n, g.set), next.moves, true)
      const reward = completeOther('slide', { correct: 1, attempted: 1, durationMs: ms, score: next.moves, xp: xpForSolve(g.n, g.set, newBest), tag: `${g.n}:${g.set}` })
      setWon({ ms, reward, newBest }); setPeek(false); sfx.win()
      window.setTimeout(() => setCelebrate(true), 1100) // let the tiles' victory wave play first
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

  const onDown = (e: PointerEvent) => { swipe.current = { x: e.clientX, y: e.clientY } }
  const onUp = (e: PointerEvent) => {
    const s = swipe.current
    swipe.current = null
    if (!s) return
    const dx = e.clientX - s.x, dy = e.clientY - s.y
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return
    swiped.current = true // the click that follows a swipe is not a tap
    window.setTimeout(() => { swiped.current = false }, 50)
    go(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'))
  }

  const best = d.best[bestKey(g.n, g.set)]
  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={`${g.n}×${g.n} ${g.set === 'maths' ? 'MATHS' : 'NUMBERS'} · SOLVED`} headline="Solved!"
      sub={won.newBest ? 'New best!' : `Your best is ${best} moves`} onAgain={() => fresh()} againLabel="Next puzzle"
      tiles={<>
        <PopTile label="MOVES" tone="sun">{g.moves}</PopTile>
        <PopTile label="TIME" tone="sky">{formatMs(won.ms)}</PopTile>
        <PopTile label="BEST" tone="orange">{best ?? g.moves}</PopTile>
      </>} />
  )

  const elapsed = g.startedAt === null ? 0 : (won ? won.ms : Math.max(0, now - g.startedAt))
  const maths = g.set === 'maths'
  const n = g.n
  const tiles = Array.from({ length: n * n - 1 }, (_, i) => i + 1)

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Slide" sub={maths
        ? 'Slide the tiles into order by their value: smallest top-left, the gap bottom-right.'
        : `Slide the tiles back into order, 1 to ${n * n - 1}, with the gap bottom-right.`} />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={n} onChange={v => fresh(v, g.set)} options={[{ v: 3, label: '3×3' }, { v: 4, label: '4×4' }, { v: 5, label: '5×5' }]} />
        <Segmented value={g.set} onChange={v => fresh(n, v)} options={[{ v: 'numbers', label: '123' }, { v: 'maths', label: 'Maths' }]} />
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2.5">
        <Stat label="MOVES" face="#ffc83d" side="#d99a00" ink="#4a2c00" text="light-dark(#8a5a00, #ffc83d)">{g.moves}</Stat>
        <Stat label="TIME" face="#6fd3ff" side="#2a9fd6" ink="#063a52" text="light-dark(#1a6f99, #6fd3ff)">{formatClock(elapsed)}</Stat>
        <Stat label="BEST" face="#ffa76b" side="#d6702e" ink="#5c2400" text="light-dark(#a4500f, #ffa76b)">{best ?? '–'}</Stat>
      </div>
      <Card className="p-4">
        <div role="group" aria-label={`Puzzle board, ${n} by ${n}. Tap a tile in line with the gap, use the arrow keys, or swipe.`}
          onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { swipe.current = null }}
          className={`mx-auto grid aspect-square w-full max-w-md touch-none select-none rounded-2xl bg-soft p-2 pb-3 shadow-[inset_0_3px_0_var(--color-side)] ${GAP[n]}`}
          style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${n}, minmax(0, 1fr))` }}>
          {tiles.map(v => {
            const at = g.board.indexOf(v), home = v - 1
            const [face, side, ink] = ROW_COLOURS[Math.floor(home / n)]
            const wave = (Math.floor(home / n) + (home % n)) * 0.06
            return (
              <motion.button key={`${n}-${v}`} type="button" layout
                transition={{ layout: { type: 'spring', stiffness: 700, damping: 34 } }}
                onClick={() => { if (!swiped.current) move(at) }}
                aria-label={`${maths ? `${g.sums[v]}, worth ${v}` : `Tile ${v}`}, row ${Math.floor(at / n) + 1}, column ${(at % n) + 1}`}
                className={`num relative grid place-items-center rounded-xl font-bold leading-none ${FONT[g.set][n]}`}
                style={{ gridRow: Math.floor(at / n) + 1, gridColumn: (at % n) + 1, background: face, color: ink, boxShadow: `0 5px 0 ${side}` }}>
                <motion.span animate={solved ? { scale: [1, 1.18, 1], rotate: [0, -5, 0] } : { scale: 1, rotate: 0 }}
                  transition={{ delay: solved ? wave : 0, duration: 0.45 }}>
                  {maths ? g.sums[v] : v}
                </motion.span>
                {maths && peek && <span className="absolute right-1 bottom-1 rounded-lg bg-white/85 px-1 text-[11px] text-deep">{v}</span>}
              </motion.button>
            )
          })}
        </div>
        <div className="mt-5 flex gap-3">
          {maths && <Btn tone="white" onClick={() => setPeek(p => !p)} aria-pressed={peek} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="lightbulb" size={20} className="mr-1 inline" />{peek ? 'Hide values' : 'Show values'}
          </Btn>}
          <Btn tone="violet" onClick={() => fresh()} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="refresh" size={20} className="mr-1 inline" />New shuffle
          </Btn>
        </div>
        <p className="mt-3 text-center text-sm font-bold text-muted">Tap a tile · arrow keys · swipe the board</p>
      </Card>
      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">How to think about it</h2>
        <p className="mt-2 font-semibold leading-relaxed text-body">Solve it a row at a time: finish the top row, then the next, and never undo a finished row. With two rows left, switch to columns, left to right. Each tile's colour shows the row it belongs in.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">The last tile of a row is the tricky one. Park it under its spot, slide its neighbour out of the way, and bring both in together. Sliding a whole line at once counts one move per tile, so plan before you tap.</p>
      </Card>
    </div>
  )
}

const formatClock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

function Stat({ label, face, side, ink, text, children }: { label: string; face: string; side: string; ink: string; text: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-2xl text-center" style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
      <div className="pt-1 pb-0.5 text-[11px] font-extrabold tracking-wider" style={{ color: ink }}>{label}</div>
      <div className="num mx-1 mb-1 rounded-xl bg-card py-1.5 text-xl font-bold tabular-nums" style={{ color: text }}>{children}</div>
    </div>
  )
}
