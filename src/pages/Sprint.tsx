import { useCallback, useState } from 'react'
import Drill, { type DrillResult } from '../components/Drill'
import DrillResults from '../components/Results'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import { generateMixed, OPS, type Op } from '../lib/problems'
import { getData, setBest } from '../lib/storage'
import { completeDrill, summarise } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'

interface Settings { ops: Op[]; level: number; seconds: number }
const KEY = 'mathme:sprint'
const DEFAULTS: Settings = { ops: ['add', 'sub', 'mul', 'div'], level: 3, seconds: 60 }
const loadSettings = (): Settings => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') } } catch { return DEFAULTS } }

export const LEVEL_HINT = ['', 'Single digits', 'Small numbers', 'Times tables', 'Two digits', '2-digit × 1-digit', 'Teens × teens', 'Three digits', 'Big mix', '2-digit × 2-digit', 'Expert']

export default function Sprint() {
  const [s, setS] = useState<Settings>(loadSettings)
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  const [out, setOut] = useState<{ r: DrillResult; reward: Reward; isNew: boolean; prev?: number } | null>(null)
  const [run, setRun] = useState(0)
  useImmersive(phase !== 'setup')

  const save = (n: Settings) => { setS(n); localStorage.setItem(KEY, JSON.stringify(n)) }
  const toggle = (op: Op) => { const ops = s.ops.includes(op) ? s.ops.filter(o => o !== op) : [...s.ops, op]; if (ops.length) save({ ...s, ops }) }
  const bestKey = `sprint:${[...s.ops].sort().join('+')}:L${s.level}:${s.seconds}s`

  const start = () => { setRun(r => r + 1); setPhase('play') }
  const next = useCallback(() => generateMixed(s.ops, s.level), [s])
  const done = useCallback((r: DrillResult) => {
    const sum = summarise(r)
    const prev = getData().best[bestKey]
    const isNew = sum.correct > 0 && setBest(bestKey, sum.correct)
    const reward = completeDrill('sprint', r, { tag: bestKey })
    setOut({ r, reward, isNew, prev })
    setPhase('done')
  }, [bestKey])

  if (phase === 'play') return <Drill key={run} next={next} seconds={s.seconds} onDone={done} status={`Level ${s.level}`} />
  if (phase === 'done' && out) {
    const score = out.r.answers.filter(a => a.correct).length
    return <DrillResults result={out.r} reward={out.reward} onAgain={start} record={out.isNew} kicker={out.isNew ? 'NEW BEST!' : 'SPRINT SCORE'} headline={score}
      sub={out.isNew ? (out.prev !== undefined ? `Beat your old best of ${out.prev}` : 'First score with these settings') : `Best: ${getData().best[bestKey] ?? score}`} />
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Sprint" sub="As many right answers as you can before time runs out." />
      <Card className="space-y-5">
        <div>
          <div className="mb-2 font-display text-lg font-semibold">Operations</div>
          <div className="flex flex-wrap gap-2">{OPS.map(o => <Chip key={o.id} on={s.ops.includes(o.id)} onClick={() => toggle(o.id)}>{o.symbol} {o.label}</Chip>)}</div>
        </div>
        <div>
          <div className="mb-2 flex items-baseline justify-between">
            <span className="font-display text-lg font-semibold">Difficulty</span>
            <span className="font-bold text-muted">Level <span className="num text-ink">{s.level}</span> · {LEVEL_HINT[s.level]}</span>
          </div>
          <input type="range" min={1} max={10} value={s.level} onChange={e => save({ ...s, level: Number(e.target.value) })} className="w-full accent-[#7b61ff]" aria-label="Difficulty level" />
        </div>
        <div>
          <div className="mb-2 font-display text-lg font-semibold">Time</div>
          <Segmented value={s.seconds} onChange={v => save({ ...s, seconds: v })} options={[{ v: 30, label: '30s' }, { v: 60, label: '1 min' }, { v: 120, label: '2 min' }, { v: 300, label: '5 min' }]} />
        </div>
      </Card>
      <div className="mt-3 text-center font-bold text-muted">Best with these settings: <span className="num text-ink">{getData().best[bestKey] ?? '—'}</span></div>
      <Btn tone="mint" onClick={start} className="mt-4 w-full py-4 text-2xl" autoFocus>START</Btn>
    </div>
  )
}
