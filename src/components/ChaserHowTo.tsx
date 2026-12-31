import { useEffect, useRef } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { Icon } from './icons'
import { paintShow, useShowLoop } from './ChaserStage'
import { LOOKS } from './chaserArt'
import { ChaserShow, showHeight, squareSpot } from './chaserShow'
import { makeCanvas } from './StampedeStage'
import { DIRS, WAIT, type Kind } from '../lib/chaser'
import type { Shot } from '../lib/howto'
import { useTheme } from '../lib/theme'
import { HOWTOS, type ChaserDemo, type ChaserStep, type ChaserTarget } from '../lib/chaserHowto'

/** Chaser's How to play: the steps in src/lib/chaserHowto.ts, played by the real game on small trays. */
export default function ChaserHowTo({ kind, onClose }: { kind: Kind; onClose: () => void }) {
  return <HowTo<ChaserDemo, ChaserTarget, ChaserStep> title={kind === 'pi' ? 'Chaser' : `Meet ${LOOKS[kind].name}`} steps={HOWTOS[kind]} board={Board} onClose={onClose} />
}

/** You are the gumdrop in every demo. */
const SWEET = 0
type Part = { step: ChaserStep; demo: ChaserDemo; dark: boolean }

/** The tray, playing: each move the demo makes is a real move in the show. */
function Moving({ step, demo, dark }: Part) {
  const show = useRef<ChaserShow | null>(null), done = useRef(0)
  const cv = useShowLoop(show)
  useEffect(() => {
    // A loop starting over puts the moves back: everyone returns to their squares.
    if (!show.current || demo.moves < done.current) { show.current = new ChaserShow({ board: { ...step.maze, you: step.start.you, pi: step.start.pi, beat: step.start.beat }, sweet: SWEET, quick: true, dark, make: makeCanvas }); done.current = step.start.moves }
    const s = show.current
    if (demo.moves <= done.current) return
    const { n } = step.maze, from = s.hist[s.hist.length - 1].you
    const d = DIRS.findIndex(q => from + q.dr * n + q.dc === demo.you)
    s.go(d < 0 ? WAIT : d); done.current = demo.moves
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still({ step, demo, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = new ChaserShow({ board: { ...step.maze, you: demo.you, pi: demo.pi, beat: demo.beat }, sweet: SWEET, calm: true, dark, pose: demo.won ? 'won' : demo.bump ? 'stuck' : undefined })
    paintShow(cv.current, s)
    // Once more when the app's fonts are in, or the sign keeps the stand-in one.
    let here = true
    document.fonts?.ready.then(() => { if (here) paintShow(cv.current, s) })
    return () => { here = false }
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: ChaserStep, shot: Shot<ChaserDemo, ChaserTarget>, aim: Aim<ChaserTarget>, still: boolean) {
  return <Tray step={step} demo={shot.demo} aim={aim} still={still} />
}
function Tray({ step, demo: d, aim, still }: { step: ChaserStep; demo: ChaserDemo; aim: Aim<ChaserTarget>; still: boolean }) {
  const { n } = step.maze, dark = useTheme() === 'dark', part = { step, demo: d, dark }
  return (
    <div>
      <div className="flex h-9 items-center justify-end gap-3 text-sm font-extrabold text-muted">
        {step.score && <>
          {d.won && <span className="flex">{[0, 1, 2].map(k => (
            <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.9 + k * 0.12 }} className="text-[#ffc83d]">
              <Icon name="star" size={20} />
            </motion.span>
          ))}</span>}
          <span>Moves <b className="num font-display text-lg text-ink">{d.moves}</b></span>
          <span>Par <b className="num font-display text-lg text-ink">{step.par}</b></span>
        </>}
      </div>
      <div className="relative mx-auto w-full max-w-[330px] overflow-hidden rounded-3xl" style={{ aspectRatio: `1000 / ${showHeight(1000)}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part} /> : <Moving key={step.caption} {...part} />}
        {Array.from({ length: n * n }, (_, i) => <span key={i} ref={aim(`c${i}`)} className="absolute size-px" style={squareSpot(n, i)} />)}
      </div>
    </div>
  )
}
