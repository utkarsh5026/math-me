import { useCallback, useMemo, useRef, useState } from 'react'
import Drill, { type Answer, type DrillResult } from '../components/Drill'
import DrillResults from '../components/Results'
import { gardenStrip } from '../components/gardenStrip'
import { Btn, Card, Chip, PageTitle } from '../components/ui'
import { generate, OPS, type Op } from '../lib/problems'
import { nextLevel } from '../lib/adaptive'
import { getData, update, useData } from '../lib/storage'
import { pick } from '../lib/rng'
import { completeDrill } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'

export default function Zen() {
  const d = useData()
  const [ops, setOps] = useState<Op[]>(['add', 'sub', 'mul', 'div'])
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  const [out, setOut] = useState<{ r: DrillResult; reward: Reward; before: Partial<Record<Op, number>> } | null>(null)
  const [run, setRun] = useState(0)
  const levels = useRef<Partial<Record<Op, number>>>({})
  const startLevels = useRef<Partial<Record<Op, number>>>({})
  const [shown, setShown] = useState<{ op: Op; level: number } | null>(null)
  useImmersive(phase !== 'setup')

  const start = () => { levels.current = { ...getData().levels }; startLevels.current = { ...getData().levels }; setRun(r => r + 1); setPhase('play') }
  const asking = useRef<Op | null>(null)
  // A plant for each operation picked. The strip reads the levels here, so it can only show what the staircase says.
  const scene = useMemo(() => gardenStrip({ ops: OPS.map(o => o.id).filter(o => ops.includes(o)), level: op => levels.current[op] ?? 2, asking: () => asking.current }), [ops])
  const next = useCallback(() => {
    const op = pick(Math.random, ops)
    const level = levels.current[op] ?? 2
    asking.current = op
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
    const reward = completeDrill('zen', r)
    setOut({ r, reward, before: startLevels.current }); setPhase('done')
  }, [])
  const toggle = (op: Op) => { const n = ops.includes(op) ? ops.filter(o => o !== op) : [...ops, op]; if (n.length) setOps(n) }

  if (phase === 'play') return (
    <Drill key={run} place="garden" next={next} onAnswer={onAnswer} onDone={done} endable scene={scene}
      status={shown && <>{OPS.find(o => o.id === shown.op)?.symbol} level <span className="num text-ink">{shown.level.toFixed(1)}</span></>} />
  )
  if (phase === 'done' && out) return (
    <DrillResults result={out.r} reward={out.reward} onAgain={start} againLabel="Keep going" kicker="SESSION COMPLETE" headline={`${out.r.answers.filter(a => a.correct).length} solved`}
      extra={
        <div className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
          <div className="font-display text-lg font-semibold">Your levels</div>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {ops.map(op => {
              const a = out.before[op] ?? 2, b = getData().levels[op] ?? 2
              return <div key={op} className="flex items-center justify-between rounded-2xl bg-soft px-3 py-2 font-bold"><span>{OPS.find(o => o.id === op)?.label}</span>
                <span className="num">{b.toFixed(1)} <span className={b >= a ? 'text-mint-d' : 'text-bad'}>{b >= a ? '▲' : '▼'}{Math.abs(b - a).toFixed(1)}</span></span></div>
            })}
          </div>
        </div>} />
  )

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Adaptive" sub="No clock. Each operation's level rises when you're quick and right, and eases off when you slip." />
      <Card className="space-y-5">
        <div className="flex flex-wrap gap-2">{OPS.map(o => <Chip key={o.id} on={ops.includes(o.id)} onClick={() => toggle(o.id)}>{o.symbol} {o.label}</Chip>)}</div>
        <div className="grid grid-cols-3 gap-2">
          {OPS.map(o => {
            const l = d.levels[o.id] ?? 2
            return (
              <div key={o.id} className="rounded-2xl bg-soft px-2 py-2.5 text-center">
                <div className="text-xs font-extrabold text-muted">{o.label}</div>
                <div className="num text-2xl font-bold text-violet-d">{l.toFixed(1)}</div>
                <div className="mx-auto mt-1 h-1.5 w-14 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-violet" style={{ width: `${l * 10}%` }} /></div>
              </div>
            )
          })}
        </div>
        <details className="font-semibold text-muted">
          <summary className="cursor-pointer font-display text-lg text-ink">How does the difficulty adjust?</summary>
          <p className="mt-2">It's a "staircase", a method borrowed from perception research. A fast, correct answer raises the level by 0.35. A slow but correct one raises it by 0.1. A miss lowers it by 0.9. The level settles where those balance out, which is about 70–80% correct: hard enough to stretch you, easy enough to stay in flow.</p>
        </details>
      </Card>
      <div className="mt-4 flex gap-3">
        <Btn tone="white" onClick={() => update(dd => { dd.levels = {} })} className="flex-1">Reset levels</Btn>
        <Btn tone="mint" onClick={start} className="flex-[2] text-xl" autoFocus>START</Btn>
      </div>
    </div>
  )
}
