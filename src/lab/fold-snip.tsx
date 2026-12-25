import { useEffect, useMemo, useRef, type PointerEvent } from 'react'
import { useReducedMotion } from 'motion/react'
import { canon, norm, NORMAL, apply, same, TURNS, type Face, type Sq } from '../lib/fold'
import { about, axisAngle, BOX, EDGES, flatShape, loose, mm, onePiece, OPENINGS, rotX, rotY, sideTo, spring, step, swing, turnMat, type Mat, type Sheet, type Spring, type Vec } from './fold-kit'
import { Card3, onSheet, seen, useFrames, VH, VW } from './fold-stage'
import { ink, PalFace, popBits, type PalLook } from './fold-pals'

/**
 * Snip: a taped-up box you turn with a drag and cut open along its edges. A
 * side left on one hinge springs loose; after seven cuts the whole box falls
 * open flat, and whoever was inside jumps out.
 */

/** The name of the flat shape each way of opening makes. */
let names: string[] | null = null
const shapeOf = (cut: ReadonlySet<number>) => canon(norm([...flatShape(cut, loose(cut).core[0]).values()]))
export const openingNames = () => (names ??= OPENINGS.map(shapeOf))
export { shapeOf }
/** Whether the cuts made so far can still lead to the shape. */
export const canStill = (cut: ReadonlySet<number>, shape: string) => OPENINGS.some((o, i) => openingNames()[i] === shape && [...cut].every(e => o.has(e)))

/** A flat shape as a small outline. */
export function Outline({ sqs, size, fill = 'var(--color-line)', stroke = 'var(--color-muted)' }: { sqs: readonly Sq[]; size: number; fill?: string; stroke?: string }) {
  const W = Math.max(...sqs.map(s => s[0])) + 1, H = Math.max(...sqs.map(s => s[1])) + 1
  return (
    <svg viewBox={`-0.1 -0.1 ${W + .2} ${H + .2}`} width={(W + .2) * size} height={(H + .2) * size} aria-hidden className="block">
      {sqs.map(([x, y]) => <rect key={`${x},${y}`} x={x + .02} y={y + .02} width={.96} height={.96} rx={.16} fill={fill} stroke={stroke} strokeWidth={.09} />)}
    </svg>
  )
}

const SNIP_S = .26
type Fleck = { x: number; y: number; vx: number; vy: number; life: number; c: string }
type Sim = { clock: number; yaw: number; pitch: number; vyaw: number; deg: Spring[]; open: Spring; squash: Spring; pal: Spring; snip: null | { e: number; t: number }; shake: number; flecks: Fleck[]; told: boolean }

export function SnipStage({ pal, cut, verdict, onCut, onRefuse, onOpen, onSnip }: {
  pal: PalLook; cut: ReadonlySet<number>
  /** Once the box is open: whether it made the shape. */
  verdict: null | boolean
  onCut: (e: number) => void; onRefuse: () => void
  /** The flat box has settled on the table. */
  onOpen: () => void; onSnip: () => void
}) {
  const still = !!useReducedMotion()
  const sim = useRef<Sim>(null as unknown as Sim)
  sim.current ??= { clock: 0, yaw: -34, pitch: -24, vyaw: 0, deg: EDGES.map(() => spring(90, 120, 7)), open: spring(0, 60, 11), squash: spring(0, 420, 17), pal: spring(0, 170, 11), snip: null, shake: 0, flecks: [], told: false }
  const S = sim.current
  const flat = cut.size === 7
  const L = useMemo(() => loose(cut), [cut])
  const root = L.core[0]
  const aa = useMemo(() => {
    const ts = TURNS.filter(t => same(apply(t.m, NORMAL[root]), NORMAL.front) && same(apply(t.m, BOX[root].y), [0, 1, 0]))
    return axisAngle(turnMat(ts[0]))
  }, [root])
  const mid = useMemo((): { at: Vec; W: number; H: number } => {
    if (!flat) return { at: [0, 0, 0], W: 1, H: 1 }
    const f = [...flatShape(cut, root).values()], xs = f.map(s => s[0]), ys = f.map(s => s[1]), B = BOX[root]
    const mx = (Math.min(...xs) + Math.max(...xs)) / 2, my = (Math.min(...ys) + Math.max(...ys)) / 2
    return { at: [0, 1, 2].map(k => B.c[k] + B.x[k] * mx + B.y[k] * my) as Vec, W: Math.max(...xs) - Math.min(...xs) + 1, H: Math.max(...ys) - Math.min(...ys) + 1 }
  }, [cut, flat, root])
  useEffect(() => { if (!flat) S.told = false }, [flat, S])

  const drag = useRef<null | { x: number; y: number; far: boolean }>(null)
  const down = (e: PointerEvent) => { drag.current = { x: e.clientX, y: e.clientY, far: false } }
  const move = (e: PointerEvent) => {
    const d = drag.current
    if (!d || flat) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (!d.far && Math.hypot(dx, dy) < 7) return
    if (!d.far) { d.far = true; e.currentTarget.setPointerCapture?.(e.pointerId) }
    S.yaw += dx * .55; S.vyaw = dx * 22; S.pitch = Math.max(-88, Math.min(88, S.pitch - dy * .5)); d.x = e.clientX; d.y = e.clientY
  }
  const up = () => { const far = drag.current?.far; window.setTimeout(() => { if (far) drag.current = null }, 0); if (!far) drag.current = null }

  const tap = (e: number) => {
    if (drag.current?.far || S.snip || flat) return
    if (!onePiece(new Set([...cut, e]))) { S.shake = 1; onRefuse(); return }
    if (still) { onCut(e); return }
    S.snip = { e, t: 0 }; onSnip()
  }

  const hanging = new Map(L.hang.map(h => [h.e, h]))
  useFrames(real => {
    S.clock += real
    S.shake = Math.max(0, S.shake - real * 3)
    if (S.snip) { S.snip.t += real / SNIP_S; if (S.snip.t >= 1) { const { e } = S.snip; S.snip = null; S.squash.vel += 2.6; onCut(e) } }
    for (let q = 0; q < 4; q++) {
      const dt = real / 4
      S.deg.forEach((d, e) => {
        const h = hanging.get(e)
        d.to = !h ? 90 : flat ? 0 : 58 + 4 * Math.sin(S.clock * 2.4 + e)
        d.k = flat ? 70 : 150; d.c = flat ? 8.5 : 6
        if (still) { d.v = d.to; return }
        step(d, dt)
        if (d.v < 0) { d.v *= -.25; d.vel *= -.3 }
      })
      S.open.to = flat ? 1 : 0; S.pal.to = flat && S.open.v > .8 ? 1 : 0
      if (still) { S.open.v = S.open.to; S.pal.v = S.pal.to } else { step(S.open, dt); step(S.squash, dt); step(S.pal, dt) }
      if (!drag.current) { S.yaw += S.vyaw * dt; S.vyaw *= 1 - dt * 3.2 }
    }
    if (flat && !S.told && S.open.v > .97 && S.deg.every((d, e) => !hanging.has(e) || Math.abs(d.v) < 4)) {
      S.told = true
      for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; S.flecks.push({ x: VW / 2, y: VH / 2 - 20, vx: Math.cos(a) * 170, vy: Math.sin(a) * 120 - 130, life: 1, c: ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493'][i % 4] }) }
      onOpen()
    }
    for (const f of S.flecks) { f.x += f.vx * real; f.y += f.vy * real; f.vy += 520 * real; f.life -= real * 1.3 }
    S.flecks = S.flecks.filter(f => f.life > 0)
  })

  const u = Math.max(0, Math.min(1.03, S.open.v))
  const cam: Mat = mm(mm(rotX(S.pitch * (1 - u) + 20 * u), rotY((S.yaw + (still ? 0 : Math.sin(S.clock * 1.1) * 4)) * (1 - u))), about(aa.axis, aa.deg * u))
  const sc = 112 * (1 - u) + Math.min(330 / mid.W, 250 / (mid.H * .94), 74) * u
  const at = new Map<Face, Sheet>(L.core.map(f => [f, BOX[f]]))
  for (const h of L.hang) at.set(h.side, swing(at.get(h.from)!, h.from, h.side, S.deg[h.e].v))
  const pivot = mid.at.map(v => v * u) as Vec
  const view = new Map([...at].map(([f, s]) => [f, seen(cam, s, pivot)]))
  const order = [...view].sort((a, b) => a[1].c[2] - b[1].c[2])
  const f2 = (n: number) => Math.round(n * 100) / 100
  /** Both ends of an edge on screen, and how much it faces you. */
  const ends = (e: number) => {
    const [a, b] = EDGES[e], h = hanging.get(e), from = h ? h.from : a, to = h ? h.side : b
    const s = view.get(from)!, d = sideTo(from, to)
    // The hinge line, in the frame of the side it's on.
    const o = d === 'r' || d === 'l' ? [s.x, s.y, d === 'r' ? 1 : -1] as const : [s.y, s.x, d === 'd' ? 1 : -1] as const
    const p = (k: number) => [0, 1].map(j => (s.c[j] + (o[0][j] * o[2]) / 2 + (o[1][j] * k) / 2) * sc)
    return { p: p(-.98), q: p(.98), face: Math.max(view.get(from)!.n[2], view.get(to)!.n[2]) }
  }
  const sq = Math.max(-.2, Math.min(.2, S.squash.v)), jig = S.shake * Math.sin(S.clock * 60) * 5
  // Out of the side it was sitting on, to the middle of the paper.
  const palAt = view.get(root)!.c, hop = 1 - Math.max(0, Math.min(1, S.pal.v))
  const gx = VW / 2 + jig, gy = VH / 2 - 2

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} className="block w-full touch-none select-none" style={{ overflow: 'visible', cursor: flat ? undefined : 'grab' }}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} role="group" aria-label={flat ? 'The box, open flat' : `A closed box, ${cut.size} of 7 cuts made`}>
      <ellipse cx={VW / 2} cy={VH / 2 + 108} rx={96} ry={17} fill={ink} opacity={f2(.14 * (1 - u))} />
      {u > .3 && <g transform={`translate(${gx} ${gy + 9})`} opacity={f2(.13 * u)}>{order.map(([f, s]) => <rect key={f} x={-50} y={-50} width={100} height={100} rx={8} fill={ink} transform={onSheet(s, sc)} />)}</g>}
      <g transform={`translate(${gx} ${gy}) scale(${f2(1 + sq * .4)} ${f2(1 - sq * .6)})`}>
        {order.map(([f, s]) => (
          <Card3 key={f} s={s} sc={sc} skin={pal.skin} edge={pal.edge} ring={flat && S.told && verdict !== null ? (verdict ? '#22c493' : '#ff6b6b') : null}>
            <g fill={pal.light} opacity={.75}>{[[-24, -24], [24, -24], [0, 0], [-24, 24], [24, 24]].map(([x, y]) => <circle key={`${x}${y}`} cx={x} cy={y} r={7.5} />)}</g>
          </Card3>
        ))}
        {!flat && EDGES.map((_, e) => {
          if (cut.has(e)) return null
          const { p, q, face } = ends(e)
          if (face < .06) return null
          const d = `M${f2(p[0])} ${f2(p[1])}L${f2(q[0])} ${f2(q[1])}`, busy = S.snip?.e === e
          return (
            <g key={e} role="button" tabIndex={0} aria-label={`Cut between ${EDGES[e][0]} and ${EDGES[e][1]}`} style={{ cursor: 'pointer' }} onClick={() => tap(e)}
              onKeyDown={k => { if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); tap(e) } }}>
              <path d={d} stroke={pal.edge} strokeWidth={9} strokeLinecap="round" />
              <path d={d} stroke="#fff" strokeWidth={3.6} strokeLinecap="round" strokeDasharray={busy ? undefined : '8 9'} />
              <path d={d} stroke="transparent" strokeWidth={30} strokeLinecap="round" />
            </g>
          )
        })}
        {S.snip && (() => {
          const { p, q } = ends(S.snip.e), t = S.snip.t, x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t, a = (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI, o = 9 + 15 * Math.abs(Math.cos(t * Math.PI * 3))
          return (
            <g transform={`translate(${f2(x)} ${f2(y)}) rotate(${f2(a)}) scale(1.25)`} stroke={ink} strokeWidth={3} strokeLinejoin="round">
              {[1, -1].map(k => <g key={k} transform={`rotate(${f2(o * k)})`}><path d={`M16 ${-2 * k}L-22 ${-4 * k}L-22 ${4 * k}z`} fill="#dfe5ff" /><circle cx={-32} cy={k * 5} r={9} fill="none" stroke={ink} strokeWidth={10} /><circle cx={-32} cy={k * 5} r={9} fill="none" stroke="#ff6b6b" strokeWidth={5} /></g>)}
            </g>
          )
        })()}
        {S.pal.v > .02 && (
          <g transform={`translate(${f2(palAt[0] * sc * hop)} ${f2(palAt[1] * sc * hop + 26 * (1 - hop) - Math.sin(Math.min(1, S.pal.v) * Math.PI) * 60 - (verdict && !still ? Math.abs(Math.sin(S.clock * 6)) * 13 : 0))})`}>
            <MiniPal pal={pal} size={sc * 1.05 * Math.min(1.15, S.pal.v)} mood={verdict === false ? 'dizzy' : 'happy'} />
          </g>
        )}
      </g>
      {S.flecks.map((f, i) => <circle key={i} cx={f2(f.x)} cy={f2(f.y)} r={f2(6 * Math.sqrt(f.life))} fill={f.c} />)}
    </svg>
  )
}

/** A pal from the front, standing with its feet at 0, 0: for parades and for whoever is in the box. */
export function MiniPal({ pal, size, mood }: { pal: PalLook; size: number; mood: 'sleep' | 'awake' | 'happy' | 'dizzy' }) {
  return (
    <g transform={`scale(${size / 100}) translate(0 -56)`}>
      {popBits(pal, 'feet').map((b, i) => <g key={`f${i}`} transform={`translate(${b.dx} 42) rotate(180)`}>{b.draw}</g>)}
      {[-1, 1].map(k => <g key={k} transform={`translate(${k * 46} 12) scale(${k} 1) rotate(112) scale(.8)`}>{popBits(pal, 'side')[0].draw}</g>)}
      {popBits(pal, 'top').map((b, i) => <g key={`t${i}`} transform={`translate(${b.dx} -44)`}>{b.draw}</g>)}
      <rect x={-50} y={-50} width={100} height={100} rx={22} fill={pal.skin} stroke={ink} strokeWidth={4} />
      <g transform="scale(.94)"><PalFace pal={pal} mood={mood} /></g>
    </g>
  )
}
