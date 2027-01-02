import { useEffect, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { useBuddies } from './buddies/useBuddies'
import { PRIZES } from './keysArt'
import { keyLabel } from './KeysPieces'
import { cells, lockSpots, TALL } from './keysPlace'
import type { KeysStation, Hung } from './keysStation'
import { W, type KeysShow, type Options, type Tell } from './keysShow'
import { makeCanvas, mayPlay } from './show/stage'
import bin from './keysStation.bin?url'
import seaPic from './keys-sea.webp'

/**
 * Keys in 3D on a page: the station on the sea bed (keysStation.ts), with a
 * real button over every lock and key, and its own sounds.
 */

/** The station's code, models and water, fetched with Pi the first time somebody plays. */
const station = async () => { const [m] = await Promise.all([import('./keysStation'), import('./buddies/painter').then(p => Promise.all([p.loadModels(bin, true), p.loadPicture('keysSea', seaPic)]))]); return m }
/** How long a vault waits for the station before it is played in the flat hall instead. */
const WAIT_MS = 1500

/**
 * Which picture is up: the sea, the flat hall where 3D can't be shown or is
 * late, or neither yet. Once the page has shown one, that one stays until the
 * next vault, so nothing changes under your hands; How to play lets the sea
 * take over whenever it comes (`anytime`).
 */
export function useSea(options: () => Options, { held = false, anytime = false } = {}) {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), [late, setLate] = useState(false)
  const { canvas, show, live, failed } = useBuddies<KeysStation, Awaited<ReturnType<typeof station>>>((_, m) => new m.KeysStation({ ...options(), dark, calm, make: makeCanvas }), { dark, held, now: true, also: station })
  const picture: 'wait' | 'sea' | 'flat' = failed || (late && !(anytime && live)) ? 'flat' : live ? 'sea' : 'wait'
  useEffect(() => { if (held || live) return; const t = window.setTimeout(() => setLate(true), WAIT_MS); return () => clearTimeout(t) }, [held, live])
  useEffect(() => { show?.setLook(dark, calm) }, [show, dark, calm])
  return { canvas, sea: show, picture }
}
export const SEA_BG = { light: 'linear-gradient(#7fd0d4, #3f8f9c 62%, #ffb91f 62%)', dark: 'linear-gradient(#1f4a63, #173447 62%, #a8770f 62%)' }

/** The sound of every moment in the station. What Pi gets up to while you think is silent. */
export function playSea(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'gauge': sfx.seaGauge(); buzz(8); break
    case 'bolt': sfx.seaClamp(e.n); buzz(35); break
    case 'bend': sfx.seaTooth(); break
    case 'jam': sfx.seaJam(); buzz(40); break
    case 'jet': sfx.seaJet(); buzz(30); break
    case 'dribble': sfx.seaDribble(); break
    case 'spit': sfx.seaSpit(); buzz(15); break
    case 'bar': sfx.seaBar(); buzz(80); break
    case 'lift': sfx.seaLift(); break
    case 'spin': sfx.seaSpin(); break
    case 'back': sfx.seaSpin(true); break
    case 'slam': sfx.seaSlam(); buzz(25); break
    case 'shut': sfx.seaShut(); buzz(100); break
    case 'swing': sfx.seaSwing(); buzz(45); break
    case 'light': sfx.seaLight(e.full); break
    case 'step': sfx.seaStep(); break
    case 'bump': sfx.seaBump(); buzz(15); break
    case 'tease': sfx.seaTease(); break
  }
}

/** The page's picture. `there` leaves out the panel of keys: you stand in front of the next door. */
export default function KeysSea({ view: { canvas, sea, picture }, show, locks, shut, sel, room, prize, won, there, hung, onLock, onKey }: {
  view: ReturnType<typeof useSea>
  /** Filled with the running show once it is the one being played. */
  show: RefObject<KeysShow | null>
  locks: readonly number[]; shut: readonly number[]; sel: number; room: number; prize: number
  won: boolean; there: boolean; hung: readonly Hung[]
  onLock: (l: number) => void; onKey: (i: number) => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', live = picture === 'sea'
  useEffect(() => { if (!sea || !live) return; show.current = sea; return () => { if (show.current === sea) show.current = null } }, [sea, live, show])
  useEffect(() => { if (sea) sea.hung = hung }, [sea, hung])
  return (
    <div className="relative mx-auto w-full max-w-[min(430px,46svh)] select-none"
      // A mouse leans the view as a tilted phone does.
      onPointerMove={e => { if (e.pointerType !== 'mouse' || calm || !show.current) return; const b = e.currentTarget.getBoundingClientRect(); show.current.tilt = { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: ((e.clientY - b.top) / b.height) * 2 - 1 } }}
      onPointerLeave={e => { if (e.pointerType === 'mouse' && show.current) show.current.tilt = null }}>
      <div className="w-full overflow-hidden rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${there ? 288 : TALL}`, background: SEA_BG[dark ? 'dark' : 'light'] }}>
        <canvas ref={canvas} role="img" onClick={() => show.current?.skip()} className={`block w-full ${live ? '' : 'opacity-0'}`} style={{ aspectRatio: `${W} / ${TALL}` }}
          aria-label={won ? `The hatch is open. Inside: ${PRIZES[prize]}.` : `A round hatch in a station under the sea, room ${room}. Still locked: ${shut.map(l => locks[l]).join(', ')}.`} />
      </div>
      {live && !won && lockSpots(locks.length).map((at, l) => <button key={l} type="button" aria-label={`Lock ${locks[l]}${shut.includes(l) ? '' : ', open'}`} aria-pressed={l === sel} onClick={() => onLock(l)} className="absolute rounded-full" style={at} />)}
      {live && !won && cells(hung.length).map((c, i) => <button key={`k${i}`} type="button" aria-label={keyLabel(i, hung[i].value, hung[i].uses)} aria-disabled={hung[i].uses === 0} aria-pressed={hung[i].state === 'picked'} onClick={() => onKey(i)} className="absolute rounded-2xl" style={{ left: c.left, top: c.top, width: c.width, height: c.height }} />)}
    </div>
  )
}
