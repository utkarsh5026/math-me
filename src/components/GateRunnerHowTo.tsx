import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Track } from './GateRunnerPieces'
import type { Shot } from '../lib/howto'
import { par, starsFor } from '../lib/gateRunner'
import { GATE_HOWTO, type GateDemo, type GateStep, type GateTarget } from '../lib/gateRunnerHowto'

/** Gate Runner's How to play: the steps in src/lib/gateRunnerHowto.ts, drawn with the game's own track. */
export default function GateRunnerHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<GateDemo, GateTarget, GateStep> title="Gate Runner" steps={GATE_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: GateStep, { demo }: Shot<GateDemo, GateTarget>, aim: Aim<GateTarget>, still: boolean) {
  const stars = demo.wall === 'broken' ? starsFor(demo.board, demo.s.x, par(demo.board)) : 0
  return (
    <div style={{ minHeight: 430 }} className="relative pt-2">
      <Track board={demo.board} s={demo.s} wall={demo.wall} kind={demo.pulse ? 'grow' : null} pulse={demo.pulse} still={still}
        aim={(r, j) => aim(`g${r}-${j}`)} pi={<Mascot mood={demo.pi} rest="focus" play={demo.pulse + (demo.wall === 'broken' ? 10 : 0)} size={46} />}
        label={`A track of ${demo.board.rows.length} rows, wall ${demo.board.wall}`} />
      {stars > 0 && (
        <div className="absolute inset-x-0 top-24 flex justify-center gap-1 text-sun-d" aria-label={`${stars} stars`}>
          {[0, 1, 2].map(i => <Icon key={i} name="star" size={36} fill={i < stars ? 'currentColor' : 'none'} />)}
        </div>
      )}
    </div>
  )
}
