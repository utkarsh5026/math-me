import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { Card, PALETTE } from './ui'
import { roads, type Ask, type Left, type Twist } from '../lib/onelie'
import { sfx } from '../lib/sound'

/**
 * One Lie's reveal after a win, in the Roads look: every question with the
 * answer Pi gave beside the one it didn't, and what each would have left. A
 * question that used one up for nothing is marked, so a win over par shows
 * where the extra question went. The rows land one by one when the card
 * scrolls into view.
 */
const left = ({ numbers, toGo }: Left) => (numbers > 1 ? `${numbers} left, ${toGo} to go` : numbers ? 'Cornered' : 'Nothing fits')
const STEP_S = 0.14

export default function OneLieRoads({ N, log, twist, par }: { N: number; log: readonly Ask[]; twist: Twist; par: number }) {
  const rows = roads(N, log, twist), still = !!useReducedMotion(), extra = log.length - par
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const land = () => { if (!still) timers.current = rows.map((_, i) => window.setTimeout(() => sfx.plink(i), (0.1 + i * STEP_S) * 1000)) }
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">The road Pi took</h2>
      <p className="mb-3 mt-1 font-semibold leading-relaxed text-body">
        Pi always gave the answer that kept you asking longer. {extra ? `${extra === 1 ? 'One question' : `${extra} questions`} could have been split better, and that is the gap to par.` : 'No question was wasted, so there was nowhere left to dodge.'}
      </p>
      <motion.ol className="grid gap-2.5" initial={still ? false : 'off'} whileInView="on" viewport={{ once: true, amount: 0.15 }} onViewportEnter={land}>
        {rows.map((r, i) => (
          <motion.li key={i} variants={{ off: { opacity: 0, y: -12 }, on: { opacity: 1, y: 0, transition: { type: 'spring', stiffness: 500, damping: 22, delay: 0.1 + i * STEP_S } } }}>
            <div className="mb-1 flex items-center gap-2 text-sm font-bold text-muted">
              Question {i + 1}: {r.asked === 1 ? 'one number' : `${r.asked} numbers`}
              {r.cost && <span className="rounded-lg px-2 py-0.5" style={{ background: PALETTE.sun[0], color: PALETTE.sun[2] }}>Cost you one</span>}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[true, false].map(yes => {
                const took = yes === r.yes, [face, side, ink] = PALETTE[yes ? 'mint' : 'orange']
                return (
                  <div key={String(yes)} className={`rounded-xl px-3 py-1.5 ${took ? '' : 'border-2 border-dashed border-line text-muted'}`} style={took ? { background: face, color: ink, boxShadow: `0 3px 0 ${side}` } : undefined}>
                    <div className="font-display font-bold leading-tight">{yes ? 'Yes' : 'No'}{took ? ' · Pi said' : ''}</div>
                    <div className="num text-sm font-bold">{left(took ? r.took : r.other)}</div>
                  </div>
                )
              })}
            </div>
          </motion.li>
        ))}
      </motion.ol>
    </Card>
  )
}
