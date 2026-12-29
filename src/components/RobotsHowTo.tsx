import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { TOP } from './robotArt'
import { RobotShow, showHeight, spotAt } from './robotShow'
import { makeCanvas, paint, useShow } from './show/stage'
import { solve, stops, type Board } from '../lib/robots'
import type { Shot } from '../lib/howto'
import { useTheme } from '../lib/theme'
import { ROBOTS_HOWTO, type RobotsDemo, type RobotsStep, type RobotsTarget } from '../lib/robotsHowto'

/** Robots' How to play: the steps in src/lib/robotsHowto.ts, played by the real toy room on small boards. */
export default function RobotsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<RobotsDemo, RobotsTarget, RobotsStep> title="Robots" steps={ROBOTS_HOWTO} board={Board} onClose={onClose} />
}

/** A step as a board the show can play. The first step has no star. */
const boardOf = (step: RobotsStep): Board => ({ level: 'Easy', n: step.n, walls: step.walls, robots: step.start.pos, target: step.target ?? -1, par: 0, solution: [], pieces: [] })
type Part = { step: RobotsStep; demo: RobotsDemo; dark: boolean }

/** The room, playing: each tap the demo makes is a real pick or a real slide in the show. */
function Moving({ step, demo, dark }: Part) {
  const show = useRef<RobotShow | null>(null), was = useRef<RobotsDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = demo
    // A loop starting over puts the robots back without a slide.
    if (!show.current || !last || demo.moves < last.moves) show.current = new RobotShow({ board: boardOf(step), dark, make: makeCanvas, at: demo.pos, sel: demo.sel })
    const s = show.current, b = boardOf(step)
    s.setLook(dark, false)
    if (last && demo.moves > last.moves) {
      const i = demo.pos.findIndex((p, j) => p !== last.pos[j]), d = i < 0 ? undefined : stops(b.n, b.walls, last.pos, i).find(q => q.to === demo.pos[i])?.dir
      if (i >= 0 && d != null) s.go(i, d)
    } else if (demo.sel !== s.sel) s.pick(demo.sel)
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still({ step, demo, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => { paint(cv.current, new RobotShow({ board: boardOf(step), dark, calm: true, at: demo.pos, sel: demo.sel, pose: demo.won ? 'home' : undefined })) }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: RobotsStep, shot: Shot<RobotsDemo, RobotsTarget>, aim: Aim<RobotsTarget>, still: boolean) {
  return <Room step={step} demo={shot.demo} aim={aim} still={still} />
}
function Room({ step, demo: d, aim, still }: { step: RobotsStep; demo: RobotsDemo; aim: Aim<RobotsTarget>; still: boolean }) {
  const { n, walls, target } = step, dark = useTheme() === 'dark', part = { step, demo: d, dark }
  const par = step.score && target !== null ? solve(n, walls, step.start.pos, target)?.par ?? null : null
  const spots = d.won ? [] : stops(n, walls, d.pos, d.sel)

  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <Mascot mood={d.pi} size={44} />
        {step.score && (
          <div className="flex items-center gap-3 text-sm font-extrabold text-muted">
            {d.won && <span className="flex">{[0, 1, 2].map(k => (
              <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.6 + k * 0.12 }} className="text-[#ffc83d]">
                <Icon name="star" size={20} />
              </motion.span>
            ))}</span>}
            <span>Moves <b className="num font-display text-lg text-ink">{d.moves}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{par ?? '?'}</b></span>
          </div>
        )}
      </div>
      <div className="relative mx-auto w-full max-w-[290px] overflow-hidden rounded-3xl" style={{ aspectRatio: `1000 / ${showHeight(1000)}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part} /> : <Moving key={step.caption} {...part} />}
        {d.pos.map((p, i) => { const q = spotAt(n, p, TOP * 0.6); return <span key={`r${i}`} ref={aim(`r${i}`)} className="absolute size-px" style={{ left: `${q.left}%`, top: `${q.top}%` }} /> })}
        {spots.map(s => { const q = spotAt(n, s.to); return <span key={`c${s.to}`} ref={aim(`c${s.to}`)} className="absolute size-px" style={{ left: `${q.left}%`, top: `${q.top}%` }} /> })}
      </div>
    </div>
  )
}
