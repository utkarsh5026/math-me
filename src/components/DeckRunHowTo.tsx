import { LayoutGroup } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { HandTray, TableLine } from './DeckRunPieces'
import type { Shot } from '../lib/howto'
import { bestPlay, lineState } from '../lib/deckrun'
import { DECKRUN_HOWTO, type DeckRunDemo, type DeckRunStep, type DeckRunTarget } from '../lib/deckrunHowto'

/** Deck Run's How to play: the steps in src/lib/deckrunHowto.ts, drawn with the game's own table and cards. */
export default function DeckRunHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<DeckRunDemo, DeckRunTarget, DeckRunStep> title="Deck Run" steps={DECKRUN_HOWTO} board={Board} onClose={onClose} />
}

const NONE = new Set<never>()

function Board(_step: DeckRunStep, { demo, taps }: Shot<DeckRunDemo, DeckRunTarget>, aim: Aim<DeckRunTarget>, still: boolean) {
  const st = lineState(demo.deal, demo.line, NONE)
  const par = bestPlay(demo.deal)!.points
  return (
    <div style={{ minHeight: 400 }}>
      <div className="flex items-center gap-3">
        <Mascot mood={demo.pi} rest="focus" play={taps} size={46} />
        <div className="flex-1">
          <div className="text-[10px] font-extrabold tracking-widest text-muted">MAKE EXACTLY</div>
          <div className="num font-display text-4xl font-bold leading-none">{demo.deal.target}</div>
        </div>
        <div className="text-right">
          <div className="text-[10px] font-extrabold tracking-widest text-muted">POINTS</div>
          <div className="num font-display text-2xl font-bold">{st.points}</div>
        </div>
      </div>
      <LayoutGroup id="deckrun-howto">
        <div className="mt-2"><TableLine hand={demo.deal} line={demo.line} st={st} still={still} banked={demo.banked} /></div>
        <div className="mt-2 h-8 text-center font-display text-lg font-bold">
          {demo.banked && (st.points === par ? <span className="text-mint-d">Par! {st.points} points</span> : <span>{st.points} points · par {par}</span>)}
        </div>
        <div className="mt-1"><HandTray hand={demo.deal} line={demo.line} wantsNum={st.wantsNum} onTap={() => {}} aim={t => aim(t)} still={still} /></div>
      </LayoutGroup>
      <span ref={aim('bank')} className="mt-3 grid">
        <Btn tone={st.exact ? 'mint' : 'white'} depth={5} silent disabled={!st.exact || demo.banked} className="text-base">
          {st.exact ? `Bank ${st.points} points` : 'Land on the target'}
        </Btn>
      </span>
    </div>
  )
}
