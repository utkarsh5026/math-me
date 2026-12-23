import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Bubble } from './PiCheatsPieces'
import { ClueTiles, Letters, Machine } from './CrypticPieces'
import type { Shot } from '../lib/howto'
import { CRYPTIC_HOWTO, DEMO, type CrypticDemo, type CrypticStep, type CrypticTarget } from '../lib/crypticHowto'

/** Cryptic's How to play: the steps in src/lib/crypticHowto.ts, drawn with the game's own word tiles, machine and letters. */
export default function CrypticHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CrypticDemo, CrypticTarget, CrypticStep> title="Cryptic" steps={CRYPTIC_HOWTO} board={Board} onClose={onClose} />
}

const LINE = { m: 'Which words mean the answer?', s: 'Which word says what to do?', f: 'Mix! Which letters?', build: 'Mix NOTES into a rock', done: 'STONE: both halves agree!' } as const

function Board(_step: CrypticStep, { demo }: Shot<CrypticDemo, CrypticTarget>, aim: Aim<CrypticTarget>, still: boolean) {
  return (
    <div style={{ minHeight: 380 }} className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <Mascot mood={demo.pi} size={52} />
        <Bubble>{LINE[demo.play.phase]}</Bubble>
      </div>
      <ClueTiles clue={DEMO} play={demo.play} aim={i => aim(`word${i}`)} still={still} />
      <Machine clue={DEMO} play={demo.play} running={demo.running} still={still} />
      <Letters clue={DEMO} play={demo.play} aim={i => aim(`letter${i}`)} still={still} />
    </div>
  )
}
