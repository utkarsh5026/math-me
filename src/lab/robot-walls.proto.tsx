import { useRef, useState, type ReactNode } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { getData } from '../lib/storage'
import { buzz } from '../lib/sound'

/**
 * Prototype: new looks for the walls in Robots (src/pages/Robots.tsx).
 *
 * Today's walls are 6px lilac bars. Here the same Hard-sized board is drawn
 * with four wall styles, each with its own reaction when a robot slides into
 * it ("Bump"). Walls are drawn in one SVG in cell units (viewBox 0 0 n n), in
 * passes (side, face, shine), so the pieces of an L join without seams.
 *
 * Fake board only: nothing here touches storage or src/lib/robots.ts.
 */

const N = 6
/** A wall segment: on the right of cell (r, c), or below it. */
type Seg = { r: number; c: number; s: 'r' | 'd' }
const SEGS: Seg[] = [
  { r: 1, c: 1, s: 'd' }, { r: 1, c: 1, s: 'r' },
  { r: 2, c: 3, s: 'r' }, { r: 2, c: 4, s: 'd' },
  { r: 4, c: 2, s: 'r' }, { r: 4, c: 2, s: 'd' },
  { r: 0, c: 3, s: 'r' }, { r: 3, c: 0, s: 'd' },
]
/** The wall Zip hits in the demo: sliding up column 4 from row 5, it stops under this one at row 3. */
const HIT = 3
const STAR = { r: 3, c: 3 }
const ROBOTS = [{ r: 5, c: 4, face: '#ff6b6b', side: '#d64545' }, { r: 0, c: 5, face: '#6fd3ff', side: '#2a9fd6' }, { r: 1, c: 3, face: '#22c493', side: '#138a66' }]

/** A segment's two end points, in cell units. */
const ends = (g: Seg) => g.s === 'r' ? [g.c + 1, g.r, g.c + 1, g.r + 1] : [g.c, g.r + 1, g.c + 1, g.r + 1]
/** Every grid point a wall ends at, once each (for posts and rivets). */
const POINTS = [...new Set(SEGS.flatMap(g => { const [a, b, c, d] = ends(g); return [`${a},${b}`, `${c},${d}`] }))].map(p => p.split(',').map(Number))

type Style = 'now' | 'toy' | 'brick' | 'neon' | 'bumper'
const STYLES: { v: Style; label: string; title: string; idea: string; pros: string; cons: string }[] = [
  { v: 'now', label: 'Now', title: 'Today', idea: 'Thin lilac bars, 6px.', pros: 'Clean, never hides a cell.', cons: 'Reads as a grid line, not a solid thing a robot crashes into. Flat next to the chunky robots.' },
  { v: 'toy', label: 'Toy', title: 'Toy blocks', idea: 'Chunky violet blocks with the app’s 3D side, a shine on top and studs, like a plastic building set. On a bump the block squashes and springs back.', pros: 'Closest to the app’s own look (same depth as Btn and Card). Strong in both themes.', cons: 'Thickest style, so it eats a little into each cell on 6×6.' },
  { v: 'brick', label: 'Brick', title: 'Brick walls', idea: 'Two orange bricks per cell with mortar gaps and a darker side. On a bump the bricks jolt one after another and a puff of dust comes off.', pros: 'Instantly says “wall, you can’t pass” to anyone, even a small child.', cons: 'Busier; orange sits near Zip’s red, so Zip pops a little less.' },
  { v: 'neon', label: 'Neon', title: 'Neon barriers', idea: 'Dark rails with a glowing sky-blue core and rivets at the ends, a robot lab. On a bump the rail flashes bright and throws a spark.', pros: 'Feels sci-fi and fits robots. Gorgeous in dark mode.', cons: 'Glow is softer in light mode. The only style with a blur, which the app otherwise avoids.' },
  { v: 'bumper', label: 'Bumper', title: 'Hazard bumpers', idea: 'Yellow and ink striped rubber bumpers, like a robot test track. On a bump the bumper squishes and pushes the robot back a touch.', pros: 'Says “this is what stops you” most clearly, and the squish is the most fun bump.', cons: 'Loudest look: stripes compete with the star and the move glows.' },
]

export default function RobotWallsProto() {
  const [style, setStyle] = useState<Style>('toy')
  const [all, setAll] = useState(false)
  const s = STYLES.find(x => x.v === style)!
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Robot walls" sub="Prototype. Four new looks for the walls in Robots, on the same board." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={all ? 'all' : 'one'} onChange={v => setAll(v === 'all')} options={[{ v: 'one', label: 'One' }, { v: 'all', label: 'Side by side' }]} />
      </div>
      {all ? (
        <div className="grid grid-cols-2 gap-3">
          {STYLES.map(x => (
            <div key={x.v}>
              <p className="mb-1 font-display text-base font-bold">{x.title}</p>
              <Board style={x.v} small />
            </div>
          ))}
        </div>
      ) : (
        <>
          <div className="mb-3 overflow-x-auto"><Segmented value={style} onChange={setStyle} options={STYLES.map(x => ({ v: x.v, label: x.label }))} /></div>
          <Board style={style} key={style} />
          <Card className="mt-4 text-left">
            <h2 className="font-display text-xl font-bold">{s.title}</h2>
            <p className="mt-1 font-semibold leading-relaxed text-body">{s.idea}</p>
            <p className="mt-2 font-semibold leading-relaxed text-body"><b className="text-ink">Good:</b> {s.pros}</p>
            <p className="mt-1 font-semibold leading-relaxed text-body"><b className="text-ink">Watch out:</b> {s.cons}</p>
          </Card>
        </>
      )}
    </div>
  )
}

/** The board: checker floor and star like the real game, the chosen walls, three plain robots and a Bump demo. */
function Board({ style, small }: { style: Style; small?: boolean }) {
  const reduce = !!useReducedMotion()
  const zip = useRef<SVGGElement>(null)
  const wall = useRef<SVGGElement>(null)
  const [fxKey, setFxKey] = useState(0)

  const bump = () => {
    const z = zip.current, w = wall.current
    if (!z || !w) return
    const t = reduce ? 0 : 220
    z.animate([{ transform: 'translate(0px, 0px)' }, { transform: 'translate(0px, -2px)' }], { duration: t, easing: 'cubic-bezier(.2,.8,.25,1)', fill: 'forwards' })
    window.setTimeout(() => {
      wallSound(style); buzz(10)
      setFxKey(k => k + 1)
      if (reduce) return
      const o: KeyframeAnimationOptions = { duration: 260, easing: 'ease-out' }
      if (style === 'toy') w.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(1.08,.6)' }, { transform: 'scale(.97,1.1)' }, { transform: 'scale(1,1)' }], o)
      if (style === 'brick') [...w.children].forEach((b, i) => (b as SVGElement).animate([{ transform: 'translate(0,0)' }, { transform: 'translate(0,-.06px)' }, { transform: 'translate(0,0)' }], { duration: 140, delay: i * 50 }))
      if (style === 'neon') w.animate([{ filter: 'brightness(1)' }, { filter: 'brightness(2.2)' }, { filter: 'brightness(1)' }], { duration: 380 })
      if (style === 'bumper') {
        w.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(1.04,.45)' }, { transform: 'scale(1,1.15)' }, { transform: 'scale(1,1)' }], { duration: 320, easing: 'ease-out' })
        z.animate([{ transform: 'translate(0px, -2px)' }, { transform: 'translate(0px, -1.82px)' }, { transform: 'translate(0px, -2px)' }], { duration: 320, easing: 'ease-out', fill: 'forwards' })
      }
      if (style === 'now') w.animate([{ opacity: 1 }, { opacity: .5 }, { opacity: 1 }], { duration: 200 })
      // Zip's own squash against the wall, as in the real game.
      z.querySelector('rect')?.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(1.1,.84)' }, { transform: 'scale(1,1)' }], { duration: 170, easing: 'ease-out' })
    }, t)
    window.setTimeout(() => z.animate([{ transform: 'translate(0px, 0px)' }], { duration: 0, fill: 'forwards' }), t + 1100)
  }

  const hit = SEGS[HIT]
  const [hx1, hy1, hx2, hy2] = ends(hit)
  return (
    <div>
      <div className={`relative mx-auto aspect-square w-full rounded-3xl bg-card shadow-[0_6px_0_var(--color-side)] ${small ? 'p-1.5' : 'max-w-[440px] p-2'}`}>
        <svg viewBox={`-0.15 -0.15 ${N + 0.3} ${N + 0.3}`} className="h-full w-full overflow-visible rounded-2xl" role="img" aria-label={`Robots board with ${style} walls`}>
          <defs>
            <pattern id={`haz-${small ? 's' : 'b'}`} patternUnits="userSpaceOnUse" width=".26" height=".26" patternTransform="rotate(45)">
              <rect width=".26" height=".26" fill="#ffc83d" /><rect width=".12" height=".26" fill="#2a1f5c" />
            </pattern>
            <filter id={`glow-${small ? 's' : 'b'}`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation=".06" /></filter>
            <clipPath id={`floor-${small ? 's' : 'b'}`}><rect width={N} height={N} rx=".35" /></clipPath>
          </defs>
          <g clipPath={`url(#floor-${small ? 's' : 'b'})`}>
            {Array.from({ length: N * N }, (_, i) => {
              const r = Math.floor(i / N), c = i % N
              return <rect key={i} x={c} y={r} width={1} height={1} style={{ fill: (r + c) % 2 ? 'var(--color-line)' : 'var(--color-soft)' }} />
            })}
          </g>
          <path transform={`translate(${STAR.c + 0.14} ${STAR.r + 0.14}) scale(${0.72 / 24})`} fill="#ff6b6b" stroke="#d64545" strokeWidth="1.2" d="M12 2.5l2.9 6 6.6.8-4.9 4.6 1.3 6.5L12 17.2l-5.9 3.2 1.3-6.5L2.5 9.3l6.6-.8z" />
          <Walls style={style} id={small ? 's' : 'b'} skip={HIT} />
          {/* The wall Zip hits is drawn on its own so it can react. */}
          <g ref={wall} style={{ transformBox: 'fill-box', transformOrigin: 'center' }}><Walls style={style} id={small ? 's' : 'b'} only={HIT} /></g>
          <g key={fxKey}>{fxKey > 0 && !reduce && <HitFx style={style} x={(hx1 + hx2) / 2} y={(hy1 + hy2) / 2} />}</g>
          {ROBOTS.map((b, i) => (
            <g key={i} ref={i === 0 ? zip : undefined}>
              <g transform={`translate(${b.c} ${b.r})`}>
                <rect x=".09" y=".09" width=".82" height=".82" rx=".23" fill={b.face} style={{ transformBox: 'fill-box', transformOrigin: '50% 0%' }} />
                <rect x=".09" y=".8" width=".82" height=".11" rx=".05" fill={b.side} />
                {[.36, .64].map(x => <g key={x}><circle cx={x} cy=".43" r=".11" fill="#fff" /><circle cx={x} cy={i === 0 ? '.39' : '.43'} r=".055" fill="#2a1f5c" /></g>)}
              </g>
            </g>
          ))}
        </svg>
      </div>
      {!small && (
        <div className="mx-auto mt-4 grid max-w-[440px] grid-cols-2 gap-3">
          <Btn tone="violet" depth={5} className="px-3 text-base" onClick={bump}>Bump a wall</Btn>
          <Btn tone="white" depth={5} className="px-3 text-base" onClick={() => wallSound(style)}>Play sound</Btn>
        </div>
      )}
    </div>
  )
}

/** All walls (or one, or all but one) in a style. Passes go side, face, shine so joints have no seams. */
function Walls({ style, id, only, skip }: { style: Style; id: string; only?: number; skip?: number }) {
  const segs = SEGS.map((g, i) => ({ g, i })).filter(({ i }) => (only === undefined || i === only) && i !== skip)
  const line = (g: Seg, p: { dx?: number; dy?: number; ext?: number; inset?: number }, props: Record<string, unknown>, key: string) => {
    const [x1, y1, x2, y2] = ends(g), e = (p.ext ?? 0) - (p.inset ?? 0), h = g.s === 'd'
    return <line key={key} x1={x1 - (h ? e : 0) + (p.dx ?? 0)} y1={y1 - (h ? 0 : e) + (p.dy ?? 0)} x2={x2 + (h ? e : 0) + (p.dx ?? 0)} y2={y2 + (h ? 0 : e) + (p.dy ?? 0)} {...props} />
  }
  const pts = only === undefined ? POINTS : []
  let out: ReactNode = null
  if (style === 'now') out = segs.map(({ g, i }) => line(g, { ext: 0.03 }, { style: { stroke: 'light-dark(#4a2fc4,#c9b8ff)' }, strokeWidth: 0.085, strokeLinecap: 'round' }, `n${i}`))
  if (style === 'toy') out = <>
    {segs.map(({ g, i }) => line(g, { dy: 0.07 }, { stroke: '#4a2fc4', strokeWidth: 0.22, strokeLinecap: 'round' }, `s${i}`))}
    {segs.map(({ g, i }) => line(g, {}, { stroke: '#7b61ff', strokeWidth: 0.22, strokeLinecap: 'round' }, `f${i}`))}
    {segs.map(({ g, i }) => line(g, { dy: g.s === 'd' ? -0.04 : 0, dx: g.s === 'r' ? -0.04 : 0, inset: 0.08 }, { stroke: '#fff', strokeOpacity: 0.35, strokeWidth: 0.05, strokeLinecap: 'round' }, `h${i}`))}
    {segs.map(({ g, i }) => { const [x1, y1, x2, y2] = ends(g); return <circle key={`k${i}`} cx={(x1 + x2) / 2} cy={(y1 + y2) / 2} r=".045" fill="#9a85e6" /> })}
  </>
  if (style === 'brick') out = <>
    {segs.map(({ g, i }) => line(g, { dy: 0.06, inset: 0.02 }, { stroke: '#a8521c', strokeWidth: 0.22, strokeLinecap: 'round' }, `m${i}`))}
    {segs.flatMap(({ g, i }) => {
      const [x1, y1] = ends(g), h = g.s === 'd'
      return [0, 1].map(k => {
        const a = (h ? x1 : y1) + k * 0.5 - (k === 0 ? 0.08 : 0), len = 0.5 + 0.08 - 0.04
        const r = h ? { x: a + 0.02, y: y1 - 0.11, width: len, height: 0.2 } : { x: x1 - 0.11, y: a + 0.02, width: 0.22, height: len }
        return <g key={`b${i}${k}`}><rect {...r} rx=".04" fill="#ffa76b" /><rect x={r.x + 0.03} y={r.y + 0.03} width={r.width - 0.06} height=".035" rx=".02" fill="#fff" fillOpacity=".4" /></g>
      })
    })}
  </>
  if (style === 'neon') out = <>
    {segs.map(({ g, i }) => line(g, {}, { stroke: '#2a1f5c', strokeWidth: 0.24, strokeLinecap: 'round' }, `c${i}`))}
    {segs.map(({ g, i }) => line(g, { inset: 0.05 }, { stroke: '#6fd3ff', strokeWidth: 0.16, strokeLinecap: 'round', filter: `url(#glow-${id})` }, `g${i}`))}
    {segs.map(({ g, i }) => line(g, { inset: 0.05 }, { stroke: '#e8f8ff', strokeWidth: 0.06, strokeLinecap: 'round' }, `w${i}`))}
    {pts.map(([x, y]) => <circle key={`p${x},${y}`} cx={x} cy={y} r=".13" fill="#2a1f5c" stroke="#6fd3ff" strokeWidth=".04" />)}
  </>
  if (style === 'bumper') out = <>
    {segs.map(({ g, i }) => line(g, { dy: 0.06 }, { stroke: '#1a1438', strokeWidth: 0.24, strokeLinecap: 'round' }, `s${i}`))}
    {segs.map(({ g, i }) => line(g, {}, { stroke: `url(#haz-${id})`, strokeWidth: 0.24, strokeLinecap: 'round' }, `f${i}`))}
  </>
  return <>{out}</>
}

/** The extra flourish where Zip hits: dust for bricks, a spark for neon, a ring for the others. */
function HitFx({ style, x, y }: { style: Style; x: number; y: number }) {
  const fade = (el: SVGElement | null, frames: Keyframe[], ms: number) => { el?.animate(frames, { duration: ms, easing: 'ease-out', fill: 'forwards' }) }
  if (style === 'brick') return <>{[-0.25, 0, 0.25].map((d, k) => (
    <circle key={k} cx={x + d} cy={y + 0.12} r=".06" fill="#d6c3a8" ref={el => fade(el, [{ transform: 'translate(0,0)', opacity: .9 }, { transform: `translate(${d * 0.6}px,.22px)`, opacity: 0 }], 420)} />
  ))}</>
  if (style === 'neon') return <>{[0, 60, 120, 180, 240, 300].map(a => {
    const rx = Math.cos((a * Math.PI) / 180) * 0.28, ry = Math.sin((a * Math.PI) / 180) * 0.28
    return <line key={a} x1={x} y1={y} x2={x + rx * 0.4} y2={y + ry * 0.4} stroke="#e8f8ff" strokeWidth=".035" strokeLinecap="round"
      ref={el => fade(el, [{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${rx}px,${ry}px)`, opacity: 0 }], 300)} />
  })}</>
  if (style === 'now') return null
  return <circle cx={x} cy={y} r=".2" fill="none" stroke={style === 'toy' ? '#7b61ff' : '#ffc83d'} strokeWidth=".05"
    style={{ transformBox: 'fill-box', transformOrigin: 'center' }} ref={el => fade(el, [{ transform: 'scale(.5)', opacity: 1 }, { transform: 'scale(2.2)', opacity: 0 }], 360)} />
}

/** Proposed bump sounds, one per style, made like the notes in src/lib/sound.ts. They respect the sound toggle. */
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
function wallSound(style: Style) {
  try { if (!getData().sound) return } catch { return }
  if (style === 'now') tone(200, 0, 0.09, 'sine', 0.09, 140) // today's sfx.bump
  if (style === 'toy') { tone(320, 0, 0.08, 'triangle', 0.12, 220); tone(900, 0, 0.03, 'sine', 0.05) } // plastic clack
  if (style === 'brick') { tone(150, 0, 0.12, 'sine', 0.16, 90); tone(260, 0.02, 0.05, 'square', 0.03) } // dull thud
  if (style === 'neon') { tone(1200, 0, 0.12, 'sawtooth', 0.04, 500); tone(180, 0, 0.1, 'sine', 0.08) } // zap
  if (style === 'bumper') { tone(260, 0, 0.18, 'sine', 0.12, 520); tone(520, 0.06, 0.12, 'sine', 0.06, 340) } // boing
}
