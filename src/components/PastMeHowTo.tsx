import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { CantBtn } from './PuzzleKit'
import { Icon } from './icons'
import { FilmSet, FilmStrips } from './PastMePieces'
import type { Shot } from '../lib/howto'
import { flood, play, stuckGates } from '../lib/pastme'
import { PASTME_HOWTO, type PastMeDemo, type PastMeStep, type PastMeTarget } from '../lib/pastmeHowto'

/** Past Me's How to play: the steps in src/lib/pastmeHowto.ts, drawn with the game's own set, actors and film strips. */
export default function PastMeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PastMeDemo, PastMeTarget, PastMeStep> title="Past Me" steps={PASTME_HOWTO} board={Board} onClose={onClose} />
}

const SIZE = 196, noop = () => {}

function Board({ room, par, button, score }: PastMeStep, { demo: d, taps }: Shot<PastMeDemo, PastMeTarget>, aim: Aim<PastMeTarget>, still: boolean) {
  const n = room.n, rep = play(room, d.walks, Math.max(d.t, ...d.walks.map(w => w.length))), now = rep.at.slice(0, d.cur + 1).map(a => a[d.t])
  return (
    <div style={{ minHeight: SIZE + 176 }} className="flex flex-col items-center gap-3">
      <FilmSet room={room} now={now} open={room.gates.map(g => now.includes(g.pad))} out={d.won} width={SIZE} reduce={still} hideSelves={d.proved}
        rounds={d.proved ? flood(room) : []} stuck={d.proved ? stuckGates(room) : []}
        rattle={d.rattles && !d.proved ? { cell: room.gates[0].door, id: taps } : null}>
        {Array.from({ length: n * n }, (_, i) => (
          <div key={i} ref={aim(`c${i}`)} className="pointer-events-none absolute" style={{ width: `${100 / n}%`, height: `${100 / n}%`, left: `${(i % n) * (100 / n)}%`, top: `${Math.floor(i / n) * (100 / n)}%` }} />
        ))}
      </FilmSet>
      <div className="w-full max-w-[300px]"><FilmStrips room={room} walks={d.walks} rep={rep} cur={d.cur} t={d.t} span={Math.max(d.t, ...d.walks.map(w => w.length))} reduce={still} minCols={6} /></div>
      <div className="flex min-h-12 items-center justify-center">
        {button === 'rewind' && <div ref={aim('rewind')}><Btn tone="sun" depth={4} silent onClick={noop} className="!py-2 text-base">◀◀ Next take</Btn></div>}
        {button === 'cant' && <div ref={aim('cant')}><CantBtn onClick={noop} className="!py-2" /></div>}
        {score && (
          <div className="flex items-center gap-3 text-sm font-extrabold text-muted">
            <span>Turn <b className="num text-lg text-ink">{d.t}</b></span>
            <span>Par <b className="num text-lg text-ink">{par}</b></span>
            {d.won && <span className="flex">{[0, 1, 2].map(k => (
              <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.3 + k * 0.12 }} className="text-[#ffc83d]"><Icon name="star" size={20} /></motion.span>
            ))}</span>}
          </div>
        )}
      </div>
    </div>
  )
}
