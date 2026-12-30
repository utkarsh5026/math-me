import { useEffect, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { CantBtn } from './PuzzleKit'
import { DominoStill, Tally } from './DominoesPieces'
import { DominoShow, showHeight } from './dominoShow'
import { useShow } from './show/stage'
import { judge } from '../lib/dominoes'
import type { Shot } from '../lib/howto'
import { useTheme } from '../lib/theme'
import { DOMINOES_HOWTO, fromRows, type DominoesDemo, type DominoesStep, type DominoesTarget } from '../lib/dominoesHowto'

/** Dominoes' How to play: the steps in src/lib/dominoesHowto.ts, played by the real tray on small boards. */
export default function DominoesHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<DominoesDemo, DominoesTarget, DominoesStep> title="Dominoes" steps={DOMINOES_HOWTO} board={Board} onClose={onClose} />
}

/** The tray, playing: whatever the hand does is done to a real show, which stages the rest itself. */
function Moving({ step, demo }: { step: DominoesStep; demo: DominoesDemo }) {
  const show = useRef<DominoShow | null>(null), was = useRef<DominoesDemo | null>(null), cv = useShow(show), dark = useTheme() === 'dark'
  useEffect(() => {
    // A loop starting over puts out an empty tray.
    if (!show.current || demo === step.start) { show.current = new DominoShow({ board: fromRows(step.rows), dark }); was.current = step.start }
    show.current.follow(was.current ?? step.start, demo)
    was.current = demo
  }, [step, demo, dark])
  useEffect(() => { show.current?.setLook(dark, false) }, [dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: DominoesStep, { demo }: Shot<DominoesDemo, DominoesTarget>, aim: Aim<DominoesTarget>, still: boolean) {
  const b = fromRows(step.rows), v = demo.colours && demo.marked.length ? judge(b, demo.marked) : null
  return (
    <div style={{ minHeight: 310 }}>
      <div className="relative mx-auto w-full max-w-[220px] overflow-hidden rounded-3xl" style={{ aspectRatio: `1000 / ${showHeight(1000, b)}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <DominoStill board={b} pose={{ laid: demo.placed, painted: demo.won, proof: v }} label="" /> : <Moving step={step} demo={demo} />}
        {b.hole.map((_, i) => <span key={i} ref={aim(`s${i}`)} className="absolute" style={DominoShow.spot(b, i, false)} />)}
      </div>
      {step.cant && <div className="mt-3">
        {v
          ? <Tally many={Math.min(demo.tally, v.many.length)} few={Math.min(demo.tally, v.few.length)} dark={v.dark} whole still={still} />
          : demo.marking
            ? <div className="grid grid-cols-2 gap-2">
                <span ref={aim('whole')} className="grid"><Btn tone="sky" depth={4} className="px-2 py-2.5 text-base">Whole board</Btn></span>
                <span ref={aim('check')} className="grid"><Btn tone="coral" depth={4} className="px-2 py-2.5 text-base">Check</Btn></span>
              </div>
            : <span ref={aim('cant')} className="grid"><CantBtn onClick={() => {}} /></span>}
      </div>}
    </div>
  )
}
