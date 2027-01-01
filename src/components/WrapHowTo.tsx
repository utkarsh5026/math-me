import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { CantBtn } from './PuzzleKit'
import { Icon } from './icons'
import { Goal, LOOP_COLOURS, type Mood } from './WrapPieces'
import WrapStage from './WrapStage'
import type { Feel } from './buddies/body'
import { WrapRun } from '../lib/wrapRun'
import { loops, solve, swapsNeeded, swapsPerSlide } from '../lib/wrap'
import type { Shot } from '../lib/howto'
import { WRAP_HOWTO, type WrapDemo, type WrapStep, type WrapTarget } from '../lib/wrapHowto'

/** Wrap's How to play: the steps in src/lib/wrapHowto.ts, played in the game's own oasis. */
export default function WrapHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<WrapDemo, WrapTarget, WrapStep> title="Wrap" steps={WRAP_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: WrapStep, { demo }: Shot<WrapDemo, WrapTarget>, aim: Aim<WrapTarget>, still: boolean) {
  return <Demo key={step.caption} step={step} demo={demo} aim={aim} still={still} />
}

const noop = () => {}

const FEEL: Record<WrapDemo['pi'], Feel> = { idle: 'wait', think: 'think', cheer: 'star', aha: 'aha' }

/** A run that plays what the script says. The sheet is silent, so nobody listens to it here. */
function useScript(step: WrapStep, demo: WrapDemo, still: boolean) {
  const par = solve(step.start.tiles, step.n)?.par ?? null, [run] = useState(() => new WrapRun({ n: step.n, tiles: still ? demo.tiles : step.start.tiles, par }, still))
  useEffect(() => {
    if (still) {
      // One picture has to tell it: caught as somebody pops up at the other end.
      if (demo.slid && !run.end) run.drag(demo.slid.axis, demo.slid.index, -0.14 * demo.slid.k)
    } else if (demo.moves === 0 && (run.moves || run.end) && demo.cant === 'idle') run.again()
    else if (demo.slid && demo.moves === run.moves + 1) run.push(demo.slid.axis, demo.slid.index, demo.slid.k)
    if (demo.cant === 'right') run.claim()
  }, [run, demo, still])
  return { run, par }
}

function Demo({ step, demo, aim, still }: { step: WrapStep; demo: WrapDemo; aim: Aim<WrapTarget>; still: boolean }) {
  const { n } = step, { run, par } = useScript(step, demo, still)
  const moods = useMemo<Record<number, Mood>>(() => (demo.gums === 'auto' ? {} : Object.fromEntries(demo.tiles.map(t => [t, demo.gums as Mood]))), [demo])
  const ls = loops(step.start.tiles), swaps = swapsNeeded(step.start.tiles), per = swapsPerSlide(n)
  const pop = (k: number) => (still ? {} : { initial: { opacity: 0, scale: 0.5 }, animate: { opacity: 1, scale: 1 }, transition: { type: 'spring' as const, stiffness: 500, damping: 18, delay: 0.5 + k * 0.4 } })

  return (
    <div style={{ minHeight: 384 }}>
      <div className="flex min-h-10 items-center justify-between gap-2 rounded-2xl bg-soft px-3 py-1">
        <span className="text-sm font-extrabold text-muted">Moves <b className="num font-display text-lg text-ink">{demo.moves}</b></span>
        {demo.glow
          ? <span className="flex items-center gap-1">
              {[0, 1, 2].map(k => (
                <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
                  <Icon name="star" size={20} />
                </motion.span>
              ))}
              <span className="ml-1 text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{par}</b></span>
            </span>
          : <Goal n={n} />}
      </div>

      <WrapStage run={run} moods={moods} bubbles={demo.say ? [{ id: demo.moves, tile: demo.say.tile, text: demo.say.text }] : []} feel={FEEL[demo.pi]} arrows={demo.cant === 'right'} aim={k => aim(k as WrapTarget)} className="mx-auto mt-2 h-[min(300px,40svh)] max-w-[300px]" />

      {step.cant && (
        <div className="relative mx-auto mt-2 min-h-16 w-full max-w-80">
          <AnimatePresence mode="wait" initial={false}>
            {demo.cant === 'idle'
              ? <motion.div key="btn" ref={aim('cant')} exit={{ opacity: 0, scale: 0.9 }} className="grid"><CantBtn onClick={noop} /></motion.div>
              : <motion.div key="why" initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="text-center">
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    {ls.map((l, i) => (
                      <motion.span key={i} {...pop(i)} className="num rounded-full px-2.5 py-0.5 text-sm font-bold text-white" style={{ background: LOOP_COLOURS[i % LOOP_COLOURS.length] }}>
                        loop of {l.length} → {l.length - 1}
                      </motion.span>
                    ))}
                    <motion.span {...pop(ls.length)} className="num rounded-full bg-violet px-2.5 py-0.5 text-sm font-bold text-white shadow-[0_3px_0_#4a2fc4]">
                      = {swaps} swap{swaps === 1 ? '' : 's'} · {swaps % 2 ? 'odd' : 'even'}
                    </motion.span>
                  </div>
                  <p className="mt-1 text-sm font-bold text-body">A {n}×{n} slide adds {per} swaps: odd stays odd.</p>
                </motion.div>}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
