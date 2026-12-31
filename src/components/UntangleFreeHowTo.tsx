import { useLayoutEffect, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import { BallArt, BandArt, setBand } from './UntangleBalls'
import { Anchor, useGlide } from './UntangleHowTo'
import { MOODS } from '../lib/untangleFaces'
import type { Shot } from '../lib/howto'
import { SIZE } from '../lib/untangle'
import { UNTANGLE_FREE_HOWTO, type FreeDemo, type FreeStep, type FreeTarget } from '../lib/untangleFreeHowto'

/** Free play's How to play: the steps in src/lib/untangleFreeHowto.ts, drawn with the toy's own balls and bands. */
export default function UntangleFreeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<FreeDemo, FreeTarget, FreeStep> title="Free play" steps={UNTANGLE_FREE_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: FreeStep, { demo }: Shot<FreeDemo, FreeTarget>, aim: Aim<FreeTarget>, still: boolean) {
  return <Demo step={step} demo={demo} aim={aim} still={still} />
}

function Demo({ step, demo, aim, still }: { step: FreeStep; demo: FreeDemo; aim: Aim<FreeTarget>; still: boolean }) {
  const pos = useGlide(demo.balls.map(b => b.at), still, demo)
  const bands = useRef(new Map<number, SVGGElement>())
  useLayoutEffect(() => {
    demo.edges.forEach(([a, b], i) => { const g = bands.current.get(i); if (g && pos[a] && pos[b]) setBand(g, pos[a], pos[b], demo.held === a || demo.held === b ? 0.5 : 0, 0) })
  })
  return (
    <div style={{ minHeight: 290 }}>
      <div className="relative mx-auto aspect-square w-[min(100%,16.5rem)] rounded-3xl bg-soft">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="block size-full overflow-visible" aria-hidden="true">
          {demo.edges.map((_, i) => <BandArt key={i} id={i} doms={bands.current} />)}
          {demo.balls.map((b, i) => pos[i] && (
            <g key={b.id} transform={`translate(${pos[i].x} ${pos[i].y}) scale(${demo.held === i ? 1.12 : 1})`}><BallArt id={b.id} x={0} y={0} look={MOODS[b.mood]} /></g>
          ))}
        </svg>
        {demo.balls.map((b, i) => <Anchor key={b.id} at={b.at} aim={aim(`b${i}`)} />)}
        <Anchor at={step.spot} aim={aim('spot')} />
      </div>
    </div>
  )
}
