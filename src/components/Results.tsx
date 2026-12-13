import { useEffect, useRef, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Answer, DrillResult } from './Drill'
import type { Op } from '../lib/problems'
import type { OpStat } from '../lib/storage'
import { addMiss, SLOW_MS } from '../lib/srs'
import { formatMs } from '../lib/dates'
import { Button, Stat } from './ui'

export function summarise(r: DrillResult) {
  const n = r.answers.length
  const correct = r.answers.filter(a => a.correct).length
  const correctMs = r.answers.filter(a => a.correct).map(a => a.ms)
  const avgMs = correctMs.length ? correctMs.reduce((x, y) => x + y, 0) / correctMs.length : 0
  const perOp: Partial<Record<Op, OpStat>> = {}
  for (const a of r.answers) {
    if (a.problem.op === 'trick') continue
    const s = (perOp[a.problem.op] ??= { n: 0, correct: 0, totalMs: 0 })
    s.n++
    if (a.correct) { s.correct++; s.totalMs += a.ms }
  }
  return { n, correct, accuracy: n ? correct / n : 0, avgMs, perOp }
}

/** Problems worth reviewing: anything missed, plus correct-but-slow ones. */
export const needsReview = (a: Answer) => !a.correct || a.ms > SLOW_MS

export default function Results({ result, headline, extra, onAgain, againLabel = 'Go again' }: {
  result: DrillResult
  headline: ReactNode
  extra?: ReactNode
  onAgain: () => void
  againLabel?: string
}) {
  const s = summarise(result)
  const review = result.answers.filter(needsReview)
  const slowest = result.answers.filter(a => a.correct).sort((a, b) => b.ms - a.ms).slice(0, 5)

  // Feed the review deck once.
  const saved = useRef(false)
  useEffect(() => {
    if (saved.current) return
    saved.current = true
    review.forEach(a => addMiss(a.problem))
  }, [review])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Enter') onAgain() }
    const id = setTimeout(() => window.addEventListener('keydown', onKey), 400)
    return () => { clearTimeout(id); window.removeEventListener('keydown', onKey) }
  }, [onAgain])

  return (
    <div className="pop mx-auto max-w-2xl">
      <div className="text-center">{headline}</div>
      <div className="mt-6 grid grid-cols-3 gap-3">
        <Stat label="Correct" value={`${s.correct}/${s.n}`} />
        <Stat label="Accuracy" value={`${Math.round(s.accuracy * 100)}%`} />
        <Stat label="Avg time" value={s.avgMs ? formatMs(s.avgMs) : '—'} hint="per correct answer" />
      </div>
      {extra}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-sm font-medium">Missed</h3>
          {result.answers.some(a => !a.correct) ? (
            <ul className="mt-2 space-y-1 text-sm">
              {result.answers.filter(a => !a.correct).slice(0, 8).map((a, i) => (
                <li key={i} className="num flex justify-between"><span>{a.problem.text}</span><span className="text-muted">= {a.problem.answer}{a.given && <span className="text-bad"> (you: {a.given})</span>}</span></li>
              ))}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">Nothing missed. Clean run.</p>}
        </div>
        <div className="rounded-2xl border border-line bg-surface p-4">
          <h3 className="text-sm font-medium">Slowest correct</h3>
          {slowest.length ? (
            <ul className="mt-2 space-y-1 text-sm">
              {slowest.map((a, i) => <li key={i} className="num flex justify-between"><span>{a.problem.text}</span><span className="text-muted">{formatMs(a.ms)}</span></li>)}
            </ul>
          ) : <p className="mt-2 text-sm text-muted">—</p>}
        </div>
      </div>
      {review.length > 0 && (
        <p className="mt-4 text-center text-sm text-muted">
          {review.length} problem{review.length > 1 ? 's' : ''} added to your <Link to="/review" className="text-accent hover:underline">review deck</Link>. Spaced reviews turn weak spots into instant recall.
        </p>
      )}
      <div className="mt-6 flex justify-center gap-3">
        <Button onClick={onAgain}>{againLabel} <span className="opacity-60">↵</span></Button>
      </div>
    </div>
  )
}
