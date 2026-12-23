import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Sea, spot, viewOf } from './BridgesPieces'
import { netOf } from '../lib/bridges'
import { BRIDGES_HOWTO, isleT, type BridgesDemo, type BridgesStep, type BridgesTarget } from '../lib/bridgesHowto'
import type { Shot } from '../lib/howto'

/** Bridges' How to play: the steps in src/lib/bridgesHowto.ts, drawn with the game's own sea and planks, silent. */
export default function BridgesHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<BridgesDemo, BridgesTarget, BridgesStep> title="Bridges" steps={BRIDGES_HOWTO} board={Board} onClose={onClose} />
}

/** Each step's islands, worked out once. */
const NETS = new Map(BRIDGES_HOWTO.map(st => [st, netOf(st.board.isles)]))

function Board(step: BridgesStep, { demo, taps }: Shot<BridgesDemo, BridgesTarget>, aim: Aim<BridgesTarget>, still: boolean) {
  const { w, h } = step.board, net = NETS.get(step)!, view = viewOf(w, h)
  return (
    <div style={{ minHeight: 364 }} className="flex flex-col items-center justify-center">
      <div style={{ width: Math.min(300, view.w * 1.15) }}>
        <Sea b={net} w={w} h={h} laid={demo} won={demo.won} still={still} pull={demo.held !== null && demo.over !== null ? [demo.held, demo.over] : null}
          shake={{ isles: [], gap: demo.blocked ?? -1, n: taps }}>
          {step.board.isles.map(([r, c], i) => {
            const p = spot(r, c)
            return <span key={i} ref={aim(isleT(i))} className="pointer-events-none absolute block size-6 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(p.x / view.w) * 100}%`, top: `${(p.y / view.h) * 100}%` }} />
          })}
        </Sea>
      </div>
      <Mascot mood={demo.pi} size={52} className="mt-4" />
    </div>
  )
}
