import { useMemo } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { CantBtn } from './PuzzleKit'
import Mascot from './Mascot'
import { Icon } from './icons'
import { MoneySum } from './DollarPieces'
import DollarStage from './DollarStage'
import type { VillageScene } from './dollarVillage'
import { adjacency, solve, starsFor } from '../lib/dollar'
import type { Shot } from '../lib/howto'
import { DOLLAR_HOWTO, type DollarDemo, type DollarStep, type DollarTarget } from '../lib/dollarHowto'

/** The Dollar Game's How to play: the steps in src/lib/dollarHowto.ts, played in the game's own village. */
export default function DollarHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<DollarDemo, DollarTarget, DollarStep> title="Dollar Game" steps={DOLLAR_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: DollarStep, { demo }: Shot<DollarDemo, DollarTarget>, aim: Aim<DollarTarget>, still: boolean) {
  return <Village key={step.caption} step={step} d={demo} aim={aim} still={still} />
}

function Village({ step, d, aim, still }: { step: DollarStep; d: DollarDemo; aim: Aim<DollarTarget>; still: boolean }) {
  const par = useMemo(() => (step.goal ? solve(step.start.money, adjacency(step.start.money.length, step.edges))?.par ?? null : null), [step])
  const stars = d.end === 'won' ? starsFor(d.taps, par, false) : 0
  const scene = useMemo<VillageScene>(() => ({ edges: step.edges, money: d.money, taps: d.taps, by: d.give, end: d.end === 'won' ? { stars } : d.end }), [step, d, stars])
  return (
    <div style={{ minHeight: 380 }}>
      <div className="flex min-h-11 items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Mascot mood={d.pi} size={42} />
          {Array.from({ length: stars }, (_, k) => (
            <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
              <Icon name="star" size={20} />
            </motion.span>
          ))}
        </div>
        {step.goal && (
          <div className="flex gap-3 text-sm font-extrabold text-muted">
            <span>Taps <b className="num font-display text-lg text-ink">{d.taps}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{par ?? '–'}</b></span>
          </div>
        )}
      </div>

      <DollarStage className="mt-1 max-w-[min(290px,max(30svh,calc(100svh-560px)))]" scene={scene} label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`} aim={v => aim(`v${v}`)} />

      {step.cant && (
        <div className="relative mx-auto mt-2 min-h-24 w-full">
          <AnimatePresence mode="wait" initial={false}>
            {d.end !== 'cant'
              ? <motion.div key="btn" ref={aim('cant')} exit={{ opacity: 0, scale: 0.9 }} className="mx-auto grid max-w-64"><CantBtn onClick={noop} /></motion.div>
              : <motion.div key="why" initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="-mt-3 text-center">
                  <MoneySum money={d.money} still={still} />
                  <p className="mt-1 text-sm font-bold text-body">Taps never change the total, so someone stays in debt.</p>
                </motion.div>}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
