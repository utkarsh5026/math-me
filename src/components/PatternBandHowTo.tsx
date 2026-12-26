import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { Board, Panel, Stage } from './PatternBand'
import type { Shot } from '../lib/howto'
import { BAND_HOWTO, type BandDemo, type BandStep, type BandTarget } from '../lib/patternBandHowto'

/** Pattern's How to play: the steps in src/lib/patternBandHowto.ts, drawn with the game's own stage and board. */
export default function PatternBandHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<BandDemo, BandTarget, BandStep> title="Pattern" steps={BAND_HOWTO} board={Demo} onClose={onClose} />
}

function Demo(step: BandStep, { demo }: Shot<BandDemo, BandTarget>, aim: Aim<BandTarget>) {
  const at = step.parts.length - 1
  return (
    <div style={{ minHeight: 316 }}>
      <Stage parts={step.parts} at={at} phase={demo.phase} col={demo.col} />
      <Panel><Board part={step.parts[at]} phase={demo.phase} look={demo.look} col={demo.col} found={demo.found} aim={x => aim(`pad${x}`)} /></Panel>
      <div className="mt-3 flex items-center gap-3">
        <Mascot mood={demo.pi} size={40} />
        {step.button && <span ref={aim('start')} className="grid flex-1"><Btn tone="violet" depth={5} silent className="py-2.5 text-base">Start the band</Btn></span>}
      </div>
    </div>
  )
}
