import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { KINDS, type Kind } from '../lib/chaser'
import { isMeeting, met, passed, TRAIL } from '../lib/chaserTrail'
import { drawMonster, LOOKS, type Mood } from './chaserArt'

/** Chaser's trail along the top: who you got past, who is after you now, and who is still to come. Nothing here is a button; the game picks. */

/** A monster's face, painted once per look and theme-free, so the row costs nothing while you play. */
function Face({ kind, mood }: { kind: Kind; mood: Mood }) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = cv.current?.getContext('2d')
    if (!c) return
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 132, 132); c.translate(66, 120)
    drawMonster(c, kind, { mood, look: { x: 0, y: 0 }, t: 0, kick: 0, up: 0, swing: 0, spin: 0, air: 0 })
  }, [kind, mood])
  return <canvas ref={cv} width={132} height={132} className="block size-11" aria-hidden />
}

export default function ChaserTrail({ at, kind }: { at: number; kind: Kind }) {
  const calm = !!useReducedMotion(), known = KINDS.filter(k => met(at, k)).length
  return (
    <div role="img" aria-label={`The trail: ${LOOKS[kind].name} is after you. ${known} of ${KINDS.length} monsters met, ${Math.min(at, TRAIL.length)} of ${TRAIL.length} boards escaped.`}
      className="mb-3 grid grid-cols-5 rounded-3xl bg-card px-2 py-2 shadow-[0_5px_0_var(--color-side)]">
      {KINDS.map(k => {
        const here = k === kind, seen = met(at, k), done = passed(at, k)
        return (
          <div key={k} className="grid justify-items-center gap-1">
            <motion.div initial={false} animate={{ scale: here ? 1.15 : 0.88 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }} className="relative">
              {/* Someone new pops out of their own shadow. */}
              <motion.div key={`${seen}`} initial={here && isMeeting(at) && !calm ? { scale: 0, rotate: -25 } : false} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 12, delay: 0.15 }}
                className={seen ? '' : 'opacity-20 brightness-0 dark:invert'}><Face kind={k} mood={!seen ? 'sleep' : here ? 'hunt' : done === 4 ? 'dizzy' : 'cross'} /></motion.div>
              {!seen && <span className="absolute inset-0 grid place-items-center font-display text-xl font-bold text-muted">?</span>}
            </motion.div>
            <div className="flex h-2.5 items-center gap-1">
              {[0, 1, 2, 3].map(i => <span key={i} className={`rounded-full ${i === 3 ? 'size-2.5' : 'size-1.5'} ${i < done ? (i === 3 ? 'bg-sun' : 'bg-mint') : 'bg-line'}`} />)}
            </div>
          </div>
        )
      })}
    </div>
  )
}
