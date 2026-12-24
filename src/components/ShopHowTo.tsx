import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import type { ShopMood } from './ShopPeople'
import { askText, Drawer, Outcome, Stage } from './ShopPieces'
import type { Shot } from '../lib/howto'
import { MOON_SETS, NAME } from '../lib/shopkeeper'
import { SHOP_HOWTO, type ShopDemo, type ShopStep, type ShopTarget } from '../lib/shopHowto'

/** Shopkeeper's How to play: the steps in src/lib/shopHowto.ts, drawn with the game's own counter, customers and drawer. */
export default function ShopHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<ShopDemo, ShopTarget, ShopStep> title="Shopkeeper" steps={SHOP_HOWTO} board={Sheet} onClose={onClose} />
}

const moodOf = (d: ShopDemo): ShopMood => (d.verdict === 'par' ? 'cheer' : d.verdict === 'over' ? 'hello' : d.patience < 0.25 ? 'worried' : d.given.length ? 'yum' : 'idle')

function Sheet(_step: ShopStep, { demo }: Shot<ShopDemo, ShopTarget>, aim: Aim<ShopTarget>, still: boolean) {
  const change = demo.paid - demo.bill
  const moon = MOON_SETS.some(s => s.join() === demo.coins.join())
  return (
    <div style={{ minHeight: 470 }} className="grid content-start gap-2 pt-1">
      {/* the customer stays at the counter in the demo, so the reveal has room */}
      <div className="origin-top scale-[0.86]" style={{ marginBottom: -42 }}>
        <Stage idx={moon ? 2 : demo.show ? 0 : 3} kind={demo.kind} wish={demo.wish} mood={moodOf(demo)} beat={demo.given.length} patience={demo.patience} bill={demo.bill} paid={demo.paid} show={demo.show}
          coins={demo.coins} moon={moon} given={demo.given.map((v, id) => ({ v, id }))} arrival="serve" still={still} />
      </div>
      <div className="relative grid min-h-[56px] content-center">
        {demo.verdict
          ? <div className="absolute inset-x-0 top-0 z-20"><Outcome key={demo.verdict} verdict={demo.verdict} coins={demo.coins} change={change} given={demo.given} wish={demo.wish} name={NAME[demo.kind]} moon={moon} still={still} /></div>
          : <p className="text-center font-display text-lg font-bold leading-tight text-ink">{askText(demo.wish, demo.show ? change : null)}</p>}
      </div>
      <Drawer coins={demo.coins} moon={moon} onTap={() => {}} bounce={demo.bounced === null ? null : { v: demo.bounced, n: demo.bounces }} aim={v => aim(`c:${v}`)} />
      {!demo.show && (
        <span ref={aim('hand')} className="pointer-events-none block"><Btn tone="mint" className="w-full" disabled={!!demo.verdict}>Hand over</Btn></span>
      )}
    </div>
  )
}
