import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { DigitKeys, Door, Strip } from './RulePieces'
import type { Shot } from '../lib/howto'
import { RULE_HOWTO, type RuleDemo, type RuleStep, type RuleTarget } from '../lib/ruleHowto'

/** Rule's How to play: the steps in src/lib/ruleHowto.ts, drawn with the game's own door and buddies. */
export default function RuleHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<RuleDemo, RuleTarget, RuleStep> title="Rule" steps={RULE_HOWTO} board={Board} onClose={onClose} />
}

function Board(_step: RuleStep, { demo }: Shot<RuleDemo, RuleTarget>, aim: Aim<RuleTarget>, still: boolean) {
  const { fly, proving, log } = demo
  return (
    <div style={{ minHeight: 404 }}>
      <Door size={236} still={still} v={{
        trio: demo.trio, sel: proving ? null : demo.sel, fly, proving, sign: null, n: log.length,
        bruno: !fly ? 'idle' : fly.stage === 'ask' ? 'think' : fly.ok ? 'yes' : 'no',
      }} />
      <div className="mt-3">
        {proving
          ? <div className="grid grid-cols-2 gap-2">
              <span ref={aim('out')} className="grid"><Btn tone="coral" depth={5} silent className="px-2 text-base">Turn away</Btn></span>
              <span ref={aim('in')} className="grid"><Btn tone="mint" depth={5} silent className="px-2 text-base">Let in</Btn></span>
            </div>
          : <>
              <DigitKeys aim={v => aim(`d${v}`)} />
              <span ref={aim('try')} className="mt-3 grid"><Btn tone="mint" depth={5} silent className="py-2.5 text-base">Try {demo.trio.join('-')}</Btn></span>
            </>}
      </div>
      <div className="mt-3 grid grid-cols-[3fr_2fr] gap-2">
        <Strip ok trios={log.filter(x => x.ok).map(x => x.t)} still={still} />
        <Strip ok={false} trios={log.filter(x => !x.ok).map(x => x.t)} still={still} />
      </div>
    </div>
  )
}
