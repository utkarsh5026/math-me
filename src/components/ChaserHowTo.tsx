import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Crumbs, Door, Floor, Gumdrop, Licorice, PiToken, Tray } from './ChaserPieces'
import type { Shot } from '../lib/howto'
import { CHASER_HOWTO, type ChaserDemo, type ChaserStep, type ChaserTarget } from '../lib/chaserHowto'

/** Chaser's How to play: the steps in src/lib/chaserHowto.ts, drawn with the game's own tray, licorice, gumdrop and Pi. */
export default function ChaserHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<ChaserDemo, ChaserTarget, ChaserStep> title="Chaser" steps={CHASER_HOWTO} board={Board} onClose={onClose} />
}

const SIZE = 232

function Board(step: ChaserStep, { demo: d, taps }: Shot<ChaserDemo, ChaserTarget>, aim: Aim<ChaserTarget>, still: boolean) {
  const { maze } = step, n = maze.n
  // A new loop puts everyone back without a hop: only taps make Pi hop.
  const path = still || taps === 0 ? [d.pi] : d.path
  const crumbs = path.slice(0, -1).filter(c => c !== d.pi).map((cell, i) => ({ cell, id: taps * 10 + i }))
  const near = Math.abs((d.you % n) - (d.pi % n)) + Math.abs(Math.floor(d.you / n) - Math.floor(d.pi / n)) <= 2

  return (
    <div style={{ minHeight: SIZE + 76 }} className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <Mascot mood={d.mood} rest="smug" play={taps} size={44} />
        {step.score && (
          <div className="flex items-center gap-3 text-sm font-extrabold text-muted">
            {d.won && <span className="flex">{[0, 1, 2].map(k => (
              <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.3 + k * 0.12 }} className="text-[#ffc83d]">
                <Icon name="star" size={20} />
              </motion.span>
            ))}</span>}
            <span>Moves <b className="num font-display text-lg text-ink">{d.moves}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{step.par}</b></span>
          </div>
        )}
      </div>
      <Tray style={{ width: SIZE }}>
        <Floor n={n} />
        <Door n={n} exit={maze.exit} open={d.won} />
        <Crumbs n={n} cells={crumbs} />
        <Licorice maze={maze} bump={d.bump && taps ? { ...d.bump, id: taps } : null} glow={null} reduce={still} />
        {Array.from({ length: n * n }, (_, i) => (
          <div key={i} ref={aim(`c${i}`)} className="pointer-events-none absolute left-0 top-0" style={{ width: `${100 / n}%`, height: `${100 / n}%`, transform: `translate(${(i % n) * 100}%, ${Math.floor(i / n) * 100}%)` }} />
        ))}
        <Gumdrop n={n} cell={d.you} mood={d.won ? 'happy' : near ? 'scared' : 'ok'} escaped={d.won} reduce={still} />
        <PiToken n={n} path={path} hop={taps} mood={d.mood} rest="smug" play={taps} pounce={false} reduce={still} />
      </Tray>
    </div>
  )
}
