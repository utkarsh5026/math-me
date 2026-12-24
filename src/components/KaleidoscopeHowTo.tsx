import { useMemo } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { TargetCard, Tray, useArrivals, Window } from './KaleidoscopePieces'
import { proof, solved, starsFor } from '../lib/kaleidoscope'
import type { Shot } from '../lib/howto'
import { KALEIDOSCOPE_HOWTO, type KaleidoscopeDemo, type KaleidoscopeStep, type KaleidoscopeTarget } from '../lib/kaleidoscopeHowto'

/** Kaleidoscope's How to play: the steps in src/lib/kaleidoscopeHowto.ts, drawn with the game's own window, target card and tray. */
export default function KaleidoscopeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<KaleidoscopeDemo, KaleidoscopeTarget, KaleidoscopeStep> title="Kaleidoscope" steps={KALEIDOSCOPE_HOWTO}
    board={(s, shot, aim, still) => <Board step={s} shot={shot} aim={aim} still={still} />} onClose={onClose} />
}

function Board({ step, shot: { demo: d }, aim, still }: { step: KaleidoscopeStep; shot: Shot<KaleidoscopeDemo, KaleidoscopeTarget>; aim: Aim<KaleidoscopeTarget>; still: boolean }) {
  const b = step.board
  const { copies, fresh, delays } = useArrivals(b.n, d.placed, still)
  const pr = useMemo(() => proof(b), [b])
  const stars = d.won && b.par !== null ? starsFor(d.placed.length, b.par, false) : 0

  return (
    <div style={{ minHeight: 470 }}>
      <div className="flex min-h-24 items-center justify-center gap-3">
        {step.goal && <><TargetCard n={b.n} target={b.target} matched={solved(b, d.placed)} />
          <div className="num font-display text-sm font-bold text-muted">{b.par !== null ? `Par ${b.par}` : 'Par –'}</div></>}
      </div>
      <div className="relative mx-auto mt-2" style={{ width: 210 }}>
        <Window n={b.n} copies={copies} fresh={fresh} delays={delays} placed={d.placed} target={step.goal ? b.target : undefined} reveal={d.won} still={still} label="Demo window" />
        <div className="pointer-events-none absolute -bottom-2 -right-10"><Mascot mood={d.pi} size={44} /></div>
      </div>
      <div className="mt-2 flex min-h-8 items-center justify-center gap-1.5">
        {d.won && [0, 1, 2].map(k => k < stars && (
          <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
            <Icon name="star" size={22} />
          </motion.span>
        ))}
      </div>
      <div className="mx-auto max-w-[300px]">
        <Tray n={b.n} tray={b.tray} placed={d.placed} onToggle={() => {}} aim={p => aim(`p${p}`)}
          mark={d.cant ? p => (pr.fit.includes(p) ? 'fit' : 'misfit') : undefined} />
      </div>
      {step.board.par === null && (
        <div ref={aim('cant')} className="mx-auto mt-3 w-fit rounded-2xl bg-[#ff6b6b] px-4 py-2 font-display font-bold text-white shadow-[0_4px_0_#d64545]">Can't be done</div>
      )}
    </div>
  )
}
