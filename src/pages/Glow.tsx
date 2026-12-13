import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { bestKey, isDark, litCount, par, press, scramble, xpForSolve, type Size } from '../lib/glow'
import { setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { formatMs } from '../lib/dates'
import { buzz, sfx } from '../lib/sound'

const GAP: Record<number, string> = { 3: 'gap-3', 4: 'gap-2.5', 5: 'gap-2' }

interface Game { n: Size; start: number[]; board: number[]; par: number; presses: number; startedAt: number | null; last: number | null }
const newGame = (n: Size): Game => {
  const board = scramble(Math.random, n)
  return { n, start: board, board, par: par(board, n)!, presses: 0, startedAt: null, last: null }
}

export default function Glow() {
  const d = useData()
  const [g, setG] = useState(() => newGame(4))
  const [now, setNow] = useState(0)
  const [won, setWon] = useState<null | { ms: number; reward: Reward; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const solved = won !== null
  useImmersive(g.startedAt !== null && !celebrate)

  const fresh = (n = g.n) => { setG(newGame(n)); setWon(null); setCelebrate(false) }
  const restart = () => { sfx.tap(); setG({ ...g, board: g.start, presses: 0, startedAt: null, last: null }) }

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
    const next: Game = { ...g, board, presses: g.presses + 1, startedAt: g.startedAt ?? t, last: pos }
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
          className={`mx-auto grid aspect-square w-full max-w-md select-none rounded-2xl bg-deep p-3 pb-4 ${GAP[n]}`}
          style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}>
          {g.board.map((on, pos) => {
            const r = Math.floor(pos / n), c = pos % n
            const hit = g.last !== null && (pos === g.last || Math.abs(pos - g.last) === n || (Math.abs(pos - g.last) === 1 && Math.floor(g.last / n) === r))
            return (
              <motion.button key={`${n}-${pos}-${hit ? g.presses : 0}`} type="button" onClick={() => tap(pos)} disabled={solved}
                aria-label={`Row ${r + 1}, column ${c + 1}, ${on ? 'lit' : 'dark'}`} aria-pressed={!!on}
                initial={hit ? { scale: 0.82 } : false} animate={solved ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                whileTap={{ scale: 0.9, y: 3 }}
                transition={solved ? { delay: (r + c) * 0.06, duration: 0.4 } : { type: 'spring', stiffness: 700, damping: 18 }}
                className="rounded-xl transition-colors duration-150"
                style={on
                  ? { background: 'radial-gradient(circle at 50% 40%, #fff6c9, #ffc83d 60%)', boxShadow: '0 5px 0 #d99a00, 0 0 22px 2px #ffc83d88' }
                  : { background: '#3a3070', boxShadow: '0 5px 0 #1a1438' }} />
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
        <p className="mt-3 text-center text-sm font-bold text-muted">{overPar ? 'Over par. Restart to try the shorter way.' : 'Tap a cell · Tab + Enter on a keyboard'}</p>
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
