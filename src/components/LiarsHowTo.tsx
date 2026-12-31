import { useMemo } from 'react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { ClueFeed } from './LiarsPieces'
import LiarsStage, { type Say } from './LiarsStage'
import type { Shot } from '../lib/howto'
import { LIARS_HOWTO, type LiarsDemo, type LiarsStep, type LiarsTarget } from '../lib/liarsHowto'

/** Liars' How to play: the steps in src/lib/liarsHowto.ts, played by the game's own people on the game's own stage. */
export default function LiarsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<LiarsDemo, LiarsTarget, LiarsStep> title="Liars" steps={LIARS_HOWTO} board={(step, shot, aim, still) => <Board step={step} shot={shot} aim={aim} still={still} />} onClose={onClose} />
}

function Board({ step: { board: b }, shot: { demo, taps }, aim, still }: { step: LiarsStep; shot: Shot<LiarsDemo, LiarsTarget>; aim: Aim<LiarsTarget>; still: boolean }) {
  // The same bubble for as long as the script says the same thing, so it is only said once.
  const say = useMemo<Say | null>(() => demo.say && { ...demo.say, n: taps }, [demo.say, taps])
  return (
    <div style={{ minHeight: 330 }}>
      <div className="mb-3 flex min-h-11 items-center"><Mascot mood={demo.pi} size={44} /></div>
      <LiarsStage rows={b.rows} cols={b.cols} marks={demo.marks} sel={demo.pick} say={say} aim={aim} quick demo />
      <div className="mt-6"><ClueFeed b={b} order={demo.order} marks={demo.marks} still={still} /></div>
    </div>
  )
}
