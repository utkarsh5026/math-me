import { useEffect, useRef } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Icon } from './icons'
import { Sticker } from './PopPieces'
import { SIZE, SUM_SIZE, PopShow } from './popShow'
import { makeCanvas, paint, useShow } from './show/stage'
import type { Shot } from '../lib/howto'
import { familyOf } from '../lib/pop'
import { judge, POP_HOWTO, ruleById, type DemoBubble, type PopDemo, type PopStep, type PopTarget } from '../lib/popHowto'
import { useTheme } from '../lib/theme'

/** Pop's How to play: the steps in src/lib/popHowto.ts, played in a small tank by the game's own show. */
export default function PopHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<PopDemo, PopTarget, PopStep> title="Pop" steps={POP_HOWTO} board={Board} onClose={onClose} />
}

const TANK = 300
/** Where bubbles start and stop, by their middles, and where one that got away is out of sight. */
const LOW = TANK - 112, TOP = 26, OUT = -60
const yOf = (b: DemoBubble) => (b.y > 1 ? OUT : LOW - b.y * (LOW - TOP))
const fits = (d: PopDemo, b: DemoBubble) => judge(ruleById(d.rule), b.v).hit

/** Plays what changed between two moments of the script. From nothing (`null`), it plays the whole moment at once. */
export function follow(s: PopShow, was: PopDemo | null, d: PopDemo) {
  const rule = ruleById(d.rule), size = rule.kind === 'expr' ? SUM_SIZE : SIZE, left: number[] = []
  d.bubbles.forEach((b, i) => {
    const from = was?.bubbles[i], x = (b.x / 100) * s.w
    if (b.st !== 'wait' && (!from || from.st === 'wait')) s.rise({ id: i, text: judge(rule, b.v).text, golden: !!b.golden, size, x: b.x, rest: yOf(b), at: s.o.now(), dur: 1e9 }, { x, y: yOf(b) })
    else if (b.st === 'live' && from!.y !== b.y) s.pin(i, x, yOf(b))
  })
  d.bubbles.forEach((b, i) => {
    if (b.st === (was?.bubbles[i].st ?? 'live') || b.st === 'wait' || b.st === 'live') return
    if (b.st === 'pop') s.right(i, b.gain ?? 0, d.run)
    else if (b.st === 'bad') s.wrong(i, judge(rule, b.v).note)
    else if (b.st === 'fizz') left.push(i)
    else if (b.y > 1 && fits(d, b)) s.away(i, judge(rule, b.v).note)
    else s.gone(i)
  })
  // The misses only fizzle when the wave is over.
  if (left.length) s.end(left, d.hearts === 3 && !d.escaped)
}
const waiting = (d: PopDemo) => d.bubbles.every(b => b.st === 'wait')

/** The tank, playing: each tap the script makes is a real pop in the show. */
function Moving({ demo, dark }: { demo: PopDemo; dark: boolean }) {
  const show = useRef<PopShow | null>(null), was = useRef<PopDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const from = was.current
    was.current = demo
    // A loop starting over fills the tank again.
    if (!show.current || (waiting(demo) && from && !waiting(from))) { show.current = new PopShow({ h: TANK, dark, make: makeCanvas, now: () => performance.now() }); show.current.w = cv.current?.clientWidth || 340; show.current.stock(3); follow(show.current, null, demo); return }
    if (from !== demo) follow(show.current, from, demo)
  }, [demo, cv, dark])
  useEffect(() => { show.current?.setLook(dark, false) }, [dark])
  return <canvas ref={cv} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still({ demo, dark }: { demo: PopDemo; dark: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = new PopShow({ h: TANK, dark, calm: true, make: makeCanvas, now: () => 0 })
    s.w = cv.current?.clientWidth || 340; s.stock(3); follow(s, null, demo); paint(cv.current, s)
  }, [demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: PopStep, { demo, taps }: Shot<PopDemo, PopTarget>, aim: Aim<PopTarget>, still: boolean) {
  return <Tank step={step} demo={demo} taps={taps} aim={aim} still={still} />
}
function Tank({ step, demo: d, taps, aim, still }: { step: PopStep; demo: PopDemo; taps: number; aim: Aim<PopTarget>; still: boolean }) {
  const rule = ruleById(d.rule), dark = useTheme() === 'dark', calm = !!useReducedMotion() || still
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

      <div className="relative mt-2 overflow-hidden rounded-[28px] border-[3px] border-line" style={{ height: TANK }}>
        {calm ? <Still demo={d} dark={dark} /> : <Moving key={step.caption} demo={d} dark={dark} />}
        {/* Where the hand points. */}
        {d.bubbles.map((b, i) => <span key={i} ref={aim(`b${i}`)} className="absolute size-px" style={{ left: `${b.x}%`, top: yOf(b) }} />)}
        <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex items-end justify-center gap-1">
          <div className="shrink-0"><Mascot mood={d.pi} rest="focus" play={taps} size={52} /></div>
          <div className="min-w-0 pb-1"><Sticker k={d.rule} kicker={familyOf(rule).name}>{rule.label}</Sticker></div>
        </div>
      </div>
    </div>
  )
}
