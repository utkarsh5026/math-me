import { useEffect, useRef, useState } from 'react'
import { motion } from 'motion/react'
import { Card, PALETTE, type Tone } from './ui'
import { SIZE, LEVELS, type Pt } from '../lib/untangle'
import { PICTURES, pictureName, picturesFor, type Detail, type PicTone, type Picture } from '../lib/untanglePictures'

/**
 * Untangle pictures, in the Pop-out look: when a picture board is solved the
 * dots glide into the picture, candy fills spring up behind the happy dots,
 * the details pop on and a banner names it. The gallery on the Untangle page
 * shows each picture found in a candy frame, and a grey silhouette of each one
 * still to find. Data lives in src/lib/untanglePictures.ts.
 */

const INK = '#2a1f5c'
/** A picture tone as a colour: candy faces from PALETTE, plus plain white and ink. */
export const picColour = (t: PicTone) => (t === 'white' ? '#ffffff' : t === 'ink' ? INK : PALETTE[t as Tone][0])
const picSide = (t: PicTone) => (t === 'white' ? '#d8d0f5' : t === 'ink' ? INK : PALETTE[t as Tone][1])

const loopPath = (pts: readonly Pt[], loop: readonly number[]) => `M${loop.map(i => `${pts[i].x} ${pts[i].y}`).join('L')}Z`

function DetailShape({ d, colour }: { d: Detail; colour: (t: PicTone) => string }) {
  if (d.shape === 'circle') return <circle cx={d.x} cy={d.y} r={d.r} fill={colour(d.tone)} />
  if (d.shape === 'rect') return <rect x={d.x} y={d.y} width={d.w} height={d.h} rx={Math.min(d.w, d.h) * 0.18} fill={colour(d.tone)} />
  return <path d={d.d} fill={colour(d.tone)} />
}

/**
 * The reveal layer, drawn behind the board's bands and dots once they are in
 * the picture: each fill springs up from its middle, one after another, then
 * the details pop on. With `still` (reduced motion) it simply appears.
 */
export function PictureFills({ pic, still }: { pic: Picture; still: boolean }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className="pointer-events-none absolute inset-0 size-full overflow-visible" aria-hidden="true">
      {pic.fills.map((f, i) => (
        <motion.path key={i} d={loopPath(pic.pts, f.loop)} fill={picColour(f.tone)} stroke={picSide(f.tone)} strokeWidth={10} strokeLinejoin="round"
          style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          initial={still ? false : { scale: 0.15, opacity: 0, rotate: i % 2 ? 8 : -8 }} animate={{ scale: 1, opacity: 0.92, rotate: 0 }}
          transition={{ type: 'spring', stiffness: 360, damping: 13, delay: 0.05 + i * 0.1 }} />
      ))}
      {pic.details.map((d, i) => (
        <motion.g key={i} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}
          initial={still ? false : { scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 520, damping: 14, delay: 0.35 + pic.fills.length * 0.1 + i * 0.07 }}>
          <DetailShape d={d} colour={picColour} />
        </motion.g>
      ))}
    </svg>
  )
}

/**
 * A small still drawing of a picture: in colour with its lines and dots when
 * found, a flat grey silhouette when not.
 */
export function PictureArt({ pic, found = true }: { pic: Picture; found?: boolean }) {
  return (
    <svg viewBox={`0 0 ${SIZE} ${SIZE}`} className={`block size-full ${found ? '' : 'text-line'}`} role="img" aria-label={found ? pictureName(pic) : 'A picture not found yet'}>
      {pic.fills.map((f, i) => <path key={i} d={loopPath(pic.pts, f.loop)} fill={found ? picColour(f.tone) : 'currentColor'} stroke={found ? picSide(f.tone) : 'currentColor'} strokeWidth={24} strokeLinejoin="round" />)}
      {found && pic.details.map((d, i) => <DetailShape key={i} d={d} colour={picColour} />)}
      {found && pic.edges.map(([u, v], i) => <line key={i} x1={pic.pts[u].x} y1={pic.pts[u].y} x2={pic.pts[v].x} y2={pic.pts[v].y} stroke="#7d68d6" strokeWidth={26} strokeLinecap="round" />)}
      {found && pic.pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={46} fill="#a48ff0" stroke="#7d68d6" strokeWidth={10} />)}
    </svg>
  )
}

/** The name banner under the board: "A house!", with a "New!" sticker and the gallery count for a first find. */
export function PictureBanner({ pic, fresh, count, still }: { pic: Picture; fresh: boolean; count: number; still: boolean }) {
  const name = pictureName(pic)
  return (
    <motion.div className="relative z-10 -mt-8 flex flex-col items-center" initial={still ? false : { scale: 0, rotate: -12, y: 24 }} animate={{ scale: 1, rotate: -3, y: 0 }}
      transition={{ type: 'spring', stiffness: 420, damping: 11, delay: still ? 0 : 0.25 }}>
      <div className="relative rounded-2xl bg-sun px-6 py-2 font-display text-3xl font-bold text-[#4a2c00] shadow-[0_5px_0_#d99a00]" aria-live="polite">
        {name[0].toUpperCase() + name.slice(1)}!
        {fresh && (
          <motion.span className="absolute -top-4 -right-6 rounded-xl bg-coral px-2 py-0.5 text-sm text-white shadow-[0_3px_0_#d64545]"
            initial={still ? false : { scale: 0, rotate: 30 }} animate={{ scale: 1, rotate: 12 }} transition={{ type: 'spring', stiffness: 600, damping: 12, delay: still ? 0 : 0.6 }}>New!</motion.span>
        )}
      </div>
      {fresh && <motion.div className="mt-2 text-sm font-extrabold text-muted" initial={still ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: still ? 0 : 0.8 }}>
        Into your gallery: <span className="num font-display text-ink">{count} / {PICTURES.length}</span>
      </motion.div>}
    </motion.div>
  )
}

const FRAMES: Tone[] = ['sun', 'sky', 'pink', 'mint', 'lilac', 'orange', 'lime']

/** The gallery: one row of frames per level, found pictures in colour, the rest as silhouettes. The newest find pops in. */
export function Gallery({ found, fresh }: { found: ReadonlySet<string>; fresh: string | null }) {
  const count = PICTURES.filter(p => found.has(p.id)).length
  return (
    <Card className="mt-4">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-xl font-bold">Pictures</h2>
        <span className="text-sm font-bold text-muted"><span className="num font-display text-ink">{count} / {PICTURES.length}</span> found</span>
      </div>
      <p className="mt-1 text-sm font-semibold text-muted">Some networks are secretly a picture. Untangle one to find it.</p>
      {LEVELS.filter(l => picturesFor(l).length > 0).map(level => (
        <div key={level} className="mt-3">
          <div className="mb-1 text-xs font-extrabold tracking-wider text-muted">{level.toUpperCase()}</div>
          <div className="grid grid-cols-7 gap-1.5">
            {picturesFor(level).map((p, i) => {
              const has = found.has(p.id), tone = FRAMES[(i + LEVELS.indexOf(level) * 2) % FRAMES.length]
              return (
                <motion.div key={p.id} title={has ? p.name : undefined} className="aspect-square rounded-xl p-1"
                  style={{ background: has ? PALETTE[tone][0] : 'var(--color-soft)', boxShadow: `0 3px 0 ${has ? PALETTE[tone][1] : 'var(--color-side)'}` }}
                  initial={p.id === fresh ? { scale: 0.2, rotate: -20 } : false} animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 420, damping: 11, delay: 0.2 }}>
                  <div className="size-full rounded-lg bg-card p-0.5"><PictureArt pic={p} found={has} /></div>
                </motion.div>
              )
            })}
          </div>
        </div>
      ))}
    </Card>
  )
}

/**
 * The glide: each dot springs (ease out with a little overshoot) from where
 * the player left it to its place in the picture, one after another. `start`
 * with `instant` (reduced motion) jumps straight there. Returns the dots to
 * draw while gliding (null when not), and whether it has finished.
 */
export function useGlide() {
  const [state, setState] = useState<{ pos: Pt[] | null; done: boolean }>({ pos: null, done: false })
  const raf = useRef(0)
  useEffect(() => () => cancelAnimationFrame(raf.current), [])
  const start = (from: readonly Pt[], to: readonly Pt[], instant: boolean) => {
    cancelAnimationFrame(raf.current)
    if (instant) { setState({ pos: [...to], done: true }); return }
    const t0 = performance.now(), dur = 620, gap = 55
    const back = (t: number) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2 }
    const step = () => {
      const e = performance.now() - t0
      if (e >= dur + gap * from.length) { setState({ pos: [...to], done: true }); return }
      setState({
        done: false,
        pos: from.map((p, i) => {
          const k = back(Math.max(0, Math.min(1, (e - i * gap) / dur)))
          return { x: p.x + (to[i].x - p.x) * k, y: p.y + (to[i].y - p.y) * k }
        }),
      })
      raf.current = requestAnimationFrame(step)
    }
    raf.current = requestAnimationFrame(step)
  }
  return { ...state, start }
}

/** How long the glide takes for n dots, in ms, so the page can time what comes after. */
export const glideMs = (n: number) => 620 + 55 * n
