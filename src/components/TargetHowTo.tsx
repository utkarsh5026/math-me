import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { Icon } from './icons'
import { FlatTable, Past, Ways } from './TargetPieces'
import type { Shot } from '../lib/howto'
import { said } from '../lib/targetHand'
import { handAt, TARGET_HOWTO, type TargetDemo, type TargetStep, type TargetTarget } from '../lib/targetHowto'

/** Make 24's How to play: the steps in src/lib/targetHowto.ts, drawn with the game's own flat lumps, scale and signs. */
export default function TargetHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<TargetDemo, TargetTarget, TargetStep> title="Make 24" steps={TARGET_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: TargetStep, { demo: d }: Shot<TargetDemo, TargetTarget>, aim: Aim<TargetTarget>, still: boolean) {
  const hand = handAt(step.nums, d)
  return (
    <div className="relative">
      <span className="absolute right-3 top-3 z-1 flex items-center gap-1 rounded-full bg-card px-3 py-1 font-bold shadow-[0_3px_0_var(--color-side)]">
        <Icon name="flame" size={18} className="text-orange-d" fill="currentColor" weight={0} />
        <motion.span key={d.streak} initial={still || !d.solved ? false : { scale: 1.8 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }} className="num inline-block">{d.streak}</motion.span>
      </span>
      <div style={{ height: 290 }}><FlatTable hand={hand} feel={d.pi} still={still} unit={4.5} onTap={noop} aim={id => aim(`l${id}`)} /></div>
      <div className="mt-2 h-[6.25rem]">{hand.ask ? <Ways small choices={hand.choices(hand.ask)} onPick={noop} aim={c => aim(`w${c.op}${c.first.id}`)} /> : <Past lines={hand.past.map(said)} />}</div>
    </div>
  )
}
