import { AnimatePresence, motion } from 'motion/react'
import { berryCount, needOf, tally, wasted } from '../lib/borders'
import { BERRY, BLUE, CROWN, GREEN, LEAF, RED, SEEDS } from './bordersArt'
import { INK } from './chaserArt'
import { Card } from './ui'

/** Borders off the cake: the same fruit drawn flat, the race for areas, and the two cards that say why. */

function Fruit({ berry, sad, size = 30 }: { berry: boolean; sad?: boolean; size?: number }) {
  const [fill, edge] = berry ? RED : BLUE
  return (
    <svg viewBox="-28 -30 56 60" width={size} height={size} aria-hidden>
      {berry ? <><path d={BERRY} fill={fill} stroke={edge} strokeWidth={2.5} />{SEEDS.map(([x, y]) => <ellipse key={x} cx={x} cy={y} rx={1.5} ry={2.3} fill="#ffe0a8" />)}<path d={LEAF} fill={GREEN[0]} stroke={GREEN[1]} strokeWidth={2} strokeLinejoin="round" /></>
        : <><circle cy={2} r={24} fill={fill} stroke={edge} strokeWidth={2.5} /><path d={CROWN} fill={edge} /></>}
      {[-9, 9].map(x => <g key={x}><circle cx={x} r={5.6} fill="#fff" /><circle cx={x} cy={sad ? 1.5 : 0} r={3} fill={INK} /></g>)}
      <path d={sad ? 'M-5 13q5-5 10 0' : 'M-6 9q6 6 12 0'} fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" />
    </svg>
  )
}

/** The areas each side has: berries fill up from the left, and the ringed places are the ones they need. */
export function Race({ n, ours }: { n: number; ours: number }) {
  const need = needOf(n)
  return (
    <div className="flex gap-1" role="img" aria-label={`Berries have ${ours} of ${n} areas and need ${need}`}>
      {Array.from({ length: n }, (_, i) => {
        const mine = i < ours
        return (
          <span key={i} className={`grid size-8 place-items-center rounded-xl ${i < need ? 'outline-[3px] -outline-offset-1 outline-[#ff6f9f]' : ''}`} style={{ background: mine ? '#ffb4ce' : '#aedcff' }}>
            <AnimatePresence mode="popLayout" initial={false}>
              <motion.span key={String(mine)} initial={{ scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 520, damping: 17 }}><Fruit berry={mine} size={24} /></motion.span>
            </AnimatePresence>
          </span>
        )
      })}
    </div>
  )
}

const berries = (k: number) => `${k} ${k === 1 ? 'berry' : 'berries'}`
/** After a win: every area as a row, with the fruit that made no difference faded. */
export function Why({ votes, map }: { votes: readonly boolean[]; map: readonly number[] }) {
  const n = Math.sqrt(map.length), need = needOf(n), spare = wasted(votes, map)
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">Why the smaller team won</h2>
      <div className="mt-2 space-y-1.5">
        {tally(votes, map).sort((a, b) => b - a).map((b, i) => {
          const ours = b >= need, top = ours ? b : n - b
          return (
            <div key={i} className="flex items-center gap-1.5 rounded-2xl px-2 py-1" style={{ background: ours ? '#ffd9e5' : '#d5ecff' }}>
              {Array.from({ length: n }, (_, k) => <span key={k} className={k < need ? '' : 'opacity-35'}><Fruit berry={(k < top) === ours} sad={k >= top} /></span>)}
              <span className="num ml-auto pr-1 text-lg font-bold text-deep">{top}–{n - top}</span>
            </div>
          )
        })}
      </div>
      <p className="mt-3 font-semibold leading-relaxed text-body">An area only takes {need} to win. Every faded fruit made no difference: <b>{spare.blue}</b> blueberries, {spare.berries ? <>but only <b>{berries(spare.berries)}</b></> : 'but not one berry'}. The lines decide whose votes are wasted.</p>
    </Card>
  )
}

/** Why a cake can't be done: too few berries to go round. */
export function Short({ votes }: { votes: readonly boolean[] }) {
  const need = needOf(Math.sqrt(votes.length)), count = berryCount(votes)
  return <p className="mx-auto mt-2 max-w-[40ch] font-semibold leading-relaxed text-body">To win, berries need {need} areas. Each area takes {need} berries at the very least, because {need - 1} of {votes.length ** 0.5} is a loss. That makes {need} × {need} = <b>{need * need}</b>, and there are only <b>{count}</b>. However you move the lines, one area comes up short.</p>
}
