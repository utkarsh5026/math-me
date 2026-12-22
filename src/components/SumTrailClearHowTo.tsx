import { useMemo } from 'react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { Icon } from './icons'
import { ClearBoard, ClearCard } from './SumTrailClear'
import type { Shot } from '../lib/howto'
import { clearSolver, clearState, valuesAt } from '../lib/sumtrailClear'
import { CLEAR_DEMO_BOARD, CLEAR_DEMO_SHAPE, CLEAR_DEMO_TARGET, SUMTRAIL_CLEAR_HOWTO, type ClearDemo, type ClearStep, type ClearTarget } from '../lib/sumtrailClearHowto'

/**
 * How to play for Sum Trail's Clear the board: the steps in
 * src/lib/sumtrailClearHowto.ts, drawn with the mode's own card and board.
 */
export default function SumTrailClearHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<ClearDemo, ClearTarget, ClearStep> title="Sum Trail: clear the board" steps={SUMTRAIL_CLEAR_HOWTO} board={(step, shot, aim, still) => <Board step={step} shot={shot} aim={aim} still={still} />} onClose={onClose} />
}

function Board({ shot: { demo }, aim, still }: { step: ClearStep; shot: Shot<ClearDemo, ClearTarget>; aim: Aim<ClearTarget>; still: boolean }) {
  const solver = useMemo(() => clearSolver(CLEAR_DEMO_BOARD, CLEAR_DEMO_TARGET, CLEAR_DEMO_SHAPE), [])
  const vals = valuesAt(demo.board, demo.left, CLEAR_DEMO_SHAPE)
  return (
    <div style={{ minHeight: 440 }} className="flex flex-col pt-3">
      <ClearCard pi={{ mood: demo.pi, rest: 'focus', play: demo.lines }} target={demo.target} parts={demo.chain.map(p => vals[p]!)} over={demo.over}
        lines={demo.lines} par={demo.par} state={clearState(demo.lines, solver.left(demo.left), demo.par)} />
      <div className="mx-auto w-52">
        <ClearBoard board={demo.board} left={demo.left} shape={CLEAR_DEMO_SHAPE} target={demo.target} chain={demo.chain} over={demo.over} leaving={demo.leaving} still={still}
          label={`Number grid, 3 by 3. Every line must make ${demo.target}.`} aim={p => aim(`cell${p}`)} />
      </div>
      <div className="mx-auto mt-3 w-40">
        <span ref={aim('undo')} className="grid">
          <Btn tone="sky" depth={4} silent className="inline-flex items-center justify-center gap-1 py-2 text-base"><Icon name="back" size={16} /> Undo</Btn>
        </span>
      </div>
    </div>
  )
}
