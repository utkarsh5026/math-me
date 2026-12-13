import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import { bestKey, isDark, litCount, par, press, reach, scramble, SIZES, xpForSolve, type Size } from '../lib/glow'
import { markTried, setBest, useData } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { formatMs } from '../lib/dates'
import { buzz, sfx } from '../lib/sound'
import './glow.css'

interface Game { n: Size; start: number[]; board: number[]; par: number; presses: number; startedAt: number | null; last: number | null }
const newGame = (n: Size): Game => {
  const board = scramble(Math.random, n)
  return { n, start: board, board, par: par(board, n)!, presses: 0, startedAt: null, last: null }
}

/** How long a spark takes to reach a neighbour; the neighbour switches as it lands (matches --glow-land in glow.css). */
const LAND_MS = 170
/** A first visit opens on 3×3; after that, the last size you picked. */
const SIZE_KEY = 'mathme:glow:size'

const pct = (x: number) => `${x * 100}%`
/** Spark direction class for a neighbour 1 to the right or left (up and down depend on the board size). */
const DIR: Record<number, string> = { 1: 'R', [-1]: 'L' }

export default function Glow() {
  const d = useData()
  const [g, setG] = useState(() => newGame(loadPref(SIZE_KEY, 3, SIZES)))
  const [now, setNow] = useState(0)
  const [won, setWon] = useState<null | { ms: number; reward: Reward; newBest: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const solved = won !== null
  useImmersive(g.startedAt !== null && !celebrate)

  // Starting over on a board you've pressed is a try, so the strategy card opens.
  const tried = () => { if (g.presses > 0 && !solved) markTried('glow') }
  const fresh = (n = g.n) => { tried(); if (n !== g.n) savePref(SIZE_KEY, n); setG(newGame(n)); setWon(null); setCelebrate(false) }
  const [aim, setAim] = useState<number | null>(null)
  const restart = () => { sfx.tap(); tried(); setG({ ...g, board: g.start, presses: 0, startedAt: null, last: null }) }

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
    // A click now, then a chime as the sparks land, pitched higher the darker the board gets.
    sfx.tap(); buzz(15)
    const level = Math.max(0, 12 - Math.round((litCount(board) / board.length) * 12))
    window.setTimeout(() => sfx.correct(level), LAND_MS)
    if (isDark(board)) {
      const ms = t - (next.startedAt ?? t)
      const atPar = next.presses <= g.par
      const newBest = setBest(bestKey(g.n), next.presses, true)
      const reward = completeOther('glow', { correct: 1, attempted: 1, durationMs: ms, score: next.presses, xp: xpForSolve(g.n, atPar, newBest), tag: `${g.n}`, par: atPar })
      setWon({ ms, reward, newBest }); window.setTimeout(() => sfx.win(), LAND_MS + 150)
      window.setTimeout(() => setCelebrate(true), 1100)
    }
  }

  const best = d.best[bestKey(g.n)]
  const atPar = g.presses <= g.par
  if (won && celebrate) return (
    <Celebrate reward={won.reward} mood={atPar ? 'party' : 'proud'} party kicker={`${g.n}×${g.n} GLOW · LIGHTS DOWN`} headline={atPar ? 'Perfect par!' : 'All dark!'}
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
  const parity = g.presses % 2
  const changed = g.last === null ? [] : reach(g.last, n)
  // Wires join each bulb to the one to its right and the one below. A wire glows while you aim at either end.
  const wires = g.board.flatMap((_, pos) => {
    const r = Math.floor(pos / n), c = pos % n, out: { key: string; hot: boolean; style: CSSProperties }[] = []
    const hot = (q: number) => !solved && aim !== null && (aim === pos || aim === q)
    if (c < n - 1) out.push({ key: `h${pos}`, hot: hot(pos + 1), style: { left: pct((c + 0.5) / n), top: pct((r + 0.5) / n), width: pct(1 / n), height: 6, marginTop: -3 } })
    if (r < n - 1) out.push({ key: `v${pos}`, hot: hot(pos + n), style: { left: pct((c + 0.5) / n), top: pct((r + 0.5) / n), height: pct(1 / n), width: 6, marginLeft: -3 } })
    return out
  })

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Glow" sub="Tap a bulb to flip it and the bulbs wired to it. Turn the whole board dark in as few presses as you can." />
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
        <div role="group" aria-label={`Light board, ${n} by ${n}, ${lit} lit`} onPointerLeave={() => setAim(null)}
          className="glow-board mx-auto aspect-square w-full max-w-md select-none rounded-2xl bg-soft shadow-[inset_0_3px_0_var(--color-side)]">
          <div className="absolute inset-[3%]">
            {wires.map(w => <span key={w.key} aria-hidden className={`glow-wire${w.hot ? ' hot' : ''}`} style={w.style} />)}
            {g.board.map((on, pos) => {
              const r = Math.floor(pos / n), c = pos % n
              const hit = changed.includes(pos), pressed = pos === g.last
              let cls = `glow-bulb ${on ? 'on' : 'off'}`
              if (hit) cls += ` ${on ? 'ign' : 'out'}${parity} ${pressed ? `press${parity}` : 'late'}`
              if (!solved && pos === aim) cls += ' aim'
              if (solved) cls += ' win'
              return (
                <div key={`${n}-${pos}`} className="glow-slot" style={{ left: pct(c / n), top: pct(r / n), width: pct(1 / n), height: pct(1 / n) }}>
                  <button type="button" className={cls} onClick={() => tap(pos)} disabled={solved}
                    style={solved ? { animationDelay: `${(r + c) * 60 + LAND_MS}ms` } : undefined}
                    onPointerEnter={e => { if (e.pointerType === 'mouse') setAim(pos) }}
                    onFocus={() => setAim(pos)} onBlur={() => setAim(null)}
                    aria-label={`Row ${r + 1}, column ${c + 1}, ${on ? 'lit' : 'dark'}`} aria-pressed={!!on}>
                    <span className="glow-dimple" /><span className="glow-fill" /><span className="glow-shine" />
                  </button>
                </div>
              )
            })}
            {g.last !== null && changed.filter(q => q !== g.last).map(q => (
              <span key={`${g.presses}-${q}`} aria-hidden className={`glow-spark ${DIR[q - g.last!] ?? (q - g.last! === n ? 'D' : 'U')}${parity}`}
                style={{ left: pct((g.last! % n) / n), top: pct(Math.floor(g.last! / n) / n), width: pct(1 / n), height: pct(1 / n) }} />
            ))}
          </div>
        </div>
        <div className="mt-5 flex gap-3">
          <Btn tone="white" onClick={restart} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved || g.presses === 0}>
            <Icon name="back" size={20} className="mr-1 inline" />Restart
          </Btn>
          <Btn tone="violet" onClick={() => fresh()} className="flex-1 whitespace-nowrap px-3 text-base" disabled={solved}>
            <Icon name="refresh" size={20} className="mr-1 inline" />New board
          </Btn>
        </div>
        <p className="mt-3 text-center text-sm font-bold text-muted">{overPar ? 'Over par. Restart to try the shorter way.' : 'Each press flips a bulb and the ones wired to it · hover or Tab to see its wires'}</p>
      </Card>
      <Strategy mode="glow">
        <p className="mt-2 font-semibold leading-relaxed text-body">Each light only cares whether it has been flipped an odd or even number of times. That's counting mod 2: two flips cancel. So the order you press in never matters, and pressing a cell twice is wasted. A best solution is just a set of cells, each pressed once.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Chase the lights down: for every lit cell in a row, press the cell directly below it. That clears the row without touching anything above. Repeat to the bottom. Whatever is left on the last row tells you which top-row cells to press first; then chase again. Par is the fewest presses that can possibly work.</p>
      </Strategy>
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
