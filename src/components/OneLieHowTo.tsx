import { useState } from 'react'
import HowTo, { type Aim } from './HowTo'
import { Candy, Lamps, PiStage, RoomGrid, SnakePath, snakeAt } from './OneLiePieces'
import { CantBtn } from './PuzzleKit'
import { Btn } from './ui'
import type { Shot } from '../lib/howto'
import { aliveIn, liesAt, livesOf, upTo } from '../lib/onelie'
import { ONELIE_HOWTO, RUNS_HOWTO, TWO_HOWTO, type OneLieDemo, type OneLieStep, type OneLieTarget } from '../lib/onelieHowto'

/** The rules a sheet can explain on its own: what two lies change, and what runs only changes. */
export type Extra = 'two' | 'runs'
const STEPS: Record<Extra, readonly OneLieStep[]> = { two: TWO_HOWTO, runs: RUNS_HOWTO }

/** One Lie's How to play: the steps in src/lib/onelieHowto.ts, drawn with the game's own candies, stage and lamps. `about` shows only the rules that differ. */
export default function OneLieHowTo({ about = [], onClose }: { about?: readonly Extra[]; onClose: () => void }) {
  const [steps] = useState(() => (about.length ? about.flatMap(k => STEPS[k]) : ONELIE_HOWTO))
  return <HowTo<OneLieDemo, OneLieTarget, OneLieStep> title="One Lie" steps={steps} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: OneLieStep, { demo }: Shot<OneLieDemo, OneLieTarget>, aim: Aim<OneLieTarget>, still: boolean) {
  const { N, q, lies = 1, runs } = step, claim = step.frames[0].hand === 'cant'
  const alive = aliveIn(N, demo.log, lies), winner = demo.shown ? alive[0] : null, told = winner === null ? [] : liesAt(winner, demo.log)
  const last = demo.log.at(-1), big = last && demo.say === (last.yes ? 'Yes!' : 'No!') ? (last.yes ? 'yes' : 'no') : null
  return (
    <div className="grid content-start gap-3" style={{ minHeight: 316 }}>
      <PiStage pi={{ mood: demo.pi }} say={demo.say} big={big} size={64} card={{ n: winner, open: demo.shown }} lied={told.length} rattled={!demo.shown && alive.length < 4} still={still} />
      <Lamps q={q} log={demo.log} lies={told} still={still} />
      {demo.room ? <RoomGrid N={N} q={q} lies={lies} still={still} /> : (
          <div className={`relative mx-auto mt-1 grid w-full ${N > 8 ? 'max-w-60 grid-cols-6 gap-3' : runs ? 'max-w-72 grid-cols-4' : `grid-cols-4 ${N === 8 ? 'max-w-60 gap-3.5' : `mt-4 max-w-72 ${lies === 2 ? 'gap-7' : 'gap-3.5'}`}`}`}>
            {runs && <SnakePath N={N} cols={4} run={demo.sel} />}
            {upTo(N).map(n => {
              const l = livesOf(n, demo.log, lies), on = demo.sel.includes(n) && l > 0, at = snakeAt(n, 4)
              return <span key={n} ref={aim(`n${n}`)} className="relative aspect-square" style={runs ? { gridRow: at.r + 1, gridColumn: at.c + 1 } : undefined}><span className={runs ? 'absolute inset-[9px]' : 'contents'}><Candy n={n} lives={l} max={lies === 2 ? 3 : 2} small={N > 8} on={on} winner={winner === n} face={winner === n ? 'winner' : on ? 'keen' : demo.pi === 'think' ? 'up' : l === 1 ? 'worried' : 'calm'} still={still} /></span></span>
            })}
          </div>
      )}
      {claim
        ? !demo.room && <span ref={aim('cant')} className="mx-auto mt-2 block w-40"><CantBtn className="w-full" onClick={noop} /></span>
        : <span ref={aim('ask')} className="mx-auto mt-2 block w-40"><Btn tone="violet" depth={5} className="w-full" onClick={noop}>Ask Pi</Btn></span>}
    </div>
  )
}
