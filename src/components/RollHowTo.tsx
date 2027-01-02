import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { CantBtn } from './PuzzleKit'
import { Icon } from './icons'
import { Counts, GoalStrip } from './RollPieces'
import { basketSpot } from './rollPlace'
import { RollShow, type Options } from './rollShow'
import RollView, { flatSpot } from './RollView'
import { makeCanvas } from './show/stage'
import { DIRS, roll, sameOrientation, starsFor } from '../lib/roll'
import type { Shot } from '../lib/howto'
import { useTheme } from '../lib/theme'
import { ROLL_HOWTO, type RollDemo, type RollStep, type RollTarget } from '../lib/rollHowto'

/** Roll's How to play: the steps in src/lib/rollHowto.ts, played by the real game on small boards. */
export default function RollHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<RollDemo, RollTarget, RollStep> title="Roll" steps={ROLL_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}
type Part = { step: RollStep; demo: RollDemo; dark: boolean; children: (solid: boolean) => ReactNode }
const options = ({ step, dark }: Pick<Part, 'step' | 'dark'>): Options => ({ board: step.board, skin: 0, quick: true, dark, make: makeCanvas, stars: n => starsFor(n, step.board.par, false) })

/** The basket, playing: each press the demo makes is a real press in the show, and each roll a real roll. */
function Moving({ step, demo, dark, children }: Part) {
  const [game, setGame] = useState(() => new RollShow(options({ step, dark }))), run = useRef(game), was = useRef<RollDemo | null>(null)
  useEffect(() => {
    const last = was.current
    was.current = demo
    // A loop starting over puts the moves back: the die returns to its square.
    if (last && demo.moves < last.moves) { run.current = new RollShow(options({ step, dark })); setGame(run.current) }
    const s = run.current
    s.setLook(dark, false); s.lean(demo.preview)
    const from = last && demo.moves > last.moves ? last.at : null, d = from && DIRS.find(q => { const to = roll(step.board, from, q); return !!to && to.x === demo.at.x && to.y === demo.at.y && sameOrientation(to.R, demo.at.R) })
    if (d) s.go(d)
    if (demo.cant === 'right' && last?.cant === 'idle') s.prove()
  }, [step, demo, dark])
  return <RollView game={game}>{children}</RollView>
}

/** One moment of it, for reduced motion. */
function Still({ step, demo, dark, children }: Part) {
  const game = useMemo(() => {
    const o = options({ step, dark }), s = new RollShow({ ...o, board: { ...o.board, start: demo.at }, calm: true, pose: demo.won ? 'home' : demo.cant === 'right' ? 'cant' : undefined })
    s.lean(demo.preview)
    return s
  }, [step, demo, dark])
  return <RollView game={game}>{children}</RollView>
}

function Board(step: RollStep, shot: Shot<RollDemo, RollTarget>, aim: Aim<RollTarget>, still: boolean) {
  return <Tray step={step} demo={shot.demo} aim={aim} still={still} />
}
function Tray({ step, demo: d, aim, still }: { step: RollStep; demo: RollDemo; aim: Aim<RollTarget>; still: boolean }) {
  const b = step.board, dark = useTheme() === 'dark', part = { step, demo: d, dark }
  // Where the hand presses: the middle of each square, in whichever picture is up.
  const spots = (solid: boolean) => Array.from({ length: b.n * b.n }, (_, i) => <span key={i} ref={aim(`c${i}`)} className="absolute size-px" style={solid ? basketSpot(b.n, i) : flatSpot(b.n, i)} />)
  // As in the game: while a square is pressed, the strip shows the die after that roll.
  const shown = d.preview ? roll(b, d.at, d.preview) ?? d.at : d.at
  const proved = d.cant === 'right'
  const stars = d.won ? starsFor(d.moves, b.par, false) : 0

  return (
    <div>
      <GoalStrip board={b} shown={shown} previewing={!!d.preview} moves={d.moves} onRestart={noop} />
      <div className="mx-auto mt-3 w-full max-w-[290px]" role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part}>{spots}</Still> : <Moving key={step.caption} {...part}>{spots}</Moving>}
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
