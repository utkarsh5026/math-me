import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { LAST_ONE, Options, sayFor, Stage } from './FoldPieces'
import type { Shot } from '../lib/howto'
import { reveal, TURNS } from '../lib/fold'
import { DEMO_NETS, FOLD_HOWTO, RIGHT, MARKED, type FoldDemo, type FoldStep, type FoldTarget } from '../lib/foldHowto'

/** Fold's How to play: the steps in src/lib/foldHowto.ts, drawn with the game's own nets and folding cube. */
export default function FoldHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<FoldDemo, FoldTarget, FoldStep> title="Fold" steps={FOLD_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(_step: FoldStep, { demo: d }: Shot<FoldDemo, FoldTarget>, aim: Aim<FoldTarget>) {
  const nets = d.nets.map(i => DEMO_NETS[i])
  const answer = DEMO_NETS[d.view[0].mark === null ? RIGHT : MARKED]
  const pick = d.pick === null ? null : nets[d.pick]
  const line = d.shown ? (d.phase === 2 ? LAST_ONE.done : LAST_ONE.folding) : pick && d.phase === 2 ? sayFor(reveal(pick, d.view)) : pick ? 'Folding…' : 'Which net folds into this cube?'
  return (
    <div style={{ minHeight: 330 }} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Mascot mood={d.pi} size={44} />
        <div className="min-h-10 flex-1 rounded-2xl bg-soft px-3 py-1.5 text-[13px] font-bold leading-snug text-body">{line}</div>
      </div>
      <Stage view={d.view} answer={answer} turn={TURNS[0].q} pick={pick} phase={d.phase} foldKey={d.pick ?? -1} shown={d.shown} small />
      <Options nets={nets} picked={d.pick} crossed={d.crossed} solved={d.shown || d.pi === 'party'} shown={d.shown} answer={d.nets.indexOf(d.view[0].mark === null ? RIGHT : MARKED)} onPick={noop} aim={aim} small />
    </div>
  )
}
