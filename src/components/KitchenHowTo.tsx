import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { CantBtn } from './PuzzleKit'
import { Icon } from './icons'
import { Clocks, Ticket } from './KitchenPieces'
import { KitchenScene, sceneHeight } from './kitchenScene'
import { painter } from './show/solid3d'
import { makeCanvas, paint, useShow } from './show/stage'
import { busiest, canSend, clock, solve } from '../lib/kitchen'
import type { Shot } from '../lib/howto'
import { useTheme } from '../lib/theme'
import { KITCHEN_HOWTO, type KitchenDemo, type KitchenStep, type KitchenTarget } from '../lib/kitchenHowto'

/** Kitchen's How to play: the steps in src/lib/kitchenHowto.ts, played in the real kitchen. */
export default function KitchenHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<KitchenDemo, KitchenTarget, KitchenStep> title="Kitchen" steps={KITCHEN_HOWTO} board={Board} onClose={onClose} />
}

type Part = { step: KitchenStep; demo: KitchenDemo; dark: boolean }
const kitchenOf = (step: KitchenStep) => ({ ...step.kitchen, par: solve(step.kitchen).end })
function Moving({ step, demo, dark, onMinute }: Part & { onMinute: (t: number) => void }) {
  const show = useRef<KitchenScene | null>(null), was = useRef<KitchenDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = demo
    // A loop starting over sets the table again without a scene.
    if (!show.current || !last || demo.state.log.length < last.state.log.length || demo.state.t < last.state.t || (last.proved && !demo.proved)) {
      show.current = new KitchenScene({ kitchen: kitchenOf(step), state: demo.state, dark, make: makeCanvas, tell: e => { if (e.k === 'minute') onMinute(e.t) } })
      onMinute(demo.state.t)
    }
    const s = show.current
    s.setLook(dark, false)
    if (last && demo.state !== last.state) s.follow(demo.state)
    if (demo.no !== null && last?.no !== demo.no) s.tap(demo.no)
    if (demo.proved && !last?.proved) s.proof()
  }, [step, demo, dark, onMinute])
  return <canvas ref={cv} className="block size-full" />
}
/** One moment of it, for reduced motion. */
function Still({ step, demo, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const s = new KitchenScene({ kitchen: step.kitchen, state: demo.state, dark, calm: true }); if (demo.proved) s.proof(); paint(cv.current, s.settle()) }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: KitchenStep, shot: Shot<KitchenDemo, KitchenTarget>, aim: Aim<KitchenTarget>, still: boolean) {
  return <Table step={step} demo={shot.demo} aim={aim} still={still} />
}
function Table({ step, demo: d, aim, still }: { step: KitchenStep; demo: KitchenDemo; aim: Aim<KitchenTarget>; still: boolean }) {
  const dark = useTheme() === 'dark', part = { step, demo: d, dark }, { kitchen: k } = step, [shown, setShown] = useState(0), now = still ? d.state.t : Math.min(shown, d.state.t)
  return (
    <div className="mx-auto flex max-w-[300px] flex-col gap-2">
      <div className="flex items-center gap-2"><Mascot mood={d.pi} size={40} /><div className="flex-1"><Clocks kitchen={k} now={now} best={step.score && clock(k, solve(k).end)} /></div></div>
      <div className="relative w-full overflow-hidden rounded-3xl" style={{ aspectRatio: `1000 / ${sceneHeight(1000, !painter())}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part} /> : <Moving key={step.caption} {...part} onMinute={setShown} />}
        {step.score && d.served && <span className="absolute inset-x-0 bottom-1.5 flex justify-center">{[0, 1, 2].map(i => (
          <motion.span key={i} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 1 + i * 0.12 }} className="text-[#ffc83d] drop-shadow"><Icon name="star" size={24} /></motion.span>
        ))}</span>}
      </div>
      <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${k.dishes.length}, 1fr)` }}>
        {k.dishes.map((f, i) => <div key={f} ref={aim(`d${i}`)}><Ticket kitchen={k} d={i} log={d.state.log} now={now} ready={now === d.state.t && canSend(k, d.state, i)} lit={d.proved ? busiest(k) : null} /></div>)}
      </div>
      {step.button && <div ref={aim('cant')} className="mx-auto"><CantBtn onClick={() => {}} className="!py-2" /></div>}
    </div>
  )
}
