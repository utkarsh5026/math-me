import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { movesFor, step, type Move } from '../lib/pour'
import { NOSE } from '../lib/pourFlood'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import type { Aim } from './HowTo'
import { LAYS, W, type Lay, type Scene } from './pourArt'
import { homesFor, PourShow, type Pour, type Tell } from './pourShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { useTilt } from './show/tilt'

/**
 * Pour's picture on a page: the canvas of src/components/pourShow.ts with a
 * real button over every jug, the tap and the drain, so it works by tap, by
 * dragging a jug, from the keyboard and with a screen reader. Shared by the
 * levels, the Flood run, the Café and Golf. `DemoStage` is the same picture
 * for a How to play, playing a script.
 */

function ring(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'flow': sfx.pourFlow(e.how, e.dur, e.f0, e.f1); buzz(8); break
    case 'lift': sfx.pourLift(); break
    case 'down': sfx.pourDown(); break
    case 'deal': sfx.pourDeal(e.i); break
    case 'brim': sfx.brim(); break
    case 'no': sfx.pourNo(); buzz(35); break
    case 'served': sfx.bell(); break
    case 'drip': sfx.pourDrip(e.f); break
    case 'rise': sfx.pourRise(e.left); buzz(e.left <= 2 ? 70 : 40); break
    case 'bail': sfx.pourBail(); break
    case 'nose': sfx.pourNose(); buzz(110); break
    case 'storm': sfx.pourStorm(); break
    case 'win': sfx.pourWin(e.stars); buzz(e.stars === 3 ? 60 : 20); break
  }
}

const pct = (n: number, of: number) => `${(n / of) * 100}%`

export default function PourStage({ show, caps, s, sel, off, scene = 'wash', lay = LAYS.full, cellar = false, serves = false, held = false, label = '', jugNote, onStart, onTell, onJug, onStation, onMove, onHold }: {
  show: RefObject<PourShow | null>
  caps: readonly number[]; s: readonly number[]; sel: number | null
  /** Nothing can be tapped: the board is over, or Pi is playing. */
  off: boolean
  scene?: Scene; lay?: Lay; cellar?: boolean
  /** The Café: a jug can be carried to the customer's cup. */
  serves?: boolean
  /** How to play is open on top, so nothing moves yet. */
  held?: boolean
  /** Added to what a screen reader hears about the picture, and about jug `i`. */
  label?: string; jugNote?: (i: number) => string
  /** Called once the picture is there, before the first frame. */
  onStart?: (s: PourShow) => void
  /** Hears everything the picture tells, after its sound has played. */
  onTell?: (e: Tell) => void
  onJug: (i: number) => void; onStation: (k: 'fill' | 'empty') => void
  /** A jug was carried somewhere. Returns whether the rules allowed it. */
  onMove: (m: Pour) => boolean
  /** A finger picked jug `i` up to carry it, or let it go (null). */
  onHold: (i: number | null) => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const [first] = useState({ caps, s, calm, dark, scene, lay, cellar })
  const wait = useRef(held), cv = useShow(show, wait), box = useRef<HTMLDivElement>(null), hear = useRef(onTell), begin = useRef(onStart)
  useEffect(() => { hear.current = onTell; begin.current = onStart; wait.current = held })
  useEffect(() => {
    // The theme and the motion setting are handed over below, so changing one never restarts a board.
    const p = new PourShow({ ...first, make: makeCanvas, tell: e => { ring(e); hear.current?.(e) } })
    show.current = p; begin.current?.(p)
    return () => { if (show.current === p) show.current = null }
  }, [first, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  const tilt = useTilt(p => { if (show.current) show.current.tilt = p }, calm)

  const homes = homesFor(caps, lay), trio = caps.length === 3, H = cellar ? LAYS.full.H + 150 : lay.H, F = lay.floor
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null), dragged = useRef(false)
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H } }
  const down = (e: PointerEvent<HTMLButtonElement>) => { dragged.current = false; press.current = { x: e.clientX, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) }
  const move = (i: number, e: PointerEvent) => {
    const p = press.current
    if (!p || off) return
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 8) { p.moved = true; onHold(i); show.current?.select(i) }
    if (p.moved) { const q = at(e); show.current?.carry(i, q.x, q.y) }
  }
  const up = (i: number, e: PointerEvent, lost = false) => {
    const p = press.current
    press.current = null
    if (!p?.moved) return
    dragged.current = true; show.current?.letGo(); onHold(null)
    const q = at(e), over = homes.findIndex((h, j) => j !== i && Math.abs(q.x - h.x) < h.w / 2 + 20 && q.y > 70 && q.y < F + 14), away = Math.abs(q.x - homes[i].x) > homes[i].w / 2 + 8
    const m: Pour | null = lost || off ? null : serves && (q.y < 0 || (q.x < 52 && q.y > 70 && (i > 0 || away))) ? { k: 'serve', i } : q.y < 66 ? { k: 'fill', i } : over >= 0 ? { k: 'pour', i, j: over } : q.y > F + 14 || (away && q.y > F - 70) ? { k: 'empty', i } : null
    if (!m || !onMove(m)) show.current?.select(null)
  }
  const look = (e: PointerEvent) => { if (e.pointerType === 'mouse' && show.current) { const q = at(e); show.current.gaze = { x: q.x / 180 - 1, y: (q.y / H) * 2 - 1 } } }

  const picked = sel !== null && !off, bottom = Math.min(H, lay.H) - 3
  const zone = 'absolute inset-x-1 rounded-2xl border-[3px] border-dashed transition-opacity focus-visible:opacity-100'
  return (
    // The cellar makes the picture tall, so there it also has to fit the height of the phone.
    <div className="relative mx-auto w-full" style={{ maxWidth: cellar ? 'clamp(290px, 38dvh, 430px)' : 430 }}>
      <div ref={box} onPointerMove={look} onPointerLeave={() => { if (show.current) show.current.gaze = null }}
        className="relative w-full touch-pan-y select-none overflow-hidden rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}` }}>
        <canvas ref={cv} className="absolute inset-0 size-full" role="img" aria-label={`${caps.map((c, i) => `${c} litre jug holding ${s[i]}`).join(', ')}.${label ? ` ${label}` : ''}`} />
        {(['fill', 'empty'] as const).map(k => (
          <button key={k} type="button" disabled={off} aria-label={k === 'fill' ? 'Tap: fill the jug you picked up' : 'Drain: empty the jug you picked up'} onClick={() => onStation(k)}
            className={`${zone} ${picked ? 'border-violet bg-violet/15 opacity-100' : 'border-transparent opacity-0'}`}
            style={k === 'fill' ? { top: pct(3, H), height: pct(62, H) } : { top: pct(F + 9, H), height: pct(bottom - F - 9, H), zIndex: picked ? 5 : 0 }}>
            <span className="absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-violet px-2.5 py-0.5 font-display text-sm font-bold text-white" style={k === 'fill' ? { left: '50%', top: '100%' } : { left: trio ? pct(238, W) : '50%', top: 0 }}>{k === 'fill' ? 'Fill' : 'Empty'}</span>
          </button>
        ))}
        {homes.map((h, i) => (
          <button key={`${caps.length}-${i}`} type="button" disabled={off} aria-pressed={sel === i} aria-label={`${caps[i]} litre jug holding ${s[i]} ${s[i] === 1 ? 'litre' : 'litres'}${sel === i ? ', picked up' : ''}${jugNote?.(i) ?? ''}`}
            className="absolute -translate-x-1/2 cursor-grab touch-none rounded-2xl focus-visible:outline-4 focus-visible:outline-violet active:cursor-grabbing disabled:pointer-events-none"
            style={{ left: pct(h.x, W), top: pct(F - h.h - 14, H), width: pct(h.w + 26, W), height: pct(h.h + 20 + (picked ? 0 : 56), H) }}
            onPointerDown={down} onPointerMove={e => move(i, e)} onPointerUp={e => up(i, e)} onPointerCancel={e => up(i, e, true)}
            onClick={() => { if (dragged.current) { dragged.current = false; return } onJug(i) }} />
        ))}
      </div>
      {tilt.can && <button type="button" aria-pressed={tilt.on} onClick={() => { sfx.tap(); void tilt.toggle() }} className={`absolute -left-1 -top-2 z-10 min-h-9 rounded-full border-2 border-line px-3 font-display text-sm font-bold shadow-[0_3px_0_var(--color-side)] ${tilt.on ? 'bg-violet text-white' : 'bg-card text-ink'}`}><span role="status">{tilt.refused ? 'Your phone said no' : 'Tilt'}</span></button>}
    </div>
  )
}

/** A jug can't do that, in words. */
export const cannot = (m: Move) => (m.k === 'fill' ? 'That jug is already full.' : m.k === 'empty' ? 'That jug is already empty.' : 'Nothing can move that way.')

/**
 * The picture playing a How to play script: it finds out by itself which move
 * led from one moment to the next, and stages it. `aim` marks what the hand
 * can point at.
 */
export function DemoStage<T extends string>({ caps, s, lifted, won = null, serving = null, still, aim, scene = 'wash', order, ready, flood, width }: {
  caps: readonly number[]; s: readonly number[]; lifted: number | null
  /** The jug that holds the amount, once the board is done. */
  won?: number | null
  /** The jug serving a customer right now. */
  serving?: number | null
  still: boolean; aim: Aim<T>; scene?: Scene
  /** The Café: the order of the customer at the front, and which jugs are just right. */
  order?: number | null; ready?: readonly boolean[]
  /** The Flood run: how the cellar stands. */
  flood?: { used: number; size: number; water: number }
  width?: number
}) {
  const show = useRef<PourShow | null>(null), cv = useShow(show), dark = useTheme() === 'dark', lay = flood ? LAYS.full : LAYS.small
  const [first] = useState({ caps, s, calm: still, dark, scene, lay, cellar: !!flood, flood, order })
  const was = useRef({ s, used: flood?.used ?? 0, water: flood?.water ?? 0 })
  useEffect(() => {
    const { flood: f, order: o, ...rest } = first, p = new PourShow({ ...rest, quick: true, make: makeCanvas })
    show.current = p; if (f) p.cellar({ ...f, nose: NOSE }, 'now'); if (o !== undefined) p.order(o === null ? null : `${o} L`)
    return () => { if (show.current === p) show.current = null }
  }, [first])
  const at = String(s), used = flood?.used ?? 0, size = flood?.size ?? 1, water = flood?.water ?? 0, asks = String(ready ?? '')
  useEffect(() => {
    const p = show.current, a = was.current, now = at.split(',').map(Number)
    if (!p) return
    if (String(a.s) !== at) {
      const m: Pour | undefined = serving !== null ? { k: 'serve', i: serving } : movesFor(caps.length).find(x => String(step(caps, a.s, x)) === at)
      if (m) p.play(m, now); else p.clearJugs(now)
    }
    if (used > a.used) p.cellar({ used, size, water, nose: NOSE }, 'drip')
    else if (used < a.used) p.cellar({ used, size, water, nose: NOSE }, 'now')
    else if (water < a.water) p.cellar({ used, size, water, nose: NOSE }, 'bail')
    was.current = { s: now, used, water }
  }, [at, used, size, water, serving, caps])
  useEffect(() => { show.current?.select(lifted) }, [lifted, at])
  useEffect(() => { if (won !== null) show.current?.win(won, 3) }, [won])
  useEffect(() => { if (asks) show.current?.shine(asks.split(',').map(x => x === 'true')) }, [asks])
  useEffect(() => { if (order !== undefined) show.current?.order(order === null ? null : `${order} L`) }, [order])
  const H = flood ? LAYS.full.H + 150 : lay.H, spot = (x: number, y: number, w: number, h: number) => ({ left: pct(x - w / 2, W), top: pct(y, H), width: pct(w, W), height: pct(h, H) })
  return (
    <div className="relative mx-auto w-full overflow-hidden rounded-2xl" style={{ aspectRatio: `${W} / ${H}`, maxWidth: width }}>
      <canvas ref={cv} className="absolute inset-0 size-full" role="img" aria-label={caps.map((c, i) => `${c} litre jug holding ${s[i]}`).join(', ')} />
      {homesFor(caps, lay).map((h, i) => <span key={i} ref={aim(`jug${i}` as T)} className="absolute" style={spot(h.x, lay.floor - h.h, h.w, h.h)} />)}
      <span ref={aim('faucet' as T)} className="absolute" style={spot(180, 10, 30, 36)} />
      <span ref={aim('sink' as T)} className="absolute" style={spot(caps.length === 3 ? 122 : 180, lay.floor - 16, 40, 30)} />
    </div>
  )
}
