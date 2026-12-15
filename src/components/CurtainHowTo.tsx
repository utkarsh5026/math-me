import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { CardRow, RowMoves, SwapHandles, Tape } from './CurtainPieces'
import { solve } from '../lib/curtain'
import type { Shot } from '../lib/howto'
import { CURTAIN_HOWTO, type CurtainDemo, type CurtainStep, type CurtainTarget } from '../lib/curtainHowto'

/** Curtain's How to play: the steps in src/lib/curtainHowto.ts, drawn with the game's own cards, handles and buttons. */
export default function CurtainHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CurtainDemo, CurtainTarget, CurtainStep> title="Curtain" steps={CURTAIN_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: CurtainStep, { demo }: Shot<CurtainDemo, CurtainTarget>, aim: Aim<CurtainTarget>, still: boolean) {
  const n = demo.row.length
  return (
    <div style={{ minHeight: 300 }}>
      <div className="mb-2 flex min-h-8 items-center justify-between">
        <Mascot mood={demo.pi} size={44} />
        {step.reveal && <div className="flex gap-3 text-sm font-extrabold text-muted">
          <span>Moves <b className="num font-display text-lg text-ink">{demo.moves.length}</b></span>
          <span>Par <b className="num font-display text-lg text-ink">{solve(step.start.row).length}</b></span>
        </div>}
      </div>
      <CardRow row={demo.row} down={demo.down} wave={demo.wave} verdict={demo.ok ? 'ok' : null} still={still}>
        {step.handles && <SwapHandles n={n} onSwap={noop} aim={i => aim(`swap${i}` as CurtainTarget)} />}
      </CardRow>
      {(step.handles || step.rowMoves) && <div className="mt-2 rounded-2xl bg-soft px-3 py-1.5"><Tape title="Moves" moves={demo.moves} tone="lilac" still={still} /></div>}
      <div className="mt-3 grid gap-2">
        {step.rowMoves && <RowMoves onMove={noop} aim={k => aim(k)} />}
        {step.hide && <span ref={aim('hide')} className="grid"><Btn tone="violet" depth={5} silent className="text-base">Hide the row</Btn></span>}
        {step.reveal && <span ref={aim('reveal')} className="grid"><Btn tone="sun" depth={5} silent className="text-base">Reveal</Btn></span>}
      </div>
    </div>
  )
}
