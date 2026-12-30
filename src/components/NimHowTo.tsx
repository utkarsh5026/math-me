import { useEffect, useRef, useState } from 'react'
import HowTo, { type Aim } from './HowTo'
import { H, W } from './nimArt'
import { NimShow } from './nimShow'
import { makeCanvas, paint, useShow } from './show/stage'
import type { Shot } from '../lib/howto'
import { NIM_HOWTO, type NimDemo, type NimStep, type NimTarget } from '../lib/nimHowto'
import { useTheme } from '../lib/theme'

/** Nim's How to play: the steps in src/lib/nimHowto.ts, played at the real table by the real Pi. */
export default function NimHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<NimDemo, NimTarget, NimStep> title="Nim" steps={NIM_HOWTO} board={Board} onClose={onClose} />
}

type Part = { step: NimStep; demo: NimDemo; dark: boolean }
const table = (step: NimStep, dark: boolean, calm: boolean) => new NimShow({ heaps: step.start.heaps, first: 'you', slip: 0, quick: true, calm, dark, make: makeCanvas })

function Moving({ step, demo, dark }: Part) {
  const show = useRef<NimShow | null>(null), was = useRef<NimDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current, mine = last?.taking?.who === 'you' ? last.taking : null
    was.current = demo
    // A loop starting over lays the table again.
    if (!show.current || (demo === step.start && last !== step.start)) show.current = table(step, dark, false)
    show.current.setLook(dark, false)
    if (demo.taking?.who === 'you') show.current.hover(demo.taking.heap, demo.taking.from)
    else if (mine) show.current.tap(mine.heap, mine.from)
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still({ step, demo, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = table(step, dark, true), run = (secs: number) => { for (let t = 0; t < secs; t += 1 / 30) s.update(1 / 30) }
    if (demo.won) for (const f of step.frames) { const t = f.set?.taking; if (t?.who === 'you') { s.tap(t.heap, t.from); run(6) } }
    if (demo.taking) s.hover(demo.taking.heap, demo.taking.from)
    run(1); paint(cv.current, s)
  }, [step, demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: NimStep, shot: Shot<NimDemo, NimTarget>, aim: Aim<NimTarget>, still: boolean) {
  return <Stage key={step.caption} step={step} demo={shot.demo} aim={aim} still={still} />
}
function Stage({ step, demo, aim, still }: { step: NimStep; demo: NimDemo; aim: Aim<NimTarget>; still: boolean }) {
  const part = { step, demo, dark: useTheme() === 'dark' }
  const [spots] = useState(() => { const s = new NimShow({ heaps: step.start.heaps, first: null, slip: 0, calm: true }); return step.start.heaps.flatMap((n, h) => Array.from({ length: n }, (_, i) => ({ id: `h${h}c${i}` as NimTarget, at: s.button(h, i) }))) })
  return (
    <div className="relative mx-auto overflow-hidden rounded-3xl" role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}
      style={{ width: 'min(100%, 290px, calc((100svh - 330px) / 1.222))', aspectRatio: `${W} / ${H}` }}>
      {still ? <Still {...part} /> : <Moving {...part} />}
      {spots.map(s => <span key={s.id} ref={aim(s.id)} className="absolute" style={s.at} />)}
    </div>
  )
}
