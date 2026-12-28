import { useEffect, useRef } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { CantBtn } from './PuzzleKit'
import { Icon } from './icons'
import { Counts, GoalStrip } from './RollPieces'
import { RollShow, showHeight, squareSpot, type Options } from './rollShow'
import { makeCanvas, paint, useShow } from './show/stage'
import { DIRS, roll, sameOrientation, starsFor } from '../lib/roll'
import type { Shot } from '../lib/howto'
import { useTheme } from '../lib/theme'
import { ROLL_HOWTO, type RollDemo, type RollStep, type RollTarget } from '../lib/rollHowto'

/** Roll's How to play: the steps in src/lib/rollHowto.ts, played by the real game on small boards. */
export default function RollHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<RollDemo, RollTarget, RollStep> title="Roll" steps={ROLL_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}
type Part = { step: RollStep; demo: RollDemo; dark: boolean }
const options = ({ step, dark }: Part): Options => ({ board: step.board, skin: 0, quick: true, dark, stars: n => starsFor(n, step.board.par, false) })

/** The box, playing: each press the demo makes is a real press in the show, and each roll a real roll. */
function Moving(part: Part) {
  const { step, demo, dark } = part, show = useRef<RollShow | null>(null), was = useRef<RollDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = demo
    // A loop starting over puts the moves back: the die returns to its square.
    if (!show.current || !last || demo.moves < last.moves) show.current = new RollShow({ ...options({ step, demo, dark }), make: makeCanvas })
    const s = show.current
    s.setLook(dark, false); s.lean(demo.preview)
    const from = last && demo.moves > last.moves ? last.at : null, d = from && DIRS.find(q => { const to = roll(step.board, from, q); return !!to && to.x === demo.at.x && to.y === demo.at.y && sameOrientation(to.R, demo.at.R) })
    if (d) s.go(d)
    if (demo.cant === 'right' && last?.cant === 'idle') s.prove()
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still(part: Part) {
  const cv = useRef<HTMLCanvasElement>(null), { step, demo, dark } = part
  useEffect(() => {
    const o = options({ step, demo, dark }), s = new RollShow({ ...o, board: { ...o.board, start: demo.at }, calm: true, pose: demo.won ? 'home' : demo.cant === 'right' ? 'cant' : undefined })
    s.lean(demo.preview)
    paint(cv.current, s)
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: RollStep, shot: Shot<RollDemo, RollTarget>, aim: Aim<RollTarget>, still: boolean) {
  return <Tray step={step} demo={shot.demo} aim={aim} still={still} />
}
function Tray({ step, demo: d, aim, still }: { step: RollStep; demo: RollDemo; aim: Aim<RollTarget>; still: boolean }) {
  const b = step.board, dark = useTheme() === 'dark', part = { step, demo: d, dark }
  // As in the game: while a square is pressed, the strip shows the die after that roll.
  const shown = d.preview ? roll(b, d.at, d.preview) ?? d.at : d.at
  const proved = d.cant === 'right'
  const stars = d.won ? starsFor(d.moves, b.par, false) : 0

  return (
    <div>
      <GoalStrip board={b} shown={shown} previewing={!!d.preview} moves={d.moves} onRestart={noop} />
      <div className="relative mx-auto mt-3 w-full max-w-[290px] overflow-hidden rounded-3xl" style={{ aspectRatio: `1000 / ${showHeight(1000)}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part} /> : <Moving key={step.caption} {...part} />}
        {Array.from({ length: b.n * b.n }, (_, i) => <span key={i} ref={aim(`c${i}`)} className="absolute size-px" style={squareSpot(b.n, i)} />)}
      </div>

      <div className="min-h-[104px]">
        {step.par && (
          <div className="mt-2 flex min-h-8 items-center justify-center gap-1.5">
            <span className="mr-1.5 text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{b.par}</b></span>
            {d.won && [0, 1, 2].map(k => k < stars && (
              <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 1.1 + k * 0.12 }} className="text-[#ffc83d]">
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
              : <motion.div key="btn" exit={{ opacity: 0, scale: 0.9 }} className="mx-auto mt-3 grid max-w-64">
                  <span ref={aim('cant')} className="grid"><CantBtn onClick={noop} /></span>
                </motion.div>}
          </AnimatePresence>
        )}
      </div>
    </div>
  )
}
