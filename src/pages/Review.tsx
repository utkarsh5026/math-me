import { useCallback, useRef, useState } from 'react'
import Drill, { type Answer, type DrillResult } from '../components/Drill'
import { summarise } from '../components/Results'
import { Button, Card, PageTitle, Stat } from '../components/ui'
import type { Problem } from '../lib/problems'
import { dueCards, INTERVALS, MAX_BOX, review } from '../lib/srs'
import { recordSession, update, useData } from '../lib/storage'
import { dayNumber } from '../lib/dates'
import { shuffle } from '../lib/rng'

const MAX_PER_SESSION = 40

export default function Review() {
  const d = useData()
  const [phase, setPhase] = useState<'list' | 'play' | 'done'>('list')
  const [result, setResult] = useState<DrillResult | null>(null)
  const [run, setRun] = useState(0)
  const queue = useRef<Problem[]>([])
  const retried = useRef(new Set<string>())

  const cards = Object.values(d.cards)
  const today = dayNumber()
  const due = cards.filter(c => c.due <= today)
  const byBox = Array.from({ length: MAX_BOX }, (_, i) => cards.filter(c => c.box === i + 1).length)

  const start = () => {
    queue.current = shuffle(Math.random, dueCards()).slice(0, MAX_PER_SESSION).map(c => ({ text: c.text, answer: c.answer, op: c.op as Problem['op'] }))
    retried.current = new Set()
    setRun(r => r + 1); setPhase('play')
  }
  const next = useCallback(() => queue.current.shift() ?? null, [])
  const onAnswer = useCallback((a: Answer) => {
    // The first attempt decides the card's box. A miss is re-asked once at the end
    // of the session, so you leave having produced the right answer yourself.
    if (retried.current.has(a.problem.text)) return
    review(a.problem.text, a.correct && a.ms < 8000)
    if (!a.correct) { retried.current.add(a.problem.text); queue.current.push(a.problem) }
  }, [])
  const done = useCallback((r: DrillResult) => {
    const s = summarise(r)
    if (s.n) recordSession({ mode: 'review', durationMs: r.durationMs, attempted: s.n, correct: s.correct, score: s.correct })
    setResult(r); setPhase('done')
  }, [])

  if (phase === 'play') return <Drill key={run} next={next} onAnswer={onAnswer} onDone={done} endable status="Review" avoidRepeat={false} />
  if (phase === 'done' && result) {
    const s = summarise(result)
    return (
      <div className="pop mx-auto max-w-md text-center">
        <div className="text-sm uppercase tracking-wider text-muted">Review complete</div>
        <div className="num mt-2 text-6xl font-semibold text-accent">{s.correct}/{s.n}</div>
        <p className="mt-3 text-muted">Correct cards moved up a box and will come back after a longer gap. Missed ones start over tomorrow.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Button variant="ghost" onClick={() => setPhase('list')}>Back to deck</Button>
          {dueCards().length > 0 && <Button onClick={start}>Review more</Button>}
        </div>
      </div>
    )
  }

  return (
    <div>
      <PageTitle back="/" title="Review weak spots" sub="Every problem you miss, or answer slower than 8 seconds, lands here. Spaced repetition brings each one back just as you're about to forget it." />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Due now" value={due.length} />
        <Stat label="In deck" value={cards.length} />
        <Stat label="Toughest" value={cards.sort((a, b) => b.lapses - a.lapses)[0]?.text ?? '—'} hint={cards[0] ? `missed ${cards[0].lapses}×` : undefined} />
        <Stat label="Nearly mastered" value={byBox[MAX_BOX - 1]} hint={`in box ${MAX_BOX}`} />
      </div>
      <Card className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-muted">{due.length ? `${Math.min(due.length, MAX_PER_SESSION)} problems ready to review.` : cards.length ? 'Nothing due right now. Come back tomorrow.' : 'Your deck is empty. Play a Sprint or the Daily challenge and your misses will appear here.'}</div>
          <Button onClick={start} disabled={!due.length} autoFocus>Start review</Button>
        </div>
        <h2 className="mt-6 text-sm font-medium">The boxes</h2>
        <div className="mt-2 grid grid-cols-5 gap-2">
          {byBox.map((n, i) => (
            <div key={i} className="rounded-lg bg-raised px-2 py-3 text-center">
              <div className="num text-xl">{n}</div>
              <div className="text-[11px] text-muted">box {i + 1} · {INTERVALS[i + 1]}d</div>
            </div>
          ))}
        </div>
        <details className="mt-4 text-sm text-muted">
          <summary className="cursor-pointer text-ink">Why spaced repetition works</summary>
          <div className="mt-2 space-y-2">
            <p>Memories fade along a "forgetting curve": quickly at first, then more slowly. Each time you pull a fact back out of memory (retrieval, not re-reading), the curve flattens, so it lasts longer before fading.</p>
            <p>So the most efficient time to review is just before you'd forget. This deck uses the Leitner system to approximate that. A correct, quick answer moves a card up one box and the wait before it returns doubles (1 → 2 → 4 → 8 → 16 days). A miss sends it back to box 1. Clearing box 5 means the fact is mastered, and it leaves the deck.</p>
          </div>
        </details>
        {cards.length > 0 && (
          <div className="mt-4 text-right"><Button variant="quiet" onClick={() => { if (confirm('Clear every card from your review deck?')) update(dd => { dd.cards = {} }) }}>Clear deck</Button></div>
        )}
      </Card>
    </div>
  )
}
