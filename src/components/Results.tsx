import { Link } from 'react-router-dom'
import type { ReactNode } from 'react'
import Celebrate, { PopTile } from './Celebrate'
import type { DrillResult } from '../lib/play'
import { summarise } from '../lib/play'
import type { Reward } from '../lib/game'
import { OPS } from '../lib/problems'
import { formatMs } from '../lib/dates'
import { CountUp } from './ui'

/** Celebrate, filled in for drill-based games: tiles, missed problems, and a tip about the weakest operation. */
export default function DrillResults({ result, reward, kicker, headline, sub, onAgain, againLabel, extra, record, rang }: {
  result: DrillResult; reward: Reward; kicker: string; headline: ReactNode; sub?: ReactNode; onAgain: () => void; againLabel?: string; extra?: ReactNode
  /** A new best: Pi is starstruck. */
  record?: boolean
  /** The strip has already sounded the end of the run. */
  rang?: boolean
}) {
  const s = summarise(result)
  const missed = result.answers.filter(a => !a.correct)
  const ops = Object.entries(s.perOp).filter(([, v]) => v!.n >= 3)
  const weakest = ops.sort(([, a], [, b]) => (a!.correct / a!.n) - (b!.correct / b!.n) || (b!.totalMs / Math.max(1, b!.correct)) - (a!.totalMs / Math.max(1, a!.correct)))[0]
  // Pi's face scales with how it went: a shrug for no answers, then encourage, proud, party; starstruck for a new best.
  const mood = s.n === 0 ? 'shrug' : record ? 'starstruck' : s.accuracy >= 0.8 ? 'party' : s.accuracy >= 0.5 ? 'proud' : 'encourage'

  return (
    <Celebrate best={record} rang={rang} over reward={reward} mood={mood} kicker={kicker} headline={headline} sub={sub} onAgain={onAgain} againLabel={againLabel}
      tiles={<>
        <PopTile label="ACCURACY" tone="mint"><CountUp to={Math.round(s.accuracy * 100)} format={n => `${Math.round(n)}%`} /></PopTile>
        <PopTile label="BEST COMBO" tone="orange">{result.bestCombo}</PopTile>
        <PopTile label="AVG SPEED" tone="sky">{s.avgMs ? formatMs(s.avgMs) : '—'}</PopTile>
      </>}>
      {extra}
      {weakest && s.n >= 6 && (
        <div className="rounded-3xl bg-[#5a3fe0] p-4 text-white">
          <div className="text-xs font-extrabold tracking-widest text-[#e4dcff]">PI NOTICED</div>
          <div className="mt-1 font-bold">{OPS.find(o => o.id === weakest[0])?.label} was your trickiest today. <Link to="/tricks" className="text-sun underline">Learn a shortcut</Link> or keep going in Adaptive mode.</div>
        </div>
      )}
      {missed.length > 0 && (
        <details className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
          <summary className="cursor-pointer font-display text-lg font-semibold">Missed ({missed.length}) · added to <Link to="/review" className="text-violet underline">Review</Link></summary>
          <ul className="mt-2 space-y-1">
            {missed.slice(0, 10).map((a, i) => (
              <li key={i} className="num flex justify-between text-lg"><span>{a.problem.text}</span><span className="text-mint-d">{a.problem.answer}{a.given && <span className="ml-2 text-base text-bad line-through">{a.given}</span>}</span></li>
            ))}
          </ul>
        </details>
      )}
    </Celebrate>
  )
}
