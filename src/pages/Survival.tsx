import { useCallback, useRef, useState } from 'react'
import Drill, { type Answer, type DrillResult } from '../components/Drill'
import DrillResults from '../components/Results'
import { climbStrip } from '../components/climbStrip'
import { Btn, Card, PageTitle } from '../components/ui'
import { Icon } from '../components/icons'
import Mascot from '../components/Mascot'
import { generate, type Op } from '../lib/problems'
import { getData, setBest, useData } from '../lib/storage'
import { pick } from '../lib/rng'
import { completeDrill } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'

const LIVES = 3
const OPS: Op[] = ['add', 'sub', 'mul', 'div', 'sq', 'pct']

/**
 * Survival: three hearts, endless problems. Every 5 correct answers the level
 * goes up by one, so the game always ends eventually. Your score is how many
 * you solved before the last heart broke.
 */
export default function Survival() {
  const d = useData()
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [out, setOut] = useState<{ r: DrillResult; rang: boolean; reward: Reward; isNew: boolean } | null>(null)
  const [run, setRun] = useState(0)
  const solved = useRef(0)
  const [level, setLevel] = useState(1)
  useImmersive(phase !== 'intro')

  const start = () => { solved.current = 0; setLevel(1); setRun(r => r + 1); setPhase('play') }
  const next = useCallback(() => {
    const lv = 1 + Math.floor(solved.current / 5)
    setLevel(lv)
    // Early levels stick to + and −; harder operations join as you climb.
    const pool = OPS.slice(0, Math.min(OPS.length, 2 + Math.floor(lv / 2)))
    return generate(pick(Math.random, pool), Math.min(10, lv))
  }, [])
  const onAnswer = useCallback((a: Answer) => { if (a.correct) solved.current++ }, [])
  const done = useCallback((r: DrillResult, rang: boolean) => {
    const score = r.answers.filter(a => a.correct).length
    const isNew = score > 0 && setBest('survival', score)
    const reward = completeDrill('survival', r, { score })
    setOut({ r, rang, reward, isNew }); setPhase('done')
  }, [])

  if (phase === 'play') return <Drill key={run} place="cliff" next={next} lives={LIVES} onAnswer={onAnswer} onDone={done} status={`Level ${level}`} quitTo="/survival" scene={climbStrip} level={level} />
  if (phase === 'done' && out) {
    const score = out.r.answers.filter(a => a.correct).length
    return <DrillResults result={out.r} rang={out.rang} reward={out.reward} onAgain={start} againLabel="Try again" record={out.isNew} kicker={out.isNew ? 'NEW RECORD!' : 'YOU SURVIVED'} headline={score}
      sub={`problems · reached level ${1 + Math.floor(score / 5)} · best ${getData().best.survival ?? score}`} />
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Survival" sub="Three hearts. Problems get harder every 5 you solve. How far can you go?" />
      <Card className="flex items-center gap-4">
        <Mascot mood="ready" size={90} />
        <div>
          <div className="flex gap-1 text-coral">{[0, 1, 2].map(i => <Icon key={i} name="heart" size={30} fill="currentColor" weight={0} />)}</div>
          <div className="mt-2 font-bold text-muted">Best run</div>
          <div className="num text-4xl font-bold text-violet-d">{d.best.survival ?? '—'}</div>
        </div>
      </Card>
      <Btn tone="coral" onClick={start} className="mt-5 w-full py-4 text-2xl" autoFocus>START</Btn>
    </div>
  )
}
