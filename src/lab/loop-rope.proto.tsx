import { useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react'
import { Icon } from '../components/icons'
import { Tray } from '../components/LoopPieces'
import { mayPlay, useShow } from '../components/show/stage'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import { check, CROSS, edgeCount, edgeEnds, generate, hEdge, LEVELS, LINE, loopOf, randomRegion, starsFor, UNKNOWN, vEdge, type Board, type Level } from '../lib/loop'
import { useTheme } from '../lib/theme'
import type { LookName } from './loop-art'
import { P, S } from './loop-rope'
import { ABOVE, BELOW, LoopShow, SIDE } from './loop-show'
import { hear } from './loop-sound'

/**
 * Lab: three ways for Loop's rope to close, playable with the real rules
 * (docs/feel, Loop). Nothing is saved.
 */
const LOOKS: { v: LookName; label: string; about: string }[] = [
  { v: 'scoop', label: 'Big scoop', about: 'The whole loop comes up off the tray, throws its sweets in the air and catches them as candies. The board lies flat until then.' },
  { v: 'bag', label: 'Drawstring', about: 'The rope is the string of a sweet bag. It pulls tight all the way round and ties itself in a bow.' },
  { v: 'worm', label: 'Gummy worm', about: 'The rope is somebody. The head follows your finger, bites its own tail, and you see the gulp go round.' },
]
const MOMENTS = [['perfect', 'Closes, full marks'], ['one', 'Closes, one star'], ['sour', 'Closes on a wrong count'], ['fast', 'Drawn very fast'], ['loose', 'Loose ends']] as const
type Moment = (typeof MOMENTS)[number][0]

interface Move { e: number; from: number }
interface Scene { id: number; board: Board; level: Level; laid: readonly Move[]; plays: readonly (Move & { at: number })[]; sours: number }

/** A loop as moves, in the order a finger would draw it. */
function trace(b: Board, loop: readonly boolean[]): Move[] {
  const path = check(b, loop.map(v => (v ? LINE : UNKNOWN))).path
  return path.map(([r, c], i) => { const [y, x] = path[(i + 1) % path.length]; return { e: r === y ? hEdge(b.w, r, Math.min(c, x)) : vEdge(b.w, b.h, Math.min(r, y), c), from: r * (b.w + 1) + c } })
}
/** A closed loop with at least three sweets that disagree. */
function wrongLoop(b: Board): Move[] {
  for (;;) {
    const loop = loopOf(b.w, b.h, randomRegion(b.w, b.h, Math.random, 0.3)), { count, solved } = check(b, loop.map(v => (v ? LINE : UNKNOWN)))
    if (!solved && b.clues.filter((v, i) => v !== null && v !== count[i]).length >= 3) return trace(b, loop)
  }
}
/** Four short bits of rope lying anywhere: they are made without looking at the answer. */
function bitsOfRope(b: Board): Move[] {
  const out: Move[] = [], used = new Set<number>()
  for (let tries = 0; out.length < 8 && tries < 200; tries++) {
    const r = Math.floor(Math.random() * b.h), c = Math.floor(Math.random() * b.w), W = b.w + 1, dots = [r * W + c, r * W + c + 1, (r + 1) * W + c + 1]
    if (dots.some(d => used.has(d))) continue
    dots.forEach(d => used.add(d))
    out.push({ e: hEdge(b.w, r, c), from: dots[0] }, { e: vEdge(b.w, b.h, r, c + 1), from: dots[1] })
  }
  return out
}

export default function LoopRopeLab() {
  const [look, setLook] = useState<LookName>('scoop')
  const fresh = (level: Level): Omit<Scene, 'id'> => ({ board: generate(level), level, laid: [], plays: [], sours: 0 })
  const [scene, setScene] = useState<Scene>(() => ({ id: 0, ...fresh('Easy') }))
  const to = (s: Partial<Omit<Scene, 'id'>>) => setScene(x => ({ ...x, laid: [], plays: [], sours: 0, ...s, id: x.id + 1 }))
  const moment = (m: Moment) => {
    const board = generate(scene.level), all = m === 'sour' ? wrongLoop(board) : m === 'loose' ? bitsOfRope(board) : trace(board, board.loop)
    if (m === 'loose') to({ board, laid: all })
    else if (m === 'fast') to({ board, plays: all.map((x, i) => ({ ...x, at: 500 + i * 30 })) })
    else to({ board, laid: all.slice(0, -3), plays: all.slice(-3).map((x, i) => ({ ...x, at: 700 + i * 170 })), sours: m === 'one' ? 2 : 0 })
  }
  const at = LOOKS.find(l => l.v === look)!

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Loop: a rope with some pull" sub="The real rules, nothing is saved. Play it, or jump to a moment." back="/lab" />
      <Segmented value={look} onChange={v => { setLook(v); setScene(x => ({ ...x, plays: [], id: x.id + 1 })) }} options={LOOKS.map(l => ({ v: l.v, label: l.label }))} />
      <p className="my-3 min-h-12 text-center text-sm font-semibold text-muted">{at.about}</p>
      <Stage key={`${scene.id}${look}`} scene={scene} look={look} onAgain={() => to(fresh(scene.level))} />
      <div className="mt-5 flex flex-wrap justify-center gap-2">{MOMENTS.map(([m, label]) => <Chip key={m} on={false} onClick={() => moment(m)}>{label}</Chip>)}</div>
      <div className="mt-3 flex flex-wrap justify-center gap-2">{LEVELS.map(l => <Chip key={l} on={l === scene.level} onClick={() => to(fresh(l))}>{l}</Chip>)}</div>
      <Card className="mt-5">
        <p className="font-semibold text-body">I’d pick <b>Big scoop</b>. It’s the one where closing the loop is far bigger than anything before it, and the board stays flat for as long as you’re counting. Gummy worm is the funniest while you draw. Drawstring is the calmest.</p>
      </Card>
    </div>
  )
}

type Snap = { marks: Int8Array; from: Int16Array }
const copy = (s: Snap): Snap => ({ marks: s.marks.slice(), from: s.from.slice() })

function Stage({ scene, look, onAgain }: { scene: Scene; look: LookName; onAgain: () => void }) {
  const { w, h, clues } = scene.board, b = scene.board
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const show = useRef<LoopShow | null>(null), cv = useShow(show)
  const [first] = useState<Snap>(() => {
    const s = { marks: new Int8Array(edgeCount(w, h)), from: new Int16Array(edgeCount(w, h)).fill(-1) }
    for (const m of scene.laid) { s.marks[m.e] = LINE; s.from[m.e] = m.from }
    return s
  })
  // The board always lives here, up to date at once: a fast finger never waits for a render or for the show.
  const now = useRef(first), hist = useRef<Snap[]>([]), sours = useRef(scene.sours), closed = useRef(false)
  const [state, setState] = useState({ happy: 0, sours: scene.sours, undo: 0, won: false, done: false })

  useEffect(() => {
    const s = new LoopShow({ w, h, clues, look, dark, calm, tell: t => { if (mayPlay()) hear(t, look); if (t.k === 'done') setState(x => ({ ...x, done: true })) } })
    s.begin(now.current.marks, now.current.from, check(b, now.current.marks))
    show.current = s
    // The theme and the motion setting are handed over below, so changing one never restarts a board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b, look])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])

  function set(next: Snap, base?: Snap) {
    if (base) hist.current = [...hist.current.slice(-60), base]
    now.current = next
    const info = check(b, next.marks)
    if (info.closed && !info.solved && !closed.current) sours.current++
    closed.current = info.closed
    show.current?.sync(next.marks, next.from, info, starsFor(sours.current, false))
    setState(x => ({ ...x, happy: clues.filter((v, i) => v !== null && info.count[i] === v).length, sours: sours.current, undo: hist.current.length, won: info.solved }))
  }
  const put = (s: Snap, e: number, v: number, from: number) => { s.marks[e] = v; s.from[e] = v === LINE ? from : -1; return s }
  // A moment plays itself.
  const go = useRef(set)
  useEffect(() => { go.current = set })
  useEffect(() => {
    const ts = scene.plays.map(m => window.setTimeout(() => go.current(put(copy(now.current), m.e, LINE, m.from)), m.at))
    return () => ts.forEach(clearTimeout)
  }, [scene])

  // The same finger as in the game: drag from dot to dot, or tap a gap.
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ dot: [number, number] | null; tap: number | null; moved: boolean } | null>(null)
  const VW = w * S + 2 * P, VH = h * S + 2 * P
  const grid = (ev: RPointerEvent) => {
    const r = box.current!.getBoundingClientRect(), x = ((ev.clientX - r.left) / r.width) * VW, y = ((ev.clientY - r.top) / r.height) * VH
    if (show.current) show.current.finger = { x, y }
    return [(y - P) / S, (x - P) / S] as const
  }
  const inDots = (r: number, c: number) => r >= 0 && r <= h && c >= 0 && c <= w
  function nearest(gr: number, gc: number): number | null {
    const hr = Math.round(gr), hc = Math.floor(gc), vc = Math.round(gc), vr = Math.floor(gr), dh = Math.abs(gr - hr), dv = Math.abs(gc - vc)
    const okH = hr >= 0 && hr <= h && hc >= 0 && hc < w, okV = vc >= 0 && vc <= w && vr >= 0 && vr < h
    if (okH && (!okV || dh <= dv)) return dh < 0.45 ? hEdge(w, hr, hc) : null
    return okV && dv < 0.45 ? vEdge(w, h, vr, vc) : null
  }
  function down(ev: RPointerEvent) {
    const [gr, gc] = grid(ev)
    if (state.won) { show.current?.hurry(); show.current?.tap(Math.floor(gr), Math.floor(gc)); return }
    ev.currentTarget.setPointerCapture(ev.pointerId)
    const dr = Math.round(gr), dc = Math.round(gc), on = inDots(dr, dc) && Math.hypot(gr - dr, gc - dc) < 0.3
    drag.current = { dot: on ? [dr, dc] : null, tap: on ? null : nearest(gr, gc), moved: false }
  }
  function move(ev: RPointerEvent) {
    const [gr, gc] = grid(ev), d = drag.current, dr = Math.round(gr), dc = Math.round(gc)
    if (!d) return
    if (!d.dot) { if (inDots(dr, dc) && Math.hypot(gr - dr, gc - dc) < 0.3) { d.dot = [dr, dc]; d.tap = null } return }
    if (!inDots(dr, dc) || Math.hypot(gr - dr, gc - dc) > 0.36) return
    const [r0, c0] = d.dot
    if (Math.abs(dr - r0) + Math.abs(dc - c0) !== 1) return
    const e = dr === r0 ? hEdge(w, r0, Math.min(c0, dc)) : vEdge(w, h, Math.min(r0, dr), c0), was = now.current
    set(put(copy(was), e, was.marks[e] === LINE ? UNKNOWN : LINE, r0 * (w + 1) + c0), d.moved ? undefined : was)
    d.moved = true; d.dot = [dr, dc]
    if (closed.current && check(b, now.current.marks).solved) drag.current = null
  }
  function up(ev: RPointerEvent) {
    const d = drag.current
    drag.current = null
    if (ev.pointerType !== 'mouse' && show.current) show.current.finger = null
    if (!d || d.moved || d.tap === null) return
    const e = d.tap, v = now.current.marks[e], [a] = edgeEnds(w, h, e)
    set(put(copy(now.current), e, v === UNKNOWN ? LINE : v === LINE ? CROSS : UNKNOWN, a[0] * (w + 1) + a[1]), now.current)
  }
  const undo = () => { const last = hist.current.pop(); if (last) set(last) }
  const clear = () => set({ marks: new Int8Array(edgeCount(w, h)), from: new Int16Array(edgeCount(w, h)).fill(-1) }, now.current)

  const stars = starsFor(state.sours, false), total = clues.filter(v => v !== null).length
  return (
    <div>
      <div className="mb-7 flex items-center justify-between text-sm font-bold text-muted">
        <span aria-live="polite"><span className="num text-ink">{state.happy}</span>/{total} sweets happy</span>
        <span className="flex gap-0.5" aria-label={`Worth ${stars} stars so far`}>{[0, 1, 2].map(s => <Icon key={s} name="star" size={18} className={s < stars ? 'text-sun' : 'text-line'} fill="currentColor" />)}</span>
      </div>
      <Tray dark={dark} className="mx-auto w-full max-w-[440px]">
        <div ref={box} className="relative w-full cursor-pointer touch-none select-none" style={{ aspectRatio: `${VW} / ${VH}` }}
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { drag.current = null }} onPointerLeave={ev => { if (ev.pointerType === 'mouse' && show.current) show.current.finger = null }}>
          <canvas ref={cv} role="img" aria-label={`Loop board, ${w} by ${h}`} className="pointer-events-none absolute z-10 max-w-none"
            style={{ left: `${(-SIDE / VW) * 100}%`, top: `${(-ABOVE / VH) * 100}%`, width: `${((VW + 2 * SIDE) / VW) * 100}%`, height: `${((VH + ABOVE + BELOW) / VH) * 100}%` }} />
        </div>
      </Tray>
      <div className="mt-4 flex min-h-14 items-center justify-center gap-2">
        {state.won ? state.done && <Btn tone="sun" onClick={onAgain}>New board</Btn> : <>
          <Btn tone="white" depth={5} className="px-4 text-base" disabled={!state.undo} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-4 text-base" onClick={clear}>Clear</Btn>
        </>}
      </div>
    </div>
  )
}
