import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { Dome, MoveCard } from './CompassPieces'
import type { Shot } from '../lib/howto'
import { cellTarget, COMPASS_HOWTO, type CompassDemo, type CompassStep, type CompassTarget } from '../lib/compassHowto'

/** Compass's How to play: the steps in src/lib/compassHowto.ts, drawn with the game's own dome and buddies. */
export default function CompassHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CompassDemo, CompassTarget, CompassStep> title="Compass" steps={COMPASS_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: CompassStep, { demo }: Shot<CompassDemo, CompassTarget>, aim: Aim<CompassTarget>, still: boolean) {
  const dark = demo.show === 'sleepy' || demo.show === 'none'
  return (
    <div style={{ minHeight: 330 }}>
      <div className="mb-2 flex min-h-11 items-center justify-between gap-2">
        <MoveCard move={demo.sky.move} go={demo.turned} still={still || !demo.turned} />
        <Mascot mood={demo.pi} size={44} />
      </div>
      {/* Only the move forward animates: when a demo loops, the sky jumps back. */}
      <Dome size={210} still={still} snap={!demo.turned} aim={c => aim(cellTarget(c))}
        v={{ n: demo.sky.n, buddies: demo.sky.buddies, move: demo.sky.move, show: demo.show, pin: demo.pin, taps: demo.taps, turned: demo.turned, dark, party: demo.party }} />
      <span ref={aim(demo.turned ? 'check' : 'turn')} className="mt-4 grid">
        <Btn tone={demo.turned ? 'mint' : 'violet'} depth={5} silent className="text-base">{demo.turned ? 'Light them up' : 'Turn the sky'}</Btn>
      </span>
    </div>
  )
}
