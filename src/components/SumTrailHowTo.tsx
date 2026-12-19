import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { LadderRail, ParReveal, ParStrip, Stamp, TargetCard, TrailBoard } from './SumTrailPieces'
import type { Shot } from '../lib/howto'
import { LADDER_START, ladderScore } from '../lib/sumtrail'
import { demoSum, DEMO_N, SUMTRAIL_HOWTO, SUMTRAIL_LADDER_HOWTO, type SumTrailDemo, type SumTrailStep, type SumTrailTarget } from '../lib/sumtrailHowto'

/**
 * Sum Trail's How to play: the steps in src/lib/sumtrailHowto.ts, drawn with
 * the game's own card, par strip, board and par reveal. `ladder` shows the
 * ladder's sheet instead, with its rail in place of par.
 */
export default function SumTrailHowTo({ onClose, ladder = false }: { onClose: () => void; ladder?: boolean }) {
  return <HowTo<SumTrailDemo, SumTrailTarget, SumTrailStep> title={ladder ? 'Sum Trail: the ladder' : 'Sum Trail'} steps={ladder ? SUMTRAIL_LADDER_HOWTO : SUMTRAIL_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: SumTrailStep, { demo }: Shot<SumTrailDemo, SumTrailTarget>, aim: Aim<SumTrailTarget>, still: boolean) {
  return (
    <div style={{ minHeight: 470 }} className="flex flex-col pt-3">
      {demo.ladder && <LadderRail target={demo.target} best={0} left={null} start={LADDER_START} />}
      <TargetCard pi={{ mood: demo.pi, rest: 'focus', play: demo.clears + demo.shake + (demo.ended ? 1 : 0) }} sum={demoSum(demo)} target={demo.target} targetKey={`${demo.target}-${demo.clears}`}
        parts={demo.chain.map(i => demo.board[i])} over={demo.over} floaters={[]}>
        <Stamp key={still ? 'still' : demo.clears} s={demo.stamp} />
      </TargetCard>
      {!demo.ladder && <ParStrip parWays={demo.parWays} par={demo.par} len={demo.chain.length} pop={`${demo.target}-${demo.clears}`} />}
      <div className="relative mx-auto w-52">
        <TrailBoard board={demo.board} ids={demo.ids} chain={demo.chain} over={demo.over} n={DEMO_N} shake={demo.shake} still={still}
          src={demo.src} burst={demo.burst} sparks={demo.sparks}
          label={`Number grid, 3 by 3. Make ${demo.target}${demo.ladder ? '' : `, par ${demo.par}`}.`} aim={i => aim(`cell${i}`)} />
        {demo.ended && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
            className="absolute inset-x-0 top-1/2 mx-2 -translate-y-1/2 rounded-2xl bg-card p-3 text-center shadow-[0_5px_0_var(--color-side)]">
            <div className="text-[11px] font-extrabold tracking-widest text-lilac-d">CAME UP SHORT</div>
            <div className="font-display text-xl font-bold">You reached {ladderScore(demo.target)}</div>
          </motion.div>
        )}
      </div>
      <div className="mt-3 min-h-24">{demo.reveal && <ParReveal r={demo.reveal} n={DEMO_N} />}</div>
    </div>
  )
}
