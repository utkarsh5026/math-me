import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { HOP, Pancake, pancakeHeight, Plate, restLine, Spatula, STEP, Syrup } from './PancakesPieces'
import type { Shot } from '../lib/howto'
import { isSorted, solve, starsFor } from '../lib/pancakes'
import { PANCAKES_HOWTO, type PancakesDemo, type PancakesStep, type PancakesTarget } from '../lib/pancakesHowto'

/** Pancakes' How to play: the steps in src/lib/pancakesHowto.ts, drawn with the game's own pancakes, spatula, plate and syrup. */
export default function PancakesHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PancakesDemo, PancakesTarget, PancakesStep> title="Pancakes" steps={PANCAKES_HOWTO} board={Board} onClose={onClose} />
}

/** The game's cascade easing. */
const EASE = [0.33, 0.66, 0.4, 1] as const

function Board(step: PancakesStep, { demo: d }: Shot<PancakesDemo, PancakesTarget>, aim: Aim<PancakesTarget>, still: boolean) {
  const n = d.stack.length
  const par = solve(step.start.stack).length
  const stars = d.served ? starsFor(d.flips, par, false) : 0

  return (
    <div style={{ minHeight: 404 }}>
      {/* The flip count and par, as on the page; kept in place but hidden on the first step so the stack doesn't jump. */}
      <div className={`flex min-h-14 items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)] ${step.goal ? '' : 'invisible'}`}>
        <span className="text-sm font-extrabold text-muted">Flips <b className="num font-display text-lg text-ink">{d.flips}</b></span>
        <span className="flex gap-0.5">
          {Array.from({ length: stars }, (_, k) => (
            <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.9 + k * 0.12 }} className="text-[#ffc83d]">
              <Icon name="star" size={20} />
            </motion.span>
          ))}
        </span>
        <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{par}</b></span>
      </div>

      <div className="mt-3 flex justify-center py-3">
        <div className="relative flex w-full max-w-[400px] flex-col items-center" style={{ perspective: 700 }}>
          {d.stack.map((v, i) => {
            // The pancakes the last flip turned over hop and turn, the one that lands on top first, as in the game's cascade.
            const hop = !still && d.last !== null && i <= d.last
            return (
              <motion.div key={v} layout={!still} initial={false} animate={hop ? `f${d.flips}` : 'rest'}
                variants={{ rest: { rotateX: 0 }, [`f${d.flips}`]: { rotateX: [180, 0] } }}
                transition={{ duration: HOP / 1000, delay: hop ? ((d.last! - i) * STEP) / 1000 : 0, ease: EASE }}
                className="relative flex w-full justify-center" style={{ zIndex: d.lift === i ? 1 : undefined }}>
                <Pancake ref={aim(`p${i}`)} v={v} i={i} n={n} up={d.lift !== null && d.lift > 0 && i <= d.lift} snap={d.last !== null} ring={false} gap={false}>
                  {d.served && i === 0 && <Syrup reduce={still} silent />}
                </Pancake>
                {/* Just under the lifted pancake, where the game puts it: its 3px margin, its height, then 1px. */}
                {d.lift === i && i > 0 && <Spatula top={pancakeHeight(n) + 4} reduce={still} />}
              </motion.div>
            )
          })}
          <Plate gap={false} />
        </div>
      </div>

      <div className="mt-2 flex items-center gap-2">
        <Mascot mood={d.pi} size={44} />
        <p className="min-h-[76px] flex-1 rounded-2xl bg-soft px-3 py-2 text-sm font-bold">{restLine(isSorted(d.stack), d.flips)}</p>
      </div>
    </div>
  )
}
