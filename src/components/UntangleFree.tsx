import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { PageTitle, PALETTE, type Tone } from './ui'
import Mascot, { usePi } from './Mascot'
import { Net, type Face } from './UntanglePieces'
import { SING, SIZE, singHz, stretch, type Pt } from '../lib/untangle'
import { advance, atHome, bunched, calm, pull, speed, STEP, wheee, type FreeNet, type FreeState } from '../lib/untangleFree'
import { buzz, sfx } from '../lib/sound'

/**
 * Untangle's free play: rubber bands to pull, with no goal, no clock and no
 * score. Pull a dot and its neighbours are tugged along while the bands sing
 * higher; let go and the whole network boings back, still singing as it
 * wobbles. The motion lives in src/lib/untangleFree.ts. With reduced motion a
 * dot simply goes where it is dragged and stays there.
 */

/** Let go this far from home and it counts as a big one: Pi is impressed. */
const BIG = 320
/** A key press flicks a dot this many times further than it moves one in the puzzle, so there is something to boing. */
const FLICK = 7

type Tune = { id: number; at: Pt; tone: Tone }
const TUNES: Tone[] = ['pink', 'sky', 'sun', 'mint', 'lilac', 'orange']

export default function UntangleFree({ net, picker }: { net: FreeNet; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const [view, setView] = useState<{ s: FreeState; fast: ReadonlySet<number> }>(() => ({ s: reduce ? atHome(net) : bunched(net), fast: new Set() }))
  const [held, setHeld] = useState<number | null>(null)
  const [twang, setTwang] = useState<{ v: number; n: number } | null>(null)
  const [tunes, setTunes] = useState<Tune[]>([])
  const [msg, setMsg] = useState('Nothing to solve here. Pull a dot and let go!')
  const [pi, react] = usePi('idle')

  /** The live motion, kept out of React's state so a drag and a frame never disagree. `v` is the dot whose bands sing: the one held, or the last let go. */
  const live = useRef({ s: view.s, held: null as number | null, v: null as number | null, was: { x: 0, y: 0 } as Pt, raf: 0, step: 0, at: 0, id: 0 })

  /** Sings for the dot, as loud as it is moving, and lets a little note float off each time the pitch has climbed or dropped a whole tone. */
  const sing = (s: FreeState, v: number, loud: number, now: number) => {
    if (loud < 0.05) return
    const l = live.current, hz = singHz(stretch(net.edges, s.pos, v)), step = Math.round(6 * Math.log2(hz / SING.low))
    sfx.untangleSing(hz, loud)
    if (reduce || step === l.step || loud < 0.2 || now - l.at < 130) return
    l.step = step; l.at = now
    const tune = { id: l.id++, at: s.pos[v], tone: TUNES[l.id % TUNES.length] }
    setTunes(ts => [...ts, tune].slice(-8))
  }

  /** Runs the motion until the network is home and still. */
  const run = () => {
    const l = live.current
    if (reduce || l.raf) return
    let last = performance.now(), owed = 0
    const frame = (now: number) => {
      owed = Math.min(owed + Math.max(0, now - last) / 1000, 0.1); last = now
      const steps = Math.floor(owed / STEP)
      owed -= steps * STEP
      l.s = advance(net, l.s, l.held, steps)
      if (l.v !== null) {
        const p = l.s.pos[l.v]
        sing(l.s, l.v, l.held !== null ? Math.hypot(p.x - l.was.x, p.y - l.was.y) / 25 : speed(l.s, l.v) / 2200, now)
        l.was = p
      }
      const done = l.held === null && calm(net, l.s)
      if (done) l.s = atHome(net)
      setView(w => ({ s: l.s, fast: wheee(w.fast, l.s) }))
      l.raf = done ? 0 : requestAnimationFrame(frame)
    }
    l.raf = requestAnimationFrame(frame)
  }
  useEffect(() => {
    run()
    const l = live.current
    return () => { cancelAnimationFrame(l.raf); l.raf = 0; sfx.untangleHush() }
  }, [])

  const grab = (v: number) => {
    const l = live.current
    l.held = l.v = v; l.was = l.s.pos[v]
    setHeld(v); sfx.untangleGrab(); buzz(8)
    setMsg(reduce ? 'The further you stretch it, the higher it sings.' : 'Further! It sings higher as it stretches.')
    run()
  }
  const move = (p: Pt) => {
    const l = live.current
    if (l.held === null) return
    l.s = pull(l.s, l.held, p)
    if (!reduce) return
    sing(l.s, l.held, 0.6, 0)
    setView(w => ({ ...w, s: l.s }))
  }
  /** Lets dot v go from where it is: a twang, a buzz, and a cheer from Pi for a big one. */
  const letGo = (v: number) => {
    const l = live.current, p = l.s.pos[v], far = Math.hypot(p.x - net.home[v].x, p.y - net.home[v].y)
    sfx.untangleTwang(singHz(stretch(net.edges, l.s.pos, v)))
    setTwang(t => ({ v, n: (t?.n ?? 0) + 1 }))
    if (reduce) return
    buzz(far > BIG ? 25 : 10)
    if (far > BIG) react('impressed')
    setMsg(far > BIG ? 'BOING! That was a big one.' : far > 60 ? 'Boing!' : 'Pull a dot further, then let go.')
    run()
  }
  const drop = () => {
    const l = live.current, v = l.held
    if (v === null) return
    l.held = null; setHeld(null); letGo(v)
  }
  const nudge = (v: number, dx: number, dy: number) => {
    const l = live.current, by = reduce ? 1 : FLICK, p = l.s.pos[v]
    l.v = v
    l.s = pull(l.s, v, { x: p.x + dx * by, y: p.y + dy * by })
    setView(w => ({ ...w, s: l.s }))
    letGo(v)
  }

  const faces = net.home.map((_, v): Face => (held === v || view.fast.has(v) ? 'held' : 'calm'))

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Untangle" sub="Free play: just bands to pull." />
      {picker}
      <div className="rounded-3xl bg-card p-2 shadow-[0_5px_0_var(--color-side)]">
        <Net edges={net.edges} pos={view.s.pos} faces={faces} held={held} twang={twang} deal onGrab={grab} onMove={move} onDrop={drop} onKey={nudge}>
          <AnimatePresence>
            {tunes.map(t => <FloatingNote key={t.id} tune={t} onDone={() => setTunes(ts => ts.filter(x => x.id !== t.id))} />)}
          </AnimatePresence>
        </Net>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg}</p>
      </div>
      <p className="mt-3 hidden text-center text-xs font-bold text-muted sm:block">Keys: Tab to a dot, arrows flick it (Shift flicks further)</p>
    </div>
  )
}

/** A music note that floats up off the singing dot and fades. */
function FloatingNote({ tune: { id, at, tone }, onDone }: { tune: Tune; onDone: () => void }) {
  const [face, side] = PALETTE[tone], lean = id % 2 ? 1 : -1
  return (
    <motion.svg viewBox="0 0 24 28" className="pointer-events-none absolute -ml-3 -mt-10 h-7 w-6" style={{ left: `${(at.x / SIZE) * 100}%`, top: `${(at.y / SIZE) * 100}%` }} aria-hidden="true"
      initial={{ opacity: 0, scale: 0.3, x: lean * 14, y: 0 }} animate={{ opacity: [0, 1, 1, 0], scale: 1, x: lean * 30, y: -58, rotate: lean * 14 }}
      transition={{ duration: 0.9, ease: 'easeOut' }} onAnimationComplete={onDone}>
      <path d="M9 22V5l10-2.5v16" fill="none" stroke={side} strokeWidth={3} strokeLinejoin="round" strokeLinecap="round" />
      <ellipse cx={6.2} cy={22.4} rx={4.4} ry={3.4} fill={face} stroke={side} strokeWidth={1.6} />
      <ellipse cx={16.2} cy={19} rx={4.4} ry={3.4} fill={face} stroke={side} strokeWidth={1.6} />
    </motion.svg>
  )
}
