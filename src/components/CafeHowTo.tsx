import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { DemoStage } from './PourStage'
import { Queue } from './CafePieces'
import { solveShift } from '../lib/pourCafe'
import type { Shot } from '../lib/howto'
import { CAFE_HOWTO, type CafeDemo, type CafeStep, type CafeTarget } from '../lib/pourCafeHowto'

/** The Café's How to play: the steps in src/lib/pourCafeHowto.ts, drawn with the game's own customers and jugs. */
export default function CafeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CafeDemo, CafeTarget, CafeStep> title="Pour Café" steps={CAFE_HOWTO} board={Board} onClose={onClose} />
}

function Board(step: CafeStep, { demo }: Shot<CafeDemo, CafeTarget>, aim: Aim<CafeTarget>, still: boolean) {
  const par = solveShift({ caps: step.caps, orders: step.orders })!.par
  const want = step.orders[demo.served]
  const ready = demo.happy === null && want !== undefined && demo.s.includes(want)
  const done = demo.served === step.orders.length && demo.happy === null

  return (
    <div style={{ minHeight: 366 }}>
      <div className="flex min-h-10 items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <div className="rounded-2xl bg-sun px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">
            {step.orders.length === 1 ? '1 customer' : `${step.orders.length} customers`}
          </div>
          {demo.glow && [0, 1, 2].map(k => (
            <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
              <Icon name="star" size={20} />
            </motion.span>
          ))}
        </div>
        <Mascot mood={demo.pi} size={40} />
        <div className="flex gap-3 text-sm font-extrabold text-muted">
          <span>Moves <b className="num font-display text-lg text-ink">{demo.moves}</b></span>
          <span>Par <b className="num font-display text-lg text-ink">{par}</b></span>
        </div>
      </div>

      <div className="relative mt-2">
        <Queue orders={step.orders} served={demo.served} happy={demo.happy} moodOf={ready ? 'ready' : 'next'} frontRef={aim('guest')}
          look={demo.lifted === null ? 0 : demo.lifted === 0 ? -1 : 1} down={demo.lifted !== null} ring={demo.lifted !== null} />
        {done && (
          <motion.div initial={still ? false : { opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
            className="absolute inset-0 grid place-items-center font-display text-xl font-bold text-muted">All served!</motion.div>
        )}
      </div>

      <div className="mt-2">
        <DemoStage caps={step.caps} s={demo.s} lifted={demo.lifted} serving={demo.serving} still={still} aim={aim} scene="cafe" width={258}
          order={want ?? null} ready={step.caps.map((_, i) => demo.happy === null && want !== undefined && demo.s[i] === want)} />
      </div>
    </div>
  )
}
