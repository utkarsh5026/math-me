import { useEffect, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import Mascot from './Mascot'
import { Critter, PATH_LABEL, TiltIcon } from './BalancePieces'
import { LEVEL, OUTS, planEnds, sides, type Level, type Out, type PlanNode } from '../lib/balance'
import { sfx } from '../lib/sound'

/**
 * Balance's plan tree (hooks balance-3), shown under the win screen's tiles:
 * the player's plan, whatever Pi did. The weighings fill in row by row from
 * the top, three results under each, and every branch ends in one coin. The
 * player's own weighings and the path Pi chose are solid violet; the coach's
 * plan for the results Pi didn't show is dashed lilac. The caught coin pops
 * last. Tap a weighing or a coin to read it. The tree is built by `planTree`
 * in src/lib/balance.ts.
 */

const VIOLET = '#7b61ff', LILAC = '#c9b8ff', CORAL = '#ff6b6b'
/** The layout's own coordinates; it stretches to the card's width. */
const W = 320
const START = 0.7, ROW = 0.45

/** Where a node sits among the 3^depth slots of its row, from its path (L, E, R). */
const slot = (id: string) => [...id.slice(1)].reduce((i, ch) => i * 3 + (ch === 'L' ? 0 : ch === 'E' ? 1 : 2), 0)

export default function BalancePlan({ root, level }: { root: PlanNode; level: Level }) {
  const reduce = useReducedMotion()
  const { weighs, either, suspects } = LEVEL[level]
  const [picked, setPicked] = useState<PlanNode | null>(null)
  // With 3 weighings the last row would be 27 coins across, too tight for a phone,
  // so each weighing in the third row gets its three coins stacked under it.
  const stack = weighs === 3
  const rowH = stack ? 62 : 80
  const H = stack ? rowH * 2 + 40 + 3 * 28 : 20 + weighs * rowH + 20
  const x = (n: PlanNode) => {
    if (stack && n.depth === 3) return ((slot(n.id.slice(0, -1)) + 0.5) / 9) * W
    return ((slot(n.id) + 0.5) / 3 ** n.depth) * W
  }
  const y = (n: PlanNode) => (stack && n.depth === 3 ? rowH * 2 + 48 + 28 * 'LER'.indexOf(n.id.slice(-1)) : 20 + n.depth * rowH)
  const all: PlanNode[] = []
  const walk = (n: PlanNode) => { all.push(n); if (n.kids) OUTS.forEach(o => walk(n.kids![o])) }
  walk(root)
  const ends = planEnds(root)
  const caught = ends.find(e => e.mine)
  const lost = ends.some(e => e.lost)
  const at = (d: number) => (reduce ? 0 : START + d * ROW)
  const coin = stack ? 22 : 28

  // A clink as each row lands, then a boing as your coin pops.
  useEffect(() => {
    if (reduce) return
    const ts = Array.from({ length: weighs + 1 }, (_, d) => window.setTimeout(() => sfx.clink(), at(d) * 1000))
    ts.push(window.setTimeout(() => sfx.boing(), (at(weighs) + 0.5) * 1000))
    return () => ts.forEach(clearTimeout)
  }, [reduce, weighs])

  const tag = (c: number) => (c >= suspects ? 'R' : `${c + 1}`)
  const caseText = (n: PlanNode) => (n.hyps.length === 0 ? 'No coin can give these results.'
    : n.lost ? `${n.hyps.length} possibilities left that the weighings left can't always split: Pi could have won here.`
    : `Coin ${n.hyps[0].c + 1}${either ? `, ${n.hyps[0].d === 1 ? 'heavy' : 'light'}` : ''}.`)
  const caption = (n: PlanNode) => {
    if (!n.place) return caseText(n)
    const { L, R } = sides(n.place)
    return `${n.mine ? 'Your weighing' : "Coach's weighing"}: ${L.map(tag).join(' ')} v ${R.map(tag).join(' ')}, with ${n.hyps.length} ${either ? 'possibilities' : 'suspects'} still in play.`
  }
  const pick = (n: PlanNode) => { setPicked(n); sfx.tap() }
  const way = (n: PlanNode) => OUTS.find(o => n.kids && n.kids[o].mine) as Out | undefined

  return (
    <motion.div initial={reduce ? false : { y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: reduce ? 0 : 0.5, type: 'spring', stiffness: 400, damping: 26 }}
      className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
      <div className="flex items-center gap-3">
        <Mascot mood="dizzy" size={48} />
        <div>
          <div className="text-xs font-extrabold tracking-widest text-lilac-d">YOUR PLAN, WHATEVER PI DID</div>
          <div className="text-sm font-bold text-body">
            {lost ? 'You got there, but one branch could have beaten you.' : `${ends.filter(e => e.hyps.length === 1).length} endings, each one coin${either ? ' and a direction' : ''}.`}
          </div>
        </div>
      </div>

      <div className="relative mx-auto mt-3 w-full max-w-[340px]" style={{ height: H }}>
        <svg className="absolute inset-0 h-full w-full" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true">
          {all.filter(n => n.kids).flatMap(n => OUTS.map(o => {
            const k = n.kids![o], down = stack && k.depth === 3
            const x1 = x(n), y1 = y(n) + 13, x2 = x(k), y2 = down ? rowH * 2 + 34 : y(k) - 14
            return (
              <motion.path key={k.id} d={down ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`}
                fill="none" stroke={k.mine ? VIOLET : LILAC} strokeWidth={k.mine ? 4 : 2} strokeLinecap="round" strokeDasharray={k.mine ? undefined : '4 5'}
                vectorEffect="non-scaling-stroke"
                initial={reduce ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: k.hyps.length ? 1 : 0.35 }}
                transition={{ delay: at(n.depth) + 0.1, duration: 0.4 }} />
            )
          }))}
        </svg>
        {all.map(n => {
          const style = { left: `${(x(n) / W) * 100}%`, top: y(n) }
          if (n.place) {
            const out = way(n)
            return (
              <motion.button key={n.id} type="button" onClick={() => pick(n)} style={{ ...style, background: n.mine ? VIOLET : 'var(--color-card)', color: n.mine ? '#fff' : 'var(--color-violet)', outline: n.mine ? undefined : `2px dashed ${LILAC}` }}
                initial={reduce ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.9 }}
                transition={{ delay: at(n.depth), type: 'spring', stiffness: 500, damping: 20 }}
                className={`absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-xl shadow-[0_3px_0_var(--color-side)] ${n.depth === 0 ? 'px-2 py-1' : 'px-1 py-0.5'} ${picked === n ? 'ring-2 ring-sun' : ''}`}
                aria-label={`${caption(n)}${out !== undefined ? ` Pi showed ${PATH_LABEL[out]}.` : ''}`}>
                <TiltIcon out={out ?? 0} size={n.depth === 0 ? 30 : 20} />
              </motion.button>
            )
          }
          const mineEnd = n === caught
          return (
            <motion.button key={n.id} type="button" onClick={() => pick(n)} style={style} aria-label={caseText(n)}
              className="absolute -translate-x-1/2 -translate-y-1/2"
              initial={reduce ? false : { y: -14, opacity: 0, scale: 0.4 }}
              animate={{ y: 0, opacity: 1, scale: mineEnd && !reduce ? [1, 1.35, 1] : 1 }}
              transition={{ delay: at(n.depth) + (mineEnd ? 0.5 : 0), type: 'spring', stiffness: 520, damping: 16 }}>
              {n.lost ? (
                <span className="grid place-items-center rounded-full font-display font-black text-white shadow-[0_2px_0_rgba(0,0,0,.15)]" style={{ width: coin, height: coin, background: CORAL }}>!</span>
              ) : n.hyps.length === 0 ? (
                <span className="grid place-items-center font-black text-muted" style={{ width: coin, height: coin }}>–</span>
              ) : (
                <span className="relative inline-block">
                  <Critter label={n.hyps[0].c + 1} size={coin} ring={mineEnd || picked === n ? VIOLET : undefined} />
                  {either && <span className="pointer-events-none absolute -right-1 -top-1.5 text-[11px] font-black" style={{ color: n.hyps[0].d === 1 ? '#d6702e' : '#2b8fd6' }}>{n.hyps[0].d === 1 ? '↑' : '↓'}</span>}
                </span>
              )}
            </motion.button>
          )
        })}
      </div>

      <div className="mt-3 flex flex-wrap justify-center gap-3 text-[11px] font-extrabold text-muted">
        <span className="flex items-center gap-1"><span className="h-1 w-5 rounded-full" style={{ background: VIOLET }} />Your weighings</span>
        <span className="flex items-center gap-1"><span className="w-5 border-t-2 border-dashed" style={{ borderColor: LILAC }} />Coach's plan</span>
        {lost && <span className="flex items-center gap-1"><span className="size-3 rounded-full" style={{ background: CORAL }} />Pi could have won</span>}
      </div>
      <p className="mt-2 min-h-10 rounded-2xl bg-soft px-3 py-2 text-center text-sm font-bold" aria-live="polite">
        {picked ? caption(picked) : <span className="text-muted">Tap a weighing or a coin to read it.</span>}
      </p>
    </motion.div>
  )
}
