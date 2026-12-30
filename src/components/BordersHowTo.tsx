import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { CantBtn } from './PuzzleKit'
import { Icon } from './icons'
import { Race } from './BordersPieces'
import { BordersShow, showHeight, spotAt } from './bordersShow'
import { makeCanvas, paint, useShow } from './show/stage'
import { solve, won } from '../lib/borders'
import type { Shot } from '../lib/howto'
import { useTheme } from '../lib/theme'
import { BORDERS_HOWTO, type BordersDemo, type BordersStep, type BordersTarget } from '../lib/bordersHowto'

/** Borders' How to play: the steps in src/lib/bordersHowto.ts, played by the real cake on small boards. */
export default function BordersHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<BordersDemo, BordersTarget, BordersStep> title="Borders" steps={BORDERS_HOWTO} board={Board} onClose={onClose} />
}

type Part = { step: BordersStep; demo: BordersDemo; dark: boolean }
/** The cake, playing: each tap the demo makes is a real one in the show. */
function Moving({ step, demo, dark }: Part) {
  const show = useRef<BordersShow | null>(null), was = useRef<BordersDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = demo
    // A loop starting over puts the cake back without a scene.
    if (!show.current || !last || demo.trades < last.trades || (last.proved && !demo.proved)) show.current = new BordersShow({ votes: step.votes, map: demo.map, dark, make: makeCanvas, picked: demo.picked })
    const s = show.current
    s.setLook(dark, false)
    if (last && demo.trades > last.trades) { const [a, b] = demo.map.flatMap((x, c) => (x !== last.map[c] ? [c] : [])); s.trade(a, b) }
    else if (demo.proved && !last?.proved) s.claim()
    else if (demo.picked !== null && demo.picked !== s.picked) s.pick(demo.picked)
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}
/** One moment of it, for reduced motion. */
function Still({ step, demo, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => { paint(cv.current, new BordersShow({ votes: step.votes, map: demo.map, dark, calm: true, picked: demo.picked, pose: demo.won ? 'won' : demo.proved ? 'cant' : undefined })) }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: BordersStep, shot: Shot<BordersDemo, BordersTarget>, aim: Aim<BordersTarget>, still: boolean) {
  return <Table step={step} demo={shot.demo} aim={aim} still={still} />
}
function Table({ step, demo: d, aim, still }: { step: BordersStep; demo: BordersDemo; aim: Aim<BordersTarget>; still: boolean }) {
  const dark = useTheme() === 'dark', part = { step, demo: d, dark }
  return (
    <div className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <Mascot mood={d.pi} size={44} />
        {!step.button && <Race n={3} ours={won(step.votes, d.map).length} />}
        {step.score && (
          <div className="flex items-center gap-2.5 text-sm font-extrabold text-muted">
            <span>Trades <b className="num font-display text-lg text-ink">{d.trades}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{solve(step.votes, step.start.map)?.par}</b></span>
          </div>
        )}
      </div>
      <div className="relative mx-auto w-full max-w-[280px] overflow-hidden rounded-3xl" style={{ aspectRatio: `1000 / ${showHeight(1000)}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part} /> : <Moving key={step.caption} {...part} />}
        {step.votes.map((_, c) => { const q = spotAt(3, c); return <span key={c} ref={aim(`c${c}`)} className="absolute size-px" style={{ left: `${q.left}%`, top: `${q.top}%` }} /> })}
        {step.score && d.won && <span className="absolute inset-x-0 bottom-1.5 flex justify-center">{[0, 1, 2].map(k => (
          <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 2.4 + k * 0.12 }} className="text-[#ffc83d] drop-shadow"><Icon name="star" size={24} /></motion.span>
        ))}</span>}
      </div>
      {step.button && <div className="flex justify-center"><div ref={aim('cant')}><CantBtn onClick={() => {}} className="!py-2" /></div></div>}
    </div>
  )
}
