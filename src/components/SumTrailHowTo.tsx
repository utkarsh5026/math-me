import HowTo, { type Aim } from './HowTo'
import { TargetCard, TrailBoard } from './SumTrailPieces'
import type { Shot } from '../lib/howto'
import { demoSum, DEMO_N, SUMTRAIL_HOWTO, type SumTrailDemo, type SumTrailStep, type SumTrailTarget } from '../lib/sumtrailHowto'

/** Sum Trail's How to play: the steps in src/lib/sumtrailHowto.ts, drawn with the game's own card and board. */
export default function SumTrailHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<SumTrailDemo, SumTrailTarget, SumTrailStep> title="Sum Trail" steps={SUMTRAIL_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: SumTrailStep, { demo }: Shot<SumTrailDemo, SumTrailTarget>, aim: Aim<SumTrailTarget>, still: boolean) {
  // The XP float plays once per clear, as in the game; a still frame shows it resting in place.
  const floaters = demo.clears && !still ? [{ id: demo.clears, text: `+${demo.gain}`, color: '#138a66' }] : []
  return (
    <div style={{ minHeight: 400 }} className="flex flex-col pt-3">
      <TargetCard pi={{ mood: demo.pi, rest: 'focus', play: demo.clears + demo.shake }} sum={demoSum(demo)} target={demo.target} targetKey={`${demo.target}-${demo.clears}`}
        parts={demo.chain.map(i => demo.board[i])} over={demo.over} floaters={floaters}>
        {still && demo.clears > 0 && <div className="num absolute right-6 -top-3 text-3xl font-bold" style={{ color: '#138a66' }}>+{demo.gain}</div>}
      </TargetCard>
      <div className="mx-auto w-60">
        <TrailBoard board={demo.board} ids={demo.ids} chain={demo.chain} over={demo.over} n={DEMO_N} shake={demo.shake} still={still}
          label={`Number grid, 3 by 3. Make ${demo.target}.`} aim={i => aim(`cell${i}`)} />
      </div>
    </div>
  )
}
