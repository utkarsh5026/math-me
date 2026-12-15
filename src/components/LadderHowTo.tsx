import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Keys, WordRow } from './LadderPieces'
import type { Shot } from '../lib/howto'
import { LADDER_HOWTO, type LadderDemo, type LadderStep, type LadderTarget } from '../lib/ladderHowto'

/** Ladder's How to play: the steps in src/lib/ladderHowto.ts, drawn with the game's own tiles and keys. */
export default function LadderHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<LadderDemo, LadderTarget, LadderStep> title="Ladder" steps={LADDER_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: LadderStep, { demo }: Shot<LadderDemo, LadderTarget>, aim: Aim<LadderTarget>, still: boolean) {
  const front = demo.path[demo.path.length - 1]
  return (
    <div style={{ minHeight: 372 }} className="flex flex-col">
      <div className="flex min-h-8 items-center justify-between">
        <div className="flex items-center gap-1">
          {demo.solved && [0, 1, 2].map(k => (
            <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
              <Icon name="star" size={20} />
            </motion.span>
          ))}
        </div>
        {step.par !== undefined && <span className="text-sm font-extrabold text-muted">Steps <b className="num font-display text-lg text-ink">{demo.path.length - 1}</b> · Par <b className="num font-display text-lg text-ink">{step.par}</b></span>}
      </div>
      <div className="flex flex-col items-center gap-1.5">
        <WordRow word={step.goal} size={34} state={demo.solved ? 'lit' : 'ghost'} />
        <p className="text-[10px] font-extrabold uppercase tracking-wider text-lilac-d">Goal</p>
        <div className="flex min-h-[142px] flex-col-reverse items-center justify-start gap-1.5">
          {demo.path.map((w, i) => {
            const isFront = i === demo.path.length - 1
            return (
              <motion.div key={`${i}-${w}`} initial={still || i === 0 ? false : { opacity: 0, y: -16, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="relative">
                {isFront && <div className="pointer-events-none absolute -left-12 bottom-0"><Mascot mood={demo.pi} size={40} /></div>}
                <WordRow word={w} aim={step.goal} size={isFront && !demo.solved ? 40 : 28} sel={isFront ? demo.sel : null}
                  shake={isFront && !still ? demo.shake : undefined}
                  tileRef={isFront ? t => aim(`tile${t}`) : undefined} />
              </motion.div>
            )
          })}
        </div>
        <div className="h-5 text-center text-sm font-extrabold text-bad">
          <AnimatePresence>{demo.msg === 'word' && <motion.p initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>That's not in the word list.</motion.p>}</AnimatePresence>
        </div>
      </div>
      <div className="mt-2"><Keys compact onKey={noop} dim={demo.sel === null && !demo.solved} keyRef={k => aim(`key${k}`)} /></div>
      <span className="sr-only">{front}</span>
    </div>
  )
}
