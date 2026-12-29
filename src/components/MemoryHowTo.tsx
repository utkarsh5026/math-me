import { useEffect, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import { Icon } from './icons'
import { paint, useShow } from './show/stage'
import { TrainShow } from './trainShow'
import type { Shot } from '../lib/howto'
import { DEMO_KEYS, MEMORY_HOWTO, type MemoryDemo, type MemoryStep, type MemoryTarget } from '../lib/memoryHowto'
import { useTheme } from '../lib/theme'

/** Digit span's How to play: the steps in src/lib/memoryHowto.ts, played by the real train. */
export default function MemoryHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<MemoryDemo, MemoryTarget, MemoryStep> title="Digit span" steps={MEMORY_HOWTO} board={Board} onClose={onClose} />
}

/** A digit going past, in pixels: smaller than in the game, because the stage is. */
const PX = 100
type Part = { step: MemoryStep; demo: MemoryDemo; dark: boolean }

/** Brings a train to where the demo is: every key the demo has tapped is a real one. */
function follow(s: TrainShow, d: MemoryDemo) {
  while (s.phase === 'call' && s.typed.length < d.typed.length) s.type(d.typed[s.typed.length])
  if (d.ok !== null && s.phase === 'call') s.check()
}

function Moving({ step, demo, dark }: Part) {
  const show = useRef<TrainShow | null>(null), was = useRef<MemoryDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = demo
    // A loop starting over sends the train past again.
    if (!show.current || (last && last.typed && !demo.typed)) { show.current = new TrainShow({ dark, px: PX, best: 1 }); show.current.round(step.seq, step.dir) }
    show.current.setLook(dark, false)
    follow(show.current, demo)
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still({ step, demo, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = new TrainShow({ dark, px: PX, best: 1, calm: true }), run = (secs: number) => { for (let t = 0; t < secs; t += 1 / 30) s.update(1 / 30) }
    s.round(step.seq, step.dir); run(6); follow(s, demo); run(1); paint(cv.current, s)
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: MemoryStep, shot: Shot<MemoryDemo, MemoryTarget>, aim: Aim<MemoryTarget>, still: boolean) {
  return <Table step={step} demo={shot.demo} aim={aim} still={still} />
}
function Table({ step, demo, aim, still }: { step: MemoryStep; demo: MemoryDemo; aim: Aim<MemoryTarget>; still: boolean }) {
  const part = { step, demo, dark: useTheme() === 'dark' }
  return (
    <div>
      <div className="h-[210px] w-full overflow-hidden rounded-3xl" role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part} /> : <Moving key={step.caption} {...part} />}
      </div>
      <div className="mt-3 flex justify-center gap-2 transition-opacity" style={{ opacity: demo.gone && demo.ok === null ? 1 : 0.4 }}>
        {DEMO_KEYS.map(k => <span key={k} ref={aim(`k${Number(k)}`)} className="num grid h-12 w-12 place-items-center rounded-xl bg-soft text-2xl font-bold shadow-[0_4px_0_var(--color-side)]">{k}</span>)}
        <span ref={aim('kok')} className="grid h-12 w-12 place-items-center rounded-xl bg-mint text-white shadow-[0_4px_0_#138a66]"><Icon name="check" size={20} weight={3} /></span>
      </div>
    </div>
  )
}
