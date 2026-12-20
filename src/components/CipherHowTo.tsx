import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Bubble } from './PiCheatsPieces'
import { Keyboard, SayingTiles, TopicTag } from './CipherPieces'
import type { Shot } from '../lib/howto'
import { boardFrom, SAYINGS } from '../lib/cipher'
import { CIPHER_HOWTO, DEMO_GIVEN, DEMO_KEY, DEMO_TEXT, type CipherDemo, type CipherStep, type CipherTarget } from '../lib/cipherHowto'

/** Cipher's How to play: the steps in src/lib/cipherHowto.ts, drawn with the game's own tiles and keyboard. */
export default function CipherHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CipherDemo, CipherTarget, CipherStep> title="Cipher" steps={CIPHER_HOWTO} board={Board} onClose={onClose} />
}

const board = boardFrom(SAYINGS.find(s => s.text === DEMO_TEXT)!, DEMO_KEY, DEMO_GIVEN)

const LINE: Record<CipherDemo['pi'], string> = {
  think: 'Tap a letter in the saying',
  correct: 'Every copy flipped',
  aha: 'A one-letter word: A or I',
  party: 'You cracked it!',
}

function Board(_step: CipherStep, { demo }: Shot<CipherDemo, CipherTarget>, aim: Aim<CipherTarget>, still: boolean) {
  const line = demo.sel ? `Now the real letter for ${demo.sel}` : LINE[demo.pi]
  return (
    <div style={{ minHeight: 380 }} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Mascot mood={demo.pi} size={52} />
        <Bubble>{line}</Bubble>
      </div>
      <div className="text-center"><TopicTag topic={board.saying.topic} still /></div>
      <div className="rounded-3xl bg-card p-2 shadow-[0_5px_0_var(--color-side)]">
        <SayingTiles board={board} guess={demo.guess} locked={board.given} sel={demo.sel} solved={demo.solved} stamp={demo.stamp} size={26} still={still}
          aimTile={i => aim(`tile${i}`)} />
      </div>
      <Keyboard guess={demo.guess} onKey={() => {}} aimKey={p => aim(`key${p}`)} />
    </div>
  )
}
