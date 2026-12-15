import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { FlashLine, Garden, WordLine, type Flash } from './HivePieces'
import { TraceBoard } from './TracePieces'
import type { Shot } from '../lib/howto'
import { spell } from '../lib/trace'
import { DEMO_LETTERS, DEMO_N, TRACE_HOWTO, type TraceDemo, type TraceStep, type TraceTarget } from '../lib/traceHowto'

/** Trace's How to play: the steps in src/lib/traceHowto.ts, drawn with the game's own board. */
export default function TraceHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<TraceDemo, TraceTarget, TraceStep> title="Trace" steps={TRACE_HOWTO} board={Board} onClose={onClose} />
}

const MSG: Record<Exclude<TraceDemo['msg'], ''>, Omit<NonNullable<Flash>, 'n' | 'word'>> = {
  good: { kind: 'good', msg: 'Nice' },
  bad: { kind: 'bad', msg: 'Not in the word list' },
  seven: { kind: 'seven', msg: 'Hidden word' },
}

function Board(_step: TraceStep, { demo, taps }: Shot<TraceDemo, TraceTarget>, aim: Aim<TraceTarget>, still: boolean) {
  const flash: Flash = demo.msg ? { ...MSG[demo.msg], n: taps + demo.shake, word: demo.msg === 'bad' ? undefined : demo.found.at(-1) } : null
  return (
    <div style={{ minHeight: 380 }} className="flex flex-col">
      <div className="flex items-center gap-2">
        <Mascot mood={demo.pi} size={40} />
        <div className="flex-1"><Garden words={demo.found} still={still} rows="h-7" /></div>
      </div>
      <WordLine word={spell(DEMO_LETTERS, demo.path)} centre="" shake={demo.shake} placeholder="drag the letters" still={still} />
      <FlashLine flash={flash} still={still} />
      <div className="mx-auto mt-1 w-56">
        <TraceBoard letters={DEMO_LETTERS} n={DEMO_N} path={demo.path} still={still} aim={i => aim(`tile${i}`)}
          pop={demo.msg === 'good' ? { cells: demo.pop, k: taps } : null} glow={demo.msg === 'seven' ? demo.pop : null} />
      </div>
    </div>
  )
}
