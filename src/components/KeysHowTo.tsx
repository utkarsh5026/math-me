import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { Hearts, KeyTag, Lock } from './KeysPieces'
import type { Shot } from '../lib/howto'
import { DEMO_KEYS, DEMO_LOCKS, KEYS_HOWTO, type KeysDemo, type KeysStep, type KeysTarget } from '../lib/keysHowto'

/** Keys' How to play: the steps in src/lib/keysHowto.ts, drawn with the game's own key tags and padlocks. */
export default function KeysHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<KeysDemo, KeysTarget, KeysStep> title="Keys" steps={KEYS_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(_step: KeysStep, { demo: d }: Shot<KeysDemo, KeysTarget>, aim: Aim<KeysTarget>, still: boolean) {
  const flashing = (i: number) => d.ok && d.picks.includes(i)
  return (
    <div style={{ minHeight: 330 }} className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Mascot mood={d.pi} size={44} />
        <Hearts n={3} />
      </div>
      <div className="flex justify-center gap-2">
        {DEMO_LOCKS.map((target, l) => (
          <span key={l} ref={aim(`l${l}`)}>
            <Lock size="sm" target={target} state={!d.shut.includes(l) ? 'open' : !d.up && l === d.sel ? 'sel' : 'shut'} onClick={noop} />
          </span>
        ))}
      </div>
      <div className="flex min-h-9 items-center justify-center font-display text-lg font-bold text-muted">
        {d.ok && d.sel !== null && d.picks.length === 2 && <span><span className="num text-ink">{DEMO_KEYS[d.picks[0]]} + {DEMO_KEYS[d.picks[1]]} = {DEMO_LOCKS[d.sel]}</span> <span className="text-mint-d">opens</span></span>}
      </div>
      <div className="grid grid-cols-4 gap-3">
        {DEMO_KEYS.map((v, i) => (
          <div key={i} ref={aim(`k${i}`)}>
            <KeyTag i={i} value={v} size="sm" still={still} up={d.up || flashing(i)} uses={d.uses[i]} onClick={noop}
              state={d.uses[i] === 0 ? 'worn' : flashing(i) ? 'good' : d.picks.includes(i) ? 'picked' : 'idle'} />
          </div>
        ))}
      </div>
      <div className="min-h-14">
        {d.up && <span ref={aim('got')} className="block"><Btn tone="violet" className="w-full" onClick={noop}>I’ve got them</Btn></span>}
      </div>
    </div>
  )
}
