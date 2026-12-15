import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Cell, Hearts, TwistCard, type CellActs, type CellView } from './MinesPieces'
import { HEARTS, numbers } from '../lib/mines'
import type { Shot } from '../lib/howto'
import { MINES_HOWTO, type MinesDemo, type MinesStep, type MinesTarget } from '../lib/minesHowto'

/** Mines' How to play: the steps in src/lib/minesHowto.ts, drawn with the game's own candy cells, silent. */
export default function MinesHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<MinesDemo, MinesTarget, MinesStep> title="Mines" steps={MINES_HOWTO} board={Board} onClose={onClose} />
}

const SIZE = 50, GAP = 6
const NOOP: CellActs = { tap: () => {}, long: () => {}, flagKey: () => {}, hover: () => {}, chord: () => false }

function Board(step: MinesStep, { demo }: Shot<MinesDemo, MinesTarget>, aim: Aim<MinesTarget>, still: boolean) {
  const b = step.board, nums = numbers(b)
  const open = new Set(demo.open), flags = new Set(demo.flags)
  const order = b.mines.flatMap((m, i) => (m ? [i] : []))
  return (
    <div style={{ minHeight: 360 }}>
      {b.twist !== 'classic'
        ? <motion.div initial={false} animate={demo.rule ? { scale: 1.03, y: -2 } : { scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }}
            className="relative rounded-3xl" style={{ boxShadow: demo.rule ? '0 0 0 3px #ffc83d' : 'none' }}>
            <TwistCard twist={b.twist} bad={false} />
          </motion.div>
        : <div className="flex min-h-10 items-center justify-between text-sm font-bold text-muted">
            <Hearts n={HEARTS} />
            <span><b className="num text-ink">{b.total - flags.size}</b> bombs left</span>
          </div>}

      <div className="relative mx-auto mt-3 grid rounded-3xl bg-line p-2 shadow-[inset_0_3px_0_rgba(42,31,92,.08)]"
        style={{ width: b.w * SIZE + (b.w - 1) * GAP + 16, gap: GAP, gridTemplateColumns: `repeat(${b.w}, minmax(0, 1fr))` }}>
        {b.mines.map((m, i) => {
          const x = i % b.w, y = (i / b.w) | 0
          const state: CellView['state'] = open.has(i) ? 'open' : demo.won && m ? 'candy' : flags.has(i) ? 'flag' : 'closed'
          const v: CellView = {
            i, x, y, w: b.w, h: b.h, state, n: nums[i],
            delay: 0, deal: still ? 0 : (x + y) * 0.03,
            reveal: state === 'candy' && !still ? 0.3 + order.indexOf(i) * 0.25 : 0,
            hop: demo.won && open.has(i) && !still ? 0.3 + order.length * 0.25 + (x + y) * 0.04 : null,
            role: demo.safe === i ? 'safe' : null, proofNum: null,
            done: false, canChord: false, bad: false, near: false, dug: demo.dug === i && !still, lucky: false, jolt: null,
            quiet: true, held: demo.held === i,
          }
          return <div key={i} ref={aim(`c${i}`)}><Cell v={v} a={NOOP} /></div>
        })}
      </div>

      <div className="mt-3 flex items-center justify-center gap-2">
        <Mascot mood={demo.pi} size={52} />
        {demo.won && <motion.span initial={still ? false : { scale: 0, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 16, delay: 0.3 }}
          className="rounded-2xl bg-sun px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">All bombs found</motion.span>}
      </div>
    </div>
  )
}
