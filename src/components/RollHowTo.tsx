import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { CantBtn } from './PuzzleKit'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Counts, GoalStrip, Stage } from './RollPieces'
import { roll, starsFor } from '../lib/roll'
import type { Shot } from '../lib/howto'
import { ROLL_HOWTO, type RollDemo, type RollStep, type RollTarget } from '../lib/rollHowto'

/** Roll's How to play: the steps in src/lib/rollHowto.ts, drawn with the game's own goal strip, tilted board and die. */
export default function RollHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<RollDemo, RollTarget, RollStep> title="Roll" steps={ROLL_HOWTO} board={Board} onClose={onClose} />
}

/** The board's width: the stage fits whatever box it sits in. */
const BOARD_W = 184
const noop = () => {}

function Board(step: RollStep, { demo: d }: Shot<RollDemo, RollTarget>, aim: Aim<RollTarget>, still: boolean) {
  const b = step.board
  // As in the game: while a square is pressed, the strip shows the die after that roll.
  const shown = d.preview ? roll(b, d.at, d.preview) ?? d.at : d.at
  const proved = d.cant === 'right'
  const stars = d.won ? starsFor(d.moves, b.par, false) : 0

  return (
    <div style={{ minHeight: 432 }}>
      <GoalStrip board={b} shown={shown} previewing={!!d.preview} moves={d.moves} onRestart={noop} />
      {/* mt-3, as in the game: a die on the top row stands up past the board's edge. */}
      <div className="relative mt-3">
        <div className="mx-auto" style={{ width: BOARD_W }}>
          <Stage board={b} cur={d.at} preview={d.preview} done={d.won || proved} chess={proved} hintDir={null}
            onPreview={noop} onMove={noop} aim={i => aim(`c${i}`)} />
        </div>
        <div className="pointer-events-none absolute bottom-0 right-0"><Mascot mood={d.pi} size={46} /></div>
      </div>

      <div className="min-h-[128px]">
        {step.par && (
          <div className="mt-2 flex min-h-8 items-center justify-center gap-1.5">
            <span className="mr-1.5 text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
            {d.won && [0, 1, 2].map(k => k < stars && (
              <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
                <Icon name="star" size={22} />
              </motion.span>
            ))}
          </div>
        )}
        {step.cant && (
          <AnimatePresence mode="wait" initial={false}>
            {proved
              ? <motion.div key="why" initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}>
                  <Counts board={b} still={still} />
                </motion.div>
              : <motion.div key="btn" exit={{ opacity: 0, scale: 0.9 }} className="mx-auto mt-2 grid max-w-64">
                  <span ref={aim('cant')} className="grid"><CantBtn onClick={noop} /></span>
                </motion.div>}
          </AnimatePresence>
        )}
      </div>
    </div>
  )
}
