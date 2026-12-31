import { useEffect, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import { DeckShow, showHeight } from './deckrunShow'
import { makeCanvas, paint, useShow } from './show/stage'
import { Btn } from './ui'
import type { Shot } from '../lib/howto'
import { lineState } from '../lib/deckrun'
import { DECKRUN_HOWTO, type DeckRunDemo, type DeckRunStep, type DeckRunTarget } from '../lib/deckrunHowto'
import { useTheme } from '../lib/theme'

/** Deck Run's How to play: the steps in src/lib/deckrunHowto.ts, played by the real table and the real cards. */
export default function DeckRunHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<DeckRunDemo, DeckRunTarget, DeckRunStep> title="Deck Run" steps={DECKRUN_HOWTO} board={Board} onClose={onClose} />
}

const NONE = new Set<never>()
type Part = { demo: DeckRunDemo; dark: boolean }
const options = ({ demo, dark }: Part) => ({ hand: demo.deal, perks: NONE, quick: true, dark })
/** Lays whatever cards of the demo's line aren't down yet, and banks it when the demo has. */
function follow(s: DeckShow, d: DeckRunDemo) {
  for (const c of d.line.slice(s.line.length)) s.lay(c.kind, c.i)
  if (d.banked && s.state === 'play') s.bank()
}

/** The table, playing: each tap the demo makes is a real one. */
function Moving({ demo, dark }: Part) {
  const show = useRef<DeckShow | null>(null), cv = useShow(show)
  useEffect(() => {
    const s = show.current
    // A loop starting over deals the hand again.
    if (!s || demo.line.length < s.line.length || (s.state !== 'play' && !demo.banked)) show.current = new DeckShow({ ...options({ demo, dark }), make: makeCanvas })
    show.current!.setLook(dark, false); follow(show.current!, demo)
  }, [demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still({ demo, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = new DeckShow({ ...options({ demo, dark }), calm: true })
    follow(s, demo); s.finish()
    // Long enough for the short slides to end.
    for (let i = 0; i < 40; i++) s.update(0.02)
    paint(cv.current, s)
  }, [demo, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: DeckRunStep, shot: Shot<DeckRunDemo, DeckRunTarget>, aim: Aim<DeckRunTarget>, still: boolean) {
  return <Table step={step} demo={shot.demo} aim={aim} still={still} />
}
function Table({ step, demo: d, aim, still }: { step: DeckRunStep; demo: DeckRunDemo; aim: Aim<DeckRunTarget>; still: boolean }) {
  const dark = useTheme() === 'dark', st = lineState(d.deal, d.line, NONE)
  return (
    <div>
      <div className="relative mx-auto w-full max-w-[min(290px,42svh)] overflow-hidden rounded-3xl" style={{ aspectRatio: `1000 / ${showHeight(1000)}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still demo={d} dark={dark} /> : <Moving key={step.caption} demo={d} dark={dark} />}
        {d.deal.nums.map((_, i) => <span key={`n${i}`} ref={aim(`n${i}`)} className="absolute" style={DeckShow.spot('num', i)} />)}
        {d.deal.ops.map((_, i) => <span key={`o${i}`} ref={aim(`o${i}`)} className="absolute" style={DeckShow.spot('op', i)} />)}
      </div>
      <span ref={aim('bank')} className="mx-auto mt-3 grid max-w-[290px]">
        <Btn tone={st.exact ? 'mint' : 'white'} depth={5} silent disabled={!st.exact || d.banked} className="text-base">
          {st.exact ? `Bank ${st.points} points` : 'Land on the target'}
        </Btn>
      </span>
    </div>
  )
}
