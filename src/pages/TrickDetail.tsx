import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import Drill, { type DrillResult } from '../components/Drill'
import Results, { summarise } from '../components/Results'
import { Button, Card, PageTitle } from '../components/ui'
import { trickById, TRICKS } from '../lib/tricks'
import { getData, recordSession, setBest } from '../lib/storage'
import { formatMs } from '../lib/dates'

const COUNT = 10

export default function TrickDetail() {
  const { id = '' } = useParams()
  const trick = trickById(id)
  const [phase, setPhase] = useState<'learn' | 'play' | 'done'>('learn')
  const [result, setResult] = useState<DrillResult | null>(null)
  const [run, setRun] = useState(0)

  const next = useCallback(() => trick!.gen(Math.random), [trick])
  const done = useCallback((r: DrillResult) => {
    const s = summarise(r)
    // Score = average time per problem; only a perfect set counts as a record.
    if (s.correct === COUNT) setBest(`trick:${id}`, s.avgMs, true)
    recordSession({ mode: 'trick', durationMs: r.durationMs, attempted: s.n, correct: s.correct, score: s.correct, tag: id })
    setResult(r); setPhase('done')
  }, [id])

  if (!trick) return <PageTitle back="/tricks" title="Trick not found" />
  const start = () => { setRun(r => r + 1); setPhase('play') }
  const idx = TRICKS.indexOf(trick)
  const nextTrick = TRICKS[(idx + 1) % TRICKS.length]

  if (phase === 'play') return <Drill key={run} next={next} count={COUNT} onDone={done} status={trick.title} />
  if (phase === 'done' && result) {
    const s = summarise(result)
    const best = getData().best[`trick:${id}`]
    return <Results result={result} onAgain={start} againLabel="Drill again"
      headline={<>
        <div className="text-sm uppercase tracking-wider text-muted">{trick.title}</div>
        <div className="num text-6xl font-semibold text-accent">{s.avgMs ? formatMs(s.avgMs) : '—'}</div>
        <div className="mt-1 text-sm text-muted">average per problem · best perfect set {best !== undefined ? formatMs(best) : '—'}</div>
        <div className="mt-2 flex justify-center gap-4 text-sm">
          <button onClick={() => setPhase('learn')} className="text-muted underline hover:text-ink">Re-read the explanation</button>
          <Link to={`/tricks/${nextTrick.id}`} onClick={() => setPhase('learn')} className="text-muted underline hover:text-ink">Next: {nextTrick.title}</Link>
        </div>
      </>} />
  }

  return (
    <div className="max-w-3xl">
      <PageTitle back="/tricks" title={trick.title} sub={trick.tagline} />
      <Card>
        <div className="num rounded-lg bg-raised px-4 py-3 text-center text-accent">{trick.identity}</div>
        <h2 className="mt-6 text-sm font-medium uppercase tracking-wider text-muted">Why it works</h2>
        <div className="mt-2 space-y-3 leading-relaxed">{trick.why.map((p, i) => <p key={i}>{p}</p>)}</div>
        <h2 className="mt-6 text-sm font-medium uppercase tracking-wider text-muted">Worked example</h2>
        <div className="mt-2 rounded-xl border border-line p-4">
          <div className="num text-2xl font-semibold">{trick.example.problem}</div>
          <ol className="mt-3 space-y-1.5 text-sm">
            {trick.example.steps.map((s, i) => (
              <li key={i} className="flex gap-3"><span className="num text-muted">{i + 1}.</span><span className={i === trick.example.steps.length - 1 ? 'text-good' : ''}>{s}</span></li>
            ))}
          </ol>
        </div>
        <div className="mt-6 flex items-center justify-between">
          <span className="text-sm text-muted">{COUNT} practice problems</span>
          <Button onClick={start} autoFocus>Drill it</Button>
        </div>
      </Card>
    </div>
  )
}
