import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { CutBoard } from './CutPieces'
import type { Shot } from '../lib/howto'
import { CUT_HOWTO, HOWTO_DRAWING, type CutDemo, type CutStep, type CutTarget } from '../lib/cutHowto'

/** Cut's How to play: the steps in src/lib/cutHowto.ts, drawn with the game's own cake and candy canes. */
export default function CutHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CutDemo, CutTarget, CutStep> title="Cut" steps={CUT_HOWTO} board={Board} onClose={onClose} />
}

function Board(_: CutStep, { demo: d }: Shot<CutDemo, CutTarget>, aim: Aim<CutTarget>, still: boolean) {
  return (
    <div style={{ minHeight: 300 }}>
      <div className="mb-1 flex min-h-8 items-center gap-2">
        <Mascot mood={d.mood} size={44} />
        {d.won && <span className="rounded-xl bg-sun px-2 py-0.5 font-display font-bold text-deep">Pi can't cut. You win!</span>}
      </div>
      <CutBoard d={HOWTO_DRAWING} mask={d.mask} falling={d.gone && !still ? [{ key: d.gone * 64 + d.mask, mask: d.gone }] : []}
        aiming={d.aiming} bend={d.aiming} litWho="pi" lit={d.aiming === null ? 0 : 1 << d.aiming} still={still} anchor={i => aim(`s${i}`)} />
    </div>
  )
}
