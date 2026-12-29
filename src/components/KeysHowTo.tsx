import { useEffect, useMemo, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { KeyTag } from './KeysPieces'
import { H, KeysShow, W } from './keysShow'
import { makeCanvas, paint, useShow } from './show/stage'
import type { Shot } from '../lib/howto'
import { DEMO_KEYS, DEMO_LOCKS, KEYS_HOWTO, type KeysDemo, type KeysStep, type KeysTarget } from '../lib/keysHowto'
import { useTheme } from '../lib/theme'

/** Keys' How to play: the steps in src/lib/keysHowto.ts, played by the game's own door and key tags. */
export default function KeysHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<KeysDemo, KeysTarget, KeysStep> title="Keys" steps={KEYS_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}
const from = (i: number) => ({ x: (i + 0.5) * (W / 4), y: H + 30 })
/** A show standing where the demo is. */
function at(d: KeysDemo, dark: boolean, calm = false) {
  const s = new KeysShow({ locks: DEMO_LOCKS, prize: 3, dark, calm, make: makeCanvas })
  if (d.shut.length < DEMO_LOCKS.length) s.sync(d.shut)
  s.select(d.up ? -1 : d.sel ?? -1)
  return s
}
/** Makes in the show the one move that leads from `was` to `d`. */
export function follow(s: KeysShow, was: KeysDemo, d: KeysDemo) {
  if (d.picks.length > was.picks.length) {
    s.pick(d.picks, from)
    if (d.ok) s.good(d.sel!, d.picks.filter(k => d.uses[k] === 1), d.shut.length - 1, 3)
  } else if (!d.up && (d.sel !== was.sel || was.up)) s.select(d.sel ?? -1)
}

type Part = { demo: KeysDemo; dark: boolean }
function Moving({ demo: d, dark, step }: Part & { step: KeysStep }) {
  const show = useRef<KeysShow | null>(null), was = useRef<KeysDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = d
    // A loop starting over puts everything back.
    if (!show.current || !last || d === step.start) show.current = at(d, dark)
    else follow(show.current, last, d)
    show.current.setLook(dark, false)
  }, [d, dark, step])
  return <canvas ref={cv} className="block size-full" />
}
/** One moment of it, for reduced motion. */
function Still({ demo: d, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = at(d, dark, true)
    if (d.ok) { follow(s, { ...d, picks: [], ok: false }, d); for (let t = 0; t < 0.6; t += 1 / 30) s.update(1 / 30) }
    paint(cv.current, s)
  }, [d, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: KeysStep, { demo }: Shot<KeysDemo, KeysTarget>, aim: Aim<KeysTarget>, still: boolean) {
  return <Hall step={step} demo={demo} aim={aim} still={still} />
}
function Hall({ step, demo: d, aim, still }: { step: KeysStep; demo: KeysDemo; aim: Aim<KeysTarget>; still: boolean }) {
  const dark = useTheme() === 'dark', spots = useMemo(() => KeysShow.spots(DEMO_LOCKS.length), [])
  const trying = (i: number) => d.ok && d.picks.includes(i)
  return (
    <div className="flex flex-col gap-2">
      <div className="relative mx-auto w-full max-w-[min(250px,34svh)] overflow-hidden rounded-3xl" style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still demo={d} dark={dark} /> : <Moving key={step.caption} step={step} demo={d} dark={dark} />}
        {spots.map((s, l) => <span key={l} ref={aim(`l${l}`)} className="absolute" style={s} />)}
      </div>
      <div className="flex min-h-7 items-center justify-center font-display text-lg font-bold">
        {d.ok && d.sel !== null && <span><span className="num text-ink">{DEMO_KEYS[d.picks[0]]} + {DEMO_KEYS[d.picks[1]]} = {DEMO_LOCKS[d.sel]}</span> <span className="text-mint-d">opens</span></span>}
      </div>
      <div className="grid grid-cols-4 gap-3">
        {DEMO_KEYS.map((v, i) => (
          <div key={i} ref={aim(`k${i}`)}>
            <KeyTag i={i} value={v} size="sm" still={still} up={d.up || trying(i)} uses={d.uses[i]} onClick={noop}
              state={d.uses[i] === 0 ? 'worn' : trying(i) ? 'good' : d.picks.includes(i) ? 'picked' : 'idle'} />
          </div>
        ))}
      </div>
      {/* Every step has this row, so the sheet keeps its height. */}
      <div className="min-h-13">
        {d.up && <span ref={aim('got')} className="block"><Btn tone="violet" depth={5} className="w-full !py-2.5" onClick={noop}>I’ve got them</Btn></span>}
      </div>
    </div>
  )
}
