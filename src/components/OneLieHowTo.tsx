import HowTo, { type Aim } from './HowTo'
import { Candy, Lamps, PiStage, RoomGrid } from './OneLiePieces'
import { CantBtn } from './PuzzleKit'
import { Btn } from './ui'
import type { Shot } from '../lib/howto'
import { aliveIn, lieAt, livesOf, upTo } from '../lib/onelie'
import { ONELIE_HOWTO, type OneLieDemo, type OneLieStep, type OneLieTarget } from '../lib/onelieHowto'

/** One Lie's How to play: the steps in src/lib/onelieHowto.ts, drawn with the game's own candies, stage and lamps. */
export default function OneLieHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<OneLieDemo, OneLieTarget, OneLieStep> title="One Lie" steps={ONELIE_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: OneLieStep, { demo }: Shot<OneLieDemo, OneLieTarget>, aim: Aim<OneLieTarget>, still: boolean) {
  const alive = aliveIn(step.N, demo.log), winner = demo.shown ? alive[0] : null, lie = winner === null ? -1 : lieAt(winner, demo.log)
  const last = demo.log.at(-1), big = last && demo.say === (last.yes ? 'Yes!' : 'No!') ? (last.yes ? 'yes' : 'no') : null
  return (
    <div className="grid content-start gap-3" style={{ minHeight: 316 }}>
      <PiStage pi={{ mood: demo.pi }} say={demo.say} big={big} size={64} card={{ n: winner, open: demo.shown }} lied={lie >= 0} rattled={!demo.shown && alive.length < 4} still={still} />
      <Lamps q={step.q} log={demo.log} lie={lie} still={still} />
      {demo.room ? <RoomGrid N={step.N} q={step.q} still={still} /> : (
          <div className={`mx-auto mt-1 grid w-full grid-cols-4 gap-3.5 ${step.N === 8 ? 'max-w-60' : 'mt-4 max-w-72'}`}>
            {upTo(step.N).map(n => {
              const l = livesOf(n, demo.log), on = demo.sel.includes(n)
              return <span key={n} ref={aim(`n${n}`)} className="relative aspect-square"><Candy n={n} lives={l} on={on} winner={winner === n} face={winner === n ? 'winner' : on ? 'keen' : demo.pi === 'think' ? 'up' : l === 1 ? 'worried' : 'calm'} still={still} /></span>
            })}
          </div>
      )}
      {step.N === 8
        ? !demo.room && <span ref={aim('cant')} className="mx-auto mt-2 block w-40"><CantBtn className="w-full" onClick={noop} /></span>
        : <span ref={aim('ask')} className="mx-auto mt-2 block w-40"><Btn tone="violet" depth={5} className="w-full" onClick={noop}>Ask Pi</Btn></span>}
    </div>
  )
}
