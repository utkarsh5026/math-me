import { useCallback, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { motion } from 'motion/react'
import Drill, { type DrillResult } from '../components/Drill'
import DrillResults from '../components/Results'
import { plainStrip } from '../components/runStrip'
import { Btn, Card, PageTitle } from '../components/ui'
import { trickById, TRICKS } from '../lib/tricks'
import { getData, setBest } from '../lib/storage'
import { formatMs } from '../lib/dates'
import { completeDrill, summarise } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'

const COUNT = 10

export default function TrickDetail() {
  const { id = '' } = useParams()
  const trick = trickById(id)
  const [phase, setPhase] = useState<'learn' | 'play' | 'done'>('learn')
  const [out, setOut] = useState<{ r: DrillResult; reward: Reward; perfect: boolean } | null>(null)
  const [run, setRun] = useState(0)
  const [step, setStep] = useState(0)
  useImmersive(phase !== 'learn')

  const next = useCallback(() => trick!.gen(Math.random), [trick])
  const done = useCallback((r: DrillResult) => {
    const s = summarise(r)
    const perfect = s.correct === COUNT
    if (perfect) setBest(`trick:${id}`, s.avgMs, true) // a record only counts on a perfect set
    const reward = completeDrill('trick', r, { tag: id })
    setOut({ r, reward, perfect }); setPhase('done')
  }, [id])

  if (!trick) return <PageTitle back="/tricks" title="Trick not found" />
  const start = () => { setRun(r => r + 1); setPhase('play') }
  const nextTrick = TRICKS[(TRICKS.indexOf(trick) + 1) % TRICKS.length]
  const steps = trick.example.steps

  if (phase === 'play') return <Drill key={run} place="track" next={next} count={COUNT} onDone={done} status={trick.title} scene={plainStrip} />
  if (phase === 'done' && out) {
    const s = summarise(out.r)
    const best = getData().best[`trick:${id}`]
    return <DrillResults result={out.r} reward={out.reward} onAgain={start} againLabel="Drill again" kicker={out.perfect ? 'TRICK MASTERED!' : trick.title.toUpperCase()}
      headline={s.avgMs ? formatMs(s.avgMs) : '—'} sub={`per problem · best perfect set ${best !== undefined ? formatMs(best) : '—'}`}
      extra={<div className="flex gap-3">
        <Btn tone="white" className="flex-1 text-base" onClick={() => setPhase('learn')}>Re-read</Btn>
        <Link to={`/tricks/${nextTrick.id}`} onClick={() => { setPhase('learn'); setStep(0) }} className="flex-1 rounded-2xl bg-lime px-4 py-3.5 text-center font-display font-bold text-[#244a08] shadow-[0_6px_0_#7cc24a]">Next trick</Link>
      </div>} />
  }

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle back="/tricks" title={trick.title} sub={trick.tagline} />
      <Card>
        <div className="num rounded-2xl bg-soft px-4 py-3 text-center text-lg font-semibold text-violet-d">{trick.identity}</div>
        <h2 className="mt-5 font-display text-xl font-bold">Why it works</h2>
        <div className="mt-2 space-y-3 font-semibold leading-relaxed text-body">{trick.why.map((p, i) => <p key={i}>{p}</p>)}</div>
      </Card>
      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">Try it step by step</h2>
        <div className="num mt-2 text-4xl font-bold">{trick.example.problem}</div>
        <ol className="mt-3 space-y-2">
          {steps.slice(0, step + 1).map((s, i) => (
            <motion.li key={i} initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} className={`flex gap-3 rounded-2xl px-3 py-2 font-bold ${i === steps.length - 1 ? 'bg-mint-l text-mint-d' : 'bg-soft'}`}>
              <span className="num text-lilac-d">{i + 1}</span><span>{s}</span>
            </motion.li>
          ))}
        </ol>
        {step < steps.length - 1 && <Btn tone="sky" className="mt-3 w-full text-base" onClick={() => setStep(step + 1)}>Next step</Btn>}
      </Card>
      <Btn tone="mint" onClick={start} className="mt-5 w-full py-4 text-2xl">DRILL IT · {COUNT} problems</Btn>
    </div>
  )
}
