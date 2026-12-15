import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import Mascot, { type Mood } from '../components/Mascot'
import { Icon } from '../components/icons'
import { Jug, Station } from '../pages/Pour'
import type { Pair } from '../lib/pour'

/**
 * Prototype: a "show, don't tell" How to play for Pour.
 *
 * Instead of a paragraph of rules, each step is a tiny live board built from
 * the real game pieces (Pour's Jug and Station) that plays itself on a loop,
 * with a ghost hand doing the taps, plus one short caption. Swipe, use the
 * arrows or the buttons to move between steps. With reduced motion each step
 * shows a single still frame.
 *
 * Fake data only: nothing here writes to storage or awards anything. The
 * demo is silent on purpose, so a looping demo never nags.
 */

type Target = 'jug0' | 'jug1' | 'faucet' | 'sink' | 'cant'

/** What the mini board shows at one moment of a demo. */
type Demo = {
  s: Pair
  lifted: 0 | 1 | null
  pour: 0 | 1 | null
  moves: number
  glow: boolean
  pi: Mood
  cant: 'idle' | 'right'
}

/** One beat of a demo: move the hand, tap, change the board, then wait `ms`. */
type Frame = { hand?: Target | null; tap?: true; set?: Partial<Demo>; ms: number }

type Step = {
  caps: Pair
  target: number | null
  caption: string
  sub: ReactNode
  frames: Frame[]
  /** The single frame shown with reduced motion. */
  still: Partial<Demo> & { hand?: Target }
  sink?: boolean
  cant?: boolean
}

const START: Demo = { s: [0, 0], lifted: null, pour: null, moves: 0, glow: false, pi: 'idle', cant: 'idle' }

/** Glide the hand to a target, then tap it. A change of `s` counts as a move. */
const tapOn = (t: Target, set: Partial<Demo>, glide = 650): Frame[] => [{ hand: t, ms: glide }, { tap: true, set, ms: 600 }]
/** A pour: tap the jug that lands the water, tilt, then stand it back up. */
const pourInto = (t: Target, from: 0 | 1, s: Pair, extra: Partial<Demo> = {}): Frame[] => [
  { hand: t, ms: 650 }, { tap: true, set: { s, lifted: null, pour: from, ...extra }, ms: 500 }, { set: { pour: null }, ms: 400 },
]

const STEPS: Step[] = [
  {
    caps: [3, 5], target: null, sink: true,
    caption: 'Tap a jug, then where its water goes',
    sub: <>The tap fills it, the sink empties it, the other jug takes what fits.</>,
    frames: [
      ...tapOn('jug0', { lifted: 0 }),
      ...tapOn('faucet', { s: [3, 0], lifted: null }),
      ...tapOn('jug0', { lifted: 0 }),
      ...pourInto('jug1', 0, [0, 3]),
      ...tapOn('jug1', { lifted: 1 }),
      ...tapOn('sink', { s: [0, 0], lifted: null }),
      { hand: null, ms: 900 },
    ],
    still: { s: [0, 3], lifted: 0, hand: 'jug1' },
  },
  {
    caps: [3, 5], target: 2,
    caption: 'Make the exact amount in either jug',
    sub: <>Fewest moves is <b className="text-ink">par</b>. Match it for 3 stars.</>,
    frames: [
      ...tapOn('jug1', { lifted: 1 }),
      ...tapOn('faucet', { s: [0, 5], lifted: null }),
      ...tapOn('jug1', { lifted: 1 }),
      ...pourInto('jug0', 1, [3, 2], { glow: true, pi: 'cheer' }),
      { hand: null, ms: 2200 },
    ],
    still: { s: [3, 2], moves: 2, glow: true, pi: 'cheer' },
  },
  {
    caps: [2, 4], target: 3, cant: true,
    caption: "Some boards can't be done",
    sub: <>Spot <i>why</i>, then press <b className="text-ink">Can't be done</b>. Guess wrong and it costs a star.</>,
    frames: [
      ...tapOn('jug0', { lifted: 0 }),
      ...tapOn('faucet', { s: [2, 0], lifted: null }),
      ...tapOn('jug0', { lifted: 0 }),
      ...pourInto('jug1', 0, [0, 2], { pi: 'think' }),
      { hand: null, ms: 900 },
      ...tapOn('cant', { cant: 'right', pi: 'aha' }, 800),
      { hand: null, ms: 2600 },
    ],
    still: { s: [0, 2], moves: 2, cant: 'right', pi: 'aha' },
  },
]

/** Plays a step's frames on a loop, or holds its still frame. */
function useScript(step: Step, still: boolean) {
  const [st, setSt] = useState({ demo: START, hand: null as Target | null, tap: 0 })
  useEffect(() => {
    if (still) {
      const { hand = null, ...rest } = step.still
      setSt({ demo: { ...START, ...rest }, hand, tap: 0 })
      return
    }
    let i = 0, t = 0
    setSt({ demo: START, hand: null, tap: 0 })
    const run = () => {
      if (i >= step.frames.length) {
        i = 0
        setSt({ demo: START, hand: null, tap: 0 })
        t = window.setTimeout(run, 900)
        return
      }
      const f = step.frames[i++]
      setSt(p => ({
        demo: f.set ? { ...p.demo, ...f.set, moves: p.demo.moves + (f.set.s ? 1 : 0) } : p.demo,
        hand: f.hand !== undefined ? f.hand : p.hand,
        tap: f.tap ? p.tap + 1 : p.tap,
      }))
      t = window.setTimeout(run, f.ms)
    }
    t = window.setTimeout(run, 500)
    return () => clearTimeout(t)
  }, [step, still])
  return st
}

/** A cartoon pointing hand. Its fingertip sits at TIP within the 44px box. */
const HAND = 44
const TIP = { x: 19, y: 5 }
function HandIcon() {
  return (
    <svg width={HAND} height={HAND} viewBox="0 0 24 24" aria-hidden>
      <path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10l5.2 1a2 2 0 0 1 1.6 2.3l-.9 5A3 3 0 0 1 14.9 21H11a3 3 0 0 1-2.4-1.2L5.3 15.4a1.5 1.5 0 0 1 2.2-2L9 15"
        fill="#fff" stroke="#2a1f5c" strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

/** The self-playing mini board for one step. */
function Stage({ step, still }: { step: Step; still: boolean }) {
  const { demo, hand, tap } = useScript(step, still)
  const stage = useRef<HTMLDivElement>(null)
  const refs = useRef<Partial<Record<Target, HTMLElement | null>>>({})
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null)
  const unit = 116 / Math.max(...step.caps)

  // Aim the fingertip a little below the middle of whatever the hand points at.
  useLayoutEffect(() => {
    const el = hand && refs.current[hand], box = stage.current
    if (!el || !box) return
    const r = el.getBoundingClientRect(), s = box.getBoundingClientRect()
    setPos({ x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height * 0.6 })
  }, [hand, step])

  const ref = (t: Target) => (el: HTMLElement | null) => { refs.current[t] = el }

  return (
    // inert: the pieces are real buttons, but here they are only a picture.
    <div ref={stage} inert className="relative select-none" style={{ minHeight: 320 }}>
      <div className="flex min-h-10 items-center justify-between gap-2">
        {step.target !== null
          ? <div className="flex items-center gap-1.5">
              <div className="rounded-2xl bg-sun px-3 py-1 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {step.target} L</div>
              {demo.glow && [0, 1, 2].map(k => (
                <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="text-[#ffc83d]">
                  <Icon name="star" size={20} />
                </motion.span>
              ))}
            </div>
          : <span />}
        {step.target !== null && (
          <div className="flex gap-3 text-sm font-extrabold text-muted">
            <span>Moves <b className="num font-display text-lg text-ink">{demo.moves}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{step.cant ? '?' : 2}</b></span>
          </div>
        )}
      </div>

      <div className="mt-2 flex flex-col gap-3">
        <div ref={ref('faucet')} className="mx-auto"><Station kind="faucet" active={demo.lifted !== null} nudge={0} onClick={() => {}} /></div>
        <div className="relative flex items-end justify-center gap-8" style={{ minHeight: 116 + 12 }}>
          <div className="pointer-events-none absolute bottom-8 right-0"><Mascot mood={demo.pi} size={52} /></div>
          {([0, 1] as const).map(i => (
            <div key={i} className="flex flex-col items-center">
              <span ref={ref(i === 0 ? 'jug0' : 'jug1')} className="block">
                <Jug cap={step.caps[i]} amount={demo.s[i]} unit={unit} lifted={demo.lifted === i}
                  tilt={demo.pour === i ? (i === 0 ? 24 : -24) : 0} glow={demo.glow && demo.s[i] === step.target} pulse={false} />
              </span>
              <span className="num mt-1 font-display text-xl font-bold leading-none">{demo.s[i]} L</span>
              <span className="text-xs font-bold text-muted">holds {step.caps[i]}</span>
            </div>
          ))}
        </div>
        {step.sink && <div ref={ref('sink')} className="mx-auto"><Station kind="sink" active={demo.lifted !== null} nudge={0} onClick={() => {}} /></div>}
        {step.cant && (
          <div className="relative mx-auto min-h-14 w-full max-w-64">
            <AnimatePresence mode="wait" initial={false}>
              {demo.cant === 'idle'
                ? <motion.div key="btn" ref={ref('cant')} exit={{ opacity: 0, scale: 0.9 }} className="grid"><CantBtn onClick={() => {}} /></motion.div>
                : <motion.div key="why" initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="text-center">
                    <div className="flex items-center justify-center gap-1.5">
                      {[0, 2, 4].map((v, k) => (
                        <motion.span key={v} initial={still ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.1 + k * 0.15 }}
                          className="num rounded-xl px-2.5 py-0.5 font-display font-semibold" style={{ background: '#22c49326' }}>{v}</motion.span>
                      ))}
                      <motion.span initial={still ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.6 }}
                        className="num rounded-xl px-2.5 py-0.5 font-display font-semibold line-through" style={{ background: '#ff6b6b26', border: '2px dashed #ff6b6b' }}>3</motion.span>
                    </div>
                    <p className="mt-1 text-sm font-bold text-body">2 and 4 only ever make even amounts.</p>
                  </motion.div>}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* The ghost hand. It glides between targets and presses down on a tap, with a ripple at the fingertip. */}
      <motion.div className="pointer-events-none absolute left-0 top-0 z-10" initial={false}
        animate={pos ? { x: pos.x - TIP.x, y: pos.y - TIP.y, opacity: hand ? 1 : 0 } : { opacity: 0 }}
        transition={still ? { duration: 0 } : { type: 'spring', stiffness: 170, damping: 22, opacity: { duration: 0.25 } }}>
        <motion.div key={tap} initial={false} animate={tap && !still ? { scale: [1, 0.8, 1], y: [0, 3, 0] } : {}} transition={{ duration: 0.3 }}
          style={{ transformOrigin: `${TIP.x}px ${TIP.y}px`, filter: 'drop-shadow(0 3px 0 rgb(42 31 92 / .25))' }}>
          <HandIcon />
        </motion.div>
        {tap > 0 && !still && (
          <motion.span key={`r${tap}`} className="absolute block rounded-full border-[3px] border-[#7b61ff]"
            style={{ left: TIP.x - 14, top: TIP.y - 14, width: 28, height: 28 }}
            initial={{ scale: 0.3, opacity: 0.9 }} animate={{ scale: 1.6, opacity: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }} />
        )}
      </motion.div>
    </div>
  )
}

/** The How to play sheet: one self-playing board and one short line per step. */
function HowTo({ onClose, still }: { onClose: () => void; still: boolean }) {
  const [[i, dir], setI] = useState<[number, number]>([0, 1])
  const last = i === STEPS.length - 1
  const go = (d: number) => {
    const n = i + d
    if (n < 0) return
    if (n >= STEPS.length) { onClose(); return }
    setI([n, d])
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const step = STEPS[i]

  return (
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" role="dialog" aria-modal aria-label="How to play Pour"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ background: 'rgb(20 12 50 / .45)' }} onClick={onClose}>
      <motion.div className="w-full max-w-md overflow-hidden rounded-3xl bg-card p-5 shadow-[0_6px_0_var(--color-side)]" onClick={e => e.stopPropagation()}
        initial={still ? false : { y: 60, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-extrabold tracking-wide text-muted">HOW TO PLAY · {i + 1}/{STEPS.length}</span>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="x" size={20} /></button>
        </div>

        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={i} custom={dir}
            initial={still ? { opacity: 0 } : { x: dir * 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={still ? { opacity: 0 } : { x: dir * -60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 36 }}
            drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25}
            onDragEnd={(_, info) => { if (info.offset.x < -60) go(1); else if (info.offset.x > 60) go(-1) }}
            className="touch-pan-y">
            <Stage step={step} still={still} />
            <h2 className="mt-3 text-center font-display text-2xl font-bold leading-tight">{step.caption}</h2>
            <p className="mx-auto mt-1 max-w-[34ch] text-center font-semibold text-muted">{step.sub}</p>
          </motion.div>
        </AnimatePresence>

        <div className="mt-4 flex justify-center gap-1.5" aria-hidden>
          {STEPS.map((_, k) => (
            <motion.span key={k} animate={{ width: k === i ? 22 : 8 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className="block h-2 rounded-full" style={{ background: k === i ? '#7b61ff' : 'var(--color-line)' }} />
          ))}
        </div>
        <div className="mt-4 flex gap-3">
          {i > 0 && <Btn tone="white" depth={5} className="flex-1" onClick={() => go(-1)}>Back</Btn>}
          <Btn tone={last ? 'mint' : 'violet'} depth={5} className="flex-[2]" onClick={() => go(1)}>{last ? "Let's play" : 'Next'}</Btn>
        </div>
      </motion.div>
    </motion.div>
  )
}

export default function HowToProto() {
  const systemReduce = useReducedMotion()
  const [motionPref, setMotionPref] = useState<'motion' | 'still'>(systemReduce ? 'still' : 'motion')
  const [open, setOpen] = useState(true)
  const still = motionPref === 'still'

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="How to play: Pour" back="/lab" sub="Prototype. Rules shown with self-playing mini boards instead of a paragraph." />

      <Card className="mb-4">
        <div className="flex flex-wrap items-center gap-3">
          <Segmented value={motionPref} onChange={setMotionPref} options={[{ v: 'motion', label: 'Motion' }, { v: 'still', label: 'Reduced motion' }]} />
          <Btn tone="sky" depth={4} className="px-4 py-2 text-base" onClick={() => setOpen(true)}>Open as first visit</Btn>
        </div>
      </Card>

      {/* A stand-in for the Pour page, to show where the "?" lives once the first-visit sheet is closed. */}
      <div className="mb-5 flex items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-3xl font-bold leading-tight">Pour</h2>
          <p className="mt-1 font-semibold text-muted">Make the exact amount.</p>
        </div>
        <motion.button type="button" aria-label="How to play" onClick={() => setOpen(true)} whileTap={{ y: 3 }}
          className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card font-display text-xl font-bold text-lilac-d shadow-[0_4px_0_var(--color-side)]">?</motion.button>
      </div>
      <Card className="grid min-h-48 place-items-center text-center">
        <p className="font-semibold text-muted">The real Pour board sits here.<br />The page subtitle drops to one line, since the sheet does the explaining.</p>
      </Card>

      <AnimatePresence>{open && <HowTo still={still} onClose={() => setOpen(false)} />}</AnimatePresence>
    </div>
  )
}
