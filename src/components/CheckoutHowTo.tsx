import { useEffect, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import { CantBtn } from './PuzzleKit'
import { ProofCard } from './CheckoutPieces'
import { segmentSpot } from './CheckoutStage'
import { HOUSE } from './checkoutHouse'
import { CheckoutShow, type Hit, type Options } from './checkoutShow'
import { makeCanvas, paint, useShow } from './show/stage'
import type { Shot } from '../lib/howto'
import { dartByLabel, SPECS, spotOf } from '../lib/checkout'
import { useTheme } from '../lib/theme'
import { CHECKOUT_HOWTO, type CheckoutDemo, type CheckoutStep, type CheckoutTarget } from '../lib/checkoutHowto'

/** Checkout's How to play: the steps in src/lib/checkoutHowto.ts, played by the real game. */
export default function CheckoutHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CheckoutDemo, CheckoutTarget, CheckoutStep> title="Checkout" steps={CHECKOUT_HOWTO} board={Sheet} onClose={onClose} />
}

const hit = (label: string): Hit => { const d = dartByLabel(label)!, [x, y] = spotOf(d); return { d, x, y } }
const options = (demo: CheckoutDemo, dark: boolean): Options => ({ level: demo.card >= SPECS.Hard.lo ? 'Hard' : 'Easy', card: demo.card, quick: true, dark, make: makeCanvas })
/** Seconds after the last dart that say the most: Pi is out, or the gate has rattled. */
const TELLING = 0.7
type Part = { demo: CheckoutDemo; hand: CheckoutTarget | null; dark: boolean }

/** The house and the board, playing: each tap the demo makes is a real throw in the show. */
function Moving({ demo, hand, dark }: Part) {
  const show = useRef<CheckoutShow | null>(null), was = useRef<CheckoutDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = demo
    // A loop starting over deals the card again.
    if (!show.current || !last || demo.darts.length < last.darts.length || (last.verdict && !demo.verdict)) show.current = new CheckoutShow(options(demo, dark))
    const s = show.current
    s.setLook(dark, false)
    for (const l of demo.darts.slice(s.darts.length)) s.throwAt(hit(l))
    if (demo.verdict === 'proof') s.prove()
  }, [demo, dark])
  useEffect(() => { const s = show.current, h = hand?.startsWith('d:') ? hit(hand.slice(2)) : null; if (s) s.aim(h && !demo.verdict ? h : null) }, [hand, demo.verdict])
  return <canvas ref={cv} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still({ demo, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = new CheckoutShow({ ...options(demo, dark), calm: true }), run = (sec: number) => { for (let t = 0; t < sec; t += 1 / 30) s.update(1 / 30) }
    demo.darts.forEach((l, i) => { if (i) run(1); s.throwAt(hit(l)) })
    run(TELLING); paint(cv.current, s)
  }, [demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Sheet(step: CheckoutStep, shot: Shot<CheckoutDemo, CheckoutTarget>, aim: Aim<CheckoutTarget>, still: boolean) {
  return <Game step={step} shot={shot} aim={aim} still={still} />
}
function Game({ step, shot: { demo, hand }, aim, still }: { step: CheckoutStep; shot: Shot<CheckoutDemo, CheckoutTarget>; aim: Aim<CheckoutTarget>; still: boolean }) {
  const part = { demo, hand, dark: useTheme() === 'dark' }
  const labels = [...new Set(step.frames.flatMap(f => (f.hand?.startsWith('d:') ? [f.hand.slice(2)] : [])))]
  const claims = step.frames.some(f => f.hand === 'cant')
  return (
    <div style={{ minHeight: 430 }} className="pt-1">
      {demo.why
        ? <div className="mt-2"><ProofCard score={demo.card} still={still} compact /></div>
        : (
          <div className="relative mx-auto w-full overflow-hidden rounded-3xl" style={{ aspectRatio: `360 / ${HOUSE.H}`, maxWidth: claims ? 236 : 262 }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
            {still ? <Still {...part} /> : <Moving {...part} />}
            {labels.map(l => <span key={l} ref={aim(`d:${l}`)} className="absolute size-px" style={segmentSpot(l)} />)}
          </div>
        )}
      {claims && (
        <div className="mt-2 flex justify-center">
          <span ref={aim('cant')} className="inline-block"><CantBtn onClick={() => {}} disabled={demo.verdict === 'proof'} /></span>
        </div>
      )}
    </div>
  )
}
