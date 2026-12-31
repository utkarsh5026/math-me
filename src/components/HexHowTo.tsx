import HowTo, { type Aim } from './HowTo'
import { BuddyFace } from './buddies/Buddy'
import { feelOf } from './buddies/faces'
import { HexBoard, RaceMeter } from './HexPieces'
import { chain, PI, race, YOU } from '../lib/hex'
import type { Shot } from '../lib/howto'
import { demoCells, HEX_HOWTO, HOWTO_N, type HexDemo, type HexStep, type HexTarget } from '../lib/hexHowto'

/** Hex's How to play: the steps in src/lib/hexHowto.ts, drawn with the game's own board and race meter. */
export default function HexHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<HexDemo, HexTarget, HexStep> title="Hex" steps={HEX_HOWTO} board={Board} onClose={onClose} />
}

function Board(_: HexStep, { demo: d }: Shot<HexDemo, HexTarget>, aim: Aim<HexTarget>, still: boolean) {
  const n = HOWTO_N, cells = demoCells(d)
  const you = race(n, cells, YOU)
  return (
    <div style={{ minHeight: 330 }}>
      <div className="mb-1 flex min-h-8 items-center"><BuddyFace who="ip" feel={feelOf(d.mood)} size={56} /></div>
      <div className="mx-auto w-[min(100%,15rem)]">
        <HexBoard n={n} cells={cells} aiming={d.aiming} still={still}
          route={d.won ? [] : you.route.filter(i => cells[i] === 0)}
          chainOf={d.won ? chain(n, cells, YOU) : []} anchor={i => aim(`h${i}`)} />
      </div>
      <div className="mt-2"><RaceMeter you={you.need} pi={race(n, cells, PI).need} n={n} compact /></div>
    </div>
  )
}
