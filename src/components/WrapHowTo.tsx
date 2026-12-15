import { useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, animate, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { CantBtn } from './PuzzleKit'
import Mascot from './Mascot'
import { Icon } from './icons'
import { BoardView, Goal, LOOP_COLOURS, type Drag, type Mood } from './WrapPieces'
import { loops, solve, swapsNeeded, swapsPerSlide } from '../lib/wrap'
import type { Shot } from '../lib/howto'
import { WRAP_HOWTO, type WrapDemo, type WrapStep, type WrapTarget } from '../lib/wrapHowto'

/** Wrap's How to play: the steps in src/lib/wrapHowto.ts, drawn with the game's own gumdrops, board and arrows. */
export default function WrapHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<WrapDemo, WrapTarget, WrapStep> title="Wrap" steps={WRAP_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: WrapStep, { demo }: Shot<WrapDemo, WrapTarget>, aim: Aim<WrapTarget>, still: boolean) {
  return <Demo step={step} demo={demo} aim={aim} still={still} />
}

const noop = () => {}

function Demo({ step, demo, aim, still }: { step: WrapStep; demo: WrapDemo; aim: Aim<WrapTarget>; still: boolean }) {
  const { n } = step
  const cell = useRef(0)
  const [drag, setDrag] = useState<Drag | null>(null)
  // A tap slides the line one place: draw the new tiles shifted back by a cell, then glide them in, the way the game settles a slide.
  useLayoutEffect(() => {
    const m = demo.slid
    if (!m || still || !cell.current) { setDrag(null); return }
    const c = animate(-m.k * cell.current, 0, { type: 'spring', stiffness: 700, damping: 40, onUpdate: off => setDrag({ axis: m.axis, index: m.index, off }), onComplete: () => setDrag(null) })
    return () => c.stop()
  }, [demo.tiles, demo.slid, still])

  const all = demo.gums === 'auto' ? null : demo.gums
  const moods: Record<number, Mood> = all ? Object.fromEntries(demo.tiles.map(t => [t, all])) : {}
  const par = solve(step.start.tiles, n)?.par ?? null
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

      <div className="relative mx-auto mt-1 w-[250px] max-w-full">
        <BoardView n={n} tiles={demo.tiles} drag={drag} moods={moods} blink={null}
          bubbles={demo.say ? [{ id: demo.moves, tile: demo.say.tile, text: demo.say.text }] : []}
          shake={0} shine={{ k: demo.moves, lines: demo.shine }} loopsShown={demo.cant === 'right' ? loops(demo.tiles) : null} ring={null}
          disabled={false} reduce={still} cellRef={c => { cell.current = c }} onNub={noop}
          nubRef={(axis, i, k) => aim(`${axis}${i as 0 | 1 | 2}${k > 0 ? '+' : '-'}`)} />
        <div className="pointer-events-none absolute -bottom-1 -right-12"><Mascot mood={demo.pi} size={46} /></div>
      </div>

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
