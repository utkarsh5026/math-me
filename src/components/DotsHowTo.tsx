import { useEffect, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { PALETTE, Ring } from './ui'
import { ClockPill, HintBulb, waiting } from './DotsPieces'
import { DotsLine } from './DotsStage'
import { DotsShow, heightOf, W } from './dotsShow'
import { makeCanvas, paint, useShow } from './show/stage'
import { coloursOf, tap, xorOf } from '../lib/dots'
import type { Shot } from '../lib/howto'
import { asRun, DEMO_K, DOTS_HOWTO, type DotsDemo, type DotsStep, type DotsTarget } from '../lib/dotsHowto'
import { useTheme } from '../lib/theme'

/** Dots' How to play: the steps in src/lib/dotsHowto.ts, played by the real lantern and the real cards. */
export default function DotsHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<DotsDemo, DotsTarget, DotsStep> title="Dots" steps={DOTS_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}
const cardsLeft = (d: DotsDemo) => d.deck.length + d.table.filter(c => c !== null).length
const from = (d: DotsDemo, dark: boolean, calm = false) => new DotsShow({ k: DEMO_K, table: d.table, sel: d.sel, last: !d.deck.length, quick: true, dark, calm, make: makeCanvas })

/** The stage, playing: every card the demo picks or takes back is played in the show, with what the real rules say it does. */
function Moving({ demo: d, dark }: { demo: DotsDemo; dark: boolean }) {
  const show = useRef<DotsShow | null>(null), was = useRef<DotsDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = d
    // A loop starting over puts everything back.
    if (!show.current || !last || cardsLeft(d) > cardsLeft(last)) { show.current = from(d, dark); return }
    show.current.setLook(dark, false)
    if (d.table !== last.table || d.sel === last.sel) return
    const slot = d.sel.find(s => !last.sel.includes(s)) ?? last.sel.find(s => !d.sel.includes(s))
    if (slot !== undefined) show.current.play(slot, tap(asRun(last), slot))
  }, [d, dark])
  return <canvas ref={cv} className="block size-full rounded-3xl" />
}
/** One moment of it, for reduced motion. */
function Still({ demo: d, dark }: { demo: DotsDemo; dark: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => { const s = from(d, dark, true); s.update(1 / 60); paint(cv.current, s) }, [d, dark])
  return <canvas ref={cv} className="block size-full rounded-3xl" />
}

function Board(_step: DotsStep, { demo }: Shot<DotsDemo, DotsTarget>, aim: Aim<DotsTarget>, still: boolean) { return <Meadow demo={demo} aim={aim} still={still} /> }
function Meadow({ demo: d, aim, still }: { demo: DotsDemo; aim: Aim<DotsTarget>; still: boolean }) {
  const dark = useTheme() === 'dark', odd = coloursOf(xorOf(d.sel.map(s => d.table[s]!)), DEMO_K).length, left = cardsLeft(d), n = d.table.length
  return (
    <div>
      <div className="mb-2 flex items-center gap-2">
        <ClockPill ms={d.secs * 1000} />
        <div className="ml-auto flex items-center gap-2">
          <HintBulb onClick={noop} disabled={false} />
          <Ring value={1 - left / (2 ** DEMO_K - 1)} size={52} stroke={5} color={PALETTE.lime[0]} track="rgba(123,97,255,0.2)"><Mascot mood={d.pi} size={36} /></Ring>
        </div>
      </div>
      <div className="relative" style={{ aspectRatio: `${W} / ${heightOf(n)}` }}>
        {still ? <Still demo={d} dark={dark} /> : <Moving demo={d} dark={dark} />}
        <DotsLine top="60.3%">{waiting(odd, d.sel.length, !d.deck.length, left)}</DotsLine>
        {d.table.map((_, slot) => <div key={slot} ref={aim(`c${slot}`)} className="absolute" style={DotsShow.spot(n, slot)} />)}
      </div>
      <p className="mt-3 text-center text-sm font-bold text-muted"><span className="num">{left}</span> cards left · {d.groups} groups</p>
    </div>
  )
}
