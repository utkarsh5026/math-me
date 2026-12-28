import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { Bubble } from './PiCheatsPieces'
import { Stories, Timeline } from './AlibiPieces'
import type { Shot } from '../lib/howto'
import { fits } from '../lib/alibi'
import { ALIBI_HOWTO, DEMO, type AlibiDemo, type AlibiStep, type AlibiTarget } from '../lib/alibiHowto'

/** Alibi's How to play: the steps in src/lib/alibiHowto.ts, drawn with the game's own timeline and stories. */
export default function AlibiHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<AlibiDemo, AlibiTarget, AlibiStep> title="Alibi" steps={ALIBI_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: AlibiStep, { demo }: Shot<AlibiDemo, AlibiTarget>, aim: Aim<AlibiTarget>, still: boolean) {
  const line = demo.caught ? 'Cy lied!' : demo.accusing ? 'Who is lying?' : fits(DEMO, demo.bars) ? 'Every agreed story fits!' : 'Make the bars fit the stories.'
  return (
    <div style={{ minHeight: 470 }} className="flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <Mascot mood={demo.pi} size={48} />
        <Bubble>{line}</Bubble>
        <span ref={aim('open')} className="ml-auto">
          <Btn tone={demo.accusing ? 'white' : 'coral'} depth={3} className="!px-3 !py-1.5 !text-sm" silent>{demo.accusing ? 'Cancel' : 'Accuse…'}</Btn>
        </span>
      </div>
      <div className="rounded-3xl bg-card p-2 shadow-[0_5px_0_var(--color-side)]">
        <Timeline c={DEMO} bars={demo.bars} aim={i => aim(`bar${i}`)} liar={demo.caught ? DEMO.liar : -1} still={still} locked />
      </div>
      <Stories c={DEMO} bars={demo.bars} accusing={demo.accusing} aim={i => aim(`accuse${i}`)} liar={demo.caught ? DEMO.liar : -1} still={still} />
    </div>
  )
}
