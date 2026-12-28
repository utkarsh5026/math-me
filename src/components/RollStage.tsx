import { useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { faceAt, far, SIDE, top, type Board, type Dir, type Pos } from '../lib/roll'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { SKINS } from './rollArt'
import { RollShow, showHeight, type Aids, type Tell } from './rollShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'

/** Roll on a page: the canvas a show runs on, presses and swipes turned into rolls, and the sound of every moment. */

/** What each moment sounds and feels like. */
function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'toss': sfx.rollToss(); break
    case 'thud': sfx.rollThud(); buzz(30); break
    case 'lean': sfx.rollLean(); break
    case 'drop': sfx.rollDrop(); break
    case 'roll': sfx.rollTip(); break
    case 'land': sfx.rollLand(); buzz(22); break
    case 'blocked': sfx.rollBlocked(); buzz(30); break
    case 'tick': sfx.tick(e.now); break
    case 'misfit': sfx.rollMisfit(); buzz(25); break
    case 'leap': sfx.rollLeap(); break
    case 'home': sfx.rollHome(e.stars); buzz(60); break
    case 'nope': sfx.rollNope(); buzz(60); break
    case 'chess': sfx.rollChess(); break
    case 'turn': sfx.rollTurn(e.nth); break
    case 'proved': sfx.rollProved(); buzz(40); break
    case 'undo': sfx.rollUndo(); break
    case 'yawn': sfx.rollYawn(); break
    case 'patter': sfx.rollPatter(); break
  }
}

/** A finger that has gone this far is a swipe (px), and one that comes back to within the second number has changed its mind. */
const SWIPE = 24, BACK = 14
const along = (dx: number, dy: number): Dir => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N')

export default function RollStage({ show, board, skin, quick, held, aids, cur, stars, onTell, onLean, onGo, onDone }: {
  /** Filled with the running show, so the page can roll and undo. */
  show: RefObject<RollShow | null>
  board: Board; skin: number; quick: boolean; held: boolean; aids: Aids | null
  /** Where the die is, for the words a screen reader hears. */
  cur: Pos
  stars: (rolls: number) => number
  onTell: (e: Tell) => void
  /** A square beside the die is pressed (or let go of, with null), and a roll is made. */
  onLean: (d: Dir | null) => void; onGo: (d: Dir) => void
  /** A tap once the die is home. */
  onDone: () => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  // Settled when the board comes up: a later render must never start it over.
  const [skip] = useState(quick)
  const hold = useRef(held), tell = useRef(onTell), worth = useRef(stars)
  useEffect(() => { hold.current = held; tell.current = onTell; worth.current = stars })
  const cv = useShow(show, hold)

  useEffect(() => {
    const s = new RollShow({ board, skin, quick: skip, calm, dark, make: makeCanvas, stars: n => worth.current(n), tell: e => { play(e); tell.current(e) } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a board.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, skin, skip, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])
  useEffect(() => { show.current?.setAids(aids) }, [show, aids])

  // A press beside the die leans it and letting go rolls it. A swipe anywhere rolls too, and leans on the way so you see what you'll get.
  const press = useRef<{ x: number; y: number; d: Dir | null; swiped: boolean; to: Dir | null } | null>(null)
  const over = useRef<Dir | null>(null)
  const lean = (d: Dir | null) => { if (d !== over.current) { over.current = d; onLean(d) } }
  const dirAt = (e: { clientX: number; clientY: number }) => { const r = cv.current?.getBoundingClientRect(); return (r && show.current?.dirAt(e.clientX - r.left, e.clientY - r.top)) ?? null }
  const live = () => show.current?.state === 'play'
  const drop = () => { press.current = null; lean(null) }
  const roll = (d: Dir) => { over.current = null; onGo(d) }

  return (<>
    <canvas ref={cv} role="img" aria-label={`Roll board, ${board.n} by ${board.n}. The ${SKINS[skin % SKINS.length].name} die is at column ${cur.x + 1}, row ${cur.y + 1}, with ${top(cur.R)} on top.`}
      className="mx-auto block w-full max-w-[min(460px,54svh)] cursor-pointer select-none rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000)}`, touchAction: 'none' }}
      onPointerDown={e => {
        if (!live()) { onDone(); return }
        if (press.current) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const d = dirAt(e)
        press.current = { x: e.clientX, y: e.clientY, d, swiped: false, to: null }; lean(d)
      }}
      onPointerMove={e => {
        const p = press.current
        if (!p) { if (e.pointerType === 'mouse' && live()) lean(dirAt(e)); return }
        const dx = e.clientX - p.x, dy = e.clientY - p.y, gone = Math.hypot(dx, dy)
        if (!p.swiped && gone < SWIPE) return
        p.swiped = true; p.to = gone < BACK ? null : along(dx, dy); lean(p.to)
      }}
      onPointerUp={e => {
        const p = press.current
        press.current = null
        if (!p) return
        // A finger keeps the square it started on; a mouse must still be over it.
        const d = p.swiped ? p.to : p.d && (e.pointerType !== 'mouse' || dirAt(e) === p.d) ? p.d : null
        if (d) roll(d); else lean(null)
      }}
      onPointerCancel={drop} onPointerLeave={e => { if (e.pointerType === 'mouse' && !press.current) lean(null) }} />
    <p className="sr-only" aria-live="polite">{`Top ${top(cur.R)}, far edge ${far(cur.R)}, right side ${faceAt(cur.R, SIDE.E)}`}</p>
  </>)
}
