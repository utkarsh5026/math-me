import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { Critter, PathCard, PICK, PutHere, Seesaw, SeesawEnd, Tray, TraySpot, WRONG } from './BalancePieces'
import type { Shot } from '../lib/howto'
import { canWeigh, OUTS, sides, splitOf, suspectsOf, type Hyp, type Side } from '../lib/balance'
import { BALANCE_HOWTO, DECIDE_MS, type BalanceDemo, type BalanceStep, type BalanceTarget } from '../lib/balanceHowto'

/** Balance's How to play: the steps in src/lib/balanceHowto.ts, drawn with the game's own coin critters, seesaw, tray and paths. */
export default function BalanceHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<BalanceDemo, BalanceTarget, BalanceStep> title="Balance" steps={BALANCE_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}
/** Every demo fake is heavier, so a path counts suspects, as the game does on Easy. */
const count = (hs: readonly Hyp[]) => suspectsOf(hs).length

function Board(step: BalanceStep, { demo: d }: Shot<BalanceDemo, BalanceTarget>, aim: Aim<BalanceTarget>, still: boolean) {
  const id = BALANCE_HOWTO.indexOf(step)
  const { L, R } = sides(d.place)
  const accusing = d.phase === 'accuse'
  const ready = d.phase === 'weigh' && !d.deciding && canWeigh(d.place)
  const split = splitOf(d.hyps, d.place)
  const most = Math.max(...OUTS.map(o => count(split[o])))
  const whole = Math.max(1, count(d.hyps))
  // As in the game: before a weighing the seesaw leans toward the end with more coins, after it shows the result.
  const lean = Math.max(-10, Math.min(10, (L.length - R.length) * 3))
  const angle = d.deciding ? 0 : d.tilt !== 0 ? d.tilt * -12 : -lean
  const showPaths = d.phase === 'weigh' || (accusing && d.chosen !== null)
  const target = d.sel !== null && d.phase === 'weigh'

  const coin = (c: number, size: number, dim = false) => (
    <motion.span key={c} ref={aim(`c${c}`)} layoutId={still ? undefined : `balance-howto-${id}-${c}`} className="relative block"
      initial={false} animate={{ y: d.sel === c ? -6 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }}>
      <Critter label={c + 1} size={size} dim={dim} ring={d.sel === c || d.picked === c ? PICK : d.reveal === c ? WRONG : undefined} />
    </motion.span>
  )
  const end = (side: Side) => {
    const here = target && d.place[d.sel!] !== side
    return (
      <SeesawEnd ref={aim(side)} side={side} n={(side === 'L' ? L : R).length} here={here} still={still}>
        {(side === 'L' ? L : R).map(c => coin(c, 28))}
        {here && <PutHere label={`Put ${d.sel! + 1} here`} />}
      </SeesawEnd>
    )
  }

  return (
    <div style={{ minHeight: 484 }} className="flex flex-col">
      <div className="flex items-center gap-2">
        <motion.div animate={d.deciding && !still ? { rotate: [0, -6, 6, 0] } : { rotate: 0 }} transition={{ duration: 0.6, repeat: d.deciding && !still ? Infinity : 0 }}>
          <Mascot mood={d.pi} size={44} />
        </motion.div>
        <div className="min-h-14 flex-1 rounded-2xl bg-soft px-3 py-2 text-sm font-bold">{d.say}</div>
      </div>

      {/* The seesaw's top strip stays clear even when it tilts, so it may tuck under Pi's line. */}
      <div className="-mt-6">
        <Seesaw angle={angle} deciding={d.deciding && !still} decideMs={DECIDE_MS}>{end('L')}{end('R')}</Seesaw>
      </div>

      <Tray hot={false}>
        {Array.from({ length: step.coins }, (_, c) => d.place[c] !== null ? <TraySpot key={c} /> : (
          <div key={c} className="relative">{coin(c, 34, !d.hyps.some(h => h.c === c) && !accusing)}</div>
        ))}
      </Tray>

      <div className="mt-2 min-h-[124px]">
        {showPaths && (
          <div className="grid grid-cols-3 gap-2">
            {OUTS.map(o => {
              const k = ready || d.deciding ? count(split[o]) : null
              return <PathCard key={o} out={o} k={k} whole={whole} isMost={k !== null && k === most && most > 0} hit={d.chosen === o && !d.deciding} still={still} />
            })}
          </div>
        )}
      </div>

      <div className="mt-auto flex min-h-[52px] gap-3 pt-3">
        {d.phase === 'weigh' && <>
          <span ref={aim('know')} className="grid flex-1"><Btn tone="white" depth={5} className="px-3 text-base" disabled={d.deciding} onClick={noop}>I know the fake</Btn></span>
          <span ref={aim('weigh')} className="grid flex-1"><Btn tone="violet" depth={5} className="px-3 text-base" disabled={!ready} onClick={noop}>Weigh ({d.left} left)</Btn></span>
        </>}
        {accusing && d.picked !== null && (
          <span ref={aim('name')} className="mx-auto grid"><Btn tone="orange" depth={5} className="px-4 text-base" onClick={noop}>Coin {d.picked + 1} is the fake</Btn></span>
        )}
        {d.phase === 'lost' && <span className="mx-auto grid"><Btn onClick={noop}>Rematch</Btn></span>}
      </div>
    </div>
  )
}
