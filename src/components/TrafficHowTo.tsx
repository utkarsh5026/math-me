import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Lot, RushRoad, type CarTarget } from './TrafficPieces'
import type { Shot } from '../lib/howto'
import { RUSH_DEMO_START, TRAFFIC_HOWTO, TRAFFIC_PARK_HOWTO, TRAFFIC_RUSH_HOWTO, type TrafficDemo, type TrafficStep } from '../lib/trafficHowto'

/**
 * Traffic's How to play: the steps in src/lib/trafficHowto.ts, drawn with the
 * game's own lot and cars. Each way to play has its own sheet: Rush hour's has
 * its road above the lot, and Park it's lots have a bay instead of an exit.
 */
const SHEETS: Record<'lot' | 'rush' | 'park', { title: string; steps: TrafficStep[] }> = {
  lot: { title: 'Traffic', steps: TRAFFIC_HOWTO },
  rush: { title: 'Traffic: Rush hour', steps: TRAFFIC_RUSH_HOWTO },
  park: { title: 'Traffic: Park it', steps: TRAFFIC_PARK_HOWTO },
}

export default function TrafficHowTo({ onClose, way = 'lot' }: { onClose: () => void; way?: keyof typeof SHEETS }) {
  return <HowTo<TrafficDemo, CarTarget, TrafficStep> {...SHEETS[way]} board={Board} onClose={onClose} />
}

function Board(_step: TrafficStep, { demo: d }: Shot<TrafficDemo, CarTarget>, aim: Aim<CarTarget>, still: boolean) {
  return (
    <div style={{ minHeight: d.rush ? 360 : 280 }}>
      {d.rush && <div className="mb-2"><RushRoad cleared={d.rush.cleared} best={0} missed={d.rush.over} start={RUSH_DEMO_START} still={still} /></div>}
      <div className="mb-1 flex min-h-8 items-center justify-between">
        <Mascot mood={d.pi} size={44} />
        <span className={`font-display text-sm font-bold ${d.moves > d.par ? 'text-coral' : ''}`}><span className="num">{d.moves}</span> {d.moves === 1 ? 'move' : 'moves'} · par {d.par}</span>
      </div>
      <Lot cars={d.cars} pos={d.pos} exited={d.exited} bay={d.bay} size={200} aim={aim} still={still} />
    </div>
  )
}
