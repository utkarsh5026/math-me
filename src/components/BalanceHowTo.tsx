import { useEffect, useRef } from 'react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { PathCard } from './BalancePieces'
import { BalanceShow, H, spotsOf, W } from './balanceShow'
import { seatAt, ARM_X } from './balanceArt'
import { makeCanvas, paint, useShow } from './show/stage'
import type { Shot } from '../lib/howto'
import { canWeigh, OUTS, splitOf, suspectsOf, type Hyp } from '../lib/balance'
import { BALANCE_HOWTO, resultOf, type BalanceDemo, type BalanceStep, type BalanceTarget } from '../lib/balanceHowto'
import { useTheme } from '../lib/theme'

/** Balance's How to play: the steps in src/lib/balanceHowto.ts, played by the game's own Pi, trays and coins. */
export default function BalanceHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<BalanceDemo, BalanceTarget, BalanceStep> title="Balance" steps={BALANCE_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}
/** Every demo fake is heavier, so a path counts suspects, as the game does on Easy. */
const count = (hs: readonly Hyp[]) => suspectsOf(hs).length
/** The coins `hyps` rules out. */
const clearedIn = (hyps: readonly Hyp[], n: number) => Array.from({ length: n }, (_, c) => c).filter(c => !hyps.some(h => h.c === c))

/** A show standing where the demo starts. */
export const demoShow = (d: BalanceDemo, o: { dark?: boolean; calm?: boolean; make?: typeof makeCanvas } = {}) => {
  const s = new BalanceShow({ place: d.place, spare: 0, quick: true, ...o })
  s.clearedAre(clearedIn(d.hyps, d.place.length))
  return s
}
/** Makes in the show the one move that leads from `was` to `d`. */
export function followDemo(s: BalanceShow, step: BalanceStep, was: BalanceDemo, d: BalanceDemo) {
  const n = d.place.length, result = resultOf(step)
  if (d.deciding && !was.deciding && result) s.weigh(result.tilt, clearedIn(result.hyps, n).filter(c => was.hyps.some(h => h.c === c)), noop)
  if (d.sel !== was.sel) s.select(d.sel)
  if (d.place.some((p, c) => p !== was.place[c])) s.put(d.place)
  if (d.picked !== null && d.picked !== was.picked) s.choose(d.picked)
  if (d.phase === 'won' && was.phase !== 'won') s.catchIt(d.picked!, 1, true, noop)
  if (d.phase === 'lost' && was.phase !== 'lost') s.tooEarly(d.reveal)
}

type Part = { step: BalanceStep; demo: BalanceDemo; dark: boolean }
function Moving({ step, demo: d, dark }: Part) {
  const show = useRef<BalanceShow | null>(null), was = useRef<BalanceDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = d
    // A loop starting over puts everything back.
    if (!show.current || !last || d === step.start) show.current = demoShow(d, { dark, make: makeCanvas })
    else followDemo(show.current, step, last, d)
    show.current.setLook(dark, false)
  }, [step, d, dark])
  return <canvas ref={cv} className="block size-full" />
}
/** One moment of it, for reduced motion: the last thing that happened, already settled. */
function Still({ step, demo: d, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ended = d.phase === 'won' || d.phase === 'lost', before = { ...d, phase: 'accuse' as const, picked: null, reveal: null }
    const s = ended ? demoShow(before, { dark, calm: true }) : demoShow({ ...step.start, place: d.place }, { dark, calm: true })
    if (ended) followDemo(s, step, before, d); else if (d.chosen !== null) s.weigh(d.chosen, clearedIn(d.hyps, d.place.length), noop)
    for (let t = 0; t < 1.4; t += 1 / 30) s.update(1 / 30)
    paint(cv.current, s)
  }, [step, d, dark])
  return <canvas ref={cv} className="block size-full" />
}

const pct = (x: number, y: number) => ({ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` })
function Board(step: BalanceStep, { demo }: Shot<BalanceDemo, BalanceTarget>, aim: Aim<BalanceTarget>, still: boolean) {
  return <Tent step={step} demo={demo} aim={aim} still={still} />
}
function Tent({ step, demo: d, aim, still }: { step: BalanceStep; demo: BalanceDemo; aim: Aim<BalanceTarget>; still: boolean }) {
  const part = { step, demo: d, dark: useTheme() === 'dark' }
  const ready = d.phase === 'weigh' && (d.deciding || canWeigh(d.place))
  const split = splitOf(d.hyps, d.place), most = Math.max(...OUTS.map(o => count(split[o]))), whole = Math.max(1, count(d.hyps))
  return (
    <div className="flex flex-col">
      <div className="grid min-h-[60px] place-items-center rounded-2xl bg-soft px-3 py-2 text-center text-sm font-bold">{d.say}</div>
      <div className="relative mx-auto mt-2 w-full max-w-[min(300px,36svh)] overflow-hidden rounded-3xl" style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part} /> : <Moving key={step.caption} {...part} />}
        {spotsOf(d.place, d.chosen).map((q, c) => <span key={c} ref={aim(`c${c}`)} className="absolute size-px" style={pct(q.x, q.y - 16)} />)}
        {(['L', 'R'] as const).map(s => { const q = seatAt(s, ARM_X, 0, 0); return <span key={s} ref={aim(s)} className="absolute size-px" style={pct(q.x, q.y - 12)} /> })}
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        {OUTS.map(o => {
          const k = ready ? count(split[o]) : null
          return <PathCard key={o} out={o} k={k} whole={whole} isMost={k !== null && k === most && most > 0} hit={d.chosen === o && !d.deciding} still={still} />
        })}
      </div>
      <div className="flex min-h-[60px] gap-3 pt-3">
        {d.phase === 'weigh' && <>
          <span ref={aim('know')} className="grid flex-1"><Btn tone="white" depth={5} className="!px-1 text-sm" disabled={d.deciding} onClick={noop}>I know the fake</Btn></span>
          <span ref={aim('weigh')} className="grid flex-1"><Btn tone="violet" depth={5} className={`!px-1 text-sm ${ready ? '' : 'opacity-60'}`} onClick={noop}>Weigh ({d.left} left)</Btn></span>
        </>}
        {d.phase === 'accuse' && d.picked !== null && (
          <span ref={aim('name')} className="grid flex-1"><Btn tone="orange" depth={5} className="px-4 text-base" onClick={noop}>Coin {d.picked + 1} is the fake</Btn></span>
        )}
        {d.phase === 'lost' && <span className="grid flex-1"><Btn depth={5} onClick={noop}>Rematch</Btn></span>}
      </div>
    </div>
  )
}
