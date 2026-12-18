import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Lot, type CarTarget } from './TrafficPieces'
import type { Shot } from '../lib/howto'
import { TRAFFIC_HOWTO, type TrafficDemo, type TrafficStep } from '../lib/trafficHowto'

/** Traffic's How to play: the steps in src/lib/trafficHowto.ts, drawn with the game's own lot and cars. */
export default function TrafficHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<TrafficDemo, CarTarget, TrafficStep> title="Traffic" steps={TRAFFIC_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: TrafficStep, { demo: d }: Shot<TrafficDemo, CarTarget>, aim: Aim<CarTarget>, still: boolean) {
  return (
    <div style={{ minHeight: 280 }}>
      <div className="mb-1 flex min-h-8 items-center justify-between">
        <Mascot mood={d.pi} size={44} />
        <span className="font-display text-sm font-bold"><span className="num">{d.moves}</span> {d.moves === 1 ? 'move' : 'moves'} · par {d.par}</span>
      </div>
      <Lot cars={d.cars} pos={d.pos} exited={d.exited} size={200} aim={aim} still={still} />
    </div>
  )
}
