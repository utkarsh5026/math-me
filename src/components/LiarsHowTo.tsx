import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { ClueFeed, faceSize, Grid, Person, Choice, type Say } from './LiarsPieces'
import type { Shot } from '../lib/howto'
import { LIARS_HOWTO, type LiarsDemo, type LiarsStep, type LiarsTarget } from '../lib/liarsHowto'

/** Liars' How to play: the steps in src/lib/liarsHowto.ts, drawn with the game's own faces, choice and clue feed. */
export default function LiarsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<LiarsDemo, LiarsTarget, LiarsStep> title="Liars" steps={LIARS_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: LiarsStep, { demo, taps }: Shot<LiarsDemo, LiarsTarget>, aim: Aim<LiarsTarget>, still: boolean) {
  const b = step.board
  const say: Say | null = demo.say && { ...demo.say, n: taps }
  return (
    <div style={{ minHeight: 330 }}>
      <div className="mb-8 flex min-h-8 items-center"><Mascot mood={demo.pi} size={44} /></div>
      <Grid b={b} gap={10} cell={i => (
        <span ref={aim(`p${i}`)} className="block">
          <Person i={i} mark={demo.marks[i]} size={faceSize(b.cols)} selected={demo.pick === i} still={still}
            pop={say && say.cell === i ? { kind: say.kind, n: say.n } : null} say={say && say.cell === i ? say : null}>
            <Choice open={demo.pick === i} onPick={noop} aim={liar => aim(liar ? 'liar' : 'honest')} still={still} />
          </Person>
        </span>
      )} />
      <div className="mt-6"><ClueFeed b={b} order={demo.order} marks={demo.marks} still={still} /></div>
    </div>
  )
}
