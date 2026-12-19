import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { BellRow, ChimeWheel, type Ring } from './ChimePieces'
import type { Shot } from '../lib/howto'
import { CHIME_HOWTO, type ChimeDemo, type ChimeStep, type ChimeTarget } from '../lib/chimeHowto'

/** Chime's How to play: the steps in src/lib/chimeHowto.ts, drawn with the game's own wheel and bells. */
export default function ChimeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<ChimeDemo, ChimeTarget, ChimeStep> title="Chime" steps={CHIME_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: ChimeStep, { demo, taps }: Shot<ChimeDemo, ChimeTarget>, aim: Aim<ChimeTarget>, still: boolean) {
  // Each strike re-keys its bell so the bounce plays again; the step number changes on every beat.
  const n = taps * 16 + (demo.step ?? 0) + 1
  // The newest lock pops; any other strike just rings.
  const last = demo.locked.at(-1), justLocked = last !== undefined && demo.groove.notes[last].step === demo.step
  const rings: Ring[] = Array.from({ length: demo.groove.bells }, (_, b): Ring =>
    demo.slip === b ? { n, kind: 'slip' } : demo.ring === b ? { n, kind: justLocked ? 'lock' : 'ring' } : { n: 0, kind: 'ring' })
  return (
    <div style={{ minHeight: 360 }}>
      <div className="mb-1 flex min-h-8 items-center justify-between">
        <Mascot mood={demo.pi} size={44} />
        <span className="text-sm font-extrabold text-muted">{demo.loop === 0 ? 'Pi plays' : `Loop ${demo.loop} of 3`}</span>
      </div>
      <div className="mx-auto max-w-[220px]">
        <ChimeWheel groove={demo.groove} pos={demo.step} pegs={demo.pegs} locked={demo.locked} all={demo.full} centre={demo.loop || undefined} still={still} />
      </div>
      <BellRow bells={demo.groove.bells} rings={rings} still={still} aim={b => aim(`bell${b}`)} />
      {step.button && <span ref={aim('play')} className="mt-3 grid"><Btn tone="mint" depth={5} silent className="text-base">Play</Btn></span>}
    </div>
  )
}
