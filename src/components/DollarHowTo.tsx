import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { CantBtn } from './PuzzleKit'
import Mascot from './Mascot'
import { Icon } from './icons'
import { CoinFlight, Dweller, Lines, MoneySum, moodOf, type Mood } from './DollarPieces'
import { adjacency, layout, solve, starsFor } from '../lib/dollar'
import type { Shot } from '../lib/howto'
import { DOLLAR_HOWTO, type DollarDemo, type DollarStep, type DollarTarget } from '../lib/dollarHowto'

/** The Dollar Game's How to play: the steps in src/lib/dollarHowto.ts, drawn with the game's own villagers, lines and coins. */
export default function DollarHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<DollarDemo, DollarTarget, DollarStep> title="Dollar Game" steps={DOLLAR_HOWTO} board={Board} onClose={onClose} />
}

/** A four-villager village only needs this much of the game's drawing box (hats at the top, money tags at the bottom). */
const TOP = -1, H = 90
/** The box the hand aims at around each villager, in drawing units. */
const AIM = 24
const noop = () => {}

function Board(step: DollarStep, { demo: d }: Shot<DollarDemo, DollarTarget>, aim: Aim<DollarTarget>, still: boolean) {
  const n = d.money.length, pts = layout(n), adj = adjacency(n, step.edges)
  const par = step.goal ? solve(step.start.money, adj)?.par ?? null : null
  // While the coins fly, the neighbours still show what they had: their amounts tick up as the coins land, as in the game.
  const shown = d.money.map((m, v) => (d.give !== null && adj[d.give].includes(v) ? m - 1 : m))
  const stars = d.end === 'won' ? starsFor(d.taps, par, false) : 0

  return (
    <div style={{ minHeight: 380 }}>
      <div className="flex min-h-11 items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Mascot mood={d.pi} size={42} />
          {Array.from({ length: stars }, (_, k) => (
            <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
              <Icon name="star" size={20} />
            </motion.span>
          ))}
        </div>
        {step.goal && (
          <div className="flex gap-3 text-sm font-extrabold text-muted">
            <span>Taps <b className="num font-display text-lg text-ink">{d.taps}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{par ?? '–'}</b></span>
          </div>
        )}
      </div>

      <div className="relative mx-auto mt-1 w-full max-w-[250px]">
        <svg viewBox={`0 ${TOP} 100 ${H}`} className="block h-auto w-full overflow-visible" aria-hidden>
          <Lines pts={pts} edges={step.edges} />
          {!still && d.give !== null && adj[d.give].map((u, i) => <CoinFlight key={`${d.taps}-${u}`} a={pts[d.give!]} b={pts[u]} i={i} />)}
          {pts.map(([x, y], v) => {
            const m = shown[v], sad = m < 0
            const md: Mood = d.end === 'won' ? 'win' : d.end === 'cant' ? 'gloom' : d.give === v ? 'give' : moodOf(m)
            // Eyes as in the game: everyone watches the giver, and those in debt eye their richest neighbour.
            const target = d.give !== null && d.give !== v ? d.give : d.give === v ? null : sad ? adj[v].reduce((a, u) => (shown[u] > shown[a] ? u : a), adj[v][0]) : null
            const gx = target === null ? 0 : pts[target][0] - x, gy = target === null ? 0 : pts[target][1] - y
            const len = Math.hypot(gx, gy) || 1
            return <Dweller key={v} v={v} x={x} y={y} money={m} mood={md} blink={false} px={(gx / len) * 0.75} py={(gy / len) * 0.6}
              bounce={d.give === v ? d.taps : 0} nudge={false} reduce={still} settled={d.end !== null} onPress={noop} />
          })}
        </svg>
        {pts.map(([x, y], v) => (
          <span key={v} ref={aim(`v${v}`)} className="pointer-events-none absolute block -translate-x-1/2 -translate-y-1/2"
            style={{ left: `${x}%`, top: `${((y - TOP) / H) * 100}%`, width: `${AIM}%`, height: `${(AIM / H) * 100}%` }} />
        ))}
      </div>

      {step.cant && (
        <div className="relative mx-auto mt-2 min-h-24 w-full">
          <AnimatePresence mode="wait" initial={false}>
            {d.end !== 'cant'
              ? <motion.div key="btn" ref={aim('cant')} exit={{ opacity: 0, scale: 0.9 }} className="mx-auto grid max-w-64"><CantBtn onClick={noop} /></motion.div>
              : <motion.div key="why" initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="-mt-3 text-center">
                  <MoneySum money={d.money} still={still} />
                  <p className="mt-1 text-sm font-bold text-body">Taps never change the total, so someone stays in debt.</p>
                </motion.div>}
          </AnimatePresence>
        </div>
      )}
    </div>
  )
}
