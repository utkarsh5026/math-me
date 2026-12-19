import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Jug, Station } from './PourPieces'
import { Queue } from './CafePieces'
import { solveShift } from '../lib/pourCafe'
import type { Shot } from '../lib/howto'
import { CAFE_HOWTO, type CafeDemo, type CafeStep, type CafeTarget } from '../lib/pourCafeHowto'

/** The Café's How to play: the steps in src/lib/pourCafeHowto.ts, drawn with the game's own customers and jugs. */
export default function CafeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CafeDemo, CafeTarget, CafeStep> title="Pour Café" steps={CAFE_HOWTO} board={Board} onClose={onClose} />
}

const JUGS = 104

function Board(step: CafeStep, { demo }: Shot<CafeDemo, CafeTarget>, aim: Aim<CafeTarget>, still: boolean) {
  const unit = JUGS / Math.max(...step.caps)
  const par = solveShift({ caps: step.caps, orders: step.orders })!.par
  const want = step.orders[demo.served]
  const ready = demo.happy === null && want !== undefined && demo.s.includes(want)
  const done = demo.served === step.orders.length && demo.happy === null

  return (
    <div style={{ minHeight: 372 }}>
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

      <div className="mt-2 flex flex-col gap-2">
        <div ref={aim('faucet')} className="mx-auto"><Station kind="faucet" active={demo.lifted !== null} nudge={0} onClick={() => {}} /></div>
        <div className="relative flex items-end justify-center gap-8" style={{ minHeight: JUGS + 12 }}>
          <div className="pointer-events-none absolute bottom-8 right-0"><Mascot mood={demo.pi} size={50} /></div>
          {step.caps.map((cap, i) => (
            <div key={i} className="flex flex-col items-center">
              <span ref={aim(`jug${i}` as CafeTarget)} className="block">
                <Jug cap={cap} amount={demo.s[i]} unit={unit} width={78} lifted={demo.lifted === i}
                  tilt={demo.pour === i ? (i === 0 ? 24 : -24) : demo.serving === i ? -30 : 0}
                  glow={demo.happy === null && want !== undefined && demo.s[i] === want} pulse={false} look={i === 0 ? 1 : -1}
                  flow={demo.pour === i || demo.serving === i ? 'out' : demo.pour !== null && demo.pour !== i ? 'in' : null} />
              </span>
              <span className="num mt-1 font-display text-xl font-bold leading-none">{demo.s[i]} L</span>
              <span className="text-xs font-bold text-muted">holds {cap}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
