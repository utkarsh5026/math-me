import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { BoardFrame, BrickWalls, Cells, RobotToken, Spots, Star, travel } from './RobotsPieces'
import { solve, stops } from '../lib/robots'
import type { Shot } from '../lib/howto'
import { ROBOTS_HOWTO, type RobotsDemo, type RobotsStep, type RobotsTarget } from '../lib/robotsHowto'

/** Robots' How to play: the steps in src/lib/robotsHowto.ts, drawn with the game's own board, walls, spots and robots. */
export default function RobotsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<RobotsDemo, RobotsTarget, RobotsStep> title="Robots" steps={ROBOTS_HOWTO} board={Board} onClose={onClose} />
}

const SIZE = 232

function Board(step: RobotsStep, { demo: d, taps }: Shot<RobotsDemo, RobotsTarget>, aim: Aim<RobotsTarget>, still: boolean) {
  const { n, walls, target } = step
  const par = step.score && target !== null ? solve(n, walls, step.start.pos, target)?.par ?? null : null
  const spots = d.won ? [] : stops(n, walls, d.pos, d.sel)
  // A new loop puts the robots back without a slide: only taps slide them.
  const t = still || taps === 0 ? 0 : travel(d.cells)
  /** Where a robot looks, as in the game: Zip at the star, the others at the picked robot (or at Zip); down when cheering. */
  const gaze = (i: number): [number, number] => {
    const to = d.won ? d.pos[i] + n : i === 0 ? target ?? d.pos[d.sel] : d.sel !== i ? d.pos[d.sel] : d.pos[0]
    return [(to % n) - (d.pos[i] % n), Math.floor(to / n) - Math.floor(d.pos[i] / n)]
  }

  return (
    <div style={{ minHeight: SIZE + 76 }} className="flex flex-col gap-2">
      <div className="flex min-h-11 items-center justify-between gap-2">
        <Mascot mood={d.pi} size={44} />
        {step.score && (
          <div className="flex items-center gap-3 text-sm font-extrabold text-muted">
            {d.won && <span className="flex">{[0, 1, 2].map(k => (
              <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
                <Icon name="star" size={20} />
              </motion.span>
            ))}</span>}
            <span>Moves <b className="num font-display text-lg text-ink">{d.moves}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{par ?? '?'}</b></span>
          </div>
        )}
      </div>
      <BoardFrame style={{ width: SIZE }}>
        <Cells n={n} glow={[]} />
        {target !== null && <Star n={n} cell={target} />}
        <BrickWalls n={n} walls={walls} dust={[]} reduce={still} refs={new Map()} />
        <Spots n={n} i={d.sel} from={d.pos[d.sel]} spots={spots} trails reduce={still} spotRef={c => aim(`c${c}`)} />
        {d.pos.map((p, i) => {
          const [gx, gy] = gaze(i)
          return <RobotToken key={i} i={i} n={n} cell={p} t={t} ring={d.sel === i && !d.won ? 'picked' : undefined}
            mood={d.won ? 'happy' : 'idle'} blink={false} gx={gx} gy={gy} reduce={still} tokenRef={aim(`r${i}`)} />
        })}
      </BoardFrame>
    </div>
  )
}
