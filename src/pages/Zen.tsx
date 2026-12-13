import { useCallback, useRef, useState } from 'react'
import Drill, { type Answer, type DrillResult } from '../components/Drill'
import Results, { summarise } from '../components/Results'
import { Button, Card, Chip, PageTitle } from '../components/ui'
import { generate, OPS, type Op } from '../lib/problems'
import { nextLevel } from '../lib/adaptive'
import { getData, recordSession, update, useData } from '../lib/storage'
import { pick } from '../lib/rng'

export default function Zen() {
  const d = useData()
  const [ops, setOps] = useState<Op[]>(['add', 'sub', 'mul', 'div'])
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  const [result, setResult] = useState<DrillResult | null>(null)
  const [run, setRun] = useState(0)
  const levels = useRef<Partial<Record<Op, number>>>({})
  const [shown, setShown] = useState<{ op: Op; level: number } | null>(null)

  const start = () => { levels.current = { ...getData().levels }; setRun(r => r + 1); setPhase('play') }
  const next = useCallback(() => {
    const op = pick(Math.random, ops)
    const level = levels.current[op] ?? 2
    setShown({ op, level })
    return generate(op, level)
  }, [ops])
  const onAnswer = useCallback((a: Answer) => {
    const op = a.problem.op as Op
    const l = nextLevel(levels.current[op] ?? 2, op, a.correct, a.ms)
    levels.current[op] = l
    update(dd => { dd.levels[op] = l })
  }, [])
  const done = useCallback((r: DrillResult) => {
    const s = summarise(r)
    if (s.n) recordSession({ mode: 'zen', durationMs: r.durationMs, attempted: s.n, correct: s.correct, score: s.correct, perOp: s.perOp })
    setResult(r); setPhase('done')
  }, [])

  const toggle = (op: Op) => { const n = ops.includes(op) ? ops.filter(o => o !== op) : [...ops, op]; if (n.length) setOps(n) }

  if (phase === 'play') return (
    <Drill key={run} next={next} onAnswer={onAnswer} onDone={done} endable
      status={shown && <>{OPS.find(o => o.id === shown.op)?.symbol} level <span className="num text-ink">{shown.level.toFixed(1)}</span></>} />
  )
  if (phase === 'done' && result) return (
    <Results result={result} onAgain={start} againLabel="Keep going"
      headline={<>
        <div className="text-sm uppercase tracking-wider text-muted">Session complete</div>
        <div className="mt-3 flex flex-wrap justify-center gap-2">
          {ops.map(op => <span key={op} className="rounded-full border border-line px-3 py-1 text-sm">{OPS.find(o => o.id === op)?.label}: level <span className="num text-accent">{(getData().levels[op] ?? 2).toFixed(1)}</span></span>)}
        </div>
      </>} />
  )

  return (
    <div>
      <PageTitle back="/" title="Adaptive practice" sub="No clock. Each operation has its own difficulty level that rises when you answer quickly and correctly, and drops when you miss. Levels are remembered between sessions." />
      <Card className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {OPS.map(o => <Chip key={o.id} on={ops.includes(o.id)} onClick={() => toggle(o.id)}>{o.symbol} {o.label}</Chip>)}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-6">
          {OPS.map(o => (
            <div key={o.id} className="rounded-lg bg-raised px-3 py-2 text-center">
              <div className="text-xs text-muted">{o.label}</div>
              <div className="num text-lg">{(d.levels[o.id] ?? 2).toFixed(1)}</div>
            </div>
          ))}
        </div>
        <details className="text-sm text-muted">
          <summary className="cursor-pointer text-ink">How does the difficulty adjust?</summary>
          <p className="mt-2">It's a "staircase", a method borrowed from perception research. A fast, correct answer raises the level by 0.35. A slow but correct one raises it by 0.1. A miss lowers it by 0.9. The level settles where up-steps and down-steps balance: with these sizes that is roughly 70–80% success. That zone is hard enough to make you stretch and easy enough to keep you in flow. "Fast" means faster than a target time that grows with the level.</p>
        </details>
        <div className="flex justify-end gap-2">
          <Button variant="quiet" onClick={() => update(dd => { dd.levels = {} })}>Reset levels</Button>
          <Button onClick={start} autoFocus>Start</Button>
        </div>
      </Card>
    </div>
  )
}
