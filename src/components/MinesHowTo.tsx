import { useEffect, useMemo, useRef } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Hearts, TwistCard } from './MinesPieces'
import MinesStage, { type MinesHandle } from './MinesStage'
import { HEARTS, numbers } from '../lib/mines'
import { seenOf } from '../lib/minesDig'
import type { Shot } from '../lib/howto'
import { MINES_HOWTO, tellOf, type MinesDemo, type MinesStep, type MinesTarget } from '../lib/minesHowto'

/** Mines' How to play: the steps in src/lib/minesHowto.ts, played in the game's own garden, silent. */
export default function MinesHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<MinesDemo, MinesTarget, MinesStep> title="Mines" steps={MINES_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: MinesStep, { demo }: Shot<MinesDemo, MinesTarget>, aim: Aim<MinesTarget>, still: boolean) {
  return <Bed key={step.caption} step={step} d={demo} aim={aim} still={still} />
}

function Bed({ step, d, aim, still }: { step: MinesStep; d: MinesDemo; aim: Aim<MinesTarget>; still: boolean }) {
  const b = step.board, nums = useMemo(() => numbers(b), [b]), garden = useRef<MinesHandle>(null), was = useRef(d)
  const seen = useMemo(() => seenOf({ w: b.w, h: b.h, mines: b.mines, nums, k: b.mines.map((_, i) => (d.open.includes(i) ? 0 : -1)), flags: b.mines.map((m, i) => d.flags.includes(i) || (d.won && m)), phase: d.won ? 'won' : 'play' }), [b, nums, d.open, d.flags, d.won])
  useEffect(() => {
    const t = tellOf(was.current, d); was.current = d
    if (t === 'again') garden.current?.reset(seen); else if (t) garden.current?.play(seen, t)
  }, [d, seen])
  const marks = useMemo(() => ({ role: new Map(d.safe === null ? [] : [[d.safe, 'safe' as const]]), held: d.held }), [d.safe, d.held])
  return (
    <div style={{ minHeight: 380 }}>
      {b.twist !== 'classic'
        ? <motion.div initial={false} animate={d.rule ? { scale: 1.03, y: -2 } : { scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
            className="relative rounded-3xl" style={{ boxShadow: d.rule ? '0 0 0 3px #ffc83d' : 'none' }}>
            <TwistCard twist={b.twist} bad={false} />
          </motion.div>
        : <div className="flex min-h-10 items-center justify-between text-sm font-bold text-muted">
            <Hearts n={HEARTS} />
            <span><b className="num text-ink">{b.total - d.flags.length}</b> bombs left</span>
          </div>}

      <MinesStage ref={garden} className={`mt-3 ${b.twist === 'classic' ? 'max-w-[min(290px,max(28svh,calc((100svh-430px)*0.775)))]' : 'max-w-[min(270px,max(26svh,calc((100svh-490px)*0.775)))]'}`}
        seen={seen} marks={marks} aim={i => aim(`c${i}`)} label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`} />

      <div className="mt-2 flex items-center justify-center gap-2">
        <Mascot mood={d.pi} size={46} />
        {d.won && <motion.span initial={still ? false : { scale: 0, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 16, delay: 0.3 }}
          className="rounded-2xl bg-sun px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">All bombs found</motion.span>}
      </div>
    </div>
  )
}
