import { useCallback, useMemo, useRef, useState } from 'react'
import Drill, { type Answer, type DrillResult } from '../components/Drill'
import DrillResults from '../components/Results'
import { Btn, Card, PageTitle } from '../components/ui'
import { FINISH_MS, pathStrip } from '../components/pathStrip'
import Mascot from '../components/Mascot'
import { generate, type Op, type Problem } from '../lib/problems'
import { hashSeed, pick, seeded } from '../lib/rng'
import { dayKey, formatMs } from '../lib/dates'
import { update, useData } from '../lib/storage'
import { completeDrill, summarise } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'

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
  const [out, setOut] = useState<{ r: DrillResult; rang: boolean; reward: Reward; time: number; isNew: boolean } | null>(null)
  const [run, setRun] = useState(0)
  const idx = useRef(0)
  const soFar = useRef<boolean[]>([])
  const scene = useMemo(() => pathStrip({ ops: set.map(p => p.op as Op), soFar: () => soFar.current }), [set])
  useImmersive(phase !== 'intro')

  const best = d.daily[today]
  const start = () => { idx.current = 0; soFar.current = []; setRun(r => r + 1); setPhase('play') }
  const next = useCallback(() => set[idx.current++] ?? null, [set])
  const onAnswer = useCallback((a: Answer) => { soFar.current.push(a.correct) }, [])
  const done = useCallback((r: DrillResult, rang: boolean) => {
    const s = summarise(r)
    const t = r.durationMs + (s.n - s.correct) * PENALTY_MS
    let isNew = false
    if (s.n === COUNT) update(dd => { if (dd.daily[today] === undefined || t < dd.daily[today]) { dd.daily[today] = t; isNew = true } })
    const reward = completeDrill('daily', r, { score: Math.round(t), tag: today })
    setOut({ r, rang, reward, time: t, isNew }); setPhase('done')
  }, [today])

  const history = Object.entries(d.daily).sort(([a], [b]) => b.localeCompare(a)).slice(0, 7)

  if (phase === 'play') return <Drill key={run} place="lake" next={next} count={COUNT} onAnswer={onAnswer} onDone={done} scene={scene} outro={FINISH_MS} status="Daily Mix" avoidRepeat={false} />
  if (phase === 'done' && out) {
    const misses = out.r.answers.filter(a => !a.correct).length
    return <DrillResults result={out.r} rang={out.rang} reward={out.reward} onAgain={start} againLabel="Try for a faster time" record={out.isNew} kicker={out.isNew ? 'NEW BEST TIME!' : `DAILY MIX · ${today}`}
      headline={formatMs(out.time)} sub={misses ? `includes +${misses * 5}s for ${misses} miss${misses > 1 ? 'es' : ''}` : 'Flawless, no penalties!'} />
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Daily Mix" sub={`${COUNT} problems from easy to hard. Everyone gets the same set today. Each miss adds 5 seconds.`} />
      <Card className="flex items-center gap-4">
        <Mascot mood="ready" size={84} />
        <div>
          <div className="font-bold text-muted">Your best today</div>
          <div className="num text-4xl font-bold text-violet-d">{best !== undefined ? formatMs(best) : '—'}</div>
        </div>
      </Card>
      <Btn tone="mint" onClick={start} className="mt-4 w-full py-4 text-2xl" autoFocus>{best !== undefined ? 'PLAY AGAIN' : 'START'}</Btn>
      {history.length > 0 && (
        <Card className="mt-5">
          <h2 className="font-display text-lg font-semibold">Recent days</h2>
          <ul className="mt-2 divide-y-2 divide-line">
            {history.map(([day, t]) => <li key={day} className="flex justify-between py-2 font-bold"><span className="text-muted">{day}</span><span className="num">{formatMs(t)}</span></li>)}
          </ul>
        </Card>
      )}
    </div>
  )
}
