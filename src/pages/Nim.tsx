import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { HoldBtn } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import { bestKey, columns, LEVEL, LEVELS, xpForWin, type Level } from '../lib/nim'
import { NimDuel } from '../lib/nimDuel'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import NimTable from '../components/NimTable'
import NimHowTo from '../components/NimHowTo'
import { HowToBtn, useHowTo } from '../components/HowTo'

/**
 * Nim: a duel against Ip over towers of macarons, at Ip's own table. Take a
 * macaron and you take every one above it. Whoever takes the last one wins.
 * The rules and Ip's play are in src/lib/nim.ts, how a duel plays out in
 * src/lib/nimDuel.ts, and the table in src/components/NimTable.tsx.
 */

/** How long you watch Ip stamp its feet before the results. A tap skips it. */
const FUME_MS = 1800

export default function Nim() {
  const d = useData()
  const [level, setLevel] = useState<Level>('Easy')
  const [tricky, setTricky] = useState(false)
  const [round, setRound] = useState(0)
  const [streak, setStreak] = useState(0)
  const best = d.best[bestKey(level)] ?? 0
  const help = useHowTo('nim')

  const next = (t = false) => { setTricky(t); setRound(r => r + 1) }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Nim" sub="Take the last macaron to beat Ip." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-3 flex justify-center">
        <Segmented value={level} onChange={l => { setLevel(l); setStreak(0); next() }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </div>
      <Duel key={`${level}-${round}`} level={level} tricky={tricky} streak={streak} best={best} held={help.open}
        onResult={won => { setStreak(s => (won ? s + 1 : 0)); if (!won) markTried('nim') }} onNext={() => next()} onTricky={() => next(true)} />

      <Strategy mode="nim">
        <p className="mt-2 font-semibold leading-relaxed text-body">Start small. With two heaps, copying Ip wins: keep the heaps equal and Ip always has to break them. So what is the "equal" for three heaps?</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Split every heap into 8s, 4s, 2s and 1s, the way you'd write it in binary. Look at the 8-4-2-1 view after Ip moves: Ip always leaves an even number in every column.</p>
      </Strategy>
      <AnimatePresence>{help.open && <NimHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}

function Duel({ level, tricky, streak, best, held, onResult, onNext, onTricky }: {
  level: Level; tricky: boolean; streak: number; best: number; held: boolean
  onResult: (won: boolean) => void; onNext: () => void; onTricky: () => void
}) {
  const [duel] = useState(() => new NimDuel(level, tricky))
  const [, redraw] = useState(0)
  const [bits, setBits] = useState(false)
  const [won, setWon] = useState<null | { reward: Reward; streak: number; newBest: boolean; coached: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const started = useRef<number | null>(null)
  const { phase, moves, heaps: sizes } = duel
  useImmersive(moves > 0 && !celebrate)

  /** The win counts the moment you take the last one, however soon you leave. */
  const finish = () => {
    const nextStreak = streak + 1
    const newBest = setBest(bestKey(level), nextStreak)
    const ms = started.current === null ? 0 : performance.now() - started.current
    const reward = completeOther('nim', { correct: 1, attempted: 1, durationMs: ms, score: nextStreak, xp: xpForWin(level, duel.coached), tag: bestKey(level), helped: duel.coached })
    onResult(true)
    setWon({ reward, streak: nextStreak, newBest, coached: duel.coached })
  }
  const hear = useRef<Parameters<NimDuel['on']>[0]>(() => {})
  useEffect(() => {
    hear.current = e => {
      redraw(n => n + 1)
      if (e.kind === 'point') { if (duel.aim) sfx.pick() }
      else if (e.kind === 'grip') sfx.aim()
      else if (e.kind === 'gulp' || e.kind === 'nope') sfx.gulp()
      else if (e.kind === 'hint') sfx.pick()
      else if (e.kind === 'eat') { sfx.nimMunch(); buzz(20) }
      else if (e.kind === 'take') {
        sfx.swish(e.who === 1); if (!e.who) { started.current ??= performance.now(); buzz(12 + Math.min(e.n, 5) * 4) }
        if (e.last) { if (e.who) onResult(false); else finish() }
      } else if (e.kind === 'over') { if (duel.winner) { sfx.piWins(); buzz(60); setBits(true) } else sfx.win() }
    }
  })
  useEffect(() => duel.on(e => { hear.current(e) }), [duel])
  const done = phase === 'won'
  useEffect(() => { if (!done) return; const t = window.setTimeout(() => { setCelebrate(true) }, FUME_MS); return () => { clearTimeout(t) } }, [done])

  if (won && celebrate) return (
    <Celebrate beatIp rang reward={won.reward} mood="party" kicker={`${level.toUpperCase()} · DUEL`} headline="You beat Ip!"
      sub={won.newBest ? 'New best streak' : won.coached ? 'Win one without coaching for 20 more XP' : 'A clean win, no coaching'}
      onAgain={onNext} againLabel="Next duel"
      tiles={<>
        <PopTile label="STREAK" tone="sun">{won.streak}</PopTile>
        <PopTile label="BEST" tone="sky">{Math.max(best, won.streak)}</PopTile>
        <PopTile label="MOVES" tone="orange">{moves}</PopTile>
      </>} />
  )

  const cols = columns(LEVEL[level].max)
  return (
    <div>
      <NimTable duel={duel} held={held} onTap={() => { if (won && phase === 'won') setCelebrate(true) }} />

      {phase === 'ask' && (
        <div className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 px-3 text-base" onClick={() => { duel.begin(false) }}>I'll start</Btn>
          <Btn tone="violet" depth={5} className="flex-1 px-3 text-base" onClick={() => { started.current ??= performance.now(); duel.begin(true) }}>You start, Ip</Btn>
        </div>
      )}

      {(phase === 'you' || phase === 'ip') && (
        <div className="mt-4 flex gap-3">
          <Btn tone="white" depth={5} className="flex-1 whitespace-nowrap px-3 text-base" onClick={() => setBits(b => !b)}>{bits ? 'Hide' : 'Show'} 8-4-2-1 view</Btn>
          <HoldBtn onDone={() => { duel.coach() }}>Hold: Pi coaches</HoldBtn>
        </div>
      )}

      {phase === 'lost' && (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-4 flex justify-center">
          <Btn onClick={onNext}>Rematch</Btn>
        </motion.div>
      )}

      {bits && (
        <div className="mt-4 rounded-2xl bg-soft p-3">
          <p className="mb-2 text-center text-sm font-bold text-muted">Each heap split into {cols.join('s, ')}s. Ip always leaves an even count in every column.</p>
          <table className="num mx-auto font-display font-bold">
            <thead><tr><th className="px-2 text-muted">heap</th>{cols.map(c => <th key={c} className="px-3 text-muted">{c}</th>)}</tr></thead>
            <tbody>
              {sizes.map((h, i) => <tr key={i}><td className="px-2 text-center">{h}</td>{cols.map(c => <td key={c} className="px-3 text-center">{h & c ? '●' : '·'}</td>)}</tr>)}
              <tr className="border-t-2 border-line">
                <td className="px-2 text-center text-muted">count</td>
                {cols.map(c => { const k = sizes.filter(h => h & c).length; return <td key={c} className="px-3 text-center" style={{ color: k % 2 ? '#ff6b6b' : '#22c493' }}>{k}</td> })}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 flex justify-center gap-5 text-sm font-extrabold text-muted">
        <span>Streak <b className="num font-display text-lg text-ink">{streak}</b></span>
        <span>Best <b className="num font-display text-lg text-ink">{best}</b></span>
      </p>
      {/* Only before the first move or after a loss, so a duel that's going badly can't be swapped away to keep a streak. */}
      {(phase === 'lost' || (moves === 0 && (phase === 'you' || phase === 'ask'))) && (
        <div className="text-center">
          <button type="button" className="min-h-11 text-sm font-bold text-muted underline" onClick={onTricky}>Deal a tricky start</button>
        </div>
      )}
    </div>
  )
}
