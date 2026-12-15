import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { CantBtn } from './PuzzleKit'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Jug, Station } from './PourPieces'
import { amounts, gcdOf, solve } from '../lib/pour'
import type { Shot } from '../lib/howto'
import { POUR_HOWTO, type PourDemo, type PourStep, type PourTarget } from '../lib/pourHowto'

/** Pour's How to play: the steps in src/lib/pourHowto.ts, drawn with the game's own jugs, tap and sink. */
export default function PourHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PourDemo, PourTarget, PourStep> title="Pour" steps={POUR_HOWTO} board={Board} onClose={onClose} />
}

const JUGS = 116

function Board(step: PourStep, { demo }: Shot<PourDemo, PourTarget>, aim: Aim<PourTarget>, still: boolean) {
  const unit = JUGS / Math.max(...step.caps)
  const trio = step.caps.length === 3, last = step.caps.length - 1
  const par = step.target === null ? null : solve(step.caps, step.caps.map(() => 0), step.target)?.length ?? null
  // The reveal for an impossible board: every amount the jugs can make, then the target that never comes up.
  const reach = amounts(...step.caps), d = gcdOf(step.caps)
  const pop = (k: number) => (still ? {} : { initial: { opacity: 0, scale: 0.6 }, animate: { opacity: 1, scale: 1 }, transition: { delay: 0.1 + k * 0.15 } })

  return (
    <div style={{ minHeight: 320 }}>
      <div className="flex min-h-10 items-center justify-between gap-2">
        {step.target !== null
          ? <div className="flex items-center gap-1.5">
              <div className="rounded-2xl bg-sun px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {step.target} L</div>
              {demo.glow && [0, 1, 2].map(k => (
                <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
                  <Icon name="star" size={20} />
                </motion.span>
              ))}
            </div>
          : <span />}
        {step.target !== null && (
          <div className="flex gap-3 text-sm font-extrabold text-muted">
            <span>Moves <b className="num font-display text-lg text-ink">{demo.moves}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{par ?? '?'}</b></span>
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-col gap-3">
        <div ref={aim('faucet')} className="mx-auto"><Station kind="faucet" active={demo.lifted !== null} nudge={0} onClick={() => {}} /></div>
        <div className={`relative flex items-end justify-center ${trio ? 'gap-3' : 'gap-8'}`} style={{ minHeight: JUGS + 12 }}>
          <div className="pointer-events-none absolute bottom-8 right-0"><Mascot mood={demo.pi} size={52} /></div>
          {step.caps.map((cap, i) => (
            <div key={i} className="flex flex-col items-center">
              <span ref={aim(`jug${i}` as PourTarget)} className="block">
                <Jug cap={cap} amount={demo.s[i]} unit={unit} width={trio ? 64 : 84} lifted={demo.lifted === i}
                  tilt={demo.pour === i ? ((demo.to ?? 1 - i) > i ? 24 : -24) : 0} glow={demo.glow && (trio || demo.s[i] === step.target)} pulse={false}
                  look={i === 0 ? 1 : i === last ? -1 : 0} flow={demo.pour === i ? 'out' : demo.pour !== null && demo.to === i ? 'in' : null}
                  end={demo.glow ? (demo.s[i] === step.target ? 'won' : 'cheer') : null} />
              </span>
              <span className="num mt-1 font-display text-xl font-bold leading-none">{demo.s[i]} L</span>
              <span className="text-xs font-bold text-muted">holds {step.caps[i]}</span>
            </div>
          ))}
        </div>
        {step.sink && <div ref={aim('sink')} className="mx-auto"><Station kind="sink" active={demo.lifted !== null} nudge={0} onClick={() => {}} /></div>}
        {step.cant && step.target !== null && (
          <div className="relative mx-auto min-h-14 w-full max-w-64">
            <AnimatePresence mode="wait" initial={false}>
              {demo.cant === 'idle'
                ? <motion.div key="btn" ref={aim('cant')} exit={{ opacity: 0, scale: 0.9 }} className="grid"><CantBtn onClick={() => {}} /></motion.div>
                : <motion.div key="why" initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {reach.map((v, k) => (
                        <motion.span key={v} {...pop(k)} className="num rounded-xl px-2.5 py-0.5 font-display font-semibold" style={{ background: '#22c49326' }}>{v}</motion.span>
                      ))}
                      <motion.span {...pop(reach.length)} className="num rounded-xl px-2.5 py-0.5 font-display font-semibold line-through"
                        style={{ background: '#ff6b6b26', border: '2px dashed #ff6b6b' }}>{step.target}</motion.span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-body">{step.caps[0]} and {step.caps[1]} only ever make {d === 2 ? 'even amounts' : `multiples of ${d}`}.</p>
                  </motion.div>}
            </AnimatePresence>
          </div>
        )}
      </div>
    </div>
  )
}
