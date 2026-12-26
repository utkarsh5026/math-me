import HowTo, { type Aim } from './HowTo'
import { PALS } from './FoldPals'
import { BoxStage, StickerSvg, Wanted } from './FoldPieces'
import type { Shot } from '../lib/howto'
import { allOn, wrongSquares } from '../lib/fold'
import { FOLD_HOWTO, type FoldDemo, type FoldStep, type FoldTarget } from '../lib/foldHowto'

/** Fold's How to play: the steps in src/lib/foldHowto.ts, drawn with the game's own paper, stickers and pal. */
export default function FoldHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<FoldDemo, FoldTarget, FoldStep> title="Fold" steps={FOLD_HOWTO} board={Board} onClose={onClose} />
}

const PAL = PALS[0]

function Board(step: FoldStep, { demo: d }: Shot<FoldDemo, FoldTarget>, aim: Aim<FoldTarget>) {
  return (
    <div>
      <div className="relative rounded-3xl bg-soft">
        <div className="absolute right-2 top-2"><Wanted pal={PAL} hold={d.round.hold} size={64} /></div>
        <BoxStage key={step.caption} pal={PAL} net={d.round.net} on={d.on} folded={d.folded} wrong={wrongSquares(d.round, d)} bumped={d.bumped} aim={aim} />
      </div>
      <div className="mt-2 flex h-16 items-center justify-center gap-2">
        {allOn(d) ? (
          <span ref={aim('fold')} className={`rounded-2xl bg-violet px-6 py-2.5 font-display text-lg font-bold text-white shadow-[0_5px_0_#4a2fc4] ${d.folded ? 'opacity-40' : ''}`}>Fold it up!</span>
        ) : d.tray.map((part, i) => (
          <span key={i} ref={aim(`t${i}`)} className="block w-14" style={{ transform: d.picked === i ? 'translateY(-5px) scale(1.12) rotate(5deg)' : undefined, transition: 'transform .18s' }}>
            {part && <StickerSvg pal={PAL} part={part} />}
          </span>
        ))}
      </div>
    </div>
  )
}
