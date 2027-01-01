import { useLayoutEffect, useState } from 'react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { QuestionCard } from './BeatPieces'
import BeatStage from './BeatStage'
import type { Shot } from '../lib/howto'
import { BEAT_HOWTO, BeatDemoRun, DEMO_ROWS, type BeatDemo, type BeatStep, type BeatTarget } from '../lib/beatTablesHowto'

/** Beat Tables' How to play: the steps in src/lib/beatTablesHowto.ts, played on the game's own stage. */
export default function BeatHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<BeatDemo, BeatTarget, BeatStep> title="Beat Tables" steps={BEAT_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: BeatStep, { demo }: Shot<BeatDemo, BeatTarget>, aim: Aim<BeatTarget>, still: boolean) {
  return <Demo key={step.caption} demo={demo} aim={aim} still={still} />
}

function Demo({ demo, aim, still }: { demo: BeatDemo; aim: Aim<BeatTarget>; still: boolean }) {
  const [run] = useState(() => { const r = new BeatDemoRun(); r.show(demo); return r })
  useLayoutEffect(() => { run.show(demo) }, [run, demo])
  // Shorter on a short phone, so the whole sheet fits.
  const tall = Math.max(190, Math.min(290, window.innerHeight - 440))
  const next = demo.marks.findIndex(m => m === 'open')
  return (
    <div>
      <div className="mb-2 flex min-h-12 items-center justify-between">
        <div className="flex items-center gap-1">
          <Mascot mood={demo.pi} size={44} />
          <span className="num font-display text-base font-bold text-orange-d">{demo.combo > 1 ? `${demo.combo} in a row` : ''}</span>
        </div>
        <QuestionCard k={next} text={next >= 0 ? DEMO_ROWS[next].q : '—'} still={still} />
      </div>
      <BeatStage run={run} keys={demo.keys} said={demo.said} onTap={noop} height={tall} aim={l => aim(`key${l}`)} />
    </div>
  )
}
