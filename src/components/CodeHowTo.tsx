import { useEffect, useMemo, useRef } from 'react'
import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import { Btn } from './ui'
import { Icon } from './icons'
import { OwlRow } from './CodePieces'
import { H, OwlShow, W } from './owlShow'
import { makeCanvas, paint, useShow } from './show/stage'
import { answer, codeOf, FAMILIES, starsFor } from '../lib/code'
import type { Shot } from '../lib/howto'
import { CODE_DEMO_BOARD as B, CODE_HOWTO, type CodeDemo, type CodeStep, type CodeTarget } from '../lib/codeHowto'
import { useTheme } from '../lib/theme'

/** Code's How to play: the steps in src/lib/codeHowto.ts, played by the real owls on the real door. */
export default function CodeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CodeDemo, CodeTarget, CodeStep> title="Code" steps={CODE_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}
const no = () => false
const said = (d: CodeDemo, j: number) => d.asked.find(q => q.owl === j && q.code === codeOf(d.dial))
const marks = (d: CodeDemo) => B.fams.map((_, j) => said(d, j)?.yes ?? null)

type Part = { step: CodeStep; demo: CodeDemo; dark: boolean }

/** The stage, playing: every turn, question and try the demo makes is made in the show. */
function Moving({ step, demo: d, dark }: Part) {
  const show = useRef<OwlShow | null>(null), was = useRef<CodeDemo | null>(null), cv = useShow(show)
  useEffect(() => {
    const last = was.current
    was.current = d
    // A loop starting over puts everything back.
    if (!show.current || !last || (last.won && !d.won) || d.asked.length < last.asked.length || (last.caught !== null && d.dial === step.start.dial && d.caught === null)) show.current = new OwlShow({ fams: B.fams, dial: d.dial, quick: true, dark, make: makeCanvas })
    const s = show.current
    s.setLook(dark, false)
    if (d.dial.some((v, i) => v !== s.value[i])) s.dial(d.dial)
    if (d.busy !== null && last?.busy !== d.busy) s.ask(d.busy, answer(B.fams[d.busy], B.truth[d.busy], codeOf(d.dial)))
    if (d.caught !== null && last?.caught !== d.caught) s.guess(d.caught)
    if (d.won && !last?.won) s.guess(null, starsFor(d.asked.length, B.par, false))
    s.marks = marks(d)
  }, [step, d, dark])
  return <canvas ref={cv} className="block size-full" />
}

/** One moment of it, for reduced motion. */
function Still({ demo: d, dark }: Part) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const s = new OwlShow({ fams: B.fams, dial: d.dial, quick: true, calm: true, dark, make: makeCanvas })
    const run = (sec: number) => { for (let t = 0; t < sec; t += 1 / 30) s.update(1 / 30) }
    if (d.said) { s.ask(d.said.j, d.said.yes); run(0.4) } else if (d.caught !== null) { s.guess(d.caught); run(0.7) } else if (d.won) { s.guess(null, 3); run(1.5) }
    s.marks = marks(d); paint(cv.current, s)
  }, [d, dark])
  return <canvas ref={cv} className="block size-full" />
}

function Board(step: CodeStep, shot: Shot<CodeDemo, CodeTarget>, aim: Aim<CodeTarget>, still: boolean) {
  return <Door step={step} demo={shot.demo} aim={aim} still={still} />
}
function Door({ step, demo: d, aim, still }: { step: CodeStep; demo: CodeDemo; aim: Aim<CodeTarget>; still: boolean }) {
  const dark = useTheme() === 'dark', part = { step, demo: d, dark }, spots = useMemo(() => OwlShow.spots(B.fams.length), []), code = d.dial.join(' ')
  const stars = d.won ? starsFor(d.asked.length, B.par, false) : 0
  return (
    <div className="flex flex-col gap-2">
      <div className="relative mx-auto w-full max-w-[250px] overflow-hidden rounded-3xl" style={{ aspectRatio: `${W} / ${H}` }} role="img" aria-label={`${step.caption}. ${step.sub.replace(/[*_]/g, '')}`}>
        {still ? <Still {...part} /> : <Moving key={step.caption} {...part} />}
        {spots.dials.map((at, i) => <span key={i} ref={aim(`dial${i}`)} className="absolute" style={at} />)}
        {spots.owls.map((at, j) => <span key={j} ref={aim(`ask${j}`)} className="absolute" style={at} />)}
      </div>
      <ul className="grid gap-1.5">
        {B.fams.map((f, j) => <OwlRow key={j} size="sm" j={j} topic={FAMILIES[f].topic} rules={FAMILIES[f].rules} struck={no} onStrike={noop} nudge={false} again={said(d, j)} code={code} disabled={d.won || d.busy !== null} onAsk={noop} />)}
      </ul>
      {/* Every step has this row, so the sheet keeps its height. */}
      <div className="flex min-h-13 items-center gap-3">
        {step.showPar && (
          <div className="flex items-center gap-2.5 text-sm font-extrabold text-muted">
            <span>Asked <b className="num font-display text-lg text-ink">{d.asked.length}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{B.par}</b></span>
            {Array.from({ length: stars }, (_, k) => (
              <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.9 + k * 0.12 }} className="-mx-1 text-[#ffc83d]">
                <Icon name="star" size={22} />
              </motion.span>
            ))}
          </div>
        )}
        {/* As in the game, Try goes once the code is cracked. */}
        {!d.won && <span ref={aim('try')} className="block flex-1"><Btn tone="mint" depth={5} className="w-full !py-2.5" onClick={noop}>Try {code}</Btn></span>}
      </div>
    </div>
  )
}
