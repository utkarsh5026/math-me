import { useEffect, useRef, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { dartByLabel, spotOf, VISIT, type Level } from '../lib/checkout'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { HOUSE } from './checkoutHouse'
import { CheckoutShow, type Hit, type Tell } from './checkoutShow'
import { makeCanvas, mayPlay, useShow } from './show/stage'

/** Checkout on a page: the canvas a show runs on, presses turned into throws, and the sound of every moment. */

function play(e: Tell) {
  if (!mayPlay()) return
  switch (e.k) {
    case 'aim': sfx.checkoutAim(); break
    case 'off': sfx.checkoutOff(); buzz(15); break
    case 'throw': sfx.checkoutThrow(); break
    case 'stick': sfx.checkoutStick(e.ring); buzz(18); break
    case 'clink': sfx.checkoutClink(); break
    case 'weigh': sfx.checkoutWeigh(e.v); buzz(8 + Math.round(e.v / 4)); break
    case 'sink': sfx.checkoutSink(e.dur); break
    case 'stop': sfx.checkoutStop(); break
    case 'key': sfx.checkoutKey(); break
    case 'unlock': sfx.checkoutUnlock(); buzz(35); break
    case 'home': sfx.checkoutHome(e.par); break
    case 'under': sfx.checkoutUnder(); buzz(60); break
    case 'boing': sfx.checkoutBoing(); break
    case 'locked': sfx.checkoutLocked(); buzz(35); break
    case 'short': sfx.checkoutShort(); buzz(40); break
    case 'spill': sfx.checkoutSpill(e.nth); break
    case 'empty': sfx.womp(); buzz(40); break
    case 'slam': sfx.checkoutSlam(); buzz(20); break
    case 'up': sfx.checkoutUp(e.dur); break
    case 'nope': sfx.checkoutNope(); buzz(80); break
    case 'proved': sfx.proved(); buzz(30); break
    case 'yawn': sfx.checkoutYawn(); break
  }
}

/** Where a dart's segment is on the picture, in percent, so the How to play hand can point at it. */
export function segmentSpot(label: string) {
  const [x, y] = spotOf(dartByLabel(label)!), b = HOUSE.board
  return { left: `${((b.x + x * b.s) / 360) * 100}%`, top: `${((b.y + y * b.s) / HOUSE.H) * 100}%` }
}

export default function CheckoutStage({ show, level, card, left, thrown, hidden, onThrow, onTell }: {
  /** Filled with the running show, so the page can throw, prove and deal. */
  show: RefObject<CheckoutShow | null>
  level: Level; card: number
  /** What is left and how many darts are thrown, for the words a screen reader hears. */
  left: number; thrown: number
  /** Out of sight behind a proof. It keeps running, so the next card can come. */
  hidden: boolean
  onThrow: (h: Hit) => void; onTell: (e: Tell) => void
}) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const cv = useShow(show), tell = useRef(onTell), first = useRef(card)
  useEffect(() => { tell.current = onTell })
  useEffect(() => {
    const s = new CheckoutShow({ level, card: first.current, calm, dark, make: makeCanvas, tell: e => { play(e); tell.current(e) } })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // One show for the whole run: the page deals its cards. The theme and the motion setting are handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [level, show])
  useEffect(() => { show.current?.setLook(dark, calm) }, [show, dark, calm])

  // Press to aim, slide to adjust, let go to throw. A mouse aims by hovering too.
  const held = useRef<number | null>(null)
  const at = (e: { clientX: number; clientY: number }) => { const r = cv.current!.getBoundingClientRect(); return show.current!.spot(e.clientX - r.left, e.clientY - r.top, r.width) }
  const drop = () => { held.current = null; show.current?.aim(null) }
  return (<>
    <canvas ref={cv} role="img" aria-label={`Dartboard, and Pi's lift ${left} above the gate. ${VISIT - thrown} darts in hand.`}
      className={`mx-auto w-full cursor-crosshair select-none rounded-3xl shadow-[0_6px_0_var(--color-side)] ${hidden ? 'hidden' : 'block'}`}
      style={{ aspectRatio: `360 / ${HOUSE.H}`, maxWidth: `min(440px, calc((100svh - 152px) * ${360 / HOUSE.H}))`, touchAction: 'none' }}
      onPointerDown={e => { if (!show.current || held.current !== null) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = e.pointerId; show.current.aim(at(e)) }}
      onPointerMove={e => { if (show.current && (held.current === e.pointerId || (held.current === null && e.pointerType === 'mouse'))) show.current.aim(at(e)) }}
      onPointerUp={e => {
        const s = show.current
        if (!s || held.current !== e.pointerId) return
        held.current = null
        const h = s.aim(at(e))
        if (h) onThrow({ d: h.d, x: h.x, y: h.y }); else s.off()
      }}
      onPointerLeave={() => { if (held.current === null) drop() }} onPointerCancel={drop} />
    <p className="sr-only" aria-live="polite">{`${left} left`}</p>
  </>)
}
