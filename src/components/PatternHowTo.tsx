import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { PadBoard } from './PatternPieces'
import type { Shot } from '../lib/howto'
import { PATTERN_HOWTO, type PatternDemo, type PatternStep, type PatternTarget } from '../lib/patternHowto'

/** Pattern's How to play: the steps in src/lib/patternHowto.ts, drawn with the game's own pad. */
export default function PatternHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PatternDemo, PatternTarget, PatternStep> title="Pattern" steps={PATTERN_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: PatternStep, { demo }: Shot<PatternDemo, PatternTarget>, aim: Aim<PatternTarget>, still: boolean) {
  return (
    <div style={{ minHeight: 300 }}>
      <div className="mb-2 flex min-h-8 items-center justify-between">
        <Mascot mood={demo.pi} size={44} />
        <span className="text-sm font-extrabold text-muted">Pads <b className="num font-display text-lg text-ink">{demo.pat.cells.length}</b></span>
      </div>
      <div className="mx-auto max-w-[250px]">
        <PadBoard pat={demo.pat} lit={demo.lit} found={demo.found} cheer={demo.cheer} shape={demo.shape} still={still} aim={x => aim(`pad${x}`)} />
      </div>
      {step.button && <span ref={aim('show')} className="mt-3 grid"><Btn tone="violet" depth={5} silent className="text-base">Show me</Btn></span>}
    </div>
  )
}
