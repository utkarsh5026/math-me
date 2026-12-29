import { useEffect, useMemo, useRef, type CSSProperties, type KeyboardEvent as Key, type PointerEvent as Press, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { DIALS } from '../lib/code'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { OWLS } from './owlArt'
import { H, OwlShow, W, type Tell } from './owlShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { useTilt } from './show/tilt'

/** Code on a page: the canvas the show runs on, the real buttons over it, and the sound of every moment. */

/** When each kind of sound last played: a stream of them would turn to mush. */
const last: Partial<Record<Tell['k'], number>> = {}
/** What each moment sounds and feels like. The page plays the end itself, since it knows the stars. */
function play(e: Tell) {
  if (!mayPlay()) return
  const now = performance.now()
  if (now - (last[e.k] ?? -99) < 45) return
  last[e.k] = now
  switch (e.k) {
    case 'tick': sfx.codeTick(e.v); buzz(6); break
    case 'stop': sfx.codeStop(); break
    case 'flap': sfx.codeFlap(e.far); break
    case 'perch': sfx.codePerch(e.on === 'door'); break
    case 'look': sfx.ponder(); break
    case 'answer': sfx.hoot(e.j, e.yes); buzz(e.yes ? 12 : 25); break
    case 'again': sfx.ruffle(); buzz(20); break
    case 'doze': case 'wake': sfx.ruffle(); break
    case 'hello': sfx.hoot(e.j, true); break
    case 'pull': sfx.codePull(); break
    case 'clank': sfx.codeClank(); buzz(60); break
    case 'puff': sfx.hoot(e.j, false); break
    case 'click': sfx.codeBolt(); buzz(20); break
    case 'open': sfx.codeDoor(); buzz(35); break
    case 'plate': sfx.codePlate(e.i); break
    case 'guest': sfx.codeHello(); break
    case 'leap': sfx.codeHello(true); break
    case 'knock': sfx.codeKnock(); break
  }
}

export default function CodeStage({ show, fams, start, dial, over, held, onTell, onAsk, onTry, onDone }: {
  /** Filled with the running show, so the page can ask, turn and try. */
  show: RefObject<OwlShow | null>
  /** Each owl's topic, the digits a new code starts on, and the digits now. */
  fams: readonly number[]; start: readonly number[]; dial: readonly number[]
  /** The door is open, so nothing on it can be used. */
  over: boolean; held: boolean
  onTell: (e: Tell) => void
  onAsk: (j: number) => void; onTry: () => void
  /** A tap once the door is open. */
  onDone: () => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', code = dial.join(' ')
  const hold = useRef(held), tell = useRef(onTell)
  useEffect(() => { hold.current = held; tell.current = onTell })
  const tilt = useTilt(at => { if (show.current) show.current.tilt = at }, calm)
  const cv = useShow(show, hold), spots = useMemo(() => OwlShow.spots(fams.length), [fams.length])

  useEffect(() => {
    const s = new OwlShow({ fams, dial: start, calm, dark, make: makeCanvas, tell: e => { play(e); tell.current(e) } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fams, start, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])

  return (
    <div className="relative mx-auto w-full max-w-[min(430px,48svh)] select-none">
      <canvas ref={cv} role="img" onClick={() => { if (over) onDone() }} aria-label={over ? `The door in the tree is open. The code was ${code}.` : `${fams.map((_, j) => OWLS[j].name).join(', ')} on a branch, over a door with a lock that reads ${code}`}
        className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}` }} />
      {!over && <>
        {spots.owls.map((at, j) => <button key={j} type="button" aria-label={`Ask ${OWLS[j].name} about ${code}`} onClick={() => onAsk(j)} className="absolute rounded-2xl" style={at} />)}
        {spots.dials.map((at, i) => <Dial key={i} i={i} value={dial[i]} at={at} show={show} />)}
        <button type="button" aria-label={`Pull the ring to try ${code}`} onClick={onTry} className="absolute rounded-2xl" style={spots.ring} />
      </>}
      {tilt.can && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }}
        className="absolute -bottom-2.5 right-2 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
        <span role="status">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</span>
      </button>}
    </div>
  )
}

/** A finger that has gone this far is a swipe, and one that rested this long before letting go throws nothing (in the show's units, and ms). */
const SWIPE = 5, REST = 90
/** A dial: swipe it, throw it, tap it (the digit coming up at the top goes back, anywhere else goes on), or use the arrow keys. */
function Dial({ i, value, at, show }: { i: number; value: number; at: CSSProperties; show: RefObject<OwlShow | null> }) {
  const p = useRef<{ y: number; swiped: boolean; last: number; t: number; v: number; k: number } | null>(null)
  const move = (e: Press<HTMLDivElement>) => {
    const q = p.current
    if (!q) return
    const dy = (e.clientY - q.y) * q.k
    if (!q.swiped) { if (Math.abs(dy) < SWIPE) return; q.swiped = true; show.current?.hold(i) }
    const dt = Math.max(1, e.timeStamp - q.t) / 1000
    q.v = q.v * 0.4 + (((e.clientY - q.last) * q.k) / dt) * 0.6; q.last = e.clientY; q.t = e.timeStamp
    show.current?.drag(i, dy, q.v)
  }
  const up = (e: Press<HTMLDivElement>, tap: boolean) => {
    const q = p.current
    p.current = null
    if (!q) return
    if (q.swiped) { if (!tap || e.timeStamp - q.t > REST) show.current?.drag(i, (q.last - q.y) * q.k, 0); show.current?.drop(i) }
    else if (tap) { const r = e.currentTarget.getBoundingClientRect(); show.current?.turn(i, (e.clientY - r.top) / r.height < 0.3 ? -1 : 1) }
  }
  const key = (e: Key) => { const step = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (step) { e.preventDefault(); show.current?.turn(i, step) } }
  return <div role="spinbutton" tabIndex={0} aria-label={`Dial ${DIALS[i]}`} aria-valuemin={1} aria-valuemax={5} aria-valuenow={value} data-dial={i} className="absolute cursor-grab rounded-xl active:cursor-grabbing" style={{ ...at, touchAction: 'none' }} onKeyDown={key}
    onPointerDown={e => { if (p.current) return; e.currentTarget.setPointerCapture(e.pointerId); p.current = { y: e.clientY, swiped: false, last: e.clientY, t: e.timeStamp, v: 0, k: W / (e.currentTarget.parentElement?.clientWidth || W) } }}
    onPointerMove={move} onPointerUp={e => up(e, true)} onPointerCancel={e => up(e, false)} />
}
