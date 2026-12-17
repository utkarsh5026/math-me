import HowTo, { type Aim } from './HowTo'
import { ParReveal, ParStrip, Stamp, TargetCard, TrailBoard } from './SumTrailPieces'
import type { Shot } from '../lib/howto'
import { demoSum, DEMO_N, SUMTRAIL_HOWTO, type SumTrailDemo, type SumTrailStep, type SumTrailTarget } from '../lib/sumtrailHowto'

/** Sum Trail's How to play: the steps in src/lib/sumtrailHowto.ts, drawn with the game's own card, par strip, board and par reveal. */
export default function SumTrailHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<SumTrailDemo, SumTrailTarget, SumTrailStep> title="Sum Trail" steps={SUMTRAIL_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: SumTrailStep, { demo }: Shot<SumTrailDemo, SumTrailTarget>, aim: Aim<SumTrailTarget>, still: boolean) {
  return (
    <div style={{ minHeight: 470 }} className="flex flex-col pt-3">
      <TargetCard pi={{ mood: demo.pi, rest: 'focus', play: demo.clears + demo.shake }} sum={demoSum(demo)} target={demo.target} targetKey={`${demo.target}-${demo.clears}`}
        parts={demo.chain.map(i => demo.board[i])} over={demo.over} floaters={[]}>
        <Stamp key={still ? 'still' : demo.clears} s={demo.stamp} />
      </TargetCard>
      <ParStrip parWays={demo.parWays} par={demo.par} len={demo.chain.length} pop={`${demo.target}-${demo.clears}`} />
      <div className="mx-auto w-52">
        <TrailBoard board={demo.board} ids={demo.ids} chain={demo.chain} over={demo.over} n={DEMO_N} shake={demo.shake} still={still}
          label={`Number grid, 3 by 3. Make ${demo.target}, par ${demo.par}.`} aim={i => aim(`cell${i}`)} />
      </div>
      <div className="mt-3 min-h-24">{demo.reveal && <ParReveal r={demo.reveal} n={DEMO_N} />}</div>
    </div>
  )
}
