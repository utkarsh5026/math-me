import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { Icon } from './icons'
import { ask, Hearts, HelperCard, Queue, Sky, TillDrawer } from './OpenLatePieces'
import type { ShopMood } from './ShopPeople'
import { Stage } from './ShopPieces'
import type { Shot } from '../lib/howto'
import { drawer, minus, toTill, ways } from '../lib/openLate'
import { LATE_HOWTO, type LateDemo, type LateStep, type LateTarget } from '../lib/openLateHowto'

/** Open late's How to play: the steps in src/lib/openLateHowto.ts, drawn with the game's own queue, counter, till and helpers. */
export default function OpenLateHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<LateDemo, LateTarget, LateStep> title="Open late" steps={LATE_HOWTO} board={Sheet} onClose={onClose} />
}

const HEIGHT = 486

function Sheet(step: LateStep, { demo: d }: Shot<LateDemo, LateTarget>, aim: Aim<LateTarget>, still: boolean) {
  if (d.offer) return (
    <div style={{ minHeight: HEIGHT }} className="pt-2">
      <Sky>
        <p className="pr-12 font-display text-lg font-bold">Pick a helper for tomorrow</p>
        <div className="mt-3 grid gap-2.5">{d.offer.map((h, k) => <HelperCard key={h} h={h} k={k} on={d.picked === h} onPick={() => {}} aim={aim(`h:${h}`)} still={still} />)}</div>
      </Sky>
    </div>
  )
  const c = d.queue[d.at], stuck = d.mood === 'serve' && ways(c, d.till).length === 0
  const left = d.mood === 'serve' ? minus(d.till, toTill(d.given)) : d.till
  const mood: ShopMood = d.mood === 'paid' ? 'cheer' : d.mood === 'gone' ? 'gone' : stuck ? 'worried' : d.given.length ? 'yum' : 'idle'
  const people = d.queue.map((q, k) => ({ c: q, id: k, now: k === d.at, stuck: k > d.at && ways(q, d.till).length === 0 })).filter((_, k) => k > d.at || (k === d.at && d.mood === 'serve'))
  return (
    <div style={{ minHeight: HEIGHT }} className="grid content-start gap-1.5 pt-1">
      <div className="flex justify-center"><Hearts n={d.hearts} /></div>
      <Queue people={people} still={still} />
      <div className="origin-top scale-[0.66]" style={{ marginBottom: -104 }}>
        <Stage idx={d.at} kind={c.kind} wish={c.wish} night label="Any coins will do" bill={c.bill} paid={c.paid} show coins={drawer(step.start.till)} moon={false} given={d.given.map((v, id) => ({ v, id }))}
          arrival={d.mood} mood={mood} beat={d.given.length} still={still} />
      </div>
      <p className={`text-center font-display text-lg font-bold leading-tight ${stuck ? 'text-bad' : 'text-ink'}`}>{stuck ? `You can’t make ${c.change} any more` : ask(c.wish, c.change)}</p>
      <TillDrawer show={drawer(step.start.till)} till={left} onTap={() => {}} disabled={false} bounce={null} aim={v => aim(`c:${v}`)} still={still} />
      <div className="mt-1 flex gap-2">
        <span ref={aim('away')} className="block"><Btn tone={stuck ? 'coral' : 'white'} className="!px-3 !py-2.5 !text-base"><span className="flex items-center gap-1.5">Send away <Icon name="heart" size={16} fill="currentColor" weight={0} /></span></Btn></span>
        <span ref={aim('hand')} className="block flex-1"><Btn tone="mint" className="w-full !py-2.5" disabled={d.mood !== 'serve' || d.given.reduce((a, b) => a + b, 0) !== c.change}>Hand over</Btn></span>
      </div>
    </div>
  )
}
