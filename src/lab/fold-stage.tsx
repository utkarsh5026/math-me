import { useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode, type SVGProps } from 'react'
import { useReducedMotion } from 'motion/react'
import { plan } from '../lib/fold'
import { about, axisAngle, mm, mv, QUARTER, rotX, rotY, rotZ, sheets, spring, step, turnMat, type Mat, type PalNet, type Sheet, type Spring, type Sticker, type Vec } from './fold-kit'
import { ink, PalFace, popBits, StickerArt, type PalLook, type PalMood } from './fold-pals'

/**
 * The paper stage: a net lying on the table that folds up, hops, turns, lands
 * and comes alive. Every hinge is its own spring, so flaps swing, lag and
 * clack shut; light falls from the top left; the box squashes when it lands
 * and its parts spring out of whichever side they were stuck to.
 */

export const VW = 380, VH = 330
const GROUND = 268, BOX = 100, EDGE = 50.6
export type StageEvent = 'lift' | 'clack' | 'hop' | 'land' | 'pop' | 'alive' | 'silly' | 'flop'
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const ease = (t: number) => { const x = Math.min(1, Math.max(0, t)); return x * x * (3 - 2 * x) }
const LIGHT: Vec = [-.36, -.76, .54]

/** Runs `f` every frame with the seconds since the last one, and redraws. */
export function useFrames(f: (dt: number) => void) {
  const [, tick] = useState(0)
  const cb = useRef(f)
  cb.current = f
  useEffect(() => {
    let id = 0, last = 0
    const loop = (now: number) => { const dt = last ? Math.min(.04, (now - last) / 1000) : .016; last = now; cb.current(dt); tick(n => (n + 1) % 1e6); id = requestAnimationFrame(loop) }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [])
}

/** A sheet after the camera: still in squares, y down, z toward you. */
export const seen = (m: Mat, s: Sheet, pivot: Vec): Sheet => ({ c: mv(m, [s.c[0] - pivot[0], s.c[1] - pivot[1], s.c[2] - pivot[2]]), x: mv(m, s.x), y: mv(m, s.y), n: mv(m, s.n) })
const f2 = (n: number) => Math.round(n * 1000) / 1000
/** The SVG matrix that lays 100 × 100 art on a sheet. */
export const onSheet = (s: Sheet, sc: number) => `matrix(${[s.x[0], s.x[1], s.y[0], s.y[1]].map(v => f2((v * sc) / 100)).join(' ')} ${f2(s.c[0] * sc)} ${f2(s.c[1] * sc)})`

/** One square of card: outside in its colour with a lit or shaded face, inside plain card. */
export function Card3({ s, sc, skin, edge, back = '#efe2c6', children, ring, ...on }: {
  s: Sheet; sc: number; skin: string; edge: string; back?: string; children?: ReactNode; ring?: string | null
} & Omit<SVGProps<SVGGElement>, 's'>) {
  const out = s.n[2] > 0, n = out ? s.n : ([-s.n[0], -s.n[1], -s.n[2]] as Vec)
  const lit = n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]
  return (
    <g transform={onSheet(s, sc)} {...on}>
      <rect x={-EDGE} y={-EDGE} width={EDGE * 2} height={EDGE * 2} rx={5} fill={out ? edge : '#cdb98f'} />
      <rect x={-47} y={-47} width={94} height={94} rx={13} fill={out ? skin : back} />
      {out && <path d="M-38-30q0-9 9-9h20" fill="none" stroke="#fff" strokeOpacity={.55} strokeWidth={5} strokeLinecap="round" />}
      {out ? children : <path d="M-34 0h68M0-34v68" stroke="#cdb98f" strokeWidth={2.5} strokeDasharray="5 6" />}
      {ring && <rect x={-45} y={-45} width={90} height={90} rx={12} fill="none" stroke={ring} strokeWidth={7} />}
      <rect x={-EDGE} y={-EDGE} width={EDGE * 2} height={EDGE * 2} rx={5} fill={lit > .62 ? '#fff' : out ? edge : '#a48a55'} opacity={f2(lit > .62 ? (lit - .62) * .42 : Math.min(.62, (.62 - lit) * .62))} pointerEvents="none" />
    </g>
  )
}

type Puff = { x: number; y: number; vx: number; vy: number; r: number; life: number; c: string }
type Sim = {
  t: number; clock: number; hinges: Spring[]; clacked: Set<number>; stage: 'flat' | 'closing' | 'hop' | 'down'; since: number
  turn: number; view: number; lift: number; vy: number; squash: Spring; pops: Spring[]; popped: number; settled: boolean; woke: boolean; bounced: boolean; wob: number; puffs: Puff[]
}

export function BoxStage({ pal, net, on, folded, wrong, hot = null, ghost = null, bumped, onSquare, onGrab, onEvent, onSettled, quick }: {
  pal: PalLook; net: PalNet; on: readonly (Sticker | null)[]
  /** Fold it up. When this goes back to false the box flops open again. */
  folded: boolean
  /** Squares whose sticker is in the wrong place; a box with none comes alive. */
  wrong: readonly number[]
  /** The square under the sticker being carried. */
  hot?: number | null
  /** The square a sticker just landed on, with a count so the same square can bump twice. */
  bumped?: readonly [number, number] | null
  /** The square whose sticker is being carried off. */
  ghost?: number | null
  onSquare?: (i: number) => void; onGrab?: (i: number, e: PointerEvent) => void; onEvent?: (e: StageEvent, n: number) => void; onSettled?: () => void
  /** For a run of boxes: everything a little faster, and settled sooner. */
  quick?: boolean
}) {
  const still = !!useReducedMotion()
  const { sqs } = net
  const pl = useMemo(() => plan(sqs), [sqs])
  const aa = useMemo(() => axisAngle(turnMat(net.turn)), [net])
  const W = Math.max(...sqs.map(s => s[0])) + 1, H = Math.max(...sqs.map(s => s[1])) + 1
  const flatSc = Math.min(340 / W, 262 / (H * .93), 78)
  const sim = useRef<Sim>(null as unknown as Sim)
  sim.current ??= {
    t: 0, clock: 0, hinges: sqs.map(() => spring(still ? 0 : 62, 150, 11)), clacked: new Set(), stage: 'flat', since: 0, turn: 0, view: 0, lift: still ? 0 : -26, vy: 0,
    squash: spring(0, 420, 17), pops: sqs.map(() => spring(0, 260, 12)), popped: 0, settled: false, woke: false, bounced: false, wob: 0, puffs: [],
  }
  const S = sim.current
  const say = (e: StageEvent, n = 0) => onEvent?.(e, n)
  const good = wrong.length === 0

  const was = useRef(folded)
  useEffect(() => {
    if (was.current === folded) return
    was.current = folded
    Object.assign(S, { t: 0, since: 0, settled: false, woke: false, bounced: false, popped: 0, vy: 0 })
    S.clacked.clear()
    if (folded) { S.stage = 'closing'; S.squash.vel = 2.2; say('lift') }
    else { S.stage = 'flat'; S.hinges.forEach((h, i) => { h.to = 0; h.vel = -90 - 30 * pl.depth[i] }); say('flop') }
  })
  useEffect(() => { if (bumped && !still) { const h = S.hinges[bumped[0]]; h.vel += 260; S.squash.vel += .5; for (let i = 0; i < 6; i++) if (pl.parent[i] === bumped[0]) S.hinges[i].vel += 150 } }, [bumped?.[1]])

  const burst = (n: number, cs: readonly string[], x: number, y: number, up: number) => {
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + .4; S.puffs.push({ x: x + Math.cos(a) * 34, y: y + Math.sin(a) * 6, vx: Math.cos(a) * (90 + (i % 3) * 40), vy: Math.sin(a) * 30 - up * (1 + (i % 4) * .3), r: 5 + (i % 3) * 3, life: 1, c: cs[i % cs.length] }) }
  }

  useFrames(secs => {
    const real = quick ? secs * 1.3 : secs
    S.clock += real
    if (still) {
      const f = folded ? 1 : 0
      S.hinges.forEach(h => { h.v = f * 90 }); S.turn = f; S.view = f; S.lift = 0; S.pops.forEach(p => { p.v = f }); S.t += real
      if (folded && !S.settled && S.t > .5) { S.settled = true; S.woke = true; S.stage = 'down'; say(good ? 'alive' : 'silly'); onSettled?.() }
      return
    }
    for (let q = 0; q < 4; q++) {
      const dt = real / 4
      S.t += dt; S.since += dt
      if (S.stage === 'flat') {
        S.hinges.forEach((h, i) => { h.k = 130; h.c = 9; h.to = 5 + 4 * Math.sin(S.clock * 1.7 + i * 1.3 + pl.depth[i]) })
        S.turn += (0 - S.turn) * Math.min(1, dt * 13); S.view += (0 - S.view) * Math.min(1, dt * 9); S.lift += (0 - S.lift) * Math.min(1, dt * 10); S.wob *= 1 - dt * 6
        S.pops.forEach(p => { p.to = 0; p.k = 500; p.c = 40 })
      } else if (S.stage === 'closing') {
        S.lift += (-34 - S.lift) * Math.min(1, dt * 9); S.view += (1 - S.view) * Math.min(1, dt * 6)
        S.hinges.forEach((h, i) => { h.k = 46; h.c = 4.2; h.to = S.t > .16 + pl.depth[i] * .13 ? 100 : -14 })
        if (S.t > .4 && S.hinges.every((h, i) => i === pl.base || (S.clacked.has(i) && h.v > 84))) { S.stage = 'hop'; S.since = 0; S.vy = -560; say('hop') }
      } else {
        S.view = 1; S.hinges.forEach(h => { h.k = 400; h.c = 30; h.to = 90 })
        if (S.stage === 'hop') {
          S.vy += 2350 * dt; S.lift += S.vy * dt; S.turn = ease(S.since / .46)
          if (S.lift >= 0 && S.vy > 0) {
            S.lift = 0; S.squash.vel += S.bounced ? 3 : 9; if (!S.bounced) { burst(10, ['#fff', '#e2d9ff', '#d8ccff'], VW / 2, GROUND + 4, 14); say('land') }
            if (S.bounced) { S.stage = 'down'; S.since = 0; S.turn = 1; S.vy = 0 } else { S.bounced = true; S.vy = -150 }
          }
        } else {
          S.turn = 1
          const ids = on.map((s, i) => [s, i] as const).filter(([s, i]) => s && i !== net.face).map(x => x[1])
          ids.forEach((i, n) => { if (S.since > .1 + n * .075) { const p = S.pops[i]; if (p.to === 0) { p.to = 1; p.k = 240; p.c = 10; say('pop', S.popped++) } } })
          const all = .1 + ids.length * .075 + .16
          if (!S.woke && S.since > all) {
            S.woke = true
            if (good) { S.vy = -330; burst(14, ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493'], VW / 2, GROUND - 165, 120); say('alive') } else { S.wob = 13; say('silly') }
          }
          if (S.woke && good) {
            // Happy hops, each a little squash on the way down.
            S.vy += 1900 * dt; S.lift += S.vy * dt
            if (S.lift >= 0) { S.lift = 0; if (S.vy > 60) S.squash.vel += 3.4; S.vy = S.since < 2.4 ? -290 : S.since % 2.6 < .1 ? -240 : 0 }
          }
          if (S.woke && !good) S.wob = Math.max(2.5, S.wob * (1 - dt * 1.3))
          if (!S.settled && S.since > all + (quick ? .35 : good ? .75 : 1)) { S.settled = true; onSettled?.() }
        }
      }
      S.hinges.forEach((h, i) => {
        if (i === pl.base) return
        step(h, dt)
        if (h.v > 90) { h.v = 90 - (h.v - 90) * .3; h.vel *= -.36; if (S.stage === 'closing' && !S.clacked.has(i)) { S.clacked.add(i); say('clack', S.clacked.size) } }
      })
      step(S.squash, dt); S.pops.forEach(p => step(p, dt))
    }
    for (const p of S.puffs) { p.x += p.vx * real; p.y += p.vy * real; p.vy += 420 * real; p.vx *= .97; p.life -= real * 1.5 }
    S.puffs = S.puffs.filter(p => p.life > 0)
  })

  const shut = S.hinges.reduce((t, h, i) => t + (i === pl.base ? 0 : h.v / 90), 0) / 5
  const u = S.turn, box = ease(Math.max(0, shut) * .35 + u * .65), sc = lerp(flatSc, BOX, box)
  const sway = u > .98 && !still ? Math.sin(S.clock * 2.1) * (good ? 5 : 2) : 0, wobble = S.wob * Math.sin(S.clock * 13)
  const cam = mm(rotZ(wobble), mm(mm(rotX(lerp(20, -23, S.view)), rotY(lerp(0, -30, S.view) + sway - 360 * (S.stage === 'hop' ? 1 - u : 0) * (still ? 0 : 1))), about(aa.axis, aa.deg * u)))
  const b = sqs[pl.base], p = Math.min(1, Math.max(0, shut))
  const pivot: Vec = [lerp((W - 1) / 2, b[0], p), lerp((H - 1) / 2, b[1], p), -.5 * p]
  const raw = sheets(sqs, pl, S.hinges.map(h => h.v)).map(s => seen(cam, s, pivot))
  const feet = raw.reduce((t, s, i) => (on[i]?.part === 'feet' && s.n[1] > .6 ? Math.max(t, S.pops[i].v) : t), 0)
  const cy = lerp(VH / 2 - 6, GROUND - 74, box) + S.lift - feet * 13 * u
  const mood: PalMood = !S.woke ? 'sleep' : good ? (S.since % 3 < 1.6 ? 'happy' : 'awake') : 'dizzy'
  const blink = mood === 'awake' && S.clock % 2.3 < .12 ? 1 : 0
  const look = [Math.sin(S.clock * .9) * .8, Math.cos(S.clock * .7) * .4] as const

  const order = raw.map((_, i) => i).sort((a, z) => raw[a].c[2] - raw[z].c[2])
  // Parts sprout from the middle of the side they're stuck to, straight out of it.
  const pops = raw.flatMap((s, i) => {
    const st = on[i], v = S.pops[i].v
    if (!st || st.part === 'face' || v < .03) return []
    const behind = s.n[2] < .04, down = s.n[1] > .6, len = Math.hypot(s.n[0], s.n[1])
    const ax = QUARTER[(st.r + 1) % 4], up = QUARTER[st.r]
    const along = (q: readonly number[]): Vec => [0, 1, 2].map(k => s.x[k] * q[0] + s.y[k] * q[1]) as Vec
    const X = along(ax), F = along(up)
    const out = behind && !down ? .27 : 0, fwd = down ? (F[1] >= 0 ? .46 : -.46) : 0
    const ang = (Math.atan2(s.n[1], s.n[0]) * 180) / Math.PI + 90
    const size = (sc / 100) * v * (behind && st.part === 'back' ? 1.3 : 1), wag = S.woke ? Math.sin(S.clock * (good ? 9 : 6) + i) * (good ? 7 : 10) : (1 - Math.min(1, v)) * 30
    return [{ behind, i, el: (
      <g key={`p${i}`}>
        {popBits(pal, st.part).map((bit, j) => {
          const at = [0, 1].map(k => (s.c[k] + X[k] * (bit.dx / 100) + s.n[k] * out + F[k] * fwd) * sc)
          return <g key={j} transform={`translate(${f2(at[0])} ${f2(at[1])}) rotate(${f2(ang + (down ? 0 : wag * (j ? -1 : 1)))}) scale(${f2(size)} ${f2(size * (.5 + .5 * len))})`}>{bit.draw}</g>
        })}
      </g>) }]
  })
  const sq = Math.max(-.3, Math.min(.34, S.squash.v))
  const floor = GROUND + 6, high = Math.min(1, Math.max(0, -S.lift / 90))

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} className="block w-full touch-none select-none" style={{ overflow: 'visible' }} role="img" aria-label={folded ? `${pal.name}, folded up` : `A flat box with ${pal.name}'s face on one square`}>
      <ellipse cx={VW / 2} cy={floor} rx={lerp(150, 84, box) * (1 - high * .35) * (1 + sq * .4)} ry={lerp(20, 17, box) * (1 - high * .35)} fill={ink} opacity={f2(.15 * box * (1 - high * .5))} />
      {shut < .9 && <g transform={`translate(${VW / 2} ${VH / 2 + 5 - S.lift * .25})`} opacity={f2(.13 * Math.max(0, 1 - Math.max(0, shut) * 1.1))}>
        {raw.map((s, i) => <rect key={i} x={-50} y={-50} width={100} height={100} rx={8} fill={ink} transform={onSheet(s, sc)} />)}
      </g>}
      <g transform={`translate(${VW / 2} ${GROUND}) scale(${f2(1 + sq * .55)} ${f2(1 - sq)}) translate(0 ${f2(cy - GROUND)})`}>
        {pops.filter(x => x.behind).map(x => x.el)}
        {order.map(i => {
          const st = on[i], isFace = i === net.face, bad = S.woke && !good && wrong.includes(i)
          return (
            <Card3 key={i} s={raw[i]} sc={sc} skin={pal.skin} edge={pal.edge} ring={hot === i && !isFace ? '#fff' : bad ? '#ff6b6b' : null}
              data-sq={i} onClick={onSquare && !isFace ? () => onSquare(i) : undefined} onPointerDown={onGrab && !isFace ? e => onGrab(i, e) : undefined} style={{ cursor: onSquare && !isFace ? 'pointer' : undefined }}
              aria-label={isFace ? 'the face' : st ? pal.words[st.part as 'top'] : 'an empty square'}>
              {isFace ? <g transform={`rotate(${net.faceR * 90})`}><PalFace pal={pal} mood={mood} blink={blink} look={look} /></g>
                : st ? <g opacity={ghost === i ? .2 : f2(1 - Math.max(0, Math.min(1, S.pops[i].v)))}><StickerArt pal={pal} part={st.part as 'top'} turn={st.r} /></g>
                  : <rect x={-33} y={-33} width={66} height={66} rx={18} fill={pal.light} fillOpacity={.5} stroke={pal.edge} strokeWidth={4} strokeDasharray="9 8" />}
            </Card3>
          )
        })}
        {pops.filter(x => !x.behind).map(x => x.el)}
      </g>
      {S.puffs.map((q, i) => <circle key={i} cx={f2(q.x)} cy={f2(q.y)} r={f2(q.r * Math.sqrt(q.life))} fill={q.c} opacity={f2(Math.min(1, q.life * 1.6))} />)}
    </svg>
  )
}
