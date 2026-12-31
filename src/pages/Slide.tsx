import { useEffect, useRef, useState } from 'react'
import { AnimatePresence } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { Stat } from '../components/SlidePieces'
import SlideTray from '../components/SlideTray'
import type { Fx, SlideGame } from '../components/SlideFlat'
import SlideHowTo from '../components/SlideHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'
import { bestKey, doneRows, isSolved, lineToGap, pickSums, shuffle, slide, SIZES, tileFor, xpForSolve, type Dir, type Size, type TileSet } from '../lib/slide'
import { markTried, setBest, useData } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { formatMs } from '../lib/dates'
import { buzz, sfx } from '../lib/sound'

/** A first visit opens on the gentlest board, 3×3 with plain numbers; after that, the last one you picked. */
const SIZE_KEY = 'mathme:slide:size', SET_KEY = 'mathme:slide:set'
const TILE_SETS: readonly TileSet[] = ['numbers', 'maths']

interface Game extends SlideGame { startedAt: number | null; cheered: number[] }
let dealt = 0
const newGame = (n: Size, set: TileSet): Game => {
  const board = shuffle(Math.random, n)
  // rows already in place after the shuffle were not earned, so they are not celebrated
  return { id: ++dealt, n, set, board, sums: pickSums(Math.random, n), moves: 0, startedAt: null, cheered: doneRows(board, n) }
}

export default function Slide() {
  const d = useData()
  const [g, setG] = useState(() => newGame(loadPref(SIZE_KEY, 3, SIZES), loadPref(SET_KEY, 'numbers', TILE_SETS)))
  const [peek, setPeek] = useState(false)
  const [now, setNow] = useState(0)
  const [won, setWon] = useState<null | { ms: number; reward: Reward; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [fx, setFx] = useState<Fx>({ k: 0, home: [], rows: [], delay: {} })
  const [pi, react] = usePi('focus')
  const help = useHowTo('slide')
  /** Whether the 3D tray is showing: it makes its own sounds, when its blocks really knock. */
  const tray = useRef(false), over = useRef(0)
  useEffect(() => () => clearTimeout(over.current), [])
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
    clearTimeout(over.current); setG(newGame(n, set)); setWon(null); setCelebrate(false); setPeek(false)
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

    if (!tray.current) sfx.slide(r.moved)
    if (!tray.current && reveal && home.length) {
      // the note rises as more of the board comes together
      const inPlace = r.board.filter((v, i) => v === i + 1).length
      sfx.plink(Math.round((inPlace / (r.board.length - 1)) * 12))
    }
    if (newRows.length) { if (!tray.current) window.setTimeout(() => sfx.combo(), 120); buzz(30); react('aha') }

    if (win) {
      const ms = t - (next.startedAt ?? t)
      const newBest = setBest(bestKey(g.n, g.set), next.moves, true)
      const reward = completeOther('slide', { correct: 1, attempted: 1, durationMs: ms, score: next.moves, xp: xpForSolve(g.n, g.set, newBest), tag: `${g.n}:${g.set}` })
      setWon({ ms, reward, newBest }); setPeek(false); sfx.win(); react('party')
      over.current = window.setTimeout(() => setCelebrate(true), tray.current ? 2800 : 1400) // let the wave, the last block and Pi's climb play first; a tap skips it
    }
  }
  const go = (dir: Dir) => move(tileFor(g.board, g.n, dir))

  // Arrow keys (and WASD) move the tile beside the gap in that direction. Not while How to play is open: its arrows turn the pages.
  useEffect(() => {
    if (help.open) return
    const keys: Record<string, Dir> = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', a: 'left', d: 'right', w: 'up', s: 'down' }
    const onKey = (e: KeyboardEvent) => {
      if (celebrate || e.metaKey || e.ctrlKey || e.altKey) return
      const dir = keys[e.key]
      if (dir) { e.preventDefault(); go(dir) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const best = d.best[bestKey(g.n, g.set)]
  if (won && celebrate) return (
    <Celebrate rang best={won.newBest} reward={won.reward} mood={won.newBest ? 'starstruck' : 'party'} kicker={`${g.n}×${g.n} ${g.set === 'maths' ? 'MATHS' : 'NUMBERS'} · SOLVED`} headline="Solved!"
      sub={won.newBest ? 'New best!' : `Your best is ${best} moves`} onAgain={() => fresh()} againLabel="Next puzzle"
      tiles={<>
        <PopTile label="MOVES" tone="sun">{g.moves}</PopTile>
        <PopTile label="TIME" tone="sky">{formatMs(won.ms)}</PopTile>
        <PopTile label="BEST" tone="orange">{best ?? g.moves}</PopTile>
      </>} />
  )

  const elapsed = g.startedAt === null ? 0 : (won ? won.ms : Math.max(0, now - g.startedAt))
  const n = g.n

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Slide" sub={maths ? 'Put the sums in order, smallest first.' : `Put them back in order, 1 to ${n * n - 1}.`} action={<HowToBtn onClick={help.show} />} />
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <Segmented value={n} onChange={v => fresh(v, g.set)} options={[{ v: 3, label: '3×3' }, { v: 4, label: '4×4' }, { v: 5, label: '5×5' }]} />
        <Segmented value={g.set} onChange={v => fresh(n, v)} options={[{ v: 'numbers', label: '123' }, { v: 'maths', label: 'Maths' }]} />
      </div>
      <div className="mb-3 grid grid-cols-3 gap-2.5">
        <Stat label="MOVES" face="#ffc83d" side="#d99a00" ink="#4a2c00" text="light-dark(#8a5a00, #ffc83d)" bump={g.moves}>{g.moves}</Stat>
        <Stat label="TIME" face="#6fd3ff" side="#2a9fd6" ink="#063a52" text="light-dark(#1a6f99, #6fd3ff)">{formatClock(elapsed)}</Stat>
        <Stat label="BEST" face="#ffa76b" side="#d6702e" ink="#5c2400" text="light-dark(#a4500f, #ffa76b)">{best ?? '–'}</Stat>
      </div>
      <Card className="relative !p-3">
        <SlideTray game={g} fx={fx} solved={solved} newBest={won?.newBest ?? false} peek={peek} held={help.open} onMove={move} onSwipe={go} onOver={() => setCelebrate(true)} onLive={on => { tray.current = on }} mascot={<Mascot {...pi} size={48} />} />
        <div className="mt-3 flex gap-3">
          {maths && <Btn tone="white" onClick={() => setPeek(p => !p)} aria-pressed={peek} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="lightbulb" size={20} className="mr-1 inline" />{peek ? 'Hide values' : 'Show values'}
          </Btn>}
          <Btn tone="violet" onClick={() => fresh()} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="refresh" size={20} className="mr-1 inline" />New shuffle
          </Btn>
        </div>
        <p className="mt-3 text-center text-sm font-bold text-muted">Tap or drag a block · arrow keys · swipe the board</p>
      </Card>
      <Strategy mode="slide">
        <p className="mt-2 font-semibold leading-relaxed text-body">Solve it a row at a time: finish the top row, then the next, and never undo a finished row. With two rows left, switch to columns, left to right. Each tile's colour shows the row it belongs in.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">The last tile of a row is the tricky one. Park it under its spot, slide its neighbour out of the way, and bring both in together. Sliding a whole line at once counts one move per tile, so plan before you tap.</p>
      </Strategy>
      <AnimatePresence>{help.open && <SlideHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}

const formatClock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

