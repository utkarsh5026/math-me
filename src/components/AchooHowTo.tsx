import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { Icon } from './icons'
import { AchooBoard, Panels } from './AchooPieces'
import type { Shot } from '../lib/howto'
import { room, run } from '../lib/achoo'
import { ACHOO_HOWTO, solved, type AchooDemo, type AchooStep, type AchooTarget } from '../lib/achooHowto'

/** Achoo's How to play: the steps in src/lib/achooHowto.ts, drawn with the game's own board and panels. */
export default function AchooHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<AchooDemo, AchooTarget, AchooStep> title="Achoo" steps={ACHOO_HOWTO} board={Board} onClose={onClose} />
}

const SIZE = 214, noop = () => {}

function Board({ board: b, par, go, score }: AchooStep, { demo: d }: Shot<AchooDemo, AchooTarget>, aim: Aim<AchooTarget>, still: boolean) {
  const n = b.n, chain = d.beat === null ? null : run(b, d.pos), k = d.beat === null ? 0 : Math.floor(d.beat / 2), landed = d.beat !== null && d.beat % 2 === 1
  const won = solved(b, d), sel = d.sel
  return (
    <div style={{ minHeight: SIZE + 176 }} className="flex flex-col items-center gap-3">
      <div style={{ width: SIZE }}>
        <AchooBoard b={b} pos={chain ? chain.at[landed ? k + 1 : k] : d.pos} sel={sel} spots={sel === null ? [] : [0, 1, 2, 3].filter(x => room(b, d.pos, d.pos[sel], x) !== null)}
          chain={chain} beat={chain ? { k, stage: landed ? 'land' : 'blow' } : null} happy={won} reduce={still} width={SIZE}>
          {Array.from({ length: n * n }, (_, i) => (
            <div key={i} ref={aim(`c${i}`)} className="pointer-events-none absolute" style={{ width: `${100 / n}%`, height: `${100 / n}%`, left: `${(i % n) * (100 / n)}%`, top: `${Math.floor(i / n) * (100 / n)}%` }} />
          ))}
        </AchooBoard>
      </div>
      <div className="mt-1 w-full max-w-[300px]"><Panels b={b} chain={chain} drawn={landed ? k + 1 : k} /></div>
      <div className="flex min-h-12 items-center justify-center gap-4">
        {go && <div ref={aim('go')}><Btn tone="coral" depth={4} silent onClick={noop} className="!py-2 text-base">Achoo!</Btn></div>}
        {score && (
          <div className="flex items-center gap-3 text-sm font-extrabold text-muted">
            <span>Nudges <b className="num text-lg text-ink">{d.nudges}</b></span>
            <span>Par <b className="num text-lg text-ink">{par}</b></span>
            <span className="flex min-w-[60px]">{won && [0, 1, 2].map(i => (
              <motion.span key={i} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.3 + i * 0.12 }} className="text-[#ffc83d]"><Icon name="star" size={20} /></motion.span>
            ))}</span>
          </div>
        )}
      </div>
    </div>
  )
}
