import HowTo, { type Aim } from './HowTo'
import { Pond, type Piece, type View } from './HexPond'
import { TrickIcon } from './HexRoad'
import { chain, PI, YOU } from '../lib/hex'
import type { Shot } from '../lib/howto'
import { HEX_ROAD_HOWTO, ROAD_HOWTO_N, roadCells, type RoadDemo, type RoadStep, type RoadTarget } from '../lib/hexRivalsHowto'

/** Hex's How to play: the steps in src/lib/hexRivalsHowto.ts, drawn with the game's own pond. */
export default function HexRivalsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<RoadDemo, RoadTarget, RoadStep> title="Hex" steps={HEX_ROAD_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: RoadStep, { demo: d }: Shot<RoadDemo, RoadTarget>, aim: Aim<RoadTarget>) {
  const n = ROAD_HOWTO_N, cells = roadCells(d)
  const pieces: Piece[] = [
    ...d.you.map((at, k): Piece => ({ id: 10 + k, at, who: YOU, look: k * 3, how: k < step.start.you.length ? 'set' : 'drop' })),
    ...d.pi.map((at, k): Piece => ({ id: 50 + k, at, who: PI, look: k, how: k < step.start.pi.length ? 'set' : 'throw' })),
  ]
  const v: View = { n, pieces, last: d.last, fx: [], wave: null, pass: d.won ? { id: 1, who: YOU, path: chain(n, cells, YOU) } : null, jolt: 0, mood: 'calm', scared: false }
  return (
    <div className="mx-auto w-[min(100%,15.5rem)]" style={{ minHeight: 290 }}>
      <Pond v={v} crew={step.crew} mark={d.mark} anchor={i => aim(`h${i}`)}>
        {d.shove !== 'none' && (
          <div ref={aim('shove')} className="absolute bottom-2 right-2 flex w-14 flex-col items-center rounded-2xl bg-white pb-0.5 pt-1 text-xs font-extrabold text-deep" style={{ boxShadow: d.shove === 'aim' ? '0 0 0 3px #7b61ff' : '0 3px 0 rgb(42 31 92 / .25)' }}>
            <TrickIcon t="shove" size={24} />Shove
          </div>
        )}
      </Pond>
    </div>
  )
}
