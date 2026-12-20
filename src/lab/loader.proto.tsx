import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, MotionConfig, useAnimate, useReducedMotion } from 'motion/react'
import MiniArt from '../components/MiniArt'
import Mascot, { type Mood } from '../components/Mascot'
import { Icon } from '../components/icons'
import { ALL_PUZZLES, TRAINING, type Game } from '../components/games'
import { Btn, Chip, PageTitle, PALETTE, Segmented } from '../components/ui'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'

/**
 * Prototype: a livelier loading screen (the Suspense fallback shown while a game's
 * chunk downloads). Fake timing only: nothing is really loaded, nothing is saved.
 *
 * Directions:
 *  A Build  – the game's Home picture (MiniArt) builds itself, piece by piece. Calm.
 *  B Toy    – the same picture as a squishy toy: tap and the pieces scatter and snap back.
 *  C Pi     – Pi carries the game's tile and reacts as the wait grows.
 *  D Mix    – the pick: A's build, B's tap, Pi only once the wait is long, a math fact at 1.5 s.
 *
 * The stage replays the real timing from lib/pageLoad.ts: nothing for 200 ms, then the
 * loader, kept at least 450 ms, until the fake chunk "arrives".
 */

const SHOW_AFTER = 200
const MIN_SHOWN = 450
const FACT_AT = 1500
const THINK_AT = 3000
const SLEEP_AT = 8000

type Dir = 'build' | 'toy' | 'pi' | 'mix'
const DIRS: { v: Dir; label: string }[] = [
  { v: 'build', label: 'A Build' }, { v: 'toy', label: 'B Toy' }, { v: 'pi', label: 'C Pi' }, { v: 'mix', label: 'D Mix' },
]
const LOADS: { v: number; label: string }[] = [
  { v: 300, label: '0.3 s' }, { v: 1000, label: '1 s' }, { v: 3000, label: '3 s' }, { v: 8000, label: '8 s' }, { v: Infinity, label: 'Stay' },
]

const ALL: Game[] = [...ALL_PUZZLES, ...TRAINING]
const PICKS = ['/slide', '/glow', '/pour', '/nim', '/mines', '/traffic', '/hive', '/sprint'].map(to => ALL.find(g => g.to === to)!)
const isPuzzle = (g: Game) => ALL_PUZZLES.some(p => p.to === g.to)

/**
 * One honest line about the structure behind each game, shown only on a slow load.
 * A game without a line shows none rather than a filler.
 */
const FACTS: Record<string, string> = {
  '/slide': 'Swap any two tiles and the board can never be solved: every slide keeps a hidden parity.',
  '/glow': 'Pressing a light twice undoes it, and order never matters, so no light ever needs more than one press.',
  '/pour': 'Two jugs only ever make multiples of their gcd: 4 L and 6 L can never make 5 L.',
  '/nim': 'Write each heap in binary. Leave Pi heaps whose bits pair up evenly and you can always win.',
  '/mines': 'Each number counts the bombs touching it. Two numbers side by side often settle the squares between them.',
  '/traffic': 'Before you move a blocker, ask what blocks it: the plan grows backwards from the exit.',
  '/sprint': 'Adding 9? Add 10, then take 1 away.',
}

const PI_LINES: Record<'ready' | 'think' | 'sleepy', (g: Game) => string> = {
  ready: g => `Pi's fetching ${g.title}…`,
  think: () => 'The internet is taking the scenic route…',
  sleepy: () => 'Still on its way. Pi is resting its eyes.',
}

// ── Proposed sound: "boing" for a tap on the toy, rising while taps come quickly. ──
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  ctx ??= new AudioContext()
  const c = ctx, o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const soundOn = () => { try { return getData().sound } catch { return false } }
/** A springy triangle glide up a sixth from G4, a whole tone higher per quick tap (capped at 8), with a soft sine tick on top. */
function boing(step: number) {
  if (!soundOn()) return
  const f = 392 * Math.pow(2, (Math.min(step, 8) * 2) / 12)
  tone(f, 0, 0.13, 'triangle', 0.12, f * 1.68)
  tone(f * 2, 0.02, 0.05, 'sine', 0.04)
}

/** The stage's Reduced motion switch; the piece animations use the Web Animations API, which MotionConfig doesn't reach. */
const Reduced = createContext(false)

// ── Building and scattering a MiniArt picture, whatever its shapes. ──

/**
 * The pieces of a picture: the first level down with at least three elements
 * (Slide's 9 tiles, Nim's candies, Hex's 9 hexes), plus the containers passed on
 * the way (Pour's jugs), which only pop.
 */
function pieces(art: Element, min = 3): { parts: Element[]; holders: Element[] } {
  let level: Element[] = [art]
  const holders: Element[] = []
  for (let d = 0; d < 4 && level.length < min; d++) {
    const next = level.flatMap(e => Array.from(e.children))
    if (next.length === 0) break
    if (d > 0) holders.push(...level)
    level = next
  }
  return { parts: level, holders }
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
function prep(el: Element) {
  const s = (el as HTMLElement | SVGElement).style
  s.transformBox = 'fill-box'
  s.transformOrigin = 'center'
}

/** Fly every piece in from a random spot and snap it home: ~0.45 s in all, however many pieces. */
function build(art: Element) {
  const { parts, holders } = pieces(art)
  const step = Math.min(40, 300 / Math.max(parts.length, 1))
  holders.forEach(h => { prep(h); h.animate([{ transform: 'scale(.4)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 260, easing: 'cubic-bezier(.3,.8,.4,1.2)', fill: 'backwards', composite: 'add' }) })
  parts.forEach((p, i) => {
    prep(p)
    const a = rnd(0, Math.PI * 2), r = rnd(30, 60)
    p.animate([
      { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${rnd(-50, 50)}deg) scale(.3)`, opacity: 0 },
      { transform: 'translate(0,0) rotate(0deg) scale(1.18)', opacity: 1, offset: 0.72 },
      { transform: 'translate(0,0) rotate(0deg) scale(1)', opacity: 1 },
    ], { duration: 360, delay: 60 + i * step, easing: 'cubic-bezier(.3,.8,.4,1)', fill: 'backwards', composite: 'add' })
  })
}

/** A small hop running across the pieces, like the board stretching while it waits. */
function wave(art: Element) {
  const { parts } = pieces(art)
  parts.forEach((p, i) => p.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-3px)' }, { transform: 'translateY(0)' }],
    { duration: 260, delay: i * 35, easing: 'ease-in-out', composite: 'add' }))
}

/** Knock the pieces loose and let them spring back: the toy's answer to a tap. Moves the biggest pieces (Pour's jugs, Nim's heaps), so nothing hides inside a clipped container. */
function scatter(art: Element, power: number) {
  const { parts } = pieces(art, 2)
  parts.forEach(p => {
    prep(p)
    const a = rnd(0, Math.PI * 2), r = rnd(8, 16) * power
    p.animate([
      { transform: 'translate(0,0) rotate(0deg)' },
      { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px) rotate(${rnd(-25, 25) * power}deg)`, offset: 0.3 },
      { transform: `translate(${-Math.cos(a) * r * 0.15}px,${-Math.sin(a) * r * 0.15}px) rotate(0deg)`, offset: 0.7 },
      { transform: 'translate(0,0) rotate(0deg)' },
    ], { duration: 420, easing: 'cubic-bezier(.3,.8,.4,1)', composite: 'add' })
  })
}

/** The game's banner picture, big, on its candy face. Builds itself on mount; `onTap` makes it a toy. */
function ArtCard({ g, assemble, idle, toy }: { g: Game; assemble: boolean; idle: boolean; toy: boolean }) {
  const reduce = useContext(Reduced) || !!useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const art = () => ref.current?.firstElementChild?.firstElementChild ?? null
  const [face, side, text] = PALETTE[g.tone]
  const taps = useRef({ n: 0, at: 0 })
  const [scope, animate] = useAnimate<HTMLDivElement>()

  useLayoutEffect(() => {
    const a = art()
    if (a && assemble && !reduce) build(a)
  }, [assemble, reduce])
  useEffect(() => {
    if (!idle || reduce) return
    const t = setInterval(() => { const a = art(); if (a) wave(a) }, 1800)
    return () => clearInterval(t)
  }, [idle, reduce])

  const tap = () => {
    const now = performance.now()
    taps.current = { n: now - taps.current.at < 600 ? taps.current.n + 1 : 0, at: now }
    boing(taps.current.n)
    buzz(15)
    if (!reduce) void animate(scope.current, { scaleX: [1.14, 0.96, 1], scaleY: [0.84, 1.05, 1], y: [6, -3, 0] }, { duration: 0.42, ease: 'easeOut' })
    const a = art()
    if (a && !reduce) scatter(a, 1 + Math.min(taps.current.n, 4) * 0.3)
  }

  const card = (
    <div ref={scope}
      className="grid size-44 place-items-center rounded-[36px]" style={{ background: face, color: text, boxShadow: `0 8px 0 ${side}` }}>
      <div ref={ref} className="scale-[2.3]"><MiniArt to={g.to} /></div>
    </div>
  )
  return toy
    ? <button type="button" onClick={tap} aria-label={`Squish ${g.title} while it loads`} className="cursor-pointer touch-manipulation rounded-[36px] outline-offset-4">{card}</button>
    : card
}

/** The plain tile, as in the shipped loader: icon on the game's face. */
function IconTile({ g, size = 96 }: { g: Game; size?: number }) {
  const [face, side, text] = PALETTE[g.tone]
  return (
    <div className="grid place-items-center rounded-[28px]" style={{ width: size, height: size, background: face, color: text, boxShadow: `0 7px 0 ${side}` }}>
      <Icon name={g.icon} size={size * 0.58} />
    </div>
  )
}

/** Milliseconds since the loader appeared, ticking a few times a second. */
function useSince(start: number) {
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => { const t = setInterval(() => setNow(performance.now()), 100); return () => clearInterval(t) }, [])
  return now - start
}

function Title({ g }: { g: Game }) {
  return <motion.p initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.08, type: 'spring', stiffness: 300, damping: 22 }}
    className="mt-6 font-display text-3xl font-bold">{g.title}</motion.p>
}

function Fact({ g, show }: { g: Game; show: boolean }) {
  const fact = FACTS[g.to]
  return (
    <div className="mt-4 min-h-14 max-w-xs px-2 text-center">
      <AnimatePresence>{show && fact && (
        <motion.p initial={{ y: 10, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 24 }}
          className="text-sm font-bold text-muted"><span className="font-extrabold text-violet-d">Did you know? </span>{fact}</motion.p>
      )}</AnimatePresence>
    </div>
  )
}

function Status({ g }: { g: Game }) {
  return <p className="mt-2 text-sm font-bold text-muted">{isPuzzle(g) ? 'Setting up the board…' : 'Warming up…'}</p>
}

/** Pi's mood for a wait of `ms`: ready, then thinking, then a doze. */
const piStage = (ms: number): 'ready' | 'think' | 'sleepy' => ms >= SLEEP_AT ? 'sleepy' : ms >= THINK_AT ? 'think' : 'ready'

function PiCorner({ ms, g, line }: { ms: number; g: Game; line: boolean }) {
  const stage = piStage(ms)
  const mood: Mood = stage === 'ready' ? 'ready' : stage
  return (
    <div className="flex flex-col items-center">
      <Mascot key={stage} mood={mood} rest={stage === 'ready' ? 'idle' : stage} play={1} size={88} tappable />
      {line && <AnimatePresence mode="wait">
        <motion.p key={stage} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -6, opacity: 0 }} transition={{ duration: 0.2 }}
          className="mt-1 text-sm font-bold text-muted">{PI_LINES[stage](g)}</motion.p>
      </AnimatePresence>}
    </div>
  )
}

/** The loader itself, one per direction. `start` is when the tap happened (performance.now()). */
function Loader({ dir, g, start }: { dir: Dir; g: Game; start: number }) {
  const ms = useSince(start)
  const wrap = 'flex flex-col items-center'
  if (dir === 'build') return (
    <div className={wrap}>
      <ArtCard g={g} assemble idle toy={false} />
      <Title g={g} /><Status g={g} /><Fact g={g} show={ms >= FACT_AT} />
    </div>
  )
  if (dir === 'toy') return (
    <div className={wrap}>
      <motion.div initial={{ scale: 0.5, rotate: -8, y: 20 }} animate={{ scale: 1, rotate: 0, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 14 }}>
        <ArtCard g={g} assemble={false} idle={false} toy />
      </motion.div>
      <Title g={g} />
      <motion.p animate={{ opacity: [0.6, 1, 0.6] }} transition={{ duration: 1.6, repeat: Infinity }} className="mt-2 text-sm font-bold text-muted">Tap me while you wait!</motion.p>
    </div>
  )
  if (dir === 'pi') return (
    <div className={wrap}>
      <div className="relative">
        <motion.div initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 18 }}
          className="absolute -right-16 -top-14 z-10"><PiCorner ms={ms} g={g} line={false} /></motion.div>
        <motion.div initial={{ scale: 0.5, rotate: -8, y: 20 }} animate={{ scale: 1, rotate: piStage(ms) === 'sleepy' ? -4 : 0, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }}>
          <IconTile g={g} size={120} />
        </motion.div>
      </div>
      <Title g={g} />
      <AnimatePresence mode="wait">
        <motion.p key={piStage(ms)} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -6, opacity: 0 }} transition={{ duration: 0.2 }}
          className="mt-2 text-sm font-bold text-muted">{PI_LINES[piStage(ms)](g)}</motion.p>
      </AnimatePresence>
    </div>
  )
  // mix
  const long = ms >= THINK_AT
  return (
    <div className={wrap}>
      <div className="relative">
        <ArtCard g={g} assemble idle toy />
        <AnimatePresence>{long && (
          <motion.div initial={{ x: 50, y: 20, opacity: 0, rotate: 20 }} animate={{ x: 0, y: 0, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 320, damping: 16 }}
            className="absolute -right-12 -top-12"><PiCorner ms={ms} g={g} line={false} /></motion.div>
        )}</AnimatePresence>
      </div>
      <Title g={g} />
      <AnimatePresence mode="wait">
        <motion.p key={long ? piStage(ms) : 'status'} initial={{ y: 6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -6, opacity: 0 }} transition={{ duration: 0.2 }}
          className="mt-2 text-sm font-bold text-muted">{long ? PI_LINES[piStage(ms)](g) : isPuzzle(g) ? 'Setting up the board…  tap it!' : 'Warming up…  tap it!'}</motion.p>
      </AnimatePresence>
      <Fact g={g} show={ms >= FACT_AT} />
    </div>
  )
}

type Phase = 'home' | 'blank' | 'loader' | 'game'

/** A stand-in for the game arriving, so the hand-off is visible. */
function FakeGame({ g }: { g: Game }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }} className="w-full p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-2xl bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="back" size={22} /></span>
        <span className="font-display text-3xl font-bold">{g.title}</span>
      </div>
      <div className="mt-6 grid h-72 place-items-center rounded-3xl bg-card text-center text-sm font-bold text-muted shadow-[0_5px_0_var(--color-side)]">
        The game has loaded.<br />(Its real screen goes here.)
      </div>
    </motion.div>
  )
}

/** The fake Home banner the stage starts on: tap it to "open" the game. */
function FakeBanner({ g, onOpen }: { g: Game; onOpen: () => void }) {
  const [face, side, text] = PALETTE[g.tone]
  return (
    <motion.button type="button" onClick={() => { sfx.tap(); onOpen() }} whileHover={{ y: -3, rotate: -0.5 }} whileTap={{ y: 4, scale: 0.98 }}
      className="mx-4 flex w-[calc(100%-2rem)] items-center gap-4 rounded-3xl p-4 text-left" style={{ background: face, color: text, boxShadow: `0 6px 0 ${side}` }}>
      <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/40"><Icon name={g.icon} size={36} /></span>
      <span className="flex flex-1 flex-col">
        <span className="font-display text-2xl font-bold leading-tight">{g.title}</span>
        <span className="text-sm font-bold opacity-80">{g.sub}</span>
      </span>
      <MiniArt to={g.to} />
    </motion.button>
  )
}

export default function LoaderProto() {
  const [dir, setDir] = useState<Dir>('mix')
  const [to, setTo] = useState('/pour')
  const [load, setLoad] = useState(3000)
  const [reduced, setReduced] = useState(false)
  const [phase, setPhase] = useState<Phase>('home')
  const [run, setRun] = useState({ n: 0, start: 0 })
  const g = PICKS.find(p => p.to === to)!

  const open = useCallback(() => setRun(r => ({ n: r.n + 1, start: performance.now() })), [])
  useEffect(() => {
    if (!run.n) return
    setPhase('blank')
    const timers: ReturnType<typeof setTimeout>[] = []
    if (load >= SHOW_AFTER) timers.push(setTimeout(() => setPhase('loader'), SHOW_AFTER))
    const end = load < SHOW_AFTER ? load : Math.max(load, SHOW_AFTER + MIN_SHOWN)
    if (Number.isFinite(end)) timers.push(setTimeout(() => setPhase('game'), end))
    return () => timers.forEach(clearTimeout)
  }, [run, load])

  // Changing a setting replays at once, so directions can be compared back to back.
  useEffect(() => { if (run.n) open() }, [dir, to, load, reduced])

  return (
    <div>
      <PageTitle title="Loader" sub="A livelier loading screen while a game downloads. Tap the banner, or Replay." back="/lab" />

      <div className="grid gap-3">
        <Segmented value={dir} onChange={setDir} options={DIRS} />
        <div className="flex flex-wrap gap-2">{PICKS.map(p => <Chip key={p.to} on={p.to === to} onClick={() => setTo(p.to)} tone={p.tone}>{p.title}</Chip>)}</div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-extrabold text-muted">Load takes</span>
          <Segmented value={load} onChange={setLoad} options={LOADS} />
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip on={reduced} onClick={() => setReduced(r => !r)}>Reduced motion</Chip>
          <Chip on={false} onClick={() => boing(0)}>Play “boing”</Chip>
          <Chip on={false} onClick={() => { boing(0); setTimeout(() => boing(1), 150); setTimeout(() => boing(2), 300); setTimeout(() => boing(3), 450) }}>Boing x4 (quick taps)</Chip>
        </div>
      </div>

      <Reduced.Provider value={reduced}><MotionConfig reducedMotion={reduced ? 'always' : 'user'}>
        <div className="relative mt-4 grid min-h-[600px] place-items-center overflow-hidden rounded-3xl border-2 border-line bg-bg">
          {phase === 'home' && <FakeBanner g={g} onOpen={open} />}
          {phase === 'loader' && <div role="status" aria-label={`Loading ${g.title}`} className="py-10"><Loader key={run.n} dir={dir} g={g} start={run.start} /></div>}
          {phase === 'game' && <FakeGame g={g} />}
          <span className="absolute bottom-3 left-4 text-xs font-extrabold tracking-wider text-muted opacity-70">
            {phase === 'blank' ? 'FIRST 200 MS: NOTHING SHOWS' : phase.toUpperCase()}
          </span>
        </div>
      </MotionConfig></Reduced.Provider>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Btn tone="violet" onClick={open}>Replay</Btn>
        <Btn tone="white" onClick={() => setPhase('home')}>Back to banner</Btn>
      </div>
    </div>
  )
}
