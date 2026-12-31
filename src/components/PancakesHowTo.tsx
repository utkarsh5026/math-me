import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { Icon } from './icons'
import { boxOn } from './pancakePlace'
import { PancakeShow, type Options } from './pancakeShow'
import PancakeView from './PancakeView'
import { restLine } from './PancakesPieces'
import { makeCanvas } from './show/stage'
import type { Shot } from '../lib/howto'
import { isSorted, solve, starsFor } from '../lib/pancakes'
import { PANCAKES_HOWTO, type PancakesDemo, type PancakesStep, type PancakesTarget } from '../lib/pancakesHowto'
import { useTheme } from '../lib/theme'

/** Pancakes' How to play: the steps in src/lib/pancakesHowto.ts, played by the real game on a stack of four. */
export default function PancakesHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PancakesDemo, PancakesTarget, PancakesStep> title="Pancakes" steps={PANCAKES_HOWTO} board={Board} onClose={onClose} />
}

type Part = { step: PancakesStep; demo: PancakesDemo; dark: boolean; children: ReactNode }
const options = (stack: readonly number[], dark: boolean): Options => {
  const par = solve(stack).length
  return { stack, goal: stack.map((_, i) => i + 1), par, stars: n => starsFor(n, par, false), quick: true, dark }
}

/** The stack, playing: each press the demo makes is a real press in the show, and each flip a real flip. */
function Moving({ step, demo, dark, children }: Part) {
  const fresh = () => new PancakeShow({ ...options(step.start.stack, dark), make: makeCanvas }), [game, setGame] = useState(fresh), run = useRef(game), was = useRef<PancakesDemo | null>(null)
  useEffect(() => {
    const last = was.current
    was.current = demo
    // A loop starting over puts the stack back.
    if (last && demo.flips < last.flips) { run.current = new PancakeShow({ ...options(step.start.stack, dark), make: makeCanvas }); setGame(run.current) }
    const s = run.current
    s.setLook(dark, false)
    if (last && demo.flips > last.flips && demo.last !== null) s.go(demo.last); else s.lift(demo.lift)
  }, [step, demo, dark])
  return <PancakeView game={game}>{children}</PancakeView>
}

/** One moment of it, for reduced motion. */
function Still({ demo, dark, children }: Part) {
  const game = useMemo(() => {
    const s = new PancakeShow({ ...options(demo.stack, dark), calm: true, served: demo.served })
    // One tick puts the spatula where it is wanted.
    s.lift(demo.lift); s.update(0.02)
    return s
  }, [demo, dark])
  return <PancakeView game={game}>{children}</PancakeView>
}

function Board(step: PancakesStep, shot: Shot<PancakesDemo, PancakesTarget>, aim: Aim<PancakesTarget>, still: boolean) {
  return <Counter step={step} demo={shot.demo} aim={aim} still={still} />
}
function Counter({ step, demo: d, aim, still }: { step: PancakesStep; demo: PancakesDemo; aim: Aim<PancakesTarget>; still: boolean }) {
  const dark = useTheme() === 'dark', part = { step, demo: d, dark }
  // Where the hand presses: on the front of each pancake, a little to the right of its number.
  const spots = d.stack.map((_, i) => { const b = boxOn(d.stack, i); return <span key={i} ref={aim(`p${i}`)} className="absolute size-px" style={{ left: `${b.left + b.width / 2 + 9}%`, top: `${b.top + b.height / 2}%` }} /> })
  const par = solve(step.start.stack).length
  const stars = d.served ? starsFor(d.flips, par, false) : 0

  return (
    <div>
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

      <div className="mx-auto mt-3 w-full max-w-[330px]" role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part}>{spots}</Still> : <Moving key={step.caption} {...part}>{spots}</Moving>}
      </div>

      <p className="mt-3 min-h-[60px] rounded-2xl bg-soft px-3 py-2 text-sm font-bold">{restLine(isSorted(d.stack), d.flips)}</p>
    </div>
  )
}
