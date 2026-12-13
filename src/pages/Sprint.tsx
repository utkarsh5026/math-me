import { useCallback, useState } from 'react'
import Drill, { type DrillResult } from '../components/Drill'
import Results, { summarise } from '../components/Results'
import { Button, Card, Chip, PageTitle, Segmented } from '../components/ui'
import { generateMixed, OPS, type Op } from '../lib/problems'
import { getData, recordSession, setBest } from '../lib/storage'

interface Settings { ops: Op[]; level: number; seconds: number }
const KEY = 'mathme:sprint'
const loadSettings = (): Settings => {
  try { return { ops: ['add', 'sub', 'mul', 'div'], level: 3, seconds: 60, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } }
  catch { return { ops: ['add', 'sub', 'mul', 'div'], level: 3, seconds: 60 } }
}

export const LEVEL_HINT = ['', 'single digits', 'small 2-digit', 'times tables', '2-digit', '2-digit × 1-digit', 'teens × teens', '3-digit', 'mixed large', '2-digit × 2-digit', 'expert']

export default function Sprint() {
  const [s, setS] = useState<Settings>(loadSettings)
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  const [result, setResult] = useState<DrillResult | null>(null)
  const [record, setRecord] = useState<{ isNew: boolean; prev?: number }>({ isNew: false })
  const [run, setRun] = useState(0)

  const save = (n: Settings) => { setS(n); localStorage.setItem(KEY, JSON.stringify(n)) }
  const toggle = (op: Op) => {
    const ops = s.ops.includes(op) ? s.ops.filter(o => o !== op) : [...s.ops, op]
    if (ops.length) save({ ...s, ops })
  }
  const bestKey = `sprint:${[...s.ops].sort().join('+')}:L${s.level}:${s.seconds}s`

  const start = () => { setRun(r => r + 1); setPhase('play') }
  const next = useCallback(() => generateMixed(s.ops, s.level), [s])
  const done = useCallback((r: DrillResult) => {
    const sum = summarise(r)
    const prev = getData().best[bestKey]
    const isNew = sum.correct > 0 && setBest(bestKey, sum.correct)
    setRecord({ isNew, prev })
    recordSession({ mode: 'sprint', durationMs: r.durationMs, attempted: sum.n, correct: sum.correct, score: sum.correct, perOp: sum.perOp, tag: bestKey })
    setResult(r)
    setPhase('done')
  }, [bestKey])

  if (phase === 'play') return <Drill key={run} next={next} seconds={s.seconds} onDone={done} status={`Level ${s.level}`} />

  if (phase === 'done' && result) {
    const score = result.answers.filter(a => a.correct).length
    return (
      <Results result={result} onAgain={start}
        headline={<>
          <div className="text-sm uppercase tracking-wider text-muted">Sprint score</div>
          <div className="num text-7xl font-semibold text-accent">{score}</div>
          <div className="mt-1 text-sm text-muted">
            {record.isNew ? (record.prev !== undefined ? `New best! Previous: ${record.prev}` : 'First score with these settings') : `Best: ${getData().best[bestKey] ?? score}`}
          </div>
          <button onClick={() => setPhase('setup')} className="mt-2 text-sm text-muted underline hover:text-ink">Change settings</button>
        </>} />
    )
  }

  return (
    <div>
      <PageTitle back="/" title="Sprint" sub="As many correct answers as you can before the clock runs out. Your best is saved for each combination of settings." />
      <Card className="space-y-6">
        <div>
          <div className="mb-2 text-sm font-medium">Operations</div>
          <div className="flex flex-wrap gap-2">
            {OPS.map(o => <Chip key={o.id} on={s.ops.includes(o.id)} onClick={() => toggle(o.id)}>{o.symbol} {o.label}</Chip>)}
          </div>
        </div>
        <div>
          <div className="mb-2 flex items-baseline justify-between text-sm">
            <span className="font-medium">Difficulty</span>
            <span className="text-muted">Level <span className="num text-ink">{s.level}</span> · {LEVEL_HINT[s.level]}</span>
          </div>
          <input type="range" min={1} max={10} value={s.level} onChange={e => save({ ...s, level: Number(e.target.value) })} className="w-full accent-[var(--color-accent)]" aria-label="Difficulty level" />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <Segmented value={s.seconds} onChange={v => save({ ...s, seconds: v })} options={[{ v: 30, label: '30s' }, { v: 60, label: '60s' }, { v: 120, label: '2 min' }, { v: 300, label: '5 min' }]} />
          <div className="flex items-center gap-4">
            <span className="text-sm text-muted">Best: <span className="num text-ink">{getData().best[bestKey] ?? '—'}</span></span>
            <Button onClick={start} autoFocus>Start</Button>
          </div>
        </div>
      </Card>
    </div>
  )
}
