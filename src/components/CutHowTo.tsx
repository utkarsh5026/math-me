import HowTo, { type Aim } from './HowTo'
import { CutBoard } from './CutPieces'
import type { Shot } from '../lib/howto'
import { drop, has, W } from '../lib/cut'
import { standAt, timber } from '../lib/cutFall'
import { CUT_HOWTO, HOWTO_DRAWING, type CutDemo, type CutStep, type CutTarget } from '../lib/cutHowto'

/** Cut's How to play: the steps in src/lib/cutHowto.ts, drawn with the game's own site, beams, saws and Ip. */
export default function CutHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CutDemo, CutTarget, CutStep> title="Cut" steps={CUT_HOWTO} board={Board} onClose={onClose} />
}

/** The stick whose cut brought down exactly what just fell. */
const cutOf = (d: CutDemo) => HOWTO_DRAWING.sticks.findIndex((_, i) => has(d.gone, i) && drop(HOWTO_DRAWING, d.mask | d.gone, i) === d.gone)

function Board(_: CutStep, { demo: d }: Shot<CutDemo, CutTarget>, aim: Aim<CutTarget>, still: boolean) {
  const at = d.gone ? cutOf(d) : -1, pis = HOWTO_DRAWING.sticks.filter((s, i) => has(d.gone, i) && s.who === 'pi').length
  // Ip stays under the beam it has just cut.
  const under = d.aiming ?? (at >= 0 && HOWTO_DRAWING.sticks[at].who === 'pi' ? at : null)
  return (
    <div className="relative">
      <CutBoard d={HOWTO_DRAWING} mask={d.mask} falling={d.gone && !still ? [{ key: d.gone * 64 + d.mask, mask: d.gone, at, timber: timber(0, HOWTO_DRAWING.sticks[at].who === 'you' ? pis : 0) }] : []}
        aiming={d.aiming} bend={d.aiming} litWho="pi" lit={d.aiming === null ? 0 : 1 << d.aiming} still={still} anchor={i => aim(`s${i}`)}
        cast={{ x: under === null ? W - 100 : standAt(HOWTO_DRAWING, under), feel: d.mood }} />
      {d.won && <span className="absolute inset-x-0 top-3 mx-auto w-fit rounded-xl bg-sun px-2 py-0.5 font-display font-bold text-deep">Ip can't cut. You win!</span>}
    </div>
  )
}
