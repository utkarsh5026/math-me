import { useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { DIRS, WAIT, type Board, type Kind } from '../lib/chaser'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { SWEETS } from './chaserArt'
import { ChaserShow, showHeight, type Aids, type Tell } from './chaserShow'
import { makeCanvas } from './StampedeStage'

/** Chaser on a page: the canvas a show runs on, taps turned into moves, and the sound of every moment. */

/** Paints one frame of a show, sized to its canvas. */
export function paintShow(cv: HTMLCanvasElement | null, s: ChaserShow | null) {
  const c = cv?.getContext('2d')
  if (!cv || !c || !s) return
  const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1)
  if (!w || !h) return
  if (cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d) }
  c.setTransform(d, 0, 0, d, 0, 0)
  s.draw(c, w, h)
}

/** Moves a show on and paints it every frame. `held` keeps it still (How to play is open on top). */
export function useShowLoop(show: RefObject<ChaserShow | null>, held?: RefObject<boolean>) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let raf = 0, last = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000))
      last = now
      if (!held?.current) show.current?.update(dt)
      paintShow(cv.current, show.current)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [show, held])
  return cv
}

/** What each moment sounds and feels like. */
function play(e: Tell, kind: Kind) {
  // A page opened straight from a link hasn't been touched yet, and browsers keep sound off until it is.
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return
  switch (e.k) {
    case 'drop': sfx.chaseDrop(); break
    case 'thud': sfx.chaseThud(); buzz(35); break
    case 'step': sfx.chaseStep(); break
    case 'wait': sfx.chaseWait(); break
    case 'blocked': sfx.chaseBlocked(); buzz(12); break
    case 'hop': buzz(14); if (kind === 'boing') sfx.chaseSplat(); else { sfx.chaseStomp(Math.min(e.nth, 1)); if (kind === 'gumbo') sfx.chaseCount(e.nth) } break
    case 'roll': sfx.chaseRoll(e.squares); break
    case 'smack': sfx.chaseSmack(); buzz(40); break
    case 'spring': sfx.chaseSpring(e.nth); break
    case 'lick': sfx.chaseLick(); break
    case 'sulk': sfx.chaseSulk(); break
    case 'float': sfx.chaseFloat(); break
    case 'nap': sfx.chaseNap(); break
    case 'bonk': sfx.chaseBonk(e.row); if (e.row) buzz(45); break
    case 'near': sfx.chaseNear(); buzz(25); break
    case 'phew': sfx.chasePhew(); break
    case 'leap': sfx.chaseLeap(); break
    case 'caught': sfx.chaseCaught(); buzz(130); break
    case 'door': sfx.chaseDoor(); break
    case 'slam': sfx.chaseSlam(); buzz(90); break
    case 'won': sfx.chaseEscape(); break
    case 'undo': sfx.chaseUndo(); break
  }
}

export default function ChaserStage({ show, board, sweet, quick, held, aids, onTell, onMove, label }: {
  /** Filled with the running show, so the page can move and undo. */
  show: RefObject<ChaserShow | null>
  board: Board; sweet: number; quick: boolean; held: boolean; aids: Aids | null
  onTell: (e: Tell) => void; onMove: (m: number) => void; label: string
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  // Settled when the board comes up: a later render must never start it over.
  const [skip] = useState(quick)
  const hold = useRef(held), tell = useRef(onTell)
  useEffect(() => { hold.current = held; tell.current = onTell })
  const cv = useShowLoop(show, hold)

  useEffect(() => {
    const s = new ChaserShow({ board, sweet, quick: skip, calm, dark, make: makeCanvas, tell: e => { play(e, board.kind); tell.current(e) } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, sweet, skip, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  useEffect(() => { if (show.current) show.current.aids = aids }, [show, aids])

  const tap = (x: number, y: number) => {
    const s = show.current, r = cv.current?.getBoundingClientRect()
    if (!s || !r) return
    if (s.state === 'won') { onMove(WAIT); return }
    const { n } = s, cell = s.cellAt(x - r.left, y - r.top)
    if (cell < 0) return
    if (cell === s.you) { onMove(WAIT); return }
    const dr = Math.floor(cell / n) - Math.floor(s.you / n), dc = (cell % n) - (s.you % n), d = DIRS.findIndex(q => q.dr === dr && q.dc === dc)
    if (d >= 0) onMove(d)
  }

  return (
    <canvas ref={cv} role="img" aria-label={`${label} You are a ${SWEETS[sweet % SWEETS.length].name.toLowerCase()}.`} onPointerDown={e => tap(e.clientX, e.clientY)}
      className="mx-auto block w-full max-w-[460px] rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000)}`, touchAction: 'manipulation' }} />
  )
}
