import { useEffect, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import { gateSpot, playTo, Show } from './stampedeShow'
import { makeCanvas, paint, useStage } from './StampedeStage'
import type { Shot } from '../lib/howto'
import { laneNow, STAMPEDE_HOWTO, type StampedeDemo, type StampedeStep, type StampedeTarget } from '../lib/stampedeHowto'

/** Stampede's How to play: the steps in src/lib/stampedeHowto.ts, run by the real game at a walk. */
export default function StampedeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<StampedeDemo, StampedeTarget, StampedeStep> title="Gate Runner" steps={STAMPEDE_HOWTO} board={Board} onClose={onClose} />
}

const newShow = (step: StampedeStep, calm: boolean) => new Show({ seed: 3, pace: 'walk', road: step.road, calm, make: makeCanvas })
const BOX = 'relative h-[320px] overflow-hidden rounded-2xl'

/** The road, playing: each new pick in the demo is a tap on the game. */
function Moving({ step, picks }: { step: StampedeStep; picks: readonly number[] }) {
  const show = useRef<Show | null>(null), done = useRef(0)
  const stage = useStage(show)
  useEffect(() => {
    // A loop starting over empties the picks: a new crowd sets off.
    if (!show.current || picks.length < done.current) { show.current = newShow(step, false); done.current = 0 }
    // A pick waits for the crowd to be standing there, so a slow phone can't make the demo lose a tap.
    const id = window.setInterval(() => {
      const s = show.current
      if (s?.waiting && done.current < picks.length) s.steer(picks[done.current++])
    }, 30)
    return () => clearInterval(id)
  }, [step, picks])
  return <canvas ref={stage} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still({ step, demo }: { step: StampedeStep; demo: StampedeDemo }) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = newShow(step, true)
    playTo(s, demo.picks, demo.after)
    paint(cv.current, s)
    // Once more when the app's fonts are in, or the numbers keep the stand-in one.
    let here = true
    document.fonts?.ready.then(() => { if (here) paint(cv.current, s) })
    return () => { here = false }
  }, [step, demo.picks, demo.after])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: StampedeStep, { demo }: Shot<StampedeDemo, StampedeTarget>, aim: Aim<StampedeTarget>, still: boolean) {
  const lane = laneNow(step.road, demo.picks)
  return (
    <div className={BOX} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
      {still ? <Still step={step} demo={demo} /> : <Moving key={step.caption} step={step} picks={demo.picks} />}
      {([0, 1, 2] as const).map(j => <span key={j} ref={aim(`gate${j}`)} className="absolute size-px" style={gateSpot(lane, j)} />)}
    </div>
  )
}
