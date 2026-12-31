import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { Flower, FlashLine, Meadow, WordLine, type Flash } from './HivePieces'
import { plant } from '../lib/hiveMeadow'
import type { Shot } from '../lib/howto'
import { DEMO_CENTRE, DEMO_RING, HIVE_HOWTO, type HiveDemo, type HiveStep, type HiveTarget } from '../lib/hiveHowto'

/** Hive's How to play: the steps in src/lib/hiveHowto.ts, drawn with the game's own flower. */
export default function HiveHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<HiveDemo, HiveTarget, HiveStep> title="Hive" steps={HIVE_HOWTO} board={Board} onClose={onClose} />
}

const MSG: Record<Exclude<HiveDemo['msg'], ''>, Omit<NonNullable<Flash>, 'n' | 'word'>> = {
  good: { kind: 'good', msg: 'Nice' },
  centre: { kind: 'centre', msg: 'Every word needs C' },
  seven: { kind: 'seven', msg: 'Seven! Every letter' },
}

function Board(_step: HiveStep, { demo, taps }: Shot<HiveDemo, HiveTarget>, aim: Aim<HiveTarget>, still: boolean) {
  const flash: Flash = demo.msg ? { ...MSG[demo.msg], n: taps, word: demo.msg === 'centre' ? undefined : demo.found.at(-1) } : null
  const last = demo.word.at(-1)
  return (
    <div style={{ minHeight: 372 }} className="flex flex-col">
      <div className="flex items-center gap-2">
        <Mascot mood={demo.pi} size={40} />
        <div className="flex-1"><Meadow plants={plant('howto', demo.found, [])} still={still} /></div>
      </div>
      <WordLine word={demo.word} centre={DEMO_CENTRE} shake={demo.shake} placeholder="tap letters" still={still} />
      <FlashLine flash={flash} still={still} />
      <div className="my-1"><Flower ring={DEMO_RING} centre={DEMO_CENTRE} scale={0.72} still={still}
        tapped={last ? { c: last, n: demo.word.length } : null} flash={flash} aim={c => aim(`petal${c}`)} /></div>
      <div className="mx-auto mt-2 w-40" ref={aim('enter')}><Btn tone="violet" depth={4} className="w-full py-2 text-base" silent tabIndex={-1}>Enter</Btn></div>
    </div>
  )
}
