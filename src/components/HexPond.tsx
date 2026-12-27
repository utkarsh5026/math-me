import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import { buzz, sfx } from '../lib/sound'
import { chain, nbrs, onSide, PI, winner, YOU, type Cell, type Who } from '../lib/hex'
import { alone, bridges, news, spread, type News } from '../lib/hexThink'
import type { RivalId } from '../lib/hexRivals'
import { scene, steps, type Antic } from '../lib/hexAntics'
import { CREW, Folk, Star, type CrewId, type FolkMood } from './HexFolk'
import { HOME, Scenery } from './HexScenery'
import './hexPond.css'

/**
 * The pond Hex's rivals are played on, shared by the page and its How to play.
 * The board stands on its tip, which makes the hexes about a quarter bigger on
 * a phone and leaves the corners free for faces. Your banks are top left and
 * bottom right, the rival's top right and bottom left. Folk who touch hold
 * hands; dots join a bridge; the first unbroken line passes the star across.
 *
 * useMatch keeps the pieces and plays what each move did (a splash, hands
 * joining one after another, a cut, a save); the page decides whose turn it
 * is. Between moves the friends keep themselves busy (useAntics): everyone
 * watches the hex that was just played, then they drift back to chatting,
 * teasing, yawning and looking about. Loops are CSS in hexPond.css and rest with reduced motion.
 */

/** Width of a hex and height of a row, in board units. */
const W = 41.57, ROW = 36
export const xy = (n: number, i: number) => { const r = Math.floor(i / n), c = i % n; return { x: ((r - c) * W) / 2, y: (r + c) * ROW } }
const frame = (n: number) => ({ x: -(n * W) / 2 - 34, y: -34, w: n * W + 68, h: 2 * (n - 1) * ROW + 72 })
const pts = (r: number) => Array.from({ length: 6 }, (_, k) => { const a = (Math.PI / 180) * (60 * k - 30); return `${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}` }).join(' ')
const CELL = pts(22.6), HIT = pts(24)

export type Piece = { id: number; at: number; who: Who; look: number; how: 'drop' | 'throw' | 'set'; turned?: number; wait?: number }
type Fx = { id: number; at: number; kind: 'ripple' | 'splash' | 'word'; text?: string; tone?: 'good' | 'bad' }
type Wave = { id: number; kind: 'hop' | 'shake' | 'bump'; delay: Map<number, number> }
type Pass = { id: number; who: Who; path: number[] }
export type View = {
  n: number; pieces: Piece[]; last: number | null; fx: Fx[]; wave: Wave | null; pass: Pass | null
  /** Counts up each time something heavy lands. */
  jolt: number
  /** How the rival feels, and whether your crew is scared. */
  mood: FolkMood; scared: boolean
}
export const cellsOf = (v: Pick<View, 'n' | 'pieces'>): Cell[] => { const c = new Array<Cell>(v.n * v.n).fill(0); v.pieces.forEach(p => { c[p.at] = p.who }); return c }

/** How long a hex is in the air before it lands: yours, and one thrown by a rival. */
const FALL = { [YOU]: 150, [PI]: 430 } as const
const STEP = 0.15

export function useMatch(crew: CrewId, n0: number) {
  const [v, setV] = useState<View>({ n: n0, pieces: [], last: null, fx: [], wave: null, pass: null, jolt: 0, mood: 'calm', scared: false })
  const now = useRef(v), ids = useRef(1), timers = useRef(new Set<number>())
  const set = (p: Partial<View>) => { now.current = { ...now.current, ...p }; setV(now.current) }
  const id = () => ids.current++
  useEffect(() => { const t = timers.current; return () => t.forEach(clearTimeout) }, [])
  const later = (fn: () => void, ms: number) => { const t = window.setTimeout(() => { timers.current.delete(t); fn() }, ms); timers.current.add(t) }
  /** Forget everything that was about to happen. */
  const quiet = () => { timers.current.forEach(clearTimeout); timers.current.clear() }
  const cells = () => cellsOf(now.current)

  const fx = (at: number, kind: Fx['kind'], text?: string, tone?: Fx['tone']) => {
    const f = { id: id(), at, kind, text, tone }
    set({ fx: [...now.current.fx, f] })
    later(() => set({ fx: now.current.fx.filter(x => x.id !== f.id) }), 1100)
  }
  const wave = (kind: Wave['kind'], delay: Map<number, number>) => set({ wave: { id: id(), kind, delay } })
  const feel = (mood: FolkMood, ms = 0) => { set({ mood }); if (ms) later(() => { if (now.current.mood === mood) set({ mood: 'calm' }) }, ms) }

  /** Put out a board, one friend after another. Returns how long that takes. */
  const lay = (n: number, start: readonly Cell[]) => {
    quiet()
    let k = 0
    const pieces = start.flatMap((who, at): Piece[] => (who ? [{ id: id(), at, who, look: at * 5 + who, how: 'drop', wait: 0.12 + 0.09 * k++ }] : []))
    set({ n, pieces, last: null, fx: [], wave: null, pass: null, mood: 'calm', scared: false })
    pieces.forEach((p, i) => later(() => { sfx.hexPlop(i); fx(p.at, 'ripple') }, 1000 * p.wait! + 130))
    return 200 + 90 * k
  }

  /** The line is whole: the star goes along it, hand to hand, and `then` runs once it is home. */
  const passStar = (who: Who, then: () => void) => {
    const { n } = now.current, path = chain(n, cells(), who)
    set({ pass: { id: id(), who, path }, mood: who === YOU ? 'dizzy' : 'joy', scared: false })
    wave('hop', new Map(path.map((i, k) => [i, 1000 * STEP * (k + 1) - 40])))
    path.forEach((_, k) => later(() => sfx.hexPass(k), 1000 * STEP * (k + 1)))
    later(() => { sfx.hexHome(who === YOU); buzz(who === YOU ? 80 : 40) }, 1000 * STEP * (path.length + 1.4))
    later(then, 1000 * STEP * (path.length + 1) + 700)
  }

  /** A hex goes down. `then` gets what it did, a moment after it lands. */
  const drop = (at: number, who: Who, then: (d: News) => void) => {
    const { n } = now.current, before = cells(), piece: Piece = { id: id(), at, who, look: ids.current * 5, how: who === YOU ? 'drop' : 'throw' }
    set({ pieces: [...now.current.pieces, piece], last: at })
    if (who === PI) sfx.hexWhoosh()
    later(() => {
      const after = cells(), d = news(n, before, after, at, who)
      fx(at, 'ripple')
      if (who === YOU) sfx.hexPlop(d.size); else { sfx.hexThud(crew); set({ jolt: now.current.jolt + 1 }) }
      buzz(who === YOU ? 15 : 25)
      if (d.links) {
        wave('hop', new Map([...spread(n, after, [at])].map(([i, k]) => [i, 60 * k])))
        if (who === YOU && d.size > 2) later(() => sfx.hexJoin(d.size), 60)
      } else wave('bump', new Map(after.flatMap((c, i) => (c && i !== at && steps(n, i, at) < 4 ? [[i, 55 * steps(n, i, at)]] : []))))
      if (d.won) { then(d); return }
      if (who === YOU) {
        if (d.saved) { fx(at, 'word', 'Saved!', 'good'); sfx.hexSaved(); buzz(70); feel('gasp', 1100) }
        else if (d.links > 1) fx(at, 'word', `${d.size} linked!`, 'good')
        else if (d.cut) { fx(at, 'word', 'Blocked!', 'good'); feel('gasp', 800) }
        else if (d.bridge) { fx(at, 'word', 'Bridge!', 'good'); later(sfx.hexBridge, 90) }
        if (d.close) later(sfx.hexShimmer, 160)
      } else {
        if (d.cut) { fx(at, 'word', 'Cut!', 'bad'); sfx.hexCut(); wave('shake', new Map(nbrs(n, at).filter(i => after[i] === YOU).map(i => [i, 0]))) }
        if (d.close) { later(sfx.hexHeartbeat, 200); feel('sly') }
        set({ scared: d.close })
      }
      if (who === YOU) set({ scared: false })
      // A save holds the picture for a beat before the game goes on.
      later(() => then(d), d.saved ? 520 : 110)
    }, FALL[who])
  }

  /** Someone changes sides on the spot (stolen or painted). */
  const turn = (at: number, who: Who, then: (won: boolean) => void) => {
    set({ pieces: now.current.pieces.map(p => (p.at === at ? { ...p, who, turned: id(), how: 'set' } : p)), last: at })
    if (who === YOU) sfx.hexPaint(); else sfx.hexSteal()
    fx(at, 'splash'); fx(at, 'word', who === YOU ? 'Ours now!' : 'Mine!', who === YOU ? 'good' : 'bad')
    if (who === YOU) feel('gasp', 900)
    later(() => then(winner(now.current.n, cells()) !== 0), 560)
  }
  /** Someone is pushed one step along. */
  const push = (from: number, to: number, by: Who, then: (won: boolean) => void) => {
    set({ pieces: now.current.pieces.map(p => (p.at === from ? { ...p, at: to, how: 'set' } : p)), last: to })
    sfx.hexShove(); buzz(30); set({ jolt: now.current.jolt + 1 }); fx(from, 'splash')
    later(() => fx(to, 'word', by === YOU ? 'Shoved!' : 'Hey!', by === YOU ? 'good' : 'bad'), 120)
    if (by === YOU) feel('gasp', 900)
    later(() => then(winner(now.current.n, cells()) !== 0), 460)
  }

  /** Run something that thinks in small steps, a few milliseconds a frame, and answer after at least `ms`. */
  const ponder = <T,>(g: Generator<undefined, T>, ms: number, then: (r: T) => void) => {
    const t0 = performance.now()
    const go = () => {
      const s = performance.now()
      for (;;) {
        const r = g.next()
        if (r.done) { later(() => then(r.value), Math.max(0, ms - (performance.now() - t0))); return }
        if (performance.now() - s > 6) break
      }
      later(go, 4)
    }
    later(go, 30)
  }
  return { v, cells, set, later, quiet, lay, drop, turn, push, passStar, ponder, wave, feel, fx }
}
export type Match = ReturnType<typeof useMatch>

/** What each friend is up to, by hex. Starts over at every move, and stays quiet with `live` off or the tab hidden. */
function useAntics(n: number, cells: readonly Cell[], last: number | null, live: boolean) {
  const [busy, setBusy] = useState<ReadonlyMap<number, { act: Antic; to: number }>>(() => new Map())
  const board = useRef(cells)
  useEffect(() => { board.current = cells })
  useEffect(() => {
    setBusy(m => (m.size ? new Map() : m))
    if (!live) return
    const timers = new Set<number>(), taken = new Set<number>()
    const later = (fn: () => void, ms: number) => { const t = window.setTimeout(() => { timers.delete(t); fn() }, ms); timers.add(t) }
    const show = (at: number, act: Antic, to: number) => setBusy(m => new Map(m).set(at, { act, to }))
    const tick = () => {
      const folk = board.current.filter(Boolean).length
      // A full pond is a busier one, up to three scenes at a time.
      if (!document.hidden) for (let k = 0; k < 1 + Math.min(2, Math.floor(folk / 9)); k++) {
        const parts = scene(n, board.current, Math.random)
        if (parts.some(p => taken.has(p.at))) continue
        parts.forEach(p => {
          taken.add(p.at)
          later(() => show(p.at, p.act, p.to), p.wait)
          later(() => { show(p.at, 'glance', p.to); if (parts.every(q => q.at !== p.at || q.wait <= p.wait)) taken.delete(p.at) }, p.wait + p.ms)
        })
      }
      later(tick, 450 + Math.random() * 450)
    }
    // First everyone looks at the hex that was just played.
    later(tick, last === null ? 500 : 900)
    return () => timers.forEach(clearTimeout)
  }, [n, last, live])
  return busy
}
const FACE: Partial<Record<Antic, FolkMood>> = { talk: 'talk', giggle: 'joy', wink: 'wink', yawn: 'yawn', blep: 'blep', huff: 'sly' }

/** Unit step out over a bank: yours top left (end 0) and bottom right (1), theirs top right and bottom left. */
const out = (who: Who, end: 0 | 1) => { const s = end ? -1 : 1; return who === YOU ? { x: -0.866 * s, y: -0.5 * s } : { x: 0.866 * s, y: -0.5 * s } }
const bankMid = (n: number, who: Who, end: 0 | 1, far = 33) => {
  const o = out(who, end), a = (n - 1) / 2, e = end ? n - 1 : 0, [r, c] = who === YOU ? [e, a] : [a, e]
  return { x: ((r - c) * W) / 2 + o.x * far, y: (r + c) * ROW + o.y * far }
}

function Bank({ n, who, end, crew }: { n: number; who: Who; end: 0 | 1; crew: CrewId }) {
  const o = out(who, end), e = end ? n - 1 : 0, c = CREW[crew]
  const a = xy(n, who === YOU ? e * n : e), b = xy(n, who === YOU ? e * n + n - 1 : (n - 1) * n + e)
  const L = (dy: number, w: number, col: string, dash?: string, op = 1) => <line x1={a.x + o.x * 30} y1={a.y + o.y * 30 + dy} x2={b.x + o.x * 30} y2={b.y + o.y * 30 + dy} stroke={col} strokeWidth={w} strokeLinecap={dash ? 'butt' : 'round'} strokeDasharray={dash} opacity={op} />
  return <g>{L(1.5, 29, '#ffffff', undefined, 0.75)}{L(4, 21, c.side)}{L(0, 21, c.face)}{L(0, 21, c.side, '2 16', 0.35)}</g>
}

/** Two who touch, holding hands. */
function Hands({ a, b, crew, wait }: { a: { x: number; y: number }; b: { x: number; y: number }; crew: CrewId; wait: number }) {
  const c = CREW[crew], x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, dx = (b.x - a.x) / 4.4, dy = (b.y - a.y) / 4.4
  return (
    <g className="hx-hands" style={{ animationDelay: `${wait}s` }}>
      <line x1={x - dx} y1={y - dy + 2.5} x2={x + dx} y2={y + dy + 2.5} stroke={c.side} strokeWidth="13" />
      <line x1={x - dx} y1={y - dy} x2={x + dx} y2={y + dy} stroke={c.face} strokeWidth="11" />
      <circle cx={x} cy={y} r="4.6" fill={c.light} stroke={c.side} strokeWidth="1.6" />
    </g>
  )
}

export function Pond({ v, crew, onTap, only, off, mark = null, anchor, children }: {
  v: View; crew: RivalId
  onTap?: (i: number) => void
  /** Only these can be tapped, and they glow (a trick looking for its target). */
  only?: readonly number[] | null
  /** These can't be tapped this turn, and are dimmed. */
  off?: readonly number[] | null
  /** The hex Swipe has her eye on. */
  mark?: number | null
  /** Spots the How to play hand can point at. Also makes the pond a picture: as wide as its box, and it doesn't scroll into view. */
  anchor?: (i: number) => ((el: HTMLElement | null) => void) | undefined
  /** Faces, tricks and counts for the corners. */
  children?: ReactNode
}) {
  const place = HOME[crew], still = !!useReducedMotion(), box = useRef<HTMLDivElement>(null)
  // The whole pond has to be on screen before the first move.
  useEffect(() => { if (!anchor) box.current?.scrollIntoView?.({ behavior: still ? 'auto' : 'smooth', block: 'end' }) /* once, when the match opens */ }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const { n, pieces, pass } = v, cells = cellsOf(v), f = frame(n)
  const at = (i: number) => xy(n, i)
  const busy = useAntics(n, cells, v.last, !still && !pass)
  const byCell = new Map(pieces.map(p => [p.at, p]))
  const land = (p: Piece) => (still ? 0 : (p.wait ?? 0) + (p.how === 'throw' ? FALL[PI] : p.how === 'drop' ? FALL[YOU] : 0) / 1000)
  const crewOf = (who: Who): CrewId => (who === YOU ? 'you' : crew)
  const target = v.last === null ? null : at(v.last)
  const lit = new Set(pass?.path)
  const canTap = (i: number) => !!onTap && (only ? only.includes(i) : cells[i] === 0 && !off?.includes(i))
  const label = (i: number) => `Row ${Math.floor(i / n) + 1}, column ${(i % n) + 1}, ${cells[i] === YOU ? 'yours' : cells[i] === PI ? 'theirs' : 'empty'}`

  const hands: ReactNode[] = [], dots: ReactNode[] = []
  for (const p of pieces) {
    for (const j of nbrs(n, p.at)) { const q = byCell.get(j); if (q && q.who === p.who && p.id < q.id) hands.push(<Hands key={`${p.id}-${q.id}-${p.who}-${p.at}-${q.at}`} a={at(p.at)} b={at(j)} crew={crewOf(p.who)} wait={Math.max(land(p), land(q))} />) }
    for (const end of [0, 1] as const) if (onSide(n, p.at, p.who, end)) { const a = at(p.at), o = out(p.who, end); hands.push(<Hands key={`${p.id}-b${end}-${p.who}-${p.at}`} a={a} b={{ x: a.x + o.x * W, y: a.y + o.y * W }} crew={crewOf(p.who)} wait={land(p)} />) }
  }
  for (const who of [YOU, PI] as const) for (const b of bridges(n, cells, who)) {
    const p = byCell.get(b.a)!, q = byCell.get(b.b)!, A = at(b.a), B = at(b.b)
    dots.push(<line key={`${p.id}-${q.id}-${who}`} className="hx-dots" style={{ animationDelay: `${Math.max(land(p), land(q))}s` }} x1={A.x} y1={A.y} x2={B.x} y2={B.y} stroke={CREW[crewOf(who)].face} strokeWidth="6" strokeDasharray="0 9.500" strokeLinecap="round" />)
  }

  const hops = pass && (() => {
    const from = bankMid(n, pass.who, 0), to = bankMid(n, pass.who, 1), stops = [from, ...pass.path.map(i => { const p = at(i); return { x: p.x, y: p.y - 17 } }), to]
    const xs = [from.x], ys = [from.y]
    for (let k = 1; k < stops.length; k++) { xs.push((stops[k - 1].x + stops[k].x) / 2, stops[k].x); ys.push(Math.min(stops[k - 1].y, stops[k].y) - 16, stops[k].y) }
    return { xs, ys, secs: STEP * (stops.length - 1) }
  })()

  return (
    <div ref={box} data-place={place} className="hx relative mb-1.5 overflow-hidden rounded-3xl">
      <svg viewBox={`${f.x} ${f.y} ${f.w} ${f.h}`} className={`${anchor ? '' : 'hx-svg '}block w-full touch-manipulation select-none`} role="group" aria-label={`Hex board, ${n} by ${n}`}>
        <Scenery place={place} f={f} />
        <g className={v.jolt ? `hx-jolt${v.jolt % 2}` : undefined}>
          {([[YOU, 0], [YOU, 1], [PI, 0], [PI, 1]] as const).map(([w, e]) => <Bank key={`${w}${e}`} n={n} who={w} end={e} crew={crewOf(w)} />)}
          {([YOU, PI] as const).map(w => { const a = bankMid(n, w, 0), b = bankMid(n, w, 1); return (
            <g key={w}>
              {pass?.who !== w && <g transform={`translate(${a.x} ${a.y})`}><g className="hx-star"><Star crew={crewOf(w)} /></g></g>}
              <g transform={`translate(${b.x} ${b.y}) scale(.9)`}><Star crew={crewOf(w)} ghost /></g>
            </g>) })}
          {cells.map((_, i) => { const p = at(i); return <polygon key={i} points={CELL} transform={`translate(${p.x} ${p.y})`} className={off?.includes(i) ? 'hx-cell hx-off' : 'hx-cell'} /> })}
        </g>
        {dots}
        {v.fx.filter(x => x.kind !== 'word').map(x => { const p = at(x.at); return x.kind === 'ripple'
          ? <g key={x.id} transform={`translate(${p.x} ${p.y + 4})`}><circle r="20" className="hx-ring" /><circle r="20" className="hx-ring hx-ring2" /></g>
          : <g key={x.id} transform={`translate(${p.x} ${p.y})`}>{[0, 1, 2, 3, 4, 5, 6].map(k => <g key={k} transform={`rotate(${k * 51.4})`}><circle r="4" className="hx-spray" /></g>)}</g> })}
        {hands}
        {[...pieces].sort((a, b) => a.at % n + Math.floor(a.at / n) - (b.at % n) - Math.floor(b.at / n) || a.id - b.id).map(p => {
          const { x, y } = at(p.at), w = v.wave?.delay.get(p.at), sx = f.x + f.w - 44, sy = f.y + 40
          const scared = !pass && v.scared && p.who === YOU, does = pass || scared ? undefined : busy.get(p.at)
          const mood: FolkMood = pass ? (pass.who === p.who ? 'joy' : 'sad') : scared ? 'gasp' : (does && FACE[does.act]) ?? 'calm'
          const eye = does ? at(does.to) : target
          const len = eye ? Math.hypot(eye.x - x, eye.y - y) || 1 : 1
          const lx = eye && !pass ? Math.round(((eye.x - x) / len) * 4) / 4 : 0, ly = eye && !pass ? Math.round(((eye.y - y) / len) * 4) / 4 : 0
          const thrown = p.how === 'throw' && !still
          return (
            <motion.g key={p.id} pointerEvents="none"
              initial={still || p.how === 'set' ? false : thrown ? { x: sx, y: sy, scale: 1.5, opacity: 1, rotate: 0 } : { x, y: y - 44, scale: 0.4, opacity: 0, rotate: 0 }}
              animate={thrown ? { x: [sx, (sx + x) / 2, x], y: [sy, Math.min(sy, y) - 44, y], scale: [1.5, 1.35, 1], rotate: [0, -200, -360], opacity: 1 } : { x, y, scale: 1, opacity: 1, rotate: 0 }}
              transition={thrown ? { duration: FALL[PI] / 1000, ease: 'easeIn' } : { type: 'spring', stiffness: 560, damping: 21, delay: p.how === 'drop' ? p.wait ?? 0 : 0 }}>
              <g className="hx-land" style={{ animationDelay: `${land(p)}s` }}>
                <g style={w === undefined ? undefined : { animation: `hx-${v.wave!.kind}${v.wave!.id % 2} ${v.wave!.kind === 'hop' ? 0.42 : 0.4}s ${w}ms both` }} className={w === undefined ? undefined : 'hx-waved'}>
                  <g className={p.turned ? 'hx-turned' : pass && (lit.has(p.at) || pass.who === p.who) ? 'hx-dance' : pass ? 'hx-droop' : scared ? 'hx-tremble' : alone(n, cells, p.at) ? 'hx-lone' : 'hx-breath'} key={`${p.who}${p.turned ?? ''}`} style={{ animationDelay: p.turned ? undefined : `${-((p.look * 0.37) % 2)}s` }}>
                    <g className={does ? `hx-do hx-do-${does.act}` : 'hx-do'}><Folk crew={crewOf(p.who)} look={p.look} mood={mood} lx={lx} ly={ly} /></g>
                  </g>
                </g>
              </g>
            </motion.g>
          )
        })}
        {mark !== null && (() => { const p = at(mark); return (
          <g transform={`translate(${p.x} ${p.y})`} pointerEvents="none">
            <circle r="21" className="hx-mark" stroke={CREW[crew].side} />
            <g transform="translate(0 -25)"><g className="hx-star"><path d="M-10 0Q0 -9 10 0Q0 9 -10 0z" fill="#fff" stroke="#2a1f5c" strokeWidth="1.800" /><circle r="3" fill="#2a1f5c" /></g></g>
          </g>) })()}
        {hops && (
          <motion.g key={pass!.id} pointerEvents="none" initial={still ? false : { x: hops.xs[0], y: hops.ys[0] }} animate={still ? { x: hops.xs[hops.xs.length - 1], y: hops.ys[hops.ys.length - 1] } : { x: hops.xs, y: hops.ys }} transition={{ duration: hops.secs, ease: 'linear' }}>
            <g className="hx-glory"><Star crew={crewOf(pass!.who)} /></g>
          </motion.g>
        )}
        {v.fx.filter(x => x.kind === 'word').map(x => { const p = at(x.at); return <text key={x.id} x={Math.max(f.x + 48, Math.min(f.x + f.w - 48, p.x))} y={Math.max(f.y + 24, p.y - 24)} className={`hx-word ${x.tone === 'bad' ? 'hx-bad' : ''}`}>{x.text}</text> })}
        {cells.map((_, i) => { const p = at(i), can = canTap(i); return (
          <g key={i} transform={`translate(${p.x} ${p.y})`} role={onTap ? 'button' : undefined} aria-label={onTap ? label(i) : undefined} aria-disabled={onTap && !can ? true : undefined} tabIndex={can ? 0 : undefined}
            onClick={can ? () => onTap!(i) : undefined} onKeyDown={can ? (e: KeyboardEvent<SVGGElement>) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap!(i) } } : undefined}
            className={can ? `hx-hit ${only ? 'hx-only' : ''}` : 'pointer-events-none'}><polygon points={HIT} fill="transparent" /></g>) })}
      </svg>
      {anchor && cells.map((_, i) => { const p = at(i); return <span key={i} ref={anchor(i)} className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2" style={{ left: `${((p.x - f.x) / f.w) * 100}%`, top: `${((p.y - f.y) / f.h) * 100}%` }} /> })}
      {children}
    </div>
  )
}
