import { AnimatePresence, motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Face, S, Sticker } from './PopPieces'
import { PALETTE, type Tone } from './ui'
import type { Shot } from '../lib/howto'
import { familyOf } from '../lib/pop'
import { judge, POP_HOWTO, ruleById, type DemoBubble, type PopDemo, type PopStep, type PopTarget } from '../lib/popHowto'

/** Pop's How to play: the steps in src/lib/popHowto.ts, drawn with the game's own bubbles and rule banner. */
export default function PopHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PopDemo, PopTarget, PopStep> title="Pop" steps={POP_HOWTO} board={Board} onClose={onClose} />
}

const TANK = 300
/** Where bubbles are born: just above the rule banner. */
const BORN = TANK - 112
const TOP = 26
const TONES: Tone[] = ['sky', 'pink', 'lime', 'lilac']

function Board(_step: PopStep, { demo: d, taps }: Shot<PopDemo, PopTarget>, aim: Aim<PopTarget>, still: boolean) {
  const rule = ruleById(d.rule)
  const sums = rule.kind === 'expr'
  return (
    <div style={{ minHeight: TANK + 48 }}>
      <div className="flex h-9 items-center justify-between gap-2">
        <div className="flex gap-0.5" role="img" aria-label={`${d.hearts} of 3 hearts left`}>
          {[0, 1, 2].map(i => (
            <motion.span key={i} initial={false} animate={i < d.hearts ? { scale: 1, opacity: 1 } : { scale: still ? 0.8 : [1.5, 0.8], opacity: 0.3 }}
              className={i < d.hearts ? 'text-coral' : 'text-lilac-d'}>
              <Icon name="heart" size={22} fill="currentColor" weight={0} />
            </motion.span>
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-sm font-extrabold">
          {d.run > 0 && (
            <span className="flex items-center gap-1 rounded-full bg-[light-dark(#ffe3d1,#3d2112)] px-3 py-1 text-[light-dark(#b8460c,#ffa76b)]">
              <Icon name="flame" size={15} />{d.run} in a row
            </span>
          )}
          <motion.span key={d.score} initial={still ? false : { scale: 1.25 }} animate={{ scale: 1 }} className="num rounded-full bg-card px-3 py-1 text-muted">{d.score}</motion.span>
        </div>
      </div>

      <div className="relative mt-2 overflow-hidden rounded-[28px] border-[3px] border-line bg-soft" style={{ height: TANK }}>
        <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex items-end justify-center gap-1">
          <div className="shrink-0"><Mascot mood={d.pi} rest="focus" play={taps} size={52} /></div>
          <div className="min-w-0 pb-1"><Sticker k={d.rule} kicker={familyOf(rule).name}>{rule.label}</Sticker></div>
        </div>

        {d.bubbles.map((b, i) => <Bubble key={i} b={b} i={i} size={sums ? 84 : S} text={judge(rule, b.v).text} note={judge(rule, b.v).note} aim={aim} still={still} />)}

        <AnimatePresence>
          {d.escaped && (
            <motion.span key={d.escaped} initial={still ? false : { y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
              className="num absolute inset-x-0 top-2 z-10 mx-auto w-fit whitespace-nowrap rounded-full bg-mint-l px-2.5 py-0.5 text-xs font-bold text-mint-d">
              {d.escaped}
            </motion.span>
          )}
        </AnimatePresence>
      </div>
    </div>
  )
}

function Bubble({ b, i, size, text, note, aim, still }: { b: DemoBubble; i: number; size: number; text: string; note: string; aim: Aim<PopTarget>; still: boolean }) {
  const tone: Tone = b.golden ? 'sun' : TONES[i % TONES.length]
  const top = BORN - b.y * (BORN - TOP) - size / 2
  const away = b.y > 1
  return (
    <motion.div className="absolute z-10" style={{ left: `${b.x}%`, marginLeft: -size / 2 }}
      initial={false} animate={{ top }} transition={still ? { duration: 0 } : { duration: away ? 0.9 : 1.1, ease: away ? 'easeIn' : 'easeOut' }}>
      <motion.div ref={aim(`b${i}`)} className="rounded-full"
        initial={false}
        animate={b.st === 'wait' || b.st === 'fizz' ? { scale: 0, opacity: 0 } : b.st === 'pop' ? { scale: 1.45, opacity: 0 }
          : b.st === 'bad' ? (still ? { scale: 1 } : { scale: 1, scaleX: [1, 1.3, 0.85, 1.08, 1], scaleY: [1, 0.75, 1.15, 0.95, 1] }) : { scale: 1, opacity: 1 }}
        transition={still ? { duration: 0 } : b.st === 'pop' ? { duration: 0.16 } : b.st === 'fizz' ? { duration: 0.22 } : b.st === 'bad' ? { duration: 0.35 } : { type: 'spring', stiffness: 400, damping: 15 }}>
        <Face n={text} t={tone} size={size} dim={b.st === 'bad'} golden={!!b.golden && b.st === 'live'} />
      </motion.div>
      {b.st === 'pop' && !still && Array.from({ length: 6 }, (_, k) => (
        <motion.span key={k} className="pointer-events-none absolute left-1/2 top-1/2 size-2.5 rounded-full" style={{ background: PALETTE[tone][1], margin: -5 }}
          initial={{ x: 0, y: 0, scale: 1 }} animate={{ x: Math.cos(k * 1.047) * 44, y: Math.sin(k * 1.047) * 44, scale: 0 }} transition={{ duration: 0.28, ease: 'easeOut' }} />
      ))}
      {b.st === 'pop' && b.gain !== undefined && (
        <motion.span className="num pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 text-2xl font-bold text-mint-d"
          initial={still ? false : { y: 0, opacity: 0 }} animate={still ? { y: -20, opacity: 1 } : { y: -34, opacity: [0, 1, 0] }} transition={{ duration: 0.6 }}>+{b.gain}</motion.span>
      )}
      {b.st === 'bad' && (
        <motion.span initial={still ? false : { opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
          className="num pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-card px-2 py-0.5 text-xs font-bold text-bad shadow-[0_2px_0_var(--color-side)]">
          {note}
        </motion.span>
      )}
    </motion.div>
  )
}
