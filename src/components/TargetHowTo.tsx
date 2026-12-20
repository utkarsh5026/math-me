import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { Icon } from './icons'
import { ClearKey, DelKey, ExprBox, NumTile, SignKey, ValueLine } from './TargetPieces'
import { evaluate, usesExactly } from '../lib/target'
import type { Shot } from '../lib/howto'
import { hits, SIGNS, TARGET_HOWTO, usedTiles, type TargetDemo, type TargetStep, type TargetTarget } from '../lib/targetHowto'

/** Make 24's How to play: the steps in src/lib/targetHowto.ts, drawn with the game's own tiles, box and keypad. */
export default function TargetHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<TargetDemo, TargetTarget, TargetStep> title="Make 24" steps={TARGET_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: TargetStep, { demo: d }: Shot<TargetDemo, TargetTarget>, aim: Aim<TargetTarget>, still: boolean) {
  const r = evaluate(d.expr)
  const hit = hits(step.nums, d.expr)
  const used = usedTiles(step.nums, d.expr)
  return (
    // Every step has the same rows, so the sheet keeps its height; minHeight is a floor.
    <div style={{ minHeight: 420 }} className="flex flex-col gap-2.5 rounded-3xl bg-bg p-2">
      <div className="flex min-h-11 items-center justify-between">
        <Mascot mood={d.pi} rest="focus" size={44} />
        <span className="flex items-center gap-1 rounded-full bg-card px-3 py-1 font-bold shadow-[0_3px_0_var(--color-side)]">
          <Icon name="flame" size={18} className="text-orange-d" fill="currentColor" weight={0} />
          <motion.span key={d.streak} initial={still || !d.solved ? false : { scale: 1.8 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }} className="num inline-block">{d.streak}</motion.span>
        </span>
      </div>

      <div className="relative rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]">
        <div className="flex justify-center gap-3">
          {step.nums.map((n, i) => (
            <span key={i} ref={aim(`n${i}`)}><NumTile i={i} n={n} used={used[i]} disabled={false} onClick={noop} still={still} size="sm" /></span>
          ))}
        </div>
        <div className="relative mt-3">
          <ExprBox expr={d.expr} hit={hit} size="sm" />
          {d.solved && (
            <motion.span initial={still ? false : { scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.1 }}
              className="absolute -right-1 -top-3 flex items-center gap-1 rounded-full bg-sun px-2.5 py-0.5 font-display text-sm font-bold text-deep shadow-[0_3px_0_#d99a00]">
              <Icon name="star" size={14} /> Solved!
            </motion.span>
          )}
        </div>
        <div className="mt-1.5">
          <ValueLine error={d.expr && !r.ok ? r.error : null} value={r.ok ? r.value : null} hit={hit} usesAll={r.ok && usesExactly(r.used, [...step.nums])} />
        </div>
        <div className="mt-2 grid grid-cols-4 gap-2">
          {SIGNS.map(op => <span key={op} ref={aim(`op${op}`)} className="block"><SignKey op={op} disabled={false} onClick={noop} size="sm" /></span>)}
          <DelKey onClick={noop} size="sm" />
          <ClearKey onClick={noop} size="sm" />
        </div>
        <div className="mt-3 flex gap-3">
          <Btn tone="white" onClick={noop} className="flex-1 py-2.5 text-base"><Icon name="lightbulb" size={20} className="mr-1 inline" />Show me</Btn>
          <span ref={aim('check')} className="flex flex-1"><Btn tone="mint" onClick={noop} className="flex-1 py-2.5" disabled={!hit}>Check</Btn></span>
        </div>
      </div>
    </div>
  )
}
