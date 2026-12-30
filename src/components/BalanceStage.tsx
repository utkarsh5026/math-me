import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { BalanceShow, H, spotsOf, W, type Tell } from './balanceShow'
import { useTilt } from './show/tilt'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { OUT_TEXT, type Out, type Place, type Side } from '../lib/balance'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'

/** Balance on a page: the canvas the show runs on, a real button over every coin and tray, and the sound of every moment. */

/** What each moment sounds and feels like. */
function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'deal': sfx.balanceLand(false, 0.5); break
    case 'pick': sfx.balancePick(); break
    case 'hop': sfx.balanceHop(); break
    case 'land': sfx.balanceLand(true); buzz(8); break
    case 'back': sfx.balanceLand(); buzz(8); break
    case 'no': sfx.balanceNo(); buzz(20); break
    case 'hush': sfx.balanceHush(); break
    case 'shiver': sfx.balanceShiver(); buzz(15); break
    case 'tip': sfx.balanceTip(e.load); buzz(50); break
    case 'even': sfx.balanceEven(); break
    case 'heap': sfx.balanceHeap(e.i); break
    case 'free': sfx.balanceFree(e.i); break
    case 'sneak': sfx.balanceSneak(); break
    case 'caught': sfx.balanceCaught(); buzz(35); break
    case 'spin': sfx.balanceRings(); break
    case 'thud': sfx.balanceSolved(e.heavy, e.full); buzz(e.heavy ? 60 : 20); break
    case 'me': sfx.balanceMe(); buzz(60); break
  }
}

const SIDES = [['L', 'left'], ['R', 'right']] as const
/** Above this is Pi's half of the picture, below it the line of coins. */
const FLOOR = 218

export default function BalanceStage({ show, place, spare, tilt, sel, picked, moving, over, held, tag, note, onTap, onPut, onDone }: {
  /** Filled with the running show, so the page can move coins and weigh. */
  show: RefObject<BalanceShow | null>
  place: Place; spare: number
  /** The last result, or null before a weighing. */
  tilt: Out | null
  sel: number | null; picked: number | null
  /** Coins can be moved now, and the round is over. */
  moving: boolean; over: boolean
  /** How to play is open on top. */
  held: boolean
  tag: (c: number) => string
  /** What a screen reader hears about a coin, after its name. */
  note: (c: number) => string
  onTap: (c: number) => void
  onPut: (c: number, side: Side | null) => void
  /** A tap once the round is over. */
  onDone: () => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const [first] = useState({ place, spare, dark, calm })
  const hold = useRef(held)
  useEffect(() => { hold.current = held })
  const cv = useShow(show, hold)
  const lean = useTilt(at => { if (show.current) show.current.tilting = at }, calm)
  useEffect(() => {
    // The theme and the motion setting are handed over below, so changing one never restarts a round.
    const s = new BalanceShow({ ...first, make: makeCanvas, tell: play })
    show.current = s
    return () => { if (show.current === s) show.current = null }
  }, [first, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])

  // A press on a coin is a tap until it moves; then the coin comes along and drops where it is let go.
  const box = useRef<HTMLDivElement>(null)
  const press = useRef<{ x: number; y: number; moved: boolean } | null>(null)
  const dragged = useRef(false)
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H } }
  const down = (e: PointerEvent) => { dragged.current = false; press.current = { x: e.clientX, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) }
  const move = (c: number, e: PointerEvent) => {
    const p = press.current
    if (!p || !moving) return
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 7) { p.moved = true; show.current?.select(c) }
    if (p.moved) { const q = at(e); show.current?.carry(c, q.x, q.y) }
  }
  const up = (c: number, e: PointerEvent) => {
    const p = press.current
    press.current = null
    if (!p?.moved) return
    dragged.current = true
    const q = at(e)
    onPut(c, q.y > FLOOR ? null : q.x < W / 2 ? 'L' : 'R')
  }
  /** Keyboard: left or right sends the coin to that tray, down back to the line. */
  const key = (c: number, e: KeyboardEvent) => {
    const to = e.key === 'ArrowLeft' ? 'L' : e.key === 'ArrowRight' ? 'R' : e.key === 'ArrowDown' ? null : undefined
    if (to === undefined || over) return
    e.preventDefault(); onPut(c, to)
  }

  const n = { L: place.filter(s => s === 'L').length, R: place.filter(s => s === 'R').length }
  const target = sel !== null && moving
  return (
    <div className="relative">
    <div ref={box} className="relative mx-auto w-full max-w-[min(430px,46svh)] touch-none select-none overflow-hidden rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}` }}
      // A mouse leans the view as a tilted phone does.
      onPointerMove={e => { if (e.pointerType !== 'mouse' || calm || !show.current) return; const b = e.currentTarget.getBoundingClientRect(); show.current.tilting = { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: ((e.clientY - b.top) / b.height) * 2 - 1 } }}
      onPointerLeave={e => { if (e.pointerType === 'mouse' && show.current) show.current.tilting = null }}
      onPointerDown={() => show.current?.hurry()} onClick={() => { if (over) onDone() }}>
      <canvas ref={cv} className="absolute inset-0 size-full" role="img"
        aria-label={`Pi holds two trays: ${n.L} ${n.L === 1 ? 'coin' : 'coins'} on the left, ${n.R} on the right.${tilt === null ? '' : ` ${OUT_TEXT[tilt]}`}`} />
      {target && SIDES.map(([s, name]) => place[sel] !== s && (
        <button key={s} type="button" aria-label={`Put coin ${tag(sel)} on the ${name} tray`} onClick={() => onPut(sel, s)}
          className={`absolute top-1 w-[calc(50%-6px)] rounded-[20px] border-[3px] border-dashed border-violet/70 bg-violet/10 ${s === 'L' ? 'left-1' : 'right-1'}`} style={{ height: `calc(${(FLOOR / H) * 100}% - 6px)` }}>
          <span className="absolute left-1/2 top-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-violet px-3 py-1 text-xs font-black text-white">Put {tag(sel)} here</span>
        </button>
      ))}
      {target && place[sel] !== null && (
        <button type="button" aria-label={`Put coin ${tag(sel)} back in line`} onClick={() => onPut(sel, null)}
          className="absolute inset-x-1 bottom-1 rounded-[20px] border-[3px] border-dashed border-violet/70 bg-violet/10" style={{ top: `${(FLOOR / H) * 100}%` }} />
      )}
      {spotsOf(place, tilt).map((q, c) => (
        <button key={c} type="button" disabled={over} aria-pressed={sel === c || picked === c} aria-label={`Coin ${tag(c)}${place[c] ? `, on the ${place[c] === 'L' ? 'left' : 'right'} tray` : ''}${note(c)}`}
          className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full outline-offset-0 focus-visible:outline-4 focus-visible:outline-violet disabled:pointer-events-none ${moving ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'}`}
          style={{ left: `${(q.x / W) * 100}%`, top: `${((q.y - (place[c] ? 21 : 23)) / H) * 100}%`, width: `${((place[c] ? 33 : 48) / W) * 100}%`, height: `${((place[c] ? 34 : 52) / H) * 100}%` }}
          onPointerDown={down} onPointerMove={e => move(c, e)} onPointerUp={e => up(c, e)} onPointerCancel={() => { if (press.current?.moved) show.current?.drop(c); press.current = null }}
          onClick={() => { if (dragged.current) { dragged.current = false; return } onTap(c) }} onKeyDown={e => key(c, e)} />
      ))}
    </div>
      {/* In the corner, clear of every coin, and gone while the two halves are drop zones. */}
      {lean.can && !target && <button type="button" aria-pressed={lean.on} aria-label="Tilt the phone to look round" onClick={() => { sfx.tap(); void lean.toggle() }}
        className={`absolute -left-1 -top-2 min-h-9 rounded-full border-2 border-line px-3 font-display text-sm font-bold shadow-[0_3px_0_var(--color-side)] ${lean.on ? 'bg-violet text-white' : 'bg-card text-ink'}`}>
        <span role="status">{lean.refused ? 'Your phone said no' : 'Tilt'}</span>
      </button>}
    </div>
  )
}
