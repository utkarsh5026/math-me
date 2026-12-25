import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { usePi } from '../components/Mascot'
import { blast } from '../components/Celebrate'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { CREATURES, HEARTS, makeWing, wingAt, wingMs, type Creature, type Start, type Wing } from './pattern-rules'
import { Coach, Hud, Over, Ready } from './pattern-kit'

/**
 * Version 3, Wings. Half of a creature lights up; you paint the other half
 * from memory, so every pattern has to be turned over in your head. When the
 * halves match it comes alive, flies off the board, and moves into your garden.
 */

type Phase = 'ready' | 'show' | 'paint' | 'alive' | 'over'
/** Wing colours: [light, main, dark, spots]. */
const HUES = [
  ['#ffd0e2', '#ff8fb8', '#d65a8a', '#fff6b0'], ['#ffe7a3', '#ffb52e', '#d97a00', '#fff'], ['#c9f0ff', '#6fd3ff', '#2a7fd6', '#fff6b0'], ['#d9ffd0', '#5fd68a', '#138a66', '#fff6b0'],
  ['#e6dcff', '#a68bff', '#5b3fd0', '#ffe066'], ['#ffd9c2', '#ff8a5c', '#c9482a', '#fff6b0'], ['#ffc9c9', '#ff6b6b', '#b8324a', '#ffe7a3'], ['#c8fff0', '#2fd3b0', '#0f7f86', '#fff'],
] as const
/** One spot of the grid, in drawing units. */
const U = 10
const MARGIN = 7

export function WingsGame() {
  const reduce = !!useReducedMotion()
  const [phase, setPhase] = useState<Phase>('ready')
  const [i, setI] = useState(0)
  const [wing, setWing] = useState<Wing>(() => makeWing(Math.random, 0))
  /** Which group of spots is lit, −1 for none. */
  const [flash, setFlash] = useState(-1)
  const [found, setFound] = useState<number[]>([])
  const [out, setOut] = useState<number[]>([])
  const [hearts, setHearts] = useState(HEARTS)
  const [clean, setClean] = useState(0)
  const [slip, setSlip] = useState(false)
  const [garden, setGarden] = useState<Wing[]>([])
  const [pi, react] = usePi(phase === 'show' ? 'memorize' : phase === 'paint' ? 'focus' : 'idle')
  useImmersive(phase !== 'ready' && phase !== 'over')
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }
  const sing = (w: Wing, x: number) => sfx.patternNote(Math.floor(x / w.w), x % w.w, Math.max(w.w, w.h))

  const deal = (n: number) => {
    const w = makeWing(Math.random, n)
    timers.current.forEach(clearTimeout); timers.current = []
    setI(n); setWing(w); setFound([]); setOut([]); setSlip(false); setFlash(-1); setPhase('show')
    // Time to see who it is, then each group of spots: on, held, off.
    let t = 750
    w.flashes.forEach((g, k) => {
      later(() => setFlash(k), t)
      g.forEach((x, j) => later(() => sing(w, x), t + j * 80))
      t += wingMs(g.length, n)
      later(() => { setFlash(-1); sfx.patternHush() }, t)
      t += 260
    })
    later(() => setPhase('paint'), t - 200)
  }
  const start = (s: Start) => { sfx.pick(); setHearts(HEARTS); setClean(0); setGarden([]); deal(wingAt(s)) }

  const tap = (x: number) => {
    if (phase !== 'paint' || found.includes(x) || out.includes(x) || wing.shown.includes(x)) return
    if (!wing.answer.includes(x)) {
      // A tap on the half that lit is never charged: it is not where you paint.
      if (!canPaint(wing, x)) return
      sfx.bonk(); buzz(40); react('oops'); setOut([...out, x]); setSlip(true); setClean(0); setHearts(hearts - 1)
      if (hearts <= 1) { setPhase('over'); sfx.womp() }
      return
    }
    buzz(8); sing(wing, x)
    const got = [...found, x]
    setFound(got)
    if (got.length < wing.answer.length) return
    setPhase('alive'); react(slip ? 'cheer' : 'starstruck'); sfx.found(); later(() => sfx.patternShimmer(), 250)
    const run = slip ? 0 : clean + 1
    setClean(run)
    // Three clean ones in a row win a heart back.
    if (run && run % 3 === 0) { setHearts(h => Math.min(HEARTS, h + 1)); blast(0.4) }
    later(() => { setGarden(g => [...g, wing]); sfx.wheee(garden.length % 4) }, 1750)
    later(() => deal(i + 1), 2150)
  }

  if (phase === 'ready') return (
    <Ready go="Wake them up" onGo={start}
      note={{ 'Warm-up': 'Butterflies with 3 spots first.', Normal: 'From 5 spots, all three creatures.', Tough: 'From 7 spots, on bigger wings, in two flashes.' }}
      steps={[
        [<Sketch key="a" step={0} />, 'Half of it lights up', 'Remember the spots before they go dark.'],
        [<Sketch key="b" step={1} />, 'Paint the other half', 'Butterflies and puffers mirror. Flowers turn.'],
        [<Sketch key="c" step={2} />, 'It comes alive', 'It moves into your garden. Three clean in a row win a heart back.'],
      ]} />
  )
  const c = CREATURES[wing.kind], over = phase === 'over'
  const msg = phase === 'show' ? (wing.flashes.length > 1 ? `Two flashes! ${c.rule}` : c.rule) : phase === 'paint' ? `${found.length} of ${wing.answer.length} spots painted.`
    : phase === 'alive' ? c.done : 'It stays asleep this time. The dashed spots are the ones it still needed.'
  return (
    <div>
      <Hud hearts={hearts} items={[['Garden', garden.length], ['Clean run', clean]]} />
      <Garden list={garden} reduce={reduce} />
      <div className="relative overflow-hidden rounded-b-3xl p-3" style={{ background: 'linear-gradient(#2a1f5c,#3b2a86)', boxShadow: '0 5px 0 #1a1240' }}>
        <Stars />
        <AnimatePresence mode="wait">
          <motion.div key={i} className="relative mx-auto" style={{ maxWidth: Math.min(350, Math.round((380 * (wing.w * U + 28)) / (wing.h * U + 32))) }}
            initial={reduce ? false : { scale: 0.5, opacity: 0, y: 40 }}
            animate={phase === 'alive' && !reduce ? { scale: [1, 1.05, 1.05, 0.2], y: [0, -6, -6, -230], opacity: [1, 1, 1, 0.6], rotate: [0, -2, 2, 10] } : { scale: 1, opacity: 1, y: 0 }}
            transition={phase === 'alive' ? { duration: 1.8, times: [0, 0.15, 0.6, 1], ease: 'easeInOut' } : { type: 'spring', stiffness: 320, damping: 22 }}>
            <CreatureArt wing={wing} lit={flash >= 0 ? wing.flashes[flash] : []} found={found} out={out} alive={phase === 'alive'} missed={over} onTap={phase === 'paint' ? tap : undefined} />
          </motion.div>
        </AnimatePresence>
      </div>
      <Coach pi={pi}>{msg}</Coach>
      <Over show={over} big={garden.length} unit={garden.length === 1 ? 'creature in your garden' : 'creatures in your garden'} onAgain={() => setPhase('ready')}
        line={wing.kind === 'flower' ? 'Tip: turn one petal in your head, tap it, then turn it again.' : 'Tip: a spot near the body stays near the body, and a spot at the edge stays at the edge.'} />
    </div>
  )
}

/** Whether a spot is on a part you paint, so a tap on the half that lit costs nothing. */
export function canPaint(w: Wing, x: number): boolean {
  const r = Math.floor(x / w.w), c = x % w.w
  if (w.kind === 'butterfly') return (c >= w.w / 2) !== w.swap
  if (w.kind === 'puffer') return (r >= w.h / 2) !== w.swap
  return !(r < 3 && c < 3)
}

// ------------------------------------------------------------ the creatures

const OUTLINE: Record<Creature, (w: number, h: number) => { d: string; cls: string }[]> = {
  // Two wings with a dent halfway down, hinged on the body.
  butterfly: (w, h) => {
    const m = w / 2, e = MARGIN
    const side = (s: 1 | -1) => { const o = m + s * (m + e), n = m + s * (m - 1); return `M${m} ${h * 0.2}C${m + s * m * 0.3} ${-e * 1.6} ${o} ${-e * 1.7} ${o} ${h * 0.2}Q${o} ${h * 0.44} ${n} ${h * 0.5}Q${o} ${h * 0.56} ${o} ${h * 0.8}C${o} ${h + e * 1.7} ${m + s * m * 0.35} ${h + e * 1.6} ${m} ${h * 0.8}z` }
    return [{ d: side(-1), cls: 'pt-flapL' }, { d: side(1), cls: 'pt-flapR' }]
  },
  // One round body, puffing up and down from its middle.
  puffer: (w, h) => {
    const m = h / 2, e = MARGIN
    const side = (s: 1 | -1) => {
      const o = m + s * (m + e * 0.6), fin = m + s * (m + e * 1.9)
      return `M${w + e} ${m}C${w + e} ${m + s * m * 0.85} ${w * 1.04} ${o} ${w * 0.76} ${o}Q${w * 0.52} ${fin} ${w * 0.3} ${fin}Q${w * 0.4} ${o} ${w * 0.3} ${o}C${w * -0.06} ${o} ${-e} ${m + s * m * 0.85} ${-e} ${m}z`
    }
    return [{ d: side(-1), cls: 'pt-flapT' }, { d: side(1), cls: 'pt-flapB' }]
  },
  // Four petals, pinched where they meet.
  flower: w => {
    const m = w / 2
    return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => {
      const at = (x: number, y: number) => `${m + a * x} ${m + b * y}`
      return { cls: '', d: `M${m} ${m}L${at(0.7, m - 8)}C${at(1, m + 9)} ${at(m * 0.72, m + 10)} ${at(m + 2, m + 2)}C${at(m + 10, m * 0.72)} ${at(m + 9, 1)} ${at(m - 8, 0.7)}z` }
    })
  },
}

/** Which of the outline's pieces a spot sits on, so it moves with it. */
function pieceOf(w: Wing, x: number): number {
  const r = Math.floor(x / w.w), c = x % w.w
  if (w.kind === 'butterfly') return c < w.w / 2 ? 0 : 1
  if (w.kind === 'puffer') return r < w.h / 2 ? 0 : 1
  return r < w.h / 2 ? (c < w.w / 2 ? 0 : 1) : c < w.w / 2 ? 3 : 2
}

/** A creature on its grid: asleep and grey while you work on it, in full colour once it is whole. `small` is one in the garden. */
export function CreatureArt({ wing, lit = [], found = [], out = [], alive = false, missed = false, onTap, small = false }: {
  wing: Wing; lit?: readonly number[]; found?: readonly number[]; out?: readonly number[]; alive?: boolean; missed?: boolean; onTap?: (x: number) => void; small?: boolean
}) {
  const { w, h, kind } = wing, W = w * U, H = h * U, [pale, main, dark, spot] = HUES[wing.hue], awake = alive || small
  const id = `pt-${kind}-${wing.hue}-${small ? 's' : 'b'}`
  const all = Array.from({ length: w * h }, (_, x) => x), pieces = OUTLINE[kind](W, H)
  const key = (x: number) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap?.(x) } }
  const pad = small ? 6 : 14
  return (
    <svg viewBox={`${-pad} ${-pad - 4} ${W + pad * 2} ${H + pad * 2 + 4}`} className="block w-full" overflow="visible" role={small ? undefined : 'group'} aria-hidden={small || undefined} aria-label={small ? undefined : `${CREATURES[kind].name}, ${w} by ${h} spots`}>
      <defs><radialGradient id={id}><stop offset="0" stopColor={awake ? pale : '#6d5fa8'} /><stop offset="0.65" stopColor={awake ? main : '#54478f'} /><stop offset="1" stopColor={awake ? dark : '#43377c'} /></radialGradient></defs>
      {kind === 'puffer' && <path className={awake ? 'pt-flapT' : undefined} style={{ transformOrigin: '100% 50%' }} d={`M-4 ${H / 2}C-9 ${H / 2 - 4} -10 ${H / 2 - 14} -15 ${H / 2 - 13}Q-12 ${H / 2} -15 ${H / 2 + 13}C-10 ${H / 2 + 14} -9 ${H / 2 + 4} -4 ${H / 2}z`} fill={awake ? main : '#54478f'} stroke={awake ? dark : '#8f80cf'} strokeWidth="1" strokeLinejoin="round" />}
      <g className={kind === 'flower' && awake ? 'pt-spin' : undefined}>
        {pieces.map((p, k) => (
          <g key={k} className={awake && p.cls ? p.cls : undefined}>
            <path d={p.d} fill={`url(#${id})`} stroke={awake ? dark : '#8f80cf'} strokeWidth={awake ? 1.4 : 0.9} strokeLinejoin="round" style={{ transition: 'stroke .3s' }} />
            {all.filter(x => pieceOf(wing, x) === k).map(x => {
              const cx = (x % w) * U + U / 2, cy = Math.floor(x / w) * U + U / 2
              const mine = found.includes(x), shown = wing.shown.includes(x), on = lit.includes(x) || mine || (awake && (shown || wing.answer.includes(x)))
              const bad = out.includes(x), need = missed && wing.answer.includes(x) && !mine, paint = canPaint(wing, x)
              if (awake && !on) return null
              if (small) return <circle key={x} cx={cx} cy={cy} r={3.4} fill={spot} />
              return (
                <g key={x} onClick={onTap && paint ? () => onTap(x) : undefined} role={onTap && paint ? 'button' : undefined} tabIndex={onTap && paint ? 0 : undefined} onKeyDown={onTap && paint ? key(x) : undefined}
                  aria-label={onTap && paint ? `Row ${Math.floor(x / w) + 1}, column ${(x % w) + 1}${mine ? ', painted' : bad ? ', not there' : ''}` : undefined} className={onTap && paint ? 'cursor-pointer' : undefined}>
                  <rect x={cx - U / 2} y={cy - U / 2} width={U} height={U} fill="transparent" />
                  <circle cx={cx} cy={cy} r={paint || awake ? 3.7 : 3} fill={bad ? '#ff6b6b' : '#2a1f5c'} opacity={awake ? 0 : bad ? 0.9 : paint ? 0.55 : 0.28} />
                  {/* A spot pops in when it lights or is painted. */}
                  <motion.circle cx={cx} cy={cy} fill={spot} stroke={awake ? dark : '#fff'} strokeWidth={0.5} initial={false} animate={{ r: on ? 3.9 : 0, opacity: on ? 1 : 0 }} transition={{ type: 'spring', stiffness: 520, damping: 16 }} />
                  {lit.includes(x) && <motion.circle cx={cx} cy={cy} fill="none" stroke={spot} initial={{ r: 3, opacity: 0.9, strokeWidth: 1.2 }} animate={{ r: 9, opacity: 0, strokeWidth: 0.2 }} transition={{ duration: 0.55 }} />}
                  {bad && <path d={`M${cx - 1.7} ${cy - 1.7}l3.4 3.4M${cx + 1.7} ${cy - 1.7}l-3.4 3.4`} stroke="#fff" strokeWidth="1.1" strokeLinecap="round" />}
                  {need && <circle cx={cx} cy={cy} r={3.7} fill="none" stroke="#fff" strokeWidth="0.9" strokeDasharray="1.8 1.4" />}
                </g>
              )
            })}
          </g>
        ))}
      </g>
      <Body kind={kind} W={W} H={H} awake={awake} dark={dark} />
    </svg>
  )
}

/** The middle of the creature, with a face that sleeps until it is whole. */
function Body({ kind, W, H, awake, dark }: { kind: Creature; W: number; H: number; awake: boolean; dark: string }) {
  const ink = '#2a1f5c', fur = awake ? '#ffe9a8' : '#a99ce0'
  const face = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      {awake ? <><g className="pt-blink"><circle cx="-2" cy="-0.4" r="1" fill={ink} /><circle cx="2" cy="-0.4" r="1" fill={ink} /></g><path d="M-1.6 1.4q1.6 1.8 3.2 0" fill="none" stroke={ink} strokeWidth="0.8" strokeLinecap="round" /></>
        : <path d="M-3 -0.4q1 0.9 2 0M1 -0.4q1 0.9 2 0M-0.6 1.8h1.2" fill="none" stroke={ink} strokeWidth="0.7" strokeLinecap="round" />}
    </g>
  )
  if (kind === 'flower') return <><circle cx={W / 2} cy={H / 2} r="4.6" fill={fur} stroke={awake ? dark : '#6d5fa8'} strokeWidth="0.8" />{face(W / 2, H / 2, 0.95)}</>
  if (kind === 'puffer') return <><rect x={0} y={H / 2 - 0.7} width={W} height="1.4" rx="0.7" fill={awake ? dark : '#8f80cf'} opacity="0.6" /><ellipse cx={W + 5} cy={H / 2} rx="5.6" ry="6.4" fill={fur} stroke={awake ? dark : '#6d5fa8'} strokeWidth="0.8" />{face(W + 5.6, H / 2, 1.15)}</>
  return (
    <>
      <path d={`M${W / 2 - 1} -4Q${W / 2 - 3} -12 ${W / 2 - 8} -12M${W / 2 + 1} -4Q${W / 2 + 3} -12 ${W / 2 + 8} -12`} fill="none" stroke={awake ? dark : '#8f80cf'} strokeWidth="1.1" strokeLinecap="round" />
      <rect x={W / 2 - 1.5} y={0} width="3" height={H - 2} rx="1.5" fill={awake ? dark : '#6d5fa8'} />
      <circle cx={W / 2} cy="-2" r="5" fill={fur} stroke={awake ? dark : '#6d5fa8'} strokeWidth="0.8" />{face(W / 2, -2, 1.05)}
    </>
  )
}

/** Everyone you have woken this run, flying, swimming and spinning about in their own wings. */
function Garden({ list, reduce }: { list: Wing[]; reduce: boolean }) {
  const shown = list.slice(-10), skip = list.length - shown.length
  return (
    <div className="relative mt-3 overflow-hidden rounded-t-3xl" style={{ height: 104, background: 'linear-gradient(#8fd8ff,#d9f3ff 62%,#7cc24a 62%,#5aa53a)' }} role="img" aria-label={`Your garden: ${list.length} creatures`}>
      <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 360 104" preserveAspectRatio="none">
        <circle cx="322" cy="22" r="13" fill="#ffc83d" /><g fill="#fff" opacity="0.85"><ellipse cx="62" cy="20" rx="24" ry="8" /><ellipse cx="80" cy="15" rx="15" ry="8" /><ellipse cx="226" cy="30" rx="20" ry="6" /></g>
        <path d="M0 68q60-18 130-4t230-6v46H0z" fill="#6bb23f" />
      </svg>
      {list.length === 0 && <span className="absolute inset-x-0 bottom-2 text-center text-sm font-extrabold text-deep">Your garden is waiting</span>}
      {shown.map((w, k) => {
        const n = skip + k, left = 4 + ((n * 34 + Math.floor(n / 3) * 11) % 84), flower = w.kind === 'flower'
        return (
          <motion.span key={n} className="absolute" style={{ left: `${left}%`, top: flower ? 50 + (n % 3) * 6 : 6 + ((n * 23) % 34), width: 40 }} initial={reduce ? false : { y: 70, scale: 1.8, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 15 }}>
            {flower && <svg aria-hidden viewBox="0 0 40 30" className="absolute left-0 top-[24px] w-full"><path d="M20 0v30M20 18q10-10 12-2-6 4-12 4" stroke="#2f7d32" strokeWidth="3" fill="none" strokeLinecap="round" /></svg>}
            <span className={flower ? 'relative block' : 'pt-roam block'} style={{ animationDelay: `${-n * 1.3}s`, animationDuration: `${7 + (n % 4)}s` }}><CreatureArt wing={w} small /></span>
          </motion.span>
        )
      })}
    </div>
  )
}

function Stars() {
  return <svg aria-hidden className="absolute inset-0 h-full w-full">{Array.from({ length: 26 }, (_, k) => <circle key={k} className="pt-blink" style={{ animationDelay: `${-(k % 9) * 0.5}s` }} cx={`${(k * 37) % 100}%`} cy={`${(k * 53) % 100}%`} r={k % 4 ? 1.3 : 2.2} fill="#fff" opacity="0.4" />)}</svg>
}

/** The three little pictures in How to play. */
function Sketch({ step }: { step: number }) {
  const wing: Wing = { kind: 'butterfly', w: 6, h: 5, shown: [1, 14, 24], answer: [4, 15, 29], swap: false, hue: 0, flashes: [[1, 14, 24]] }
  return <span className="block" style={{ width: 48 }}><CreatureArt wing={wing} small={step === 2} lit={step === 0 ? wing.shown : []} found={step === 1 ? wing.answer : []} /></span>
}
