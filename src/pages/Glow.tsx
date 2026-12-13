import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { bestKey, isDark, litCount, par, press, reach, scramble, xpForSolve, type Size } from '../lib/glow'
import { setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { formatMs } from '../lib/dates'
import { buzz, sfx } from '../lib/sound'

const GAP: Record<number, string> = { 3: 'gap-3', 4: 'gap-2.5', 5: 'gap-2' }

/**
 * Each cell is a two-sided card: the front shows its starting light, the back
 * the opposite. A flip turns it half a turn (180°), so its total turn always
 * says which side is up. `turn[pos]` holds [degrees about X, degrees about Y].
 */
type Turn = [number, number]
interface Game { n: Size; start: number[]; board: number[]; turn: Turn[]; par: number; presses: number; startedAt: number | null; last: number | null }
const flat = (n: number): Turn[] => Array.from({ length: n * n }, () => [0, 0])
const newGame = (n: Size): Game => {
  const board = scramble(Math.random, n)
  return { n, start: board, board, turn: flat(n), par: par(board, n)!, presses: 0, startedAt: null, last: null }
}

/**
 * Turn the pressed cell and its neighbours over, each tipping away from the
 * press like a ripple: left/right neighbours about the vertical axis, the
 * ones above/below about the horizontal axis.
 */
function flipTurns(turn: Turn[], n: number, pos: number): Turn[] {
  const out = turn.map(t => [...t] as Turn)
  for (const p of reach(pos, n)) {
    const d = p - pos
    if (d === 0 || d === 1) out[p][1] += 180
    else if (d === -1) out[p][1] -= 180
    else if (d === -n) out[p][0] += 180
    else out[p][0] -= 180
  }
  return out
}

// Faces are symmetric so a card looks the same whichever way it was turned.
// The 3D edge lives on a base that doesn't turn (see the cell's wrapper).
const LIT = { background: 'radial-gradient(circle at 50% 50%, #fff8d6, #ffd24d 45%, #ffc83d 75%)', boxShadow: '0 0 18px 1px #ffc83d99' }
const UNLIT = { background: 'light-dark(#e4dbff, #3a3070)' }
const EDGE = { lit: '#d99a00', unlit: 'light-dark(#c9b8ff, #1a1438)' }

export default function Glow() {
  const d = useData()
  const [g, setG] = useState(() => newGame(4))
  const [now, setNow] = useState(0)
  const [won, setWon] = useState<null | { ms: number; reward: Reward; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const solved = won !== null
  useImmersive(g.startedAt !== null && !celebrate)

  const fresh = (n = g.n) => { setG(newGame(n)); setWon(null); setCelebrate(false) }
  const [aim, setAim] = useState<number | null>(null)
  const restart = () => { sfx.tap(); setG({ ...g, board: g.start, turn: flat(g.n), presses: 0, startedAt: null, last: null }) }

  useEffect(() => {
    if (g.startedAt === null || solved) return
    const id = window.setInterval(() => setNow(performance.now()), 250)
    return () => clearInterval(id)
  }, [g.startedAt, solved])

  const tap = (pos: number) => {
    if (solved) return
    const board = press(g.board, g.n, pos)
    if (!board) return
    const t = performance.now()
    const next: Game = { ...g, board, turn: flipTurns(g.turn, g.n, pos), presses: g.presses + 1, startedAt: g.startedAt ?? t, last: pos }
    setG(next); setNow(t)
    // Rising pitch as the board gets darker, so progress is audible.
    sfx.correct(Math.max(0, 12 - Math.round((litCount(board) / board.length) * 12)))
    buzz(15)
    if (isDark(board)) {
      const ms = t - (next.startedAt ?? t)
      const atPar = next.presses <= g.par
      const newBest = setBest(bestKey(g.n), next.presses, true)
      const reward = completeOther('glow', { correct: 1, attempted: 1, durationMs: ms, score: next.presses, xp: xpForSolve(g.n, atPar, newBest), tag: `${g.n}` })
      setWon({ ms, reward, newBest }); sfx.win()
      window.setTimeout(() => setCelebrate(true), 1100)
    }
  }

  const best = d.best[bestKey(g.n)]
  const atPar = g.presses <= g.par
  if (won && celebrate) return (
    <Celebrate reward={won.reward} mood={atPar ? 'cheer' : undefined} kicker={`${g.n}×${g.n} GLOW · LIGHTS DOWN`} headline={atPar ? 'Perfect par!' : 'All dark!'}
      sub={atPar ? `Cleared in the fewest presses possible: ${g.par}.` : `Par was ${g.par}. Can you find the shorter way?`}
      onAgain={() => fresh()} againLabel="Next board"
      tiles={<>
        <PopTile label="PRESSES" tone="sun">{g.presses}</PopTile>
        <PopTile label="PAR" tone="mint">{g.par}</PopTile>
        <PopTile label="TIME" tone="sky">{formatMs(won.ms)}</PopTile>
      </>} />
  )

  const n = g.n
  const elapsed = g.startedAt === null ? 0 : (won ? won.ms : Math.max(0, now - g.startedAt))
  const lit = litCount(g.board)
  const overPar = g.presses > g.par

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Glow" sub="Tap a light to flip it and its four neighbours. Turn the whole board dark in as few presses as you can." />
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented value={n} onChange={v => fresh(v)} options={[{ v: 3, label: '3×3' }, { v: 4, label: '4×4' }, { v: 5, label: '5×5' }]} />
        <span className="num rounded-2xl bg-card px-3 py-1.5 text-sm font-bold text-muted shadow-[0_3px_0_var(--color-side)]">{lit} lit · {formatClock(elapsed)}</span>
      </div>
      <div className="mb-4 grid grid-cols-3 gap-2.5">
        <Stat label="PRESSES" face="#ffc83d" side="#d99a00" ink="#4a2c00" text={overPar ? 'var(--color-bad)' : 'light-dark(#8a5a00, #ffc83d)'}>{g.presses}</Stat>
        <Stat label="PAR" face="#22c493" side="#138a66" ink="#0b3d2e" text="light-dark(#0f7a58, #3fd9a6)">{g.par}</Stat>
        <Stat label="BEST" face="#ffa76b" side="#d6702e" ink="#5c2400" text="light-dark(#a4500f, #ffa76b)">{best ?? '–'}</Stat>
      </div>
      <Card className="p-4">
        <div role="group" aria-label={`Light board, ${n} by ${n}, ${lit} lit`}
          className={`mx-auto grid aspect-square w-full max-w-md select-none rounded-2xl bg-soft p-3 shadow-[inset_0_3px_0_var(--color-side)] ${GAP[n]}`}
          style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${n}, minmax(0, 1fr))` }}>
          {g.board.map((on, pos) => {
            const r = Math.floor(pos / n), c = pos % n
            const [rx, ry] = g.turn[pos]
            // Ripple: the pressed cell turns first, its neighbours a beat later.
            const delay = g.last === null || pos === g.last ? 0 : 0.07
            const aimed = !solved && aim !== null && reach(aim, n).includes(pos)
            return (
              <motion.div key={`${n}-${pos}`} className="relative" style={{ perspective: 500 }}
                animate={solved ? { scale: [1, 1.14, 1] } : { scale: aimed ? 1.04 : 1 }}
                transition={solved ? { delay: (r + c) * 0.06, duration: 0.4 } : { type: 'spring', stiffness: 500, damping: 22 }}>
                <span aria-hidden className="absolute inset-x-0 top-[5px] bottom-[-5px] rounded-xl transition-colors duration-200" style={{ background: on ? EDGE.lit : EDGE.unlit, transitionDelay: '120ms' }} />
                <motion.button type="button" onClick={() => tap(pos)} disabled={solved}
                  onPointerEnter={e => { if (e.pointerType === 'mouse') setAim(pos) }} onPointerLeave={() => setAim(null)}
                  onFocus={() => setAim(pos)} onBlur={() => setAim(null)}
                  aria-label={`Row ${r + 1}, column ${c + 1}, ${on ? 'lit' : 'dark'}`} aria-pressed={!!on}
                  className="relative block h-full w-full rounded-xl" style={{ transformStyle: 'preserve-3d' }}
                  initial={false} animate={{ rotateX: rx, rotateY: ry }} whileTap={{ scale: 0.9 }}
                  transition={{ type: 'spring', stiffness: 260, damping: 21, delay }}>
                  <span className="absolute inset-0 rounded-xl [backface-visibility:hidden]" style={g.start[pos] ? LIT : UNLIT} />
                  <span className="absolute inset-0 rounded-xl [backface-visibility:hidden]" style={{ ...(g.start[pos] ? UNLIT : LIT), transform: 'rotateY(180deg)' }} />
                </motion.button>
                {aimed && <span aria-hidden className={`pointer-events-none absolute -inset-1 rounded-2xl border-[3px] border-violet ${pos === aim ? '' : 'border-dashed opacity-70'}`} />}
              </motion.div>
            )
          })}
        </div>
        <div className="mt-5 flex gap-3">
          <Btn tone="white" onClick={restart} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved || g.presses === 0}>
            <Icon name="back" size={20} className="mr-1 inline" />Restart
          </Btn>
          <Btn tone="violet" onClick={() => fresh()} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="refresh" size={20} className="mr-1 inline" />New board
          </Btn>
        </div>
        <p className="mt-3 text-center text-sm font-bold text-muted">{overPar ? 'Over par. Restart to try the shorter way.' : 'Each press flips the cell and the four around it · hover or Tab to preview'}</p>
      </Card>
      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">How to think about it</h2>
        <p className="mt-2 font-semibold leading-relaxed text-body">Each light only cares whether it has been flipped an odd or even number of times. That's counting mod 2: two flips cancel. So the order you press in never matters, and pressing a cell twice is wasted. A best solution is just a set of cells, each pressed once.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Chase the lights down: for every lit cell in a row, press the cell directly below it. That clears the row without touching anything above. Repeat to the bottom. Whatever is left on the last row tells you which top-row cells to press first; then chase again. Par is the fewest presses that can possibly work.</p>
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
