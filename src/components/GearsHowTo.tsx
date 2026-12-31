import { useMemo } from 'react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { GearsBoard, JamStrip, moodsOf } from './GearsPieces'
import { run } from '../lib/gears'
import type { Shot } from '../lib/howto'
import { GEARS_HOWTO, type GearsDemo, type GearsStep, type GearsTarget } from '../lib/gearsHowto'

/** Gears' How to play: the steps in src/lib/gearsHowto.ts, drawn with the game's own strip and machine. */
export default function GearsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<GearsDemo, GearsTarget, GearsStep> title="Gears" steps={GEARS_HOWTO} board={(s, shot, aim, still) => <Board step={s} shot={shot} aim={aim} still={still} />} onClose={onClose} />
}

function Board({ step, shot: { demo: d }, aim, still }: { step: GearsStep; shot: Shot<GearsDemo, GearsTarget>; aim: Aim<GearsTarget>; still: boolean }) {
  const b = step.board
  const m = useMemo(() => run(b, d.out), [b, d.out])
  // Every hole the hand taps in this step gets a target.
  const taps = useMemo(() => [...new Set(step.frames.flatMap(f => (f.hand ? [Number(f.hand.slice(1))] : [])))], [step])
  return (
    <div className="mx-auto" style={{ maxWidth: 330, minHeight: 320 }}>
      <JamStrip m={m} out={d.out.length} par={b.par} won={d.won} />
      <div className="relative mt-3">
        <GearsBoard board={b} m={m} who={step.who} moods={moodsOf(b, m)} speed={d.won ? 150 : 60} still={still} party={d.won && !still} aim={i => aim(`h${i}`)} aimAt={taps} />
        <div className="pointer-events-none absolute -bottom-3 -right-3"><Mascot mood={d.pi} size={48} /></div>
      </div>
    </div>
  )
}
