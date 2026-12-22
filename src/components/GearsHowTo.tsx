import { useMemo } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { GearsBoard, GoalStrip, Tray, useTau } from './GearsPieces'
import { left, run, solved, starsFor, type Peg } from '../lib/gears'
import type { Shot } from '../lib/howto'
import { GEARS_HOWTO, type GearsDemo, type GearsStep, type GearsTarget } from '../lib/gearsHowto'

/** Gears' How to play: the steps in src/lib/gearsHowto.ts, drawn with the game's own goal strip, pegboard and tray. */
export default function GearsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<GearsDemo, GearsTarget, GearsStep> title="Gears" steps={GEARS_HOWTO} board={(s, shot, aim, still) => <Board step={s} shot={shot} aim={aim} still={still} />} onClose={onClose} />
}

function Board({ step, shot: { demo: d }, aim, still }: { step: GearsStep; shot: Shot<GearsDemo, GearsTarget>; aim: Aim<GearsTarget>; still: boolean }) {
  const b = step.board
  const m = useMemo(() => run(b, d.placed), [b, d.placed])
  const tau = useTau(!still)
  // Every peg the hand taps in this step gets a target.
  const pegs = useMemo(() => {
    const out: Peg[] = []
    for (const f of step.frames) if (f.hand?.startsWith('p')) { const [x, y] = f.hand.slice(1).split('_').map(Number); out.push({ x, y }) }
    return out
  }, [step])
  const stars = d.won && b.par !== null ? starsFor(d.placed.length, b.par, false) : 0

  return (
    <div style={{ minHeight: 470 }}>
      <div className="min-h-11">{step.goal && <GoalStrip board={b} m={m} placed={d.placed.length} solved={solved(b, d.placed)} showPar={!!step.par} />}</div>
      <div className="relative mx-auto mt-2" style={{ width: 230 }}>
        <GearsBoard board={b} placed={d.placed} m={m} tau={tau} still={still} aim={p => aim(`p${p.x}_${p.y}`)} aimPegs={pegs} />
        <div className="pointer-events-none absolute -bottom-2 -right-10"><Mascot mood={d.pi} size={44} /></div>
      </div>
      <div className="mt-3 flex min-h-8 items-center justify-center gap-1.5">
        {step.par && d.won && [0, 1, 2].map(k => k < stars && (
          <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
            <Icon name="star" size={22} />
          </motion.span>
        ))}
      </div>
      <div className="origin-top scale-90"><Tray pick={d.pick} left={r => left(b, d.placed, r)} onPick={() => {}} aim={r => aim(`t${r}`)} /></div>
    </div>
  )
}
