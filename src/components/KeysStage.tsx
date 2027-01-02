import { useEffect, useMemo, useRef, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { PRIZES } from './keysArt'
import { H, KeysShow, W, type Tell } from './keysShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'
import { useTilt } from './show/tilt'

/** Keys on a page: the canvas the show runs on, a real button over each lock, and the sound of every moment. */

export function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'in': sfx.keysIn(); break
    case 'turn': sfx.keysTurn(); buzz(8); break
    case 'bolt': sfx.keysBolt(e.n); buzz(35); break
    case 'bend': sfx.keysBend(); break
    case 'jam': sfx.keysJam(); buzz(40); break
    case 'spit': sfx.keysSpit(); buzz(15); break
    case 'bar': sfx.keysBar(); buzz(80); break
    case 'lift': sfx.keysLift(); break
    case 'spin': sfx.keysSpin(); break
    case 'back': sfx.keysSpin(true); break
    case 'slam': sfx.keysSlam(); buzz(25); break
    case 'shut': sfx.keysShut(); buzz(100); break
    case 'swing': sfx.keysSwing(); buzz(45); break
    case 'light': sfx.keysLight(e.full); break
    case 'step': sfx.keysStep(); break
    case 'bump': sfx.keysBump(); buzz(15); break
  }
}

export default function KeysStage({ show, locks, shut, sel, room, prize, won, held, onLock, onDone }: {
  /** Filled with the running show, so the page can stage what the rules said. */
  show: RefObject<KeysShow | null>
  locks: readonly number[]; shut: readonly number[]; sel: number; room: number; prize: number
  won: boolean; held: boolean
  onLock: (l: number) => void
  /** You stand in front of the next door. */
  onDone: () => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', hold = useRef(held), done = useRef(onDone)
  useEffect(() => { hold.current = held; done.current = onDone })
  const tilt = useTilt(at => { if (show.current) show.current.tilt = at }, calm)
  const cv = useShow(show, hold), spots = useMemo(() => KeysShow.spots(locks.length), [locks])
  useEffect(() => {
    const s = new KeysShow({ locks, room, prize, calm, dark, make: makeCanvas, tell: e => { play(e); if (e.k === 'done') done.current() } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a vault.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locks, room, prize, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])

  return (
    <div className="relative mx-auto w-full max-w-[min(430px,41svh)] select-none"
      // A mouse leans the view as a tilted phone does.
      onPointerMove={e => { if (e.pointerType !== 'mouse' || calm || !show.current) return; const b = e.currentTarget.getBoundingClientRect(); show.current.tilt = { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: ((e.clientY - b.top) / b.height) * 2 - 1 } }}
      onPointerLeave={e => { if (e.pointerType === 'mouse' && show.current) show.current.tilt = null }}>
      <canvas ref={cv} role="img" onClick={() => show.current?.skip()} className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}` }}
        aria-label={won ? `The door is open. Inside: ${PRIZES[prize]}.` : `A round door, room ${room}. Still locked: ${shut.map(l => locks[l]).join(', ')}.`} />
      {!won && spots.map((at, l) => <button key={l} type="button" aria-label={`Lock ${locks[l]}${shut.includes(l) ? '' : ', open'}`} aria-pressed={l === sel} onClick={() => onLock(l)} className="absolute rounded-2xl" style={at} />)}
      {tilt.can && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }}
        className="absolute -bottom-2.5 right-2 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
        <span role="status">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</span>
      </button>}
    </div>
  )
}
