import HowTo, { type Aim } from './HowTo'
import GlowBoard from './GlowBoard'
import { par } from '../lib/glow'
import type { Shot } from '../lib/howto'
import { GLOW_HOWTO, type GlowDemo, type GlowStep, type GlowTarget } from '../lib/glowHowto'

/** Glow's How to play: the steps in src/lib/glowHowto.ts, played by the game's own windows. It doesn't show where they turn out to be: that is for the first board. */
export default function GlowHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<GlowDemo, GlowTarget, GlowStep> title="Glow" steps={GLOW_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: GlowStep, { demo }: Shot<GlowDemo, GlowTarget>, aim: Aim<GlowTarget>, still: boolean) {
  const best = step.showPar ? par(step.start.b, step.n) : null
  return (
    <div style={{ minHeight: 300 }}>
      <div className="flex min-h-10 items-center justify-end gap-3 text-sm font-extrabold text-muted">
        {best !== null && <>
          <span>Taps <b className="num font-display text-lg text-ink">{demo.taps}</b></span>
          <span>Par <b className="num font-display text-lg text-ink">{best}</b></span>
        </>}
      </div>
      <div className="mx-auto mt-3 w-full max-w-60">
        <GlowBoard demo reveal={false} n={step.n} board={demo.b} last={still ? null : demo.last} presses={demo.taps} solved={demo.solved}
          perfect={best !== null && demo.taps === best} lightRef={pos => aim(`l${pos}`)} onTap={() => {}} />
      </div>
    </div>
  )
}
