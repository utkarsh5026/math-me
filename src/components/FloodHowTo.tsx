import HowTo, { type Aim } from './HowTo'
import { DemoStage } from './PourStage'
import { par } from '../lib/pour'
import type { Shot } from '../lib/howto'
import { FLOOD_HOWTO, type FloodDemo, type FloodStep, type FloodTarget } from '../lib/pourFloodHowto'

/** The Flood run's How to play: the steps in src/lib/pourFloodHowto.ts, drawn with the game's own jugs, bucket and cellar. */
export default function FloodHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<FloodDemo, FloodTarget, FloodStep> title="Flood run" steps={FLOOD_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: FloodStep, { demo }: Shot<FloodDemo, FloodTarget>, aim: Aim<FloodTarget>, still: boolean) {
  return (
    <div>
      <div className="mb-2 flex justify-center"><div className="rounded-2xl bg-sun px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {step.target} L</div></div>
      <DemoStage caps={step.caps} s={demo.s} lifted={demo.lifted} won={demo.done ? demo.s.indexOf(step.target) : null} still={still} aim={aim} width={236}
        flood={{ used: demo.used, size: par([...step.caps, step.target])!, water: demo.water }} />
    </div>
  )
}
