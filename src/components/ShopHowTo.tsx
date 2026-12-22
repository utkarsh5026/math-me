import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import type { BuddyMood } from './CompassPieces'
import { Counter, Drawer, Outcome, Tray } from './ShopPieces'
import type { Shot } from '../lib/howto'
import { MOON_SETS } from '../lib/shopkeeper'
import { SHOP_HOWTO, type ShopDemo, type ShopStep, type ShopTarget } from '../lib/shopHowto'

/** Shopkeeper's How to play: the steps in src/lib/shopHowto.ts, drawn with the game's own counter, tray and drawer. */
export default function ShopHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<ShopDemo, ShopTarget, ShopStep> title="Shopkeeper" steps={SHOP_HOWTO} board={Sheet} onClose={onClose} />
}

const moodOf = (d: ShopDemo): BuddyMood => (d.verdict === 'par' ? 'cheer' : d.verdict === 'over' ? 'hello' : d.patience < 0.3 ? 'worried' : 'idle')

function Sheet(_step: ShopStep, { demo }: Shot<ShopDemo, ShopTarget>, aim: Aim<ShopTarget>, still: boolean) {
  const change = demo.paid - demo.bill
  const moon = MOON_SETS.some(s => s.join() === demo.coins.join())
  return (
    <div style={{ minHeight: 470 }} className="grid content-start gap-2 pt-1">
      {/* the customer stays at the counter in the demo, so the reveal has room */}
      <div className="origin-top scale-[0.86]" style={{ marginBottom: -28 }}>
        <Counter idx={moon ? 2 : demo.show ? 0 : 3} mood={moodOf(demo)} patience={demo.patience} bill={demo.bill} paid={demo.paid} show={demo.show}
          arrival="serve" waiting={1} hearts={demo.verdict === 'par'} still={still} />
      </div>
      <div className="min-h-[74px]">
        {demo.verdict && <Outcome key={demo.verdict} verdict={demo.verdict} coins={demo.coins} change={change} given={demo.given.length} moon={moon} still={still} />}
      </div>
      <Tray given={demo.given.map((v, id) => ({ v, id }))} moon={moon} change={change} show={demo.show} handing={false} still={still} />
      <Drawer coins={demo.coins} moon={moon} onTap={() => {}} bounce={demo.bounced === null ? null : { v: demo.bounced, n: demo.bounces }} aim={v => aim(`c:${v}`)} />
      {!demo.show && (
        <span ref={aim('hand')} className="pointer-events-none block"><Btn tone="mint" className="w-full" disabled={!!demo.verdict}>Hand over</Btn></span>
      )}
    </div>
  )
}
