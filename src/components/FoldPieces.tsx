import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import type { Aim } from './HowTo'
import { ink, PalFace, PalFront, popBits, StickerArt, type PalLook, type PalMood } from './FoldPals'
import { plan, QUARTER, type Blunder, type Face, type Part, type PalNet, type Side } from '../lib/fold'
import { about, axisAngle, ease, lerp, mm, rotX, rotY, rotZ, seen, sheets, spring, step, turnMat, type Sheet, type Spring, type Vec } from '../lib/foldPaper'
import { sfx, buzz } from '../lib/sound'

/**
 * Fold's stage: a net lying on the table that folds up, hops, turns, lands and
 * comes alive. Every hinge is its own spring (src/lib/foldPaper.ts), so flaps
 * swing, lag and clack shut; light falls from the top left; the box squashes
 * when it lands, and its parts spring out of whichever side they were stuck
 * to. Once it's up you can turn it round with a drag, or poke a pal that's awake.
 */

const VW = 380, VH = 330
const GROUND = 268, BOX = 100, EDGE = 50.6
const GOOD = '#22c493', BAD = '#ff6b6b'
/** The moments of a fold, for whoever wants to make a noise. `n` counts flaps and parts. */
export type StageEvent = 'lift' | 'clack' | 'hop' | 'land' | 'sprout' | 'wake' | 'silly' | 'flop' | 'poke'
const LIGHT: Vec = [-.36, -.76, .54]
const f2 = (n: number) => Math.round(n * 1000) / 1000

/** The sounds of a box folding. */
export function hear(e: StageEvent, n: number, pal: PalLook) {
  switch (e) {
    case 'lift': sfx.swish(true); sfx.foldCrease(3); break
    case 'clack': sfx.foldShut(n); break
    case 'hop': sfx.foldHop(); break
    case 'land': sfx.foldLand(); buzz(25); break
    case 'sprout': sfx.foldSprout(n); break
    case 'wake': sfx.foldWake(pal.voice); break
    case 'silly': sfx.foldSilly(pal.voice); buzz(50); break
    case 'poke': sfx.foldVoice(pal.voice); break
    case 'flop': sfx.foldFlop()
  }
}

/** Runs `f` every frame with the seconds since the last one, and redraws. */
function useFrames(f: (dt: number) => void) {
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

/** The SVG matrix that lays 100 × 100 art on a sheet. */
const onSheet = (s: Sheet, sc: number) => `matrix(${[s.x[0], s.x[1], s.y[0], s.y[1]].map(v => f2((v * sc) / 100)).join(' ')} ${f2(s.c[0] * sc)} ${f2(s.c[1] * sc)})`

/** One square of card: its outside in the pal's colour, lit or shaded by the way it faces, and plain card inside. */
function Card({ s, pal, ring, children }: { s: Sheet; pal: PalLook; ring: string | null; children?: ReactNode }) {
  const out = s.n[2] > 0, k = out ? 1 : -1
  const lit = k * (s.n[0] * LIGHT[0] + s.n[1] * LIGHT[1] + s.n[2] * LIGHT[2])
  return <>
    <rect x={-EDGE} y={-EDGE} width={EDGE * 2} height={EDGE * 2} rx={5} fill={out ? pal.edge : '#cdb98f'} />
    <rect x={-47} y={-47} width={94} height={94} rx={13} fill={out ? pal.skin : '#efe2c6'} />
    {out && <path d="M-38-30q0-9 9-9h20" fill="none" stroke="#fff" strokeOpacity={.55} strokeWidth={5} strokeLinecap="round" />}
    {out ? children : <path d="M-34 0h68M0-34v68" stroke="#cdb98f" strokeWidth={2.5} strokeDasharray="5 6" />}
    {ring && <rect x={-45} y={-45} width={90} height={90} rx={12} fill="none" stroke={ring} strokeWidth={7} />}
    <rect x={-EDGE} y={-EDGE} width={EDGE * 2} height={EDGE * 2} rx={5} fill={lit > .62 ? '#fff' : out ? pal.edge : '#a48a55'}
      opacity={f2(lit > .62 ? (lit - .62) * .42 : Math.min(.62, (.62 - lit) * .62))} pointerEvents="none" />
  </>
}

type Puff = { x: number; y: number; vx: number; vy: number; r: number; life: number; c: string }
type Sim = {
  /** Seconds since the last fold or flop, since the last change of stage, and in all. */
  t: number; since: number; clock: number
  stage: 'flat' | 'closing' | 'hop' | 'down'
  hinges: Spring[]; clacked: Set<number>; squash: Spring; pops: Spring[]
  /** 0 flat, 1 stood up with the face to the front; and how far the camera has moved round. */
  turn: number; view: number
  lift: number; vy: number; wobble: number; yaw: number; spin: number
  sprouted: number; bounced: boolean; woke: boolean; settled: boolean; puffs: Puff[]
}

export type StageTarget = `s${number}`
export function BoxStage({ pal, net, on, folded, wrong, hot = null, ghost = null, bumped = null, onSquare, onGrab, onEvent, onSettled, aim }: {
  pal: PalLook; net: PalNet; on: readonly (Part | null)[]
  /** Fold it up. When this goes back to false the box flops open again. */
  folded: boolean
  /** Squares whose sticker is in the wrong place. A box with none wakes up. */
  wrong: readonly number[]
  /** The square under the sticker being carried, and the one it was lifted from. */
  hot?: number | null; ghost?: number | null
  /** The square a sticker just landed on, with a count so the same square can bump twice. */
  bumped?: readonly [number, number] | null
  onSquare?: (i: number) => void; onGrab?: (i: number, e: PointerEvent) => void
  onEvent?: (e: StageEvent, n: number) => void; onSettled?: () => void; aim?: Aim<StageTarget>
}) {
  const still = !!useReducedMotion()
  const { sqs } = net
  const pl = useMemo(() => plan(sqs), [sqs])
  const aa = useMemo(() => axisAngle(turnMat(net.turn)), [net])
  const W = Math.max(...sqs.map(s => s[0])) + 1, H = Math.max(...sqs.map(s => s[1])) + 1
  const flatSc = Math.min(340 / W, 262 / (H * .93), 78)
  const sim = useRef<Sim | null>(null)
  // A new net arrives half folded and swings open.
  const S = (sim.current ??= {
    t: 0, since: 0, clock: 0, stage: 'flat', hinges: sqs.map(() => spring(still ? 0 : 62, 150, 11)), clacked: new Set(), squash: spring(0, 420, 17), pops: sqs.map(() => spring(0, 260, 12)),
    turn: 0, view: 0, lift: still ? 0 : -26, vy: 0, wobble: 0, yaw: 0, spin: 0, sprouted: 0, bounced: false, woke: false, settled: false, puffs: [],
  })
  const say = (e: StageEvent, n = 0) => onEvent?.(e, n)
  const good = wrong.length === 0

  const was = useRef(folded)
  useEffect(() => {
    if (was.current === folded) return
    was.current = folded
    Object.assign(S, { t: 0, since: 0, settled: false, woke: false, bounced: false, sprouted: 0, vy: 0, spin: 0 })
    S.clacked.clear()
    if (folded) { S.stage = 'closing'; S.squash.vel = 2.2; say('lift') }
    else { S.stage = 'flat'; S.hinges.forEach((h, i) => { h.vel = -90 - 30 * pl.depth[i] }); say('flop') }
  })
  // A sticker lands: its square dips, and everything hanging from it swings.
  const bump = bumped?.[1]
  useEffect(() => {
    if (!bumped || still) return
    S.hinges[bumped[0]].vel += 260; S.squash.vel += .5
    S.hinges.forEach((h, i) => { if (pl.parent[i] === bumped[0]) h.vel += 150 })
  }, [bump])

  const burst = (n: number, cs: readonly string[], x: number, y: number, up: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + .4
      S.puffs.push({ x: x + Math.cos(a) * 34, y: y + Math.sin(a) * 6, vx: Math.cos(a) * (90 + (i % 3) * 40), vy: Math.sin(a) * 30 - up * (1 + (i % 4) * .3), r: 5 + (i % 3) * 3, life: 1, c: cs[i % cs.length] })
    }
  }

  // Once it's up, a drag turns the box round to look at its back, and a tap pokes the pal.
  const held = useRef<{ x: number; far: boolean } | null>(null)
  const down = (e: PointerEvent) => { if (S.woke) { held.current = { x: e.clientX, far: false }; e.currentTarget.setPointerCapture?.(e.pointerId) } }
  const move = (e: PointerEvent) => {
    const h = held.current
    if (!h) return
    const dx = e.clientX - h.x
    if (!h.far && Math.abs(dx) < 6) return
    h.far = true; h.x = e.clientX; S.yaw += dx * .9
  }
  const up = () => {
    const h = held.current
    held.current = null
    if (h && !h.far && good && !still && S.lift === 0) { S.vy = -470; S.spin = 360; S.squash.vel += 4; burst(6, ['#ffc83d', '#ff8fb8', '#6fd3ff'], VW / 2, GROUND - 165, 90); say('poke') }
  }

  /** The hinges, one short step at a time, whatever they're doing. */
  const swing = (dt: number) => S.hinges.forEach((h, i) => {
    if (i === pl.base) return
    step(h, dt)
    // Two flaps meet: a little bounce back.
    if (h.v > 90) { h.v = 90 - (h.v - 90) * .3; h.vel *= -.36; if (S.stage === 'closing' && !S.clacked.has(i)) { S.clacked.add(i); say('clack', S.clacked.size) } }
  })
  const flat = (dt: number) => {
    S.hinges.forEach((h, i) => { h.k = 130; h.c = 9; h.to = 5 + 4 * Math.sin(S.clock * 1.7 + i * 1.3 + pl.depth[i]) })
    S.turn -= S.turn * Math.min(1, dt * 13); S.view -= S.view * Math.min(1, dt * 9); S.lift -= S.lift * Math.min(1, dt * 10); S.wobble *= 1 - dt * 6; S.yaw *= 1 - Math.min(1, dt * 9)
    S.pops.forEach(p => { p.to = 0; p.k = 500; p.c = 40 })
  }
  const closing = (dt: number) => {
    S.lift += (-34 - S.lift) * Math.min(1, dt * 9); S.view += (1 - S.view) * Math.min(1, dt * 6)
    // A crouch first, then the inner flaps, then the ones hanging from them.
    S.hinges.forEach((h, i) => { h.k = 46; h.c = 4.2; h.to = S.t > .16 + pl.depth[i] * .13 ? 100 : -14 })
    if (S.t > .4 && S.hinges.every((h, i) => i === pl.base || (S.clacked.has(i) && h.v > 84))) { S.stage = 'hop'; S.since = 0; S.vy = -560; say('hop') }
  }
  const hopping = (dt: number) => {
    S.vy += 2350 * dt; S.lift += S.vy * dt; S.turn = ease(S.since / .46)
    if (S.lift < 0 || S.vy < 0) return
    S.lift = 0; S.squash.vel += S.bounced ? 3 : 9
    if (S.bounced) { S.stage = 'down'; S.since = 0; S.turn = 1; S.vy = 0; return }
    S.bounced = true; S.vy = -150; burst(10, ['#fff', '#e2d9ff', '#d8ccff'], VW / 2, GROUND + 4, 14); say('land')
  }
  const standing = (dt: number) => {
    const ids = on.flatMap((p, i) => (p ? [i] : []))
    ids.forEach((i, n) => { const p = S.pops[i]; if (p.to === 0 && S.since > .1 + n * .075) { p.to = 1; p.k = 240; p.c = 10; say('sprout', S.sprouted++) } })
    const all = .26 + ids.length * .075
    if (!S.woke && S.since > all) {
      S.woke = true
      if (good) { S.vy = -330; burst(14, ['#ffc83d', '#ff8fb8', '#6fd3ff', GOOD], VW / 2, GROUND - 165, 120); say('wake') } else { S.wobble = 13; say('silly') }
    }
    if (S.woke && good) {
      S.vy += 1900 * dt; S.lift += S.vy * dt
      if (S.lift >= 0) { S.lift = 0; if (S.vy > 60) S.squash.vel += 3.4; S.vy = S.since < 2.4 ? -290 : S.since % 2.6 < .1 ? -240 : 0 }
    }
    if (S.woke && !good) S.wobble = Math.max(2.5, S.wobble * (1 - dt * 1.3))
    S.spin -= S.spin * Math.min(1, dt * 7)
    if (!held.current) S.yaw -= S.yaw * Math.min(1, dt * 4)
    if (!S.settled && S.since > all + .75) { S.settled = true; onSettled?.() }
  }

  useFrames(real => {
    S.clock += real
    if (still) {
      const f = folded ? 1 : 0
      S.t += real; S.lift = 0; S.turn = S.view = f; S.stage = folded ? 'down' : 'flat'
      S.hinges.forEach(h => { h.v = f * 90 }); S.pops.forEach(p => { p.v = f })
      if (!held.current) S.yaw = 0
      if (folded && !S.settled && S.t > .5) { S.settled = S.woke = true; say(good ? 'wake' : 'silly'); onSettled?.() }
      return
    }
    for (let q = 0; q < 4; q++) {
      const dt = real / 4
      S.t += dt; S.since += dt
      if (S.stage === 'flat') flat(dt)
      else if (S.stage === 'closing') closing(dt)
      else {
        S.view = 1; S.hinges.forEach(h => { h.k = 400; h.c = 30; h.to = 90 })
        if (S.stage === 'hop') hopping(dt); else { S.turn = 1; standing(dt) }
      }
      swing(dt); step(S.squash, dt); S.pops.forEach(p => step(p, dt))
    }
    for (const p of S.puffs) { p.x += p.vx * real; p.y += p.vy * real; p.vy += 420 * real; p.vx *= .97; p.life -= real * 1.5 }
    S.puffs = S.puffs.filter(p => p.life > 0)
  })

  // Where everything is this frame.
  const shut = S.hinges.reduce((t, h, i) => t + (i === pl.base ? 0 : h.v / 90), 0) / 5, p = Math.min(1, Math.max(0, shut))
  const u = S.turn, box = ease(p * .35 + u * .65), sc = lerp(flatSc, BOX, box)
  const sway = u > .98 && !still ? Math.sin(S.clock * 2.1) * (good ? 5 : 2) : 0
  const yaw = lerp(0, -30, S.view) + sway + S.yaw + S.spin - (S.stage === 'hop' ? 360 * (1 - u) : 0)
  const cam = mm(rotZ(S.wobble * Math.sin(S.clock * 13)), mm(mm(rotX(lerp(20, -23, S.view)), rotY(yaw)), about(aa.axis, aa.deg * u)))
  const b = sqs[pl.base], pivot: Vec = [lerp((W - 1) / 2, b[0], p), lerp((H - 1) / 2, b[1], p), -.5 * p]
  const at = sheets(sqs, pl, S.hinges.map(h => h.v)).map(s => seen(cam, s, pivot))
  const feet = at.reduce((t, s, i) => (on[i] === 'feet' && s.n[1] > .6 ? Math.max(t, S.pops[i].v) : t), 0)
  const cy = lerp(VH / 2 - 6, GROUND - 74, box) + S.lift - feet * 13 * u
  const mood: PalMood = !S.woke || !folded ? 'sleep' : good ? (S.since % 3 < 1.6 ? 'happy' : 'awake') : 'dizzy'
  const blink = mood === 'awake' && S.clock % 2.3 < .12 ? 1 : 0
  const look = [Math.sin(S.clock * .9) * .8, Math.cos(S.clock * .7) * .4] as const
  const order = at.map((_, i) => i).sort((i, j) => at[i].c[2] - at[j].c[2])

  // Parts sprout from the middle of the side they're stuck to, straight out of it.
  const pops = at.flatMap((s, i) => {
    const part = on[i], v = S.pops[i].v
    if (!part || v < .03) return []
    const behind = s.n[2] < .04, under = s.n[1] > .6, len = Math.hypot(s.n[0], s.n[1])
    const along = (q: readonly number[]): Vec => [0, 1, 2].map(k => s.x[k] * q[0] + s.y[k] * q[1]) as Vec
    const X = along(QUARTER[(net.up[i] + 1) % 4]), F = along(QUARTER[net.up[i]])
    const out = behind && !under ? .27 : 0, fwd = under ? (F[1] >= 0 ? .46 : -.46) : 0
    const size = (sc / 100) * v * (behind && part === 'back' ? 1.3 : 1)
    const wag = under ? 0 : S.woke ? Math.sin(S.clock * (good ? 9 : 6) + i) * (good ? 7 : 10) * (still ? 0 : 1) : (1 - Math.min(1, v)) * 30
    const base = (Math.atan2(s.n[1], s.n[0]) * 180) / Math.PI + 90
    return [{ behind, el: (
      <g key={i} pointerEvents="none">
        {popBits(pal, part).map((bit, j) => {
          const [x, y] = [0, 1].map(k => (s.c[k] + X[k] * (bit.dx / 100) + s.n[k] * out + F[k] * fwd) * sc), ang = base + wag * (j ? -1 : 1)
          return (
            <g key={j} transform={`translate(${f2(x)} ${f2(y)}) rotate(${f2(ang)}) scale(${f2(size)} ${f2(size * (.5 + .5 * len))})`}>
              {bit.draw}{bit.tip && <g transform={`translate(0 -34) rotate(${under ? 0 : f2(-ang)})`}>{bit.tip}</g>}
            </g>
          )
        })}
      </g>) }]
  })
  const sq = Math.max(-.3, Math.min(.34, S.squash.v)), high = Math.min(1, Math.max(0, -S.lift / 90))

  return (
    <svg viewBox={`0 0 ${VW} ${VH}`} className={`block w-full select-none ${folded ? 'touch-pan-y' : ''}`} style={{ overflow: 'visible', cursor: S.woke && folded ? 'grab' : undefined }}
      role="group" aria-label={folded ? `${pal.name}, folded up` : `Flat paper with ${pal.name}'s face on one square`}
      onPointerDown={folded ? down : undefined} onPointerMove={folded ? move : undefined} onPointerUp={up} onPointerCancel={() => { held.current = null }}>
      <ellipse cx={VW / 2} cy={GROUND + 6} rx={lerp(150, 84, box) * (1 - high * .35) * (1 + sq * .4)} ry={lerp(20, 17, box) * (1 - high * .35)} fill={ink} opacity={f2(.15 * box * (1 - high * .5))} />
      {shut < .9 && <g transform={`translate(${VW / 2} ${f2(VH / 2 + 5 - S.lift * .25)})`} opacity={f2(.13 * (1 - p * .99))}>
        {at.map((s, i) => <rect key={i} x={-50} y={-50} width={100} height={100} rx={8} fill={ink} transform={onSheet(s, sc)} />)}
      </g>}
      <g transform={`translate(${VW / 2} ${GROUND}) scale(${f2(1 + sq * .55)} ${f2(1 - sq)}) translate(0 ${f2(cy - GROUND)})`}>
        {pops.filter(x => x.behind).map(x => x.el)}
        {order.map(i => {
          const part = on[i], isFace = i === net.face, can = !!onSquare && !isFace && !folded
          const ring = hot === i && !isFace ? '#fff' : S.woke && folded && wrong.includes(i) ? BAD : null
          return (
            <g key={i} ref={aim && (el => aim(`s${i}`)(el as unknown as HTMLElement | null))} transform={onSheet(at[i], sc)} data-sq={i} className="outline-none focus-visible:[&>rect:first-child]:stroke-[#7b61ff] focus-visible:[&>rect:first-child]:stroke-[8px]"
              {...(can ? {
                role: 'button', tabIndex: 0, 'aria-label': `Square ${i + 1}: ${part ? pal.words[part] : 'empty'}`, style: { cursor: 'pointer' },
                onClick: () => onSquare(i), onPointerDown: (e: PointerEvent) => onGrab?.(i, e),
                onKeyDown: (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSquare(i) } },
              } : {})}>
              <Card s={at[i]} pal={pal} ring={ring}>
                {isFace ? <g transform={`rotate(${net.faceR * 90})`}><PalFace pal={pal} mood={mood} blink={blink} look={look} /></g>
                  : part ? <g opacity={ghost === i ? .2 : f2(1 - Math.max(0, Math.min(1, S.pops[i].v)))}><StickerArt pal={pal} part={part} turn={net.up[i]} /></g>
                    : <rect x={-33} y={-33} width={66} height={66} rx={18} fill={pal.light} fillOpacity={.5} stroke={pal.edge} strokeWidth={4} strokeDasharray="9 8" />}
              </Card>
            </g>
          )
        })}
        {pops.filter(x => !x.behind).map(x => x.el)}
      </g>
      {S.puffs.map((q, i) => <circle key={i} cx={f2(q.x)} cy={f2(q.y)} r={f2(q.r * Math.sqrt(q.life))} fill={q.c} opacity={f2(Math.min(1, q.life * 1.6))} pointerEvents="none" />)}
    </svg>
  )
}

const WHERE: Record<Face, string> = { front: 'face', back: 'back', left: 'side', right: 'side', top: 'head', bottom: 'bottom' }
const many = (w: string) => /(s|feet)$/.test(w)
/** Pi's line about a silly fold. */
export function sayBlunder(pal: PalLook, b: Blunder): string {
  const w = pal.words[b.part]
  if (b.mirror) return `So close! ${pal.name} wants the ${pal.words.hold} in the other ${pal.words.side}. Look at the picture.`
  return `Oh no, ${pal.name} has ${many(w) ? '' : /^[aeiou]/.test(w) ? 'an ' : 'a '}${w} on its ${WHERE[b.at]}!`
}

/** Who you're making: the finished pal from the front. */
export function Wanted({ pal, hold, size = 84 }: { pal: PalLook; hold: Side | null; size?: number }) {
  return (
    <div className="grid shrink-0 place-items-center rounded-2xl bg-card px-1 pt-1 pb-1.5 shadow-[0_3px_0_var(--color-side)]" role="img"
      aria-label={`The picture: ${pal.name}${hold ? `, with a ${pal.words.hold} on the ${hold}` : ''}`}>
      <div className="text-[10px] font-extrabold tracking-widest text-muted">MAKE</div>
      <svg viewBox="-116 -170 232 182" width={size} height={size * .78} aria-hidden><PalFront pal={pal} mood="awake" hold={hold} /></svg>
    </div>
  )
}

/** The pals made so far, hopping in line. */
export function Parade({ pals, slots, dance }: { pals: readonly PalLook[]; slots: number; dance?: boolean }) {
  const still = !!useReducedMotion()
  return (
    <div className="flex items-end justify-center gap-1.5 rounded-3xl bg-card px-2 pt-3 pb-1.5 shadow-[0_5px_0_var(--color-side)]" role="img" aria-label={`${pals.length} of ${slots} pals in the parade`}>
      {Array.from({ length: slots }, (_, i) => {
        const p = pals[i]
        return (
          <div key={i} className="grid h-12 w-12 place-items-end justify-center">
            {p ? (
              <motion.svg viewBox="-80 -125 160 130" width={54} height={44} style={{ overflow: 'visible' }} initial={{ y: 46, scale: .4 }} animate={{ y: dance && !still ? [0, -10, 0] : 0, scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 17, ...(dance && !still ? { y: { duration: .5, repeat: Infinity, delay: i * .08 } } : {}) }}>
                <PalFront pal={p} mood="happy" />
              </motion.svg>
            ) : <span className="mb-1 block size-8 rounded-xl border-2 border-dashed border-line" />}
          </div>
        )
      })}
    </div>
  )
}

/** A sticker on its own, waiting in the tray or in your hand. */
export const StickerSvg = ({ pal, part, turn, className = '' }: { pal: PalLook; part: Part; turn?: number; className?: string }) =>
  <svg viewBox="-46 -46 92 92" className={`block w-full ${className}`} aria-hidden><StickerArt pal={pal} part={part} turn={turn} /></svg>
