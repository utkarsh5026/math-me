import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { Jug, Station } from './PourPieces'
import { CourseMap, Cup, Fairway, ScoreStamp } from './GolfPieces'
import { par } from '../lib/pour'
import { holeScore, HOLES, totalLabel } from '../lib/pourGolf'
import type { Shot } from '../lib/howto'
import { GOLF_HOWTO, type GolfDemo, type GolfStep, type GolfTarget } from '../lib/pourGolfHowto'

/** Pour golf's How to play: the steps in src/lib/pourGolfHowto.ts, drawn with the game's own jugs, fairway and course map. */
export default function GolfHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<GolfDemo, GolfTarget, GolfStep> title="Pour golf" steps={GOLF_HOWTO} board={Board} onClose={onClose} />
}

const JUGS = 104

function Board(step: GolfStep, { demo }: Shot<GolfDemo, GolfTarget>, aim: Aim<GolfTarget>, still: boolean) {
  if (step.kind === 'course') {
    const overs = Array.from({ length: HOLES }, (_, i) => demo.card[i] ?? null)
    const sum = demo.card.reduce((a, v) => a + v, 0)
    return (
      <div className="flex flex-col items-center" style={{ minHeight: 300 }}>
        <div className="w-full"><CourseMap overs={overs} current={Math.min(demo.card.length, HOLES - 1)} /></div>
        <div className="mt-4 grid min-h-24 place-items-center">
          {demo.done
            ? <motion.div initial={still ? false : { scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 14 }} className="text-center">
                <div className="text-xs font-extrabold tracking-wide text-muted">TODAY'S ROUND</div>
                <div className="num font-display text-5xl font-bold text-ink">{totalLabel(sum)}</div>
                <div className="text-sm font-bold text-muted">{sum === 0 ? 'Par on every hole' : `${sum} over par in all`}</div>
              </motion.div>
            : <span ref={aim('next')} className="inline-block"><Btn tone="mint" className="min-w-44" onClick={() => {}}>See your card</Btn></span>}
        </div>
      </div>
    )
  }

  const p = par([...step.caps, step.target])!
  const unit = JUGS / Math.max(...step.caps), over = holeScore(demo.strokes, p)
  return (
    <div className="relative" style={{ minHeight: 330 }}>
      <div className="flex min-h-10 items-center justify-between gap-2">
        <div className="rounded-2xl bg-sun px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {step.target} L</div>
        <div className="flex gap-3 text-sm font-extrabold text-muted">
          <span>Strokes <b className="num font-display text-lg text-ink">{demo.strokes}</b></span>
          <span>Par <b className="num font-display text-lg text-ink">{p}</b></span>
        </div>
      </div>
      <Fairway strokes={demo.strokes} par={p} />
      <div className="mt-2 flex flex-col gap-2">
        <div ref={aim('faucet')} className="mx-auto"><Station kind="faucet" active={demo.lifted !== null} nudge={0} onClick={() => {}} /></div>
        <div className="flex items-end justify-center gap-8" style={{ minHeight: JUGS + 12 }}>
          {step.caps.map((cap, i) => (
            <div key={i} className="flex flex-col items-center">
              <span ref={aim(`jug${i}` as GolfTarget)} className="block">
                <Jug cap={cap} amount={demo.s[i]} unit={unit} width={78} lifted={demo.lifted === i} tilt={demo.pour === i ? (i === 0 ? 24 : -24) : 0}
                  glow={demo.holed && demo.s[i] === step.target} pulse={false} look={i === 0 ? 1 : -1}
                  flow={demo.pour === i ? 'out' : demo.pour !== null ? 'in' : null} end={demo.holed ? (demo.s[i] === step.target ? 'won' : 'cheer') : null} />
              </span>
              <span className="num mt-1 font-display text-xl font-bold leading-none">{demo.s[i]} L</span>
              <span className="text-xs font-bold text-muted">holds {cap}</span>
            </div>
          ))}
        </div>
      </div>
      {demo.holed && (
        <motion.div initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }}
          className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl" style={{ background: 'color-mix(in srgb, var(--color-card) 90%, transparent)' }}>
          <Cup over={over} />
          <ScoreStamp over={over} />
          <p className="mt-2 font-semibold text-muted">{demo.strokes} strokes · par {p}</p>
        </motion.div>
      )}
    </div>
  )
}
