import { useCallback, useMemo, useRef, useState } from 'react'
import Drill, { type DrillResult } from '../components/Drill'
import Results, { summarise } from '../components/Results'
import { Button, Card, PageTitle } from '../components/ui'
import { generate, type Op, type Problem } from '../lib/problems'
import { hashSeed, pick, seeded } from '../lib/rng'
import { dayKey, formatMs } from '../lib/dates'
import { recordSession, update, useData } from '../lib/storage'

const COUNT = 20
const PENALTY_MS = 5000
const DAILY_OPS: Op[] = ['add', 'sub', 'mul', 'div', 'sq', 'pct']

/** Today's set: seeded by the date, so everyone gets the same 20 problems, ramping from easy to hard. */
export function dailySet(day: string): Problem[] {
  const rng = seeded(hashSeed(`mathme:${day}`))
  const out: Problem[] = []
  while (out.length < COUNT) {
    const p = generate(pick(rng, DAILY_OPS), 2 + Math.floor((out.length / COUNT) * 6), rng)
    if (!out.some(q => q.text === p.text)) out.push(p) // no duplicates in today's set
  }
  return out
}

export default function Daily() {
  const d = useData()
  const today = dayKey()
  const set = useMemo(() => dailySet(today), [today])
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [result, setResult] = useState<DrillResult | null>(null)
  const [time, setTime] = useState(0)
  const [run, setRun] = useState(0)
  const idx = useRef(0)

  const best = d.daily[today]
  const start = () => { idx.current = 0; setRun(r => r + 1); setPhase('play') }
  const next = useCallback(() => set[idx.current++] ?? null, [set])
  const done = useCallback((r: DrillResult) => {
    const s = summarise(r)
    const misses = s.n - s.correct
    const complete = s.n === COUNT
    const t = r.durationMs + misses * PENALTY_MS
    setTime(t)
    if (complete) update(dd => { if (dd.daily[today] === undefined || t < dd.daily[today]) dd.daily[today] = t })
    recordSession({ mode: 'daily', durationMs: r.durationMs, attempted: s.n, correct: s.correct, score: Math.round(t), perOp: s.perOp, tag: today })
    setResult(r); setPhase('done')
  }, [today])

  const history = Object.entries(d.daily).sort(([a], [b]) => b.localeCompare(a)).slice(0, 7)

  if (phase === 'play') return <Drill key={run} next={next} count={COUNT} onDone={done} status="Daily challenge" avoidRepeat={false} />
  if (phase === 'done' && result) {
    const misses = result.answers.filter(a => !a.correct).length
    return <Results result={result} onAgain={start} againLabel="Try again"
      headline={<>
        <div className="text-sm uppercase tracking-wider text-muted">Daily · {today}</div>
        <div className="num text-6xl font-semibold text-accent">{formatMs(time)}</div>
        <div className="mt-1 text-sm text-muted">
          {misses ? `includes +${misses * 5}s for ${misses} miss${misses > 1 ? 'es' : ''} · ` : 'no penalties · '}
          best today {d.daily[today] !== undefined ? formatMs(d.daily[today]) : '—'}
        </div>
      </>} />
  }

  return (
    <div>
      <PageTitle back="/" title="Daily challenge" sub={`${COUNT} problems that ramp from easy to hard. Everyone gets the same set today. Your time counts, and each miss or skip adds 5 seconds.`} />
      <Card className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="text-sm text-muted">{today}</div>
          <div className="text-lg">Your best today: <span className="num text-accent">{best !== undefined ? formatMs(best) : 'not played'}</span></div>
        </div>
        <Button onClick={start} autoFocus>{best !== undefined ? 'Play again' : 'Start'}</Button>
      </Card>
      {history.length > 0 && (
        <Card className="mt-4">
          <h2 className="text-sm font-medium">Recent days</h2>
          <ul className="mt-2 divide-y divide-line text-sm">
            {history.map(([day, t]) => <li key={day} className="num flex justify-between py-1.5"><span className="text-muted">{day}</span><span>{formatMs(t)}</span></li>)}
          </ul>
        </Card>
      )}
    </div>
  )
}
