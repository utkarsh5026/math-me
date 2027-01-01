import { useMemo } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { CantBtn } from './PuzzleKit'
import { Icon } from './icons'
import { FilmStrips } from './PastMePieces'
import PastMeStage from './PastMeStage'
import { seeCell } from './pastMePlace'
import type { GardenScene } from './pastMeGarden'
import type { Shot } from '../lib/howto'
import { dest, flood, play, stuckGates } from '../lib/pastme'
import { PASTME_HOWTO, type PastMeDemo, type PastMeStep, type PastMeTarget } from '../lib/pastmeHowto'

/** Past Me's How to play: the steps in src/lib/pastmeHowto.ts, played in the game's own garden with its film strips. */
export default function PastMeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PastMeDemo, PastMeTarget, PastMeStep> title="Past Me" steps={PASTME_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}

function Board(step: PastMeStep, { demo }: Shot<PastMeDemo, PastMeTarget>, aim: Aim<PastMeTarget>, still: boolean) {
  return <Garden key={step.caption} step={step} d={demo} aim={aim} still={still} />
}

function Garden({ step, d, aim, still }: { step: PastMeStep; d: PastMeDemo; aim: Aim<PastMeTarget>; still: boolean }) {
  const { room, par, button, score } = step, n = room.n, rep = useMemo(() => play(room, d.walks, Math.max(d.t, ...d.walks.map(w => w.length))), [room, d])
  const scene = useMemo<GardenScene>(() => {
    const trails = rep.at.slice(0, d.cur + 1).map(a => a.slice(0, d.t + 1)), now = trails.map(a => a[d.t]), door = room.gates[0].door
    return { room, trails, turn: d.t, act: d.proved ? 'cant' : d.won ? 'out' : 'play', open: room.gates.map(g => now.includes(g.pad)), rounds: d.proved ? flood(room) : [], stuck: d.proved ? stuckGates(room) : [],
      bump: d.rattles ? { id: d.rattles, dir: Math.max(0, [0, 1, 2, 3].findIndex(m => dest(room, now[d.cur], m) === door)), gate: 0 } : undefined }
  }, [room, rep, d])
  return (
    <div className="flex flex-col items-center gap-3">
      <PastMeStage className="max-w-[min(290px,max(30svh,calc(100svh-560px)))]" scene={scene} label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {Array.from({ length: n * n }, (_, i) => { const p = seeCell(i, n, 0.05); return <div key={i} ref={aim(`c${i}`)} className="pointer-events-none absolute size-8 -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%` }} /> })}
      </PastMeStage>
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
