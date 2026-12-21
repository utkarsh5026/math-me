import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { Net, type Face } from '../components/UntanglePieces'
import { circleStart, isUntangled, moveDot, SIZE, tangles, type Edge, type Pt } from '../lib/untangle'
import { getData } from '../lib/storage'

/**
 * Prototype: Untangle pictures (docs/hooks/untangle.md, untangle-1).
 *
 * Some boards are secretly a picture. The player untangles as usual; on the
 * win the dots glide from wherever they were left into the picture, it fills
 * in, its name pops up, and it joins a gallery on the Untangle page.
 *
 * Three looks for that reveal and the gallery:
 * - Pop-out: candy fills spring in behind the happy dots, a name banner, a
 *   gallery of candy frames with grey silhouettes of pictures not found yet.
 * - Sketchbook: the board turns to paper, a pen traces the picture and a
 *   watercolour wash fills it, a handwritten caption; gallery of taped
 *   snapshots, unfound ones are dashed "?" frames.
 * - Night sky: the board turns to night, dots become stars, the lines glow as
 *   a constellation with its name; gallery is a star chart, unfound ones only
 *   faint stars.
 *
 * Fake data only: three Learn-size pictures, a local gallery, no storage.
 */

type Look = 'pop' | 'sketch' | 'sky'
type Pic = {
  id: string
  name: string
  /** "A house!" */
  a: string
  pts: Pt[]
  edges: Edge[]
  /** Areas to fill, as loops of dots, with their candy tone. */
  fills: { loop: number[]; tone: Tone }[]
  /** Small details drawn once the dots are in place (a door, an eye). */
  extra: (tone: (t: Tone) => string) => ReactNode
}

// Learn size: 6 dots, 7 to 9 lines, no crossings, no line within a dot's reach of another dot.
const PICS: Pic[] = [
  {
    id: 'house', name: 'House', a: 'A house!',
    // 0 bottom left, 1 door, 2 bottom right, 3 top right, 4 top left, 5 roof
    pts: [{ x: 260, y: 800 }, { x: 500, y: 800 }, { x: 740, y: 800 }, { x: 740, y: 480 }, { x: 260, y: 480 }, { x: 500, y: 220 }],
    edges: [[0, 1], [1, 2], [2, 3], [3, 4], [0, 4], [4, 5], [3, 5]],
    fills: [{ loop: [0, 1, 2, 3, 4], tone: 'sun' }, { loop: [4, 5, 3], tone: 'coral' }],
    extra: c => <>
      <rect x={445} y={610} width={110} height={150} rx={16} fill={c('orange')} />
      <rect x={330} y={545} width={90} height={80} rx={12} fill={c('sky')} />
      <rect x={580} y={545} width={90} height={80} rx={12} fill={c('sky')} />
    </>,
  },
  {
    id: 'fish', name: 'Fish', a: 'A fish!',
    // 0 nose, 1 top, 2 tail joint, 3 bottom, 4 tail top, 5 tail bottom
    pts: [{ x: 170, y: 500 }, { x: 430, y: 290 }, { x: 650, y: 500 }, { x: 430, y: 710 }, { x: 850, y: 300 }, { x: 850, y: 700 }],
    edges: [[0, 1], [1, 2], [2, 3], [0, 3], [2, 4], [2, 5], [4, 5]],
    fills: [{ loop: [0, 1, 2, 3], tone: 'sky' }, { loop: [2, 4, 5], tone: 'orange' }],
    extra: c => <>
      <circle cx={320} cy={460} r={30} fill="#fff" /><circle cx={326} cy={462} r={15} fill="#2a1f5c" />
      <path d="M470 400Q520 500 470 600" fill="none" stroke={c('violet')} strokeWidth={14} strokeLinecap="round" opacity={0.5} />
    </>,
  },
  {
    id: 'rocket', name: 'Rocket', a: 'A rocket!',
    // 0 nose, 1 left shoulder, 2 right shoulder, 3 bottom left, 4 bottom right, 5 flame
    pts: [{ x: 500, y: 160 }, { x: 370, y: 420 }, { x: 630, y: 420 }, { x: 370, y: 720 }, { x: 630, y: 720 }, { x: 500, y: 890 }],
    edges: [[0, 1], [0, 2], [1, 2], [1, 3], [2, 4], [3, 4], [3, 5], [4, 5]],
    fills: [{ loop: [0, 1, 2], tone: 'coral' }, { loop: [1, 2, 4, 3], tone: 'lilac' }, { loop: [3, 4, 5], tone: 'sun' }],
    extra: c => <>
      <circle cx={500} cy={545} r={62} fill={c('sky')} stroke="#fff" strokeWidth={14} />
    </>,
  },
]
/** How many pictures the real gallery would hold (6 per level). */
const GALLERY = 18

/** A tangled start for a picture: the most tangled of a few circle orders. */
function tangledStart(p: Pic): Pt[] {
  let best = circleStart(p.pts.length, Math.random), c = tangles(p.edges, best).count
  for (let k = 0; k < 40; k++) {
    const s = circleStart(p.pts.length, Math.random), n = tangles(p.edges, s).count
    if (n > c) { best = s; c = n }
  }
  return best
}

/** A layout the player might have left: the picture turned, flipped and shrunk, so the glide has somewhere to come from. */
function playerLayout(p: Pic): Pt[] {
  const a = 0.5 + Math.random() * 1.6, s = 0.78, flip = Math.random() < 0.5 ? -1 : 1
  const pts = p.pts.map(q => {
    const x = (q.x - SIZE / 2) * flip, y = q.y - SIZE / 2
    return { x: Math.round(SIZE / 2 + s * (x * Math.cos(a) - y * Math.sin(a))), y: Math.round(SIZE / 2 + s * (x * Math.sin(a) + y * Math.cos(a))) }
  })
  return isUntangled(p.edges, pts) ? pts : p.pts
}

/** Each dot springs (ease out with a little overshoot) from `from` to `to`, one after another. */
function useGlide(onDone: () => void) {
  const [pos, setPos] = useState<Pt[] | null>(null)
  const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const start = (from: Pt[], to: Pt[], instant: boolean) => {
    cancelAnimationFrame(raf.current)
    if (instant) { setPos(to); onDone(); return }
    const t0 = performance.now(), dur = 620, gap = 55
    const back = (t: number) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2 }
    const step = () => {
      const e = performance.now() - t0
      setPos(from.map((p, i) => {
        const t = Math.max(0, Math.min(1, (e - i * gap) / dur)), k = back(t)
        return { x: p.x + (to[i].x - p.x) * k, y: p.y + (to[i].y - p.y) * k }
      }))
      if (e < dur + gap * from.length) raf.current = requestAnimationFrame(step)
      else { setPos(to); onDone() }
    }
    raf.current = requestAnimationFrame(step)
  }
  return [pos, start, () => setPos(null)] as const
}

// ---------------------------------------------------------------- proposed sounds (move into sfx when built)

let ctx: AudioContext | null = null
function beep(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: number) {
  try { if (!getData().sound) return } catch { return }
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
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
const SOUND: Record<Look, () => void> = {
  // A bright "ta-da": C E G C up on a triangle, then a high sparkle.
  pop: () => { [523, 659, 784, 1047].forEach((f, i) => beep(f, i * 0.07, 0.16, 'triangle', 0.13)); beep(1568, 0.32, 0.4, 'sine', 0.07) },
  // Two quick pen scratches, then a soft sine G B D G.
  sketch: () => { beep(1300, 0, 0.07, 'sawtooth', 0.025, 700); beep(1100, 0.1, 0.07, 'sawtooth', 0.025, 600); [392, 494, 587, 784].forEach((f, i) => beep(f, 0.22 + i * 0.09, 0.22, 'sine', 0.12)) },
  // A shimmer of high pentatonic notes over a low hum.
  sky: () => { [1047, 1175, 1319, 1568, 1760, 2093].forEach((f, i) => beep(f, i * 0.06, 0.55, 'sine', 0.045)); beep(262, 0, 0.9, 'sine', 0.09) },
}

// ---------------------------------------------------------------- the picture, drawn in each look

const path = (pts: readonly Pt[], loop: number[]) => `M${loop.map(i => `${pts[i].x} ${pts[i].y}`).join('L')}Z`
const candy = (t: Tone) => PALETTE[t][0]

/** Pop-out: candy fills spring up from the middle behind the dots, then the details. */
function PopFills({ pic, still }: { pic: Pic; still: boolean }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="pointer-events-none absolute inset-0 size-full overflow-visible">
      {pic.fills.map((f, i) => (
        <motion.path key={i} d={path(pic.pts, f.loop)} fill={candy(f.tone)} stroke={PALETTE[f.tone][1]} strokeWidth={10} strokeLinejoin="round"
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          initial={still ? false : { scale: 0.2, opacity: 0 }} animate={{ scale: 1, opacity: 0.9 }}
          transition={{ type: 'spring', stiffness: 380, damping: 14, delay: 0.05 + i * 0.12 }} />
      ))}
      <motion.g initial={still ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
        transition={{ type: 'spring', stiffness: 420, damping: 16, delay: 0.45 }}>
        {pic.extra(candy)}
      </motion.g>
    </svg>
  )
}

/** Sketchbook: a pen traces each line, then a watercolour wash soaks in. */
function SketchPicture({ pic, still }: { pic: Pic; still: boolean }) {
  const wash = (t: Tone) => PALETTE[t][0]
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full overflow-visible">
      <defs>
        <filter id="wash" x="-10%" y="-10%" width="120%" height="120%">
          <feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves={2} seed={4} />
          <feDisplacementMap in="SourceGraphic" scale={22} />
        </filter>
      </defs>
      <g filter="url(#wash)">
        {pic.fills.map((f, i) => (
          <motion.path key={i} d={path(pic.pts, f.loop)} fill={wash(f.tone)} initial={still ? false : { opacity: 0 }} animate={{ opacity: 0.55 }}
            transition={{ duration: 0.7, delay: 0.75 + i * 0.15 }} />
        ))}
        <motion.g initial={still ? false : { opacity: 0 }} animate={{ opacity: 0.75 }} transition={{ duration: 0.6, delay: 1.1 }}>{pic.extra(wash)}</motion.g>
      </g>
      {pic.edges.map(([u, v], i) => (
        <motion.path key={i} d={`M${pic.pts[u].x} ${pic.pts[u].y}L${pic.pts[v].x} ${pic.pts[v].y}`} fill="none" stroke="var(--color-ink)" strokeWidth={11} strokeLinecap="round"
          initial={still ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.18, delay: i * 0.09, ease: 'easeInOut' }} />
      ))}
      {pic.pts.map((p, i) => (
        <motion.circle key={i} cx={p.x} cy={p.y} r={16} fill="var(--color-ink)" initial={still ? false : { scale: 0 }} animate={{ scale: 1 }}
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }} transition={{ type: 'spring', stiffness: 600, damping: 18, delay: 0.1 + i * 0.05 }} />
      ))}
      <motion.text x={SIZE / 2} y={985} textAnchor="middle" fontSize={78} fontWeight={700} fill="var(--color-ink)" className="font-display"
        style={{ fontStyle: 'italic' }} transform={`rotate(-3 ${SIZE / 2} 965)`}
        initial={still ? false : { opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2, type: 'spring', stiffness: 300, damping: 18 }}>
        {pic.a.toLowerCase()}
      </motion.text>
    </svg>
  )
}

/** Night sky: the lines glow one after another and the dots twinkle as stars, with the constellation's name. */
function SkyPicture({ pic, still }: { pic: Pic; still: boolean }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="absolute inset-0 size-full overflow-visible">
      <defs>
        <filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={9} result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
        <radialGradient id="star"><stop offset="0" stopColor="#fff" /><stop offset="0.35" stopColor={PALETTE.sun[0]} /><stop offset="1" stopColor={PALETTE.sun[0]} stopOpacity={0} /></radialGradient>
      </defs>
      <g filter="url(#glow)">
        {pic.edges.map(([u, v], i) => (
          <motion.path key={i} d={`M${pic.pts[u].x} ${pic.pts[u].y}L${pic.pts[v].x} ${pic.pts[v].y}`} fill="none" stroke="#cfc4ff" strokeWidth={7} strokeLinecap="round"
            initial={still ? false : { pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 0.9 }} transition={{ duration: 0.35, delay: 0.15 + i * 0.1 }} />
        ))}
      </g>
      {pic.pts.map((p, i) => (
        <g key={i} transform={`translate(${p.x} ${p.y})`}>
          <motion.circle r={70} fill="url(#star)" initial={still ? false : { scale: 0 }} animate={still ? { scale: 1 } : { scale: [0, 1.4, 1, 1.15, 1] }}
            transition={still ? { duration: 0 } : { duration: 2.4, delay: i * 0.08, times: [0, 0.15, 0.3, 0.65, 1], repeat: Infinity, repeatDelay: 0.6 + (i % 3) * 0.5 }} />
          <path d="M0-34L6-6 34 0 6 6 0 34-6 6-34 0-6-6Z" fill="#fff" />
        </g>
      ))}
      <motion.text x={SIZE / 2} y={975} textAnchor="middle" fontSize={56} fontWeight={700} fill="#fff" letterSpacing={18} className="font-display"
        initial={still ? false : { opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.9, duration: 0.8 }}>
        {`THE ${pic.name.toUpperCase()}`}
      </motion.text>
    </svg>
  )
}

/** A few faint background stars for the night look. */
const SKY_DOTS = Array.from({ length: 40 }, (_, i) => ({ x: (i * 373) % 1000, y: (i * 617 + 89) % 1000, r: 2 + (i % 3) * 1.5 }))

// ---------------------------------------------------------------- gallery, in each look

/** A small drawing of a picture: coloured when found, a grey silhouette (Pop-out) or nothing when not. */
function Mini({ pic, found, look }: { pic: Pic; found: boolean; look: Look }) {
  if (look === 'sky') return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="size-full">
      {found && pic.edges.map(([u, v], i) => <line key={i} x1={pic.pts[u].x} y1={pic.pts[u].y} x2={pic.pts[v].x} y2={pic.pts[v].y} stroke="#cfc4ff" strokeWidth={22} strokeLinecap="round" />)}
      {pic.pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={found ? 46 : 22} fill={found ? PALETTE.sun[0] : '#8b80c9'} opacity={found ? 1 : 0.6} />)}
    </svg>
  )
  if (look === 'sketch' && !found) return null
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={`size-full ${found ? '' : 'text-line'}`}>
      {pic.fills.map((f, i) => <path key={i} d={path(pic.pts, f.loop)} fill={found ? candy(f.tone) : 'currentColor'} opacity={found && look === 'sketch' ? 0.6 : 1} />)}
      {found && pic.extra(candy)}
      {found && pic.edges.map(([u, v], i) => <line key={i} x1={pic.pts[u].x} y1={pic.pts[u].y} x2={pic.pts[v].x} y2={pic.pts[v].y}
        stroke={look === 'sketch' ? 'var(--color-ink)' : '#7d68d6'} strokeWidth={look === 'sketch' ? 22 : 30} strokeLinecap="round" />)}
    </svg>
  )
}

function Gallery({ look, found, fresh }: { look: Look; found: ReadonlySet<string>; fresh: string | null }) {
  const slots = Array.from({ length: 9 }, (_, i) => PICS[i] ?? null)
  const count = <span className="num font-display">{found.size} / {GALLERY} pictures</span>
  const pop = (id: string | undefined) => (id && id === fresh ? { initial: { scale: 0.3, rotate: -12 }, animate: { scale: 1, rotate: 0 }, transition: { type: 'spring' as const, stiffness: 420, damping: 12, delay: 0.3 } } : {})

  if (look === 'sky') return (
    <div className="mt-4 rounded-3xl bg-[#1b1446] p-4 text-white shadow-[0_5px_0_#0e0a2a]">
      <div className="flex items-baseline justify-between"><h2 className="font-display text-xl font-bold">Star chart</h2><span className="text-sm font-bold text-[#cfc4ff]">{count}</span></div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {slots.map((p, i) => (
          <motion.div key={i} {...pop(p?.id)} className="aspect-square rounded-2xl bg-[#241b5a] p-2">
            {p ? <Mini pic={p} found={found.has(p.id)} look="sky" /> : <div className="grid size-full place-items-center text-[#5d52a0]">✦</div>}
            <div className="-mt-1 text-center text-[11px] font-extrabold tracking-widest text-[#cfc4ff]">{p && found.has(p.id) ? p.name.toUpperCase() : '· · ·'}</div>
          </motion.div>
        ))}
      </div>
    </div>
  )

  if (look === 'sketch') return (
    <div className="mt-4 rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
      <div className="flex items-baseline justify-between"><h2 className="font-display text-xl font-bold">Sketchbook</h2><span className="text-sm font-bold text-muted">{count}</span></div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {slots.map((p, i) => {
          const has = !!p && found.has(p.id)
          return (
            <motion.div key={i} {...pop(p?.id)} style={{ rotate: ((i * 7) % 9) - 4 }}
              className={`relative aspect-square rounded-xl p-2 ${has ? 'bg-[#fffaf0] shadow-[0_3px_0_var(--color-side)] dark:bg-[#2c2550]' : 'border-[3px] border-dashed border-line'}`}>
              {has && <div className="absolute -top-2 left-1/2 h-4 w-10 -translate-x-1/2 rotate-[-4deg] rounded-sm bg-sun/70" />}
              {has ? <Mini pic={p} found look="sketch" /> : <div className="grid size-full place-items-center font-display text-3xl font-bold text-line">?</div>}
            </motion.div>
          )
        })}
      </div>
    </div>
  )

  return (
    <Card className="mt-4">
      <div className="flex items-baseline justify-between"><h2 className="font-display text-xl font-bold">Pictures</h2><span className="text-sm font-bold text-muted">{count}</span></div>
      <div className="mt-3 grid grid-cols-3 gap-3">
        {slots.map((p, i) => {
          const has = !!p && found.has(p.id), tone: Tone = (['sun', 'sky', 'pink', 'mint', 'lilac', 'orange'] as Tone[])[i % 6]
          return (
            <motion.div key={i} {...pop(p?.id)} className="aspect-square rounded-2xl p-1.5"
              style={{ background: has ? PALETTE[tone][0] : 'var(--color-soft)', boxShadow: `0 4px 0 ${has ? PALETTE[tone][1] : 'var(--color-side)'}` }}>
              <div className="size-full rounded-xl bg-card p-1.5">
                {p ? <Mini pic={p} found={has} look="pop" /> : <div className="grid size-full place-items-center font-display text-2xl font-bold text-line">?</div>}
              </div>
            </motion.div>
          )
        })}
      </div>
    </Card>
  )
}

// ---------------------------------------------------------------- the page

type Phase = 'play' | 'glide' | 'shown'

export default function UntanglePicturesProto() {
  const reduce = !!useReducedMotion()
  const [look, setLook] = useState<Look>('pop')
  const [picId, setPicId] = useState('rocket')
  const pic = PICS.find(p => p.id === picId)!
  const [pos, setPos] = useState<Pt[]>(() => tangledStart(pic))
  const [phase, setPhase] = useState<Phase>('play')
  const [held, setHeld] = useState<number | null>(null)
  const [found, setFound] = useState<ReadonlySet<string>>(new Set(['house']))
  const [fresh, setFresh] = useState<string | null>(null)
  const [round, setRound] = useState(0)
  const [pi, react] = usePi('think')
  const [glidePos, glide, clearGlide] = useGlide(() => setPhase('shown'))
  const t = useMemo(() => tangles(pic.edges, pos), [pic, pos])

  const reset = (p: Pic) => { setPos(tangledStart(p)); setPhase('play'); clearGlide(); setFresh(null); setRound(r => r + 1) }
  const reveal = (from: Pt[]) => {
    setPhase('glide'); setHeld(null); react('party'); SOUND[look]()
    glide(from, pic.pts, reduce)
    if (!found.has(pic.id)) { setFound(f => new Set([...f, pic.id])); setFresh(pic.id) }
  }
  useEffect(() => { reset(pic) }, [picId])

  const shownPos = glidePos ?? pos
  const faces: Face[] = Array.from({ length: pic.pts.length }, (_, v) =>
    phase !== 'play' ? 'happy' : held === v ? 'held' : t.upset.has(v) ? 'worried' : 'calm')
  const night = look === 'sky' && phase !== 'play', paper = look === 'sketch' && phase !== 'play'
  const netGone = phase === 'shown' && look !== 'pop'

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Untangle pictures" sub="Prototype · some boards are secretly a picture" back="/lab" />
      <div className="mb-3 flex flex-wrap justify-center gap-2">
        <Segmented value={look} onChange={setLook} options={[{ v: 'pop', label: 'Pop-out' }, { v: 'sketch', label: 'Sketchbook' }, { v: 'sky', label: 'Night sky' }]} />
        <Segmented value={picId} onChange={setPicId} options={PICS.map(p => ({ v: p.id, label: p.name }))} />
      </div>

      <div className="relative mt-3 overflow-hidden rounded-3xl p-2 shadow-[0_5px_0_var(--color-side)] transition-colors duration-700"
        style={{ background: night ? '#1b1446' : paper ? 'repeating-linear-gradient(0deg, transparent 0 38px, var(--color-line) 38px 40px), var(--color-soft)' : 'var(--color-card)' }}>
        {night && <svg viewBox="0 0 1000 1000" className="pointer-events-none absolute inset-0 size-full">
          {SKY_DOTS.map((d, i) => <motion.circle key={i} cx={d.x} cy={d.y} r={d.r} fill="#fff" initial={{ opacity: 0 }} animate={{ opacity: [0.2, 0.8, 0.2] }}
            transition={{ duration: 2 + (i % 4), repeat: Infinity, delay: (i % 7) * 0.3 }} />)}
        </svg>}
        <div className="relative aspect-square">
          {look === 'pop' && phase === 'shown' && <PopFills pic={pic} still={reduce} />}
          <motion.div className="absolute inset-0" animate={{ opacity: netGone ? 0 : 1, scale: netGone && !reduce ? 0.9 : 1 }} transition={{ duration: 0.35 }}>
            <Net key={round} edges={pic.edges} pos={shownPos} faces={faces} deal
              bad={phase === 'play' ? t.bad : undefined} pairs={phase === 'play' ? t.pairs : []} held={held}
              won={phase === 'shown' && look === 'pop' ? { from: 0, hops: pic.pts.map(() => 0) } : null}
              onGrab={phase === 'play' ? v => setHeld(v) : undefined}
              onMove={p => { if (held !== null) setPos(ps => moveDot(ps, held, p)) }}
              onDrop={() => { setHeld(null); if (isUntangled(pic.edges, pos)) reveal(pos) }} />
          </motion.div>
          {phase === 'shown' && look === 'sketch' && <SketchPicture pic={pic} still={reduce} />}
          {phase === 'shown' && look === 'sky' && <SkyPicture pic={pic} still={reduce} />}
        </div>
      </div>

      <AnimatePresence>
        {phase === 'shown' && look === 'pop' && (
          <motion.div key="name" className="-mt-7 flex justify-center" initial={reduce ? false : { scale: 0, rotate: -10, y: 20 }} animate={{ scale: 1, rotate: -3, y: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 11, delay: 0.25 }}>
            <div className="relative z-10 rounded-2xl bg-sun px-6 py-2 font-display text-3xl font-bold text-[#4a2c00] shadow-[0_5px_0_#d99a00]">{pic.a}</div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mt-3 flex items-center gap-3">
        <Mascot {...pi} size={60} />
        <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
          {phase === 'play' ? `Crossings: ${t.count}. Drag the dots, or tap "Untangle it for me".`
            : phase === 'glide' ? 'Wait, the dots are moving…'
            : fresh ? `${pic.a} That one is new. ${found.size} / ${GALLERY} pictures found.` : `${pic.a} You already have this one.`}
        </p>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3">
        <Btn tone="mint" depth={5} className="px-2 text-base" disabled={phase !== 'play'} onClick={() => { const p = playerLayout(pic); setPos(p); reveal(p) }}>Untangle it for me</Btn>
        <Btn tone="white" depth={5} className="px-2 text-base" onClick={() => reset(pic)}>New board</Btn>
        <Btn tone="sun" depth={5} className="px-2 text-base" disabled={phase !== 'shown'} onClick={() => { setPhase('glide'); clearGlide(); setFresh(null); SOUND[look](); react('party'); glide(playerLayout(pic), pic.pts, reduce) }}>Replay reveal</Btn>
        <Btn tone="lilac" depth={5} className="px-2 text-base" onClick={() => SOUND[look]()}>Play sound</Btn>
      </div>
      <button type="button" className="mt-2 w-full text-center text-sm font-bold text-muted underline" onClick={() => { setFound(new Set()); setFresh(null) }}>Empty the gallery</button>

      <Gallery look={look} found={found} fresh={fresh} />
      <p className="mt-2 text-center text-xs font-bold text-muted">Fake gallery: 3 real pictures, the other slots stand for pictures not drawn yet.</p>
    </div>
  )
}
