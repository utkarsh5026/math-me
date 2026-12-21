import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented } from '../components/ui'
import { PiSays } from '../components/KeysPieces'
import { Icon } from '../components/icons'
import { usePi } from '../components/Mascot'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import { apply, inverse, judge, key, LEVELS, makeSky, MOVES, runStars, type Cell, type Level, type Move, type Sky } from './compass.logic'

/**
 * Compass (spatial memory), lab prototype. Study a few stars, plant one pin,
 * the stars go out and the sky turns or mirrors, then tap where the stars are
 * now. Three directions:
 *
 *  - Dome: a round night sky with N E S W on its rim. The whole dome turns (or
 *    flips over in 3D for a mirror) with the pin riding along, so you see the
 *    move and only have to carry the shape.
 *  - Needle: a square sky that never moves. A little compass card with an F
 *    on it shows the move, and the pin hops to its new square. The turn
 *    happens in your head: the purest mental rotation, and the hardest.
 *  - Threads: the Dome, but the pin is tied to every star with a thread while
 *    you study, and each tap draws a thread from the pin. You rebuild one
 *    shape around the pin instead of remembering dots.
 *
 * Skies are real (./compass.logic.ts, checked against the screen rotations).
 * Nothing is saved and no XP is given. A run is five skies.
 */

type Look = 'dome' | 'needle' | 'threads'
type Phase = 'study' | 'out' | 'turn' | 'recall' | 'reveal' | 'replay'
const SKIES = 5
/** The night sky: a new colour pair, the same in light and dark themes (nothing in PALETTE is a night). */
const NIGHT = ['#241c5c', '#120d33'] as const
const [GOLD, GOLD_SIDE] = PALETTE.sun
const [PIN, PIN_SIDE] = PALETTE.coral
const MISS = PALETTE.sky[0]

/* ---------- proposed sounds (move into sfx when the mode is built) ---------- */

function play(notes: [f: number, at: number, len: number, type: OscillatorType, vol: number, to?: number][]) {
  if (!getData().sound) return
  try {
    const ctx = new AudioContext()
    for (const [f, at, len, type, vol, to] of notes) {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = type; o.frequency.setValueAtTime(f, ctx.currentTime + at)
      if (to) o.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + at + len)
      g.gain.setValueAtTime(vol, ctx.currentTime + at); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + len)
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + len + 0.02)
    }
  } catch { /* no audio */ }
}
/** A star lights: a glassy sine ping up the E major pentatonic, one step higher per star. */
const twinkle = (i: number) => { const f = [1318, 1480, 1661, 1976, 2217, 2637][i % 6]; play([[f, 0, 0.12, 'sine', 0.06], [f * 2, 0.02, 0.06, 'sine', 0.02]]) }
/** The pin goes in: a triangle tock falling a fifth (330 to 220 Hz) over a soft low sine thump. */
const pinDrop = () => play([[330, 0, 0.09, 'triangle', 0.14, 220], [110, 0.03, 0.12, 'sine', 0.18, 70]])
/** The stars go out: each one a soft sine falling an octave, 70 ms apart. */
const starsOut = (k: number) => play(Array.from({ length: k }, (_, i) => [1568 - i * 90, i * 0.07, 0.18, 'sine', 0.05, 784 - i * 45] as [number, number, number, OscillatorType, number, number]))
/** The sky turns: a slow sine swell up a fourth with three dial ticks; a mirror swells down instead. */
const turnSound = (mirror: boolean) => play([
  [mirror ? 330 : 247, 0, 0.8, 'sine', 0.07, mirror ? 247 : 330],
  ...[0.2, 0.45, 0.7].map(at => [2400, at, 0.025, 'square', 0.025] as [number, number, number, OscillatorType, number]),
])

/* ---------- pieces ---------- */

const T = (axis: readonly number[], deg: number) => `rotate3d(${axis.join(',')}, ${deg}deg)`

function StarGlyph({ size, fill, stroke, hollow }: { size: number; fill: string; stroke: string; hollow?: boolean }) {
  return <Icon name="star" size={size} weight={hollow ? 2.4 : 1.6} style={{ fill: hollow ? 'transparent' : fill, color: stroke }} />
}

function PinGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-label="your pin">
      <path d="M12 22 L12 12" stroke={PIN_SIDE} strokeWidth={2.6} strokeLinecap="round" />
      <circle cx={12} cy={8} r={6} fill={PIN} stroke={PIN_SIDE} strokeWidth={2} />
      <circle cx={10} cy={6.4} r={1.8} fill="#fff" opacity={0.8} />
    </svg>
  )
}

/** A little burst of rays when a star lands right. */
function Burst() {
  return (
    <motion.span className="pointer-events-none absolute inset-0" initial={{ scale: 0.4, opacity: 1 }} animate={{ scale: 1.9, opacity: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }}>
      <span className="absolute inset-[18%] rounded-full border-2" style={{ borderColor: GOLD }} />
    </motion.span>
  )
}

/** A tiny "F" card that does the move: the clue in Needle, and a caption in the other looks. */
function MoveCard({ move, go, still }: { move: Move; go: boolean; still: boolean }) {
  const m = MOVES[move]
  return (
    <div className="flex items-center gap-2 rounded-2xl bg-card px-3 py-2 shadow-[0_3px_0_var(--color-side)]">
      <div style={{ perspective: 300 }}>
        <div className="grid size-10 place-items-center rounded-xl font-display text-2xl font-bold"
          style={{ background: GOLD, color: PALETTE.sun[2], boxShadow: `0 3px 0 ${GOLD_SIDE}`, transform: T(m.axis, go ? m.deg : 0), transition: still ? 'none' : 'transform 900ms cubic-bezier(.34,1.25,.5,1)' }}>F</div>
      </div>
      <div className="leading-tight">
        <div className="font-display font-bold text-ink">{go ? m.name : 'The sky will move'}</div>
        <div className="text-xs font-semibold text-muted">{go ? (m.mirror ? 'Left and right swap sides' : 'Everything turns together') : 'Watch the F'}</div>
      </div>
    </div>
  )
}

/* ---------- one sky ---------- */

type CellView = { star: boolean; pin: boolean; tap: boolean; hit: boolean; wrong: boolean; missed: boolean }

function Round({ sky, look, onDone }: { sky: Sky; look: Look; onDone: (placed: number) => void }) {
  const { n, move } = sky
  const m = MOVES[move]
  const still = !!useReducedMotion()
  const [phase, setPhase] = useState<Phase>('study')
  const [pin, setPin] = useState<Cell | null>(null)
  const [taps, setTaps] = useState<Cell[]>([])
  const [turned, setTurned] = useState(false)
  const [snap, setSnap] = useState(false)
  const [pi, react] = usePi('memorize')
  const [line, setLine] = useState<ReactNode>('Study the stars, then tap a square to plant your pin.')
  const timers = useRef<number[]>([])
  const later = (ms: number, f: () => void) => { timers.current.push(window.setTimeout(f, still ? Math.min(ms, 150) : ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  useEffect(() => { sky.stars.forEach((_, i) => later(120 + i * 110, () => twinkle(i))) }, [])

  const result = judge(sky, taps)
  const spins = look !== 'needle'
  const has = (xs: readonly Cell[], c: Cell) => xs.some(x => key(x) === key(c))
  const showStars = phase === 'study' || phase === 'reveal' || phase === 'replay'

  const turn = () => {
    setPhase('out'); starsOut(sky.stars.length); buzz(20)
    setLine('Lights out…')
    later(350 + sky.stars.length * 70, () => {
      setPhase('turn'); setTurned(true); turnSound(m.mirror)
      setLine(look === 'needle' ? 'Watch the F, and where your pin hops.' : m.mirror ? 'The sky flips over like a mirror!' : 'The sky turns, and your pin rides along.')
      later(1100, () => { setPhase('recall'); setLine(`Tap the ${sky.stars.length} squares where the stars are now.`) })
    })
  }

  /** Taps arrive as the sky's own, unturned cell. */
  const tapCell = (c: Cell) => {
    if (phase === 'study') { setPin(c); pinDrop(); buzz(15); react('correct'); setLine('Pin in. Turn the sky when you have the shape.'); return }
    if (phase !== 'recall') return
    sfx.tap()
    setTaps(t => has(t, c) ? t.filter(x => key(x) !== key(c)) : t.length < sky.stars.length ? [...t, c] : t)
  }

  const check = () => {
    setPhase('reveal')
    const r = judge(sky, taps)
    r.hit.forEach((_, i) => later(i * 120, () => sfx.plink(i * 2)))
    if (r.wrong.length) later(r.hit.length * 120 + 80, () => sfx.wrong())
    later(r.hit.length * 120 + 200, () => {
      if (r.placed === r.of) { sfx.win(); react('party') } else if (r.placed >= r.of / 2) react('correct'); else react('encourage')
    })
    setLine(r.placed === r.of ? `Every star, right where it went! ${r.of} of ${r.of}.`
      : `${r.placed} of ${r.of} stars placed. The blue outlines are the ones you missed.`)
  }

  /** Show the move again with the stars lit, so you can see why each one landed where it did. */
  const replay = () => {
    setPhase('replay'); setSnap(true); setTurned(false)
    later(60, () => setSnap(false))
    later(500, () => { setTurned(true); turnSound(m.mirror) })
    later(1600, () => setPhase('reveal'))
  }

  /** The cell drawn at display square d is this sky cell (Needle draws turned cells in place; the spinning looks turn the whole board). */
  const origin = (d: Cell): Cell => (!spins && turned ? apply(inverse(move), d, n) : d)
  const view = (c: Cell): CellView => ({
    star: showStars && has(sky.stars, c),
    pin: !!pin && key(pin) === key(c),
    tap: has(taps, c),
    hit: (phase === 'reveal') && has(result.hit, c),
    wrong: (phase === 'reveal') && has(result.wrong, c),
    missed: (phase === 'reveal') && has(result.missed, c),
  })

  const boardTransform = spins ? T(m.axis, turned ? m.deg : 0) : 'none'
  const undo = spins ? T(m.axis, turned ? -m.deg : 0) : 'none'
  const ease = snap || still ? 'none' : 'transform 1000ms cubic-bezier(.34,1.2,.5,1)'
  const cellPct = 100 / n
  const centre = (c: Cell) => [(c[1] + 0.5) * cellPct, (c[0] + 0.5) * cellPct] as const
  const threadTo = look === 'threads' && pin
    ? phase === 'study' ? sky.stars : phase === 'recall' ? taps : phase === 'reveal' || phase === 'replay' ? sky.stars : []
    : []

  const grid = (
    <div className="relative grid" style={{ gridTemplateColumns: `repeat(${n}, 1fr)`, aspectRatio: '1' }}>
      {look === 'threads' && pin && (
        <svg className="pointer-events-none absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <AnimatePresence>
            {threadTo.map(s => {
              const [x1, y1] = centre(pin), [x2, y2] = centre(s)
              const wrong = phase === 'recall' ? false : !has(taps, s) && phase === 'reveal'
              return <motion.line key={`${phase === 'recall' ? 'tap' : 'star'}-${key(s)}`} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={wrong ? MISS : GOLD} strokeWidth={0.9} strokeLinecap="round" strokeDasharray={wrong ? '2 2' : undefined}
                initial={{ pathLength: 0, opacity: 0.9 }} animate={{ pathLength: 1, opacity: phase === 'recall' ? 0.7 : 0.9 }} exit={{ opacity: 0 }}
                transition={{ duration: 0.35, ease: 'easeOut' }} />
            })}
          </AnimatePresence>
        </svg>
      )}
      {Array.from({ length: n * n }, (_, i) => {
        const d: Cell = [Math.floor(i / n), i % n]
        const c = origin(d)
        const v = view(c)
        const size = n <= 4 ? 34 : n === 5 ? 30 : 26
        const starIndex = sky.stars.findIndex(s => key(s) === key(c))
        return (
          <button key={key(d)} onClick={() => tapCell(c)} aria-label={`square ${d[0] + 1}, ${d[1] + 1}`}
            className="relative grid aspect-square place-items-center outline-none" disabled={!(phase === 'study' || phase === 'recall')}>
            <span className="absolute size-1.5 rounded-full bg-white/15" />
            <span className="relative grid place-items-center" style={{ transform: undo, transition: ease }}>
              <AnimatePresence>
                {v.star && !v.missed && (
                  <motion.span key={`star-${key(c)}-${phase === 'study' ? 's' : 'r'}`} layoutId={spins ? undefined : `star-${key(c)}`}
                    initial={phase === 'replay' && !spins ? false : { scale: 0, rotate: -40, opacity: 0 }} animate={{ scale: v.hit ? [1.5, 1] : 1, rotate: 0, opacity: 1 }}
                    exit={phase === 'replay' ? { opacity: 0, transition: { duration: 0 } } : { scale: 0.2, opacity: 0, y: 8, transition: { duration: 0.35, delay: Math.max(0, starIndex) * 0.07 } }}
                    transition={{ type: 'spring', stiffness: 420, damping: 16, delay: phase === 'study' ? 0.1 + starIndex * 0.11 : phase === 'reveal' ? result.hit.findIndex(h => key(h) === key(c)) * 0.12 : 0 }}
                    className="relative grid place-items-center" style={{ filter: `drop-shadow(0 0 6px ${GOLD})` }}>
                    <StarGlyph size={size} fill={GOLD} stroke={GOLD_SIDE} />
                    {v.hit && <Burst />}
                  </motion.span>
                )}
                {v.missed && (
                  <motion.span key={`miss-${key(c)}`} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: [0, 1, 0.4, 1] }} transition={{ duration: 0.8, delay: 0.3 }}>
                    <StarGlyph size={size} fill="transparent" stroke={MISS} hollow />
                  </motion.span>
                )}
                {v.tap && !v.star && !v.wrong && phase === 'recall' && (
                  <motion.span key={`tap-${key(c)}`} initial={{ scale: 1.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
                    <StarGlyph size={size} fill="transparent" stroke={GOLD} hollow />
                  </motion.span>
                )}
                {v.wrong && (
                  <motion.span key={`wrong-${key(c)}`} initial={{ x: 0 }} animate={{ x: [0, -5, 5, -3, 0], opacity: [1, 1, 1, 1, 0.55] }} transition={{ duration: 0.45, delay: 0.25 }}
                    className="grid place-items-center">
                    <Icon name="x" size={size * 0.8} weight={3} style={{ color: PALETTE.coral[0] }} />
                  </motion.span>
                )}
              </AnimatePresence>
              {v.pin && (
                <motion.span layoutId={spins ? undefined : 'pin'} key="pin" className="absolute -top-1"
                  initial={spins ? { y: -30, opacity: 0 } : false} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 18 }}>
                  {spins && <motion.span className="absolute left-1/2 top-[70%] size-8 -translate-x-1/2 rounded-full border-2" style={{ borderColor: PIN }}
                    initial={{ scale: 0.2, opacity: 1 }} animate={{ scale: 1.6, opacity: 0 }} transition={{ duration: 0.5 }} />}
                  <PinGlyph size={size * 0.9} />
                </motion.span>
              )}
            </span>
          </button>
        )
      })}
    </div>
  )

  const dim = phase === 'out' || phase === 'turn' || phase === 'recall'
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <MoveCard move={move} go={turned} still={snap || still} />
        {phase === 'recall' && <span className="rounded-full bg-soft px-3 py-1 font-display font-bold text-ink num">{taps.length}/{sky.stars.length}</span>}
      </div>
      <LayoutGroup>
        {spins ? (
          <div className="relative mx-auto aspect-square w-full max-w-[380px]" style={{ perspective: 900 }}>
            <div className="absolute inset-0 rounded-full" style={{ boxShadow: `0 8px 0 ${NIGHT[1]}`, background: NIGHT[1] }} />
            <div className="absolute inset-0 rounded-full" style={{ transform: boardTransform, transition: ease, transformStyle: 'preserve-3d' }}>
              <motion.div className="absolute inset-0 rounded-full" animate={{ filter: dim ? 'brightness(0.75)' : 'brightness(1)' }}
                style={{ background: `radial-gradient(circle at 50% 40%, #3a2f86, ${NIGHT[0]} 70%)` }} />
              {(['N', 'E', 'S', 'W'] as const).map((l, i) => (
                <span key={l} className="absolute font-display text-sm font-bold" style={{
                  left: `${50 + 45 * Math.sin(i * Math.PI / 2)}%`, top: `${50 - 45 * Math.cos(i * Math.PI / 2)}%`,
                  transform: `translate(-50%,-50%) ${undo}`, transition: ease, color: l === 'N' ? PIN : 'rgba(255,255,255,.6)',
                }}>{l}</span>
              ))}
              <div className="absolute inset-[15%]">{grid}</div>
            </div>
          </div>
        ) : (
          <motion.div className="mx-auto w-full max-w-[380px] rounded-3xl p-3" animate={{ filter: dim ? 'brightness(0.8)' : 'brightness(1)' }}
            style={{ background: `linear-gradient(180deg, #3a2f86, ${NIGHT[0]})`, boxShadow: `0 6px 0 ${NIGHT[1]}` }}>
            {grid}
          </motion.div>
        )}
      </LayoutGroup>
      <div className="mt-3"><PiSays pi={pi}>{line}</PiSays></div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {phase === 'study' && <Btn tone="violet" className="flex-1 py-3 font-display text-lg" disabled={!pin} onClick={turn}>{pin ? 'Turn the sky' : 'Plant your pin first'}</Btn>}
        {phase === 'recall' && <Btn tone="mint" className="flex-1 py-3 font-display text-lg" disabled={taps.length < sky.stars.length} onClick={check}>
          {taps.length < sky.stars.length ? `Tap ${sky.stars.length - taps.length} more` : 'Light them up'}</Btn>}
        {phase === 'reveal' && <>
          <Chip on={false} onClick={replay}><Icon name="refresh" size={16} /> Show the move</Chip>
          <Btn tone="sun" className="flex-1 py-3 font-display text-lg" onClick={() => onDone(result.placed)}>Next sky</Btn>
        </>}
      </div>
    </div>
  )
}

/* ---------- the run ---------- */

function Pips({ scores, of }: { scores: number[]; of: number }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: SKIES }, (_, i) => {
        const s = scores[i]
        return <motion.span key={i} initial={false} animate={{ scale: s === undefined ? 1 : [1.4, 1] }}
          className="grid h-7 min-w-7 place-items-center rounded-full px-1.5 text-xs font-bold num"
          style={{ background: s === undefined ? 'var(--color-soft)' : s === of ? GOLD : PALETTE.lilac[0], color: s === undefined ? 'var(--color-muted)' : PALETTE.sun[2] }}>
          {s === undefined ? i + 1 : `${s}/${of}`}</motion.span>
      })}
    </div>
  )
}

function RunEnd({ scores, of, again }: { scores: number[]; of: number; again: () => void }) {
  const placed = scores.reduce((a, b) => a + b, 0), total = of * SKIES
  const stars = runStars(placed, total)
  const [pi, react] = usePi('idle')
  useEffect(() => { react(stars === 3 ? 'party' : 'proud'); if (stars === 3) sfx.win() }, [])
  return (
    <Card className="text-center">
      <div className="font-display text-2xl font-bold text-ink">{placed} of {total} stars placed</div>
      <div className="my-3 flex justify-center gap-2">
        {[1, 2, 3].map(i => (
          <motion.span key={i} initial={{ scale: 0, rotate: -60 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 14, delay: 0.2 + i * 0.18 }}
            onAnimationStart={() => { if (i <= stars) window.setTimeout(() => sfx.plink(i * 3), 200 + i * 180) }}>
            <StarGlyph size={44} fill={i <= stars ? GOLD : 'transparent'} stroke={i <= stars ? GOLD_SIDE : 'var(--color-line)'} />
          </motion.span>
        ))}
      </div>
      <div className="mb-3"><PiSays pi={pi}>{stars === 3 ? 'A perfect sky, five times over!' : stars === 2 ? 'So close. Two or fewer stars off in the whole run.' : 'Try planting the pin inside the biggest cluster next time.'}</PiSays></div>
      <Btn tone="violet" className="w-full py-3 font-display text-lg" onClick={again}>New run</Btn>
    </Card>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <div className="mt-4 rounded-2xl bg-soft p-3 text-sm font-semibold leading-snug text-body">{children}</div>
}

export default function CompassProto() {
  const [look, setLook] = useState<Look>('dome')
  const [level, setLevel] = useState<Level>('easy')
  const [run, setRun] = useState(0)
  const [scores, setScores] = useState<number[]>([])
  const [sky, setSky] = useState<Sky>(() => makeSky('easy'))
  const restart = (lv = level) => { setScores([]); setSky(makeSky(lv)); setRun(r => r + 1) }
  const done = scores.length >= SKIES
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Compass" sub="Plant a pin, watch the sky turn, tap where the stars went." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={look} onChange={v => { setLook(v); restart() }} options={[{ v: 'dome', label: 'A · Dome' }, { v: 'needle', label: 'B · Needle' }, { v: 'threads', label: 'C · Threads' }]} />
        <Segmented value={level} onChange={v => { setLevel(v); restart(v) }} options={[{ v: 'easy', label: 'Easy' }, { v: 'normal', label: 'Normal' }, { v: 'hard', label: 'Hard' }]} />
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Chip on={false} onClick={() => setSky(makeSky(level))}><Icon name="refresh" size={16} /> New sky</Chip>
        <Chip on={false} onClick={() => [0, 1, 2, 3].forEach(i => window.setTimeout(() => twinkle(i), i * 110))}>♪ Twinkle (new)</Chip>
        <Chip on={false} onClick={pinDrop}>♪ Pin (new)</Chip>
        <Chip on={false} onClick={() => starsOut(5)}>♪ Lights out (new)</Chip>
        <Chip on={false} onClick={() => turnSound(false)}>♪ Turn (new)</Chip>
        <Chip on={false} onClick={() => turnSound(true)}>♪ Mirror (new)</Chip>
      </div>
      <div className="mb-3 flex items-center justify-between"><Pips scores={scores} of={LEVELS[level].stars} /><span className="text-xs font-bold text-muted">{LEVELS[level].label}</span></div>
      {done ? <RunEnd key={run} scores={scores} of={LEVELS[level].stars} again={() => restart()} />
        : <Round key={`${run}-${look}-${scores.length}-${sky.stars.map(key).join('|')}`} sky={sky} look={look}
          onDone={p => { setScores(s => [...s, p]); setSky(makeSky(level)) }} />}
      <Note>
        This sky: {sky.stars.length} stars, move "{MOVES[sky.move].name}". {LEVELS[level].strays ? 'One stray star sits away from the cluster, so where you put the pin matters.' : 'All stars touch, so a pin in the middle carries the whole shape.'}
        {' '}Stars for a run of {SKIES}: 3 for every star, 2 for two or fewer missed, else 1. Study isn't timed.
      </Note>
    </div>
  )
}
