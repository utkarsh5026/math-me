import { motion, useReducedMotion } from 'motion/react'
import { HOLES, scoreLabel, totalLabel } from '../lib/pourGolf'

/**
 * Pour golf's drawn pieces, shared by the game (PourGolf.tsx) and its How to
 * play (GolfHowTo.tsx): the course map with nine flags, the fairway bar that
 * shows strokes against par, and the score colours.
 */

/** A hole's colour by strokes over par: mint at par, then sun, orange and coral. */
export const COLOR = (over: number) => (over === 0 ? '#22c493' : over === 1 ? '#ffc83d' : over === 2 ? '#ffa76b' : '#ff6b6b')
export const SIDE = (over: number) => (over === 0 ? '#138a66' : over === 1 ? '#d99a00' : over === 2 ? '#d6702e' : '#d64545')

const MAP_W = 360, MAP_H = 84
const FLAG = (i: number) => ({ x: 22 + i * 39.5, y: i % 2 ? 26 : 62 })
const ROUTE = Array.from({ length: HOLES }, (_, i) => FLAG(i)).reduce((d, p, i, a) => {
  if (!i) return `M ${p.x} ${p.y}`
  const q = a[i - 1], mx = (q.x + p.x) / 2
  return `${d} C ${mx} ${q.y} ${mx} ${p.y} ${p.x} ${p.y}`
}, '')

/**
 * The course: a fairway winding past nine flags. A played hole's flag takes
 * its score's colour, the current one waves, and the ball rolls to it.
 * `overs` is strokes over par per hole, null for a hole not played yet.
 */
export function CourseMap({ overs, current }: { overs: readonly (number | null)[]; current: number }) {
  const still = !!useReducedMotion(), ball = FLAG(Math.min(current, HOLES - 1))
  const sum = overs.reduce<number>((a, v) => a + (v ?? 0), 0), played = overs.filter(v => v !== null).length
  return (
    <div className="relative rounded-2xl border-2 border-line bg-card px-1 pt-1">
      <svg viewBox={`0 0 ${MAP_W} ${MAP_H + 8}`} className="block w-full" role="img"
        aria-label={`Course: ${played} of ${HOLES} holes played, ${totalLabel(sum)} so far`}>
        <path d={ROUTE} fill="none" stroke="#b8f28c" strokeWidth={20} strokeLinecap="round" opacity={0.55} />
        <path d={ROUTE} fill="none" stroke="#7cc24a" strokeWidth={2} strokeDasharray="2 7" strokeLinecap="round" />
        {overs.map((d, i) => {
          const p = FLAG(i), here = i === current && d === null
          return (
            <g key={i} transform={`translate(${p.x} ${p.y})`}>
              <ellipse cx={0} cy={2} rx={7} ry={3} fill="#2a1f5c" opacity={0.35} />
              <line x1={0} y1={2} x2={0} y2={-20} stroke="var(--color-ink)" strokeWidth={1.6} />
              <motion.path d="M0 -20 L13 -16 L0 -12 Z" fill={d === null ? (here ? '#7b61ff' : 'var(--color-line)') : COLOR(d)} stroke="var(--color-ink)" strokeWidth={0.8}
                initial={false} animate={here && !still ? { skewY: [0, -8, 0, 6, 0] } : { skewY: 0 }} transition={{ duration: 1.4, repeat: here && !still ? Infinity : 0 }}
                style={{ transformBox: 'fill-box', transformOrigin: 'left center' }} />
              {d !== null && !still && (
                <motion.circle key={`pop-${d}`} r={9} fill="none" stroke={COLOR(d)} strokeWidth={2}
                  initial={{ scale: 0.4, opacity: 1 }} animate={{ scale: 1.8, opacity: 0 }} transition={{ duration: 0.6 }} cx={6} cy={-16} />
              )}
              <text x={0} y={16} textAnchor="middle" fontSize={10} fontWeight={700} fontFamily="Fredoka,sans-serif" fill="var(--color-muted)">{i + 1}</text>
            </g>
          )
        })}
        <motion.circle r={4.6} fill="#fff" stroke="#2a1f5c" strokeWidth={1.4} initial={false}
          animate={{ cx: ball.x - 8, cy: ball.y }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 90, damping: 14 }} />
      </svg>
      <motion.div key={sum} initial={still ? false : { scale: 1.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }}
        className="num absolute right-2 top-1.5 rounded-xl bg-soft px-2 font-display text-sm font-bold text-ink">{totalLabel(sum)}</motion.div>
    </div>
  )
}

/** Strokes so far against the flag at par: the ball moves one notch a stroke, and past the flag it rolls into the rough. */
export function Fairway({ strokes, par }: { strokes: number; par: number }) {
  const still = !!useReducedMotion()
  const slots = Math.max(par + 3, strokes + 1), pos = (k: number) => `${(Math.min(k, slots) / slots) * 100}%`
  const d = strokes - par
  return (
    <div className="mt-3">
      <div className="relative h-5 rounded-full" style={{ background: `linear-gradient(90deg, #b8f28c 0%, #b8f28c ${pos(par)}, #ffc83d66 ${pos(par)}, #ffa76b66 100%)` }}>
        <span className="absolute -top-4 text-base" style={{ left: pos(par), transform: 'translateX(-30%)' }} aria-hidden>⛳</span>
        <motion.span className="absolute top-1/2 size-4 -translate-y-1/2 rounded-full border-2 bg-white" style={{ borderColor: '#2a1f5c', marginLeft: -8 }}
          initial={false} animate={{ left: pos(strokes) }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 22 }} />
      </div>
      <p className="mt-1 text-center text-sm font-bold text-muted">
        {d < 0 ? `${-d} ${-d === 1 ? 'stroke' : 'strokes'} to par` : d === 0 ? 'On par: the next one should hole out' : `${totalLabel(d)}: in the rough`}
      </p>
    </div>
  )
}

/** The hole-out picture: the ball drops past the flag into the cup. */
export function Cup({ over, size = 1 }: { over: number; size?: number }) {
  const still = !!useReducedMotion()
  return (
    <div className="relative" style={{ height: 96 * size, width: 112 * size }}>
      <div className="absolute left-0 top-0" style={{ width: 112, height: 96, transform: `scale(${size})`, transformOrigin: 'top left' }}>
        <span className="absolute bottom-2 left-1/2 h-4 w-16 -translate-x-1/2 rounded-[50%]" style={{ background: '#2a1f5c' }} />
        <span className="absolute bottom-5 left-1/2 h-16 w-0.5 bg-ink" style={{ marginLeft: 14 }} />
        <motion.span className="absolute bottom-[4.6rem] block h-5 w-7 origin-left" style={{ left: 'calc(50% + 15px)', background: COLOR(over), clipPath: 'polygon(0 0, 100% 50%, 0 100%)' }}
          animate={still ? undefined : { scaleX: [1, 0.8, 1] }} transition={{ duration: 0.8, repeat: Infinity }} />
        <motion.span className="absolute left-1/2 size-5 -translate-x-1/2 rounded-full border-2 bg-white" style={{ borderColor: '#2a1f5c' }}
          initial={still ? { bottom: 8, opacity: 0.4 } : { bottom: 90, x: -40, opacity: 1 }}
          animate={still ? { bottom: 8 } : { bottom: [90, 30, 14, 8], x: [-40, -12, -4, 0], opacity: [1, 1, 1, 0.25], scale: [1, 1, 0.9, 0.7] }}
          transition={{ duration: 0.55, times: [0, 0.6, 0.85, 1], ease: 'easeIn' }} />
      </div>
    </div>
  )
}

/** The hole's score, stamped in: "Par!" or "Bogey · +1". */
export function ScoreStamp({ over, delay = 0.45 }: { over: number; delay?: number }) {
  const still = !!useReducedMotion()
  return (
    <motion.div initial={still ? false : { scale: 0.4, rotate: -8, opacity: 0 }} animate={{ scale: 1, rotate: -3, opacity: 1 }}
      transition={{ delay, type: 'spring', stiffness: 500, damping: 14 }}
      className="rounded-2xl px-4 py-1.5 font-display text-2xl font-bold text-deep" style={{ background: COLOR(over), boxShadow: `0 5px 0 ${SIDE(over)}` }}>
      {over === 0 ? 'Par!' : `${scoreLabel(over)}${over <= 3 ? ` · +${over}` : ''}`}
    </motion.div>
  )
}
