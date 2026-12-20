import { motion } from 'motion/react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { Btn } from './ui'
import { Icon } from './icons'
import { Dial, OwlCard, OWLS, type Bubble, type Mood } from './CodePieces'
import { codeOf, FAMILIES, starsFor } from '../lib/code'
import type { Shot } from '../lib/howto'
import { CODE_DEMO_BOARD as B, CODE_HOWTO, type CodeDemo, type CodeStep, type CodeTarget } from '../lib/codeHowto'

/** Code's How to play: the steps in src/lib/codeHowto.ts, drawn with the game's own dials and owls. */
export default function CodeHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<CodeDemo, CodeTarget, CodeStep> title="Code" steps={CODE_HOWTO} board={Board} onClose={onClose} />
}

const noop = () => {}
const no = () => false

/** An owl's look at this moment, as the game sets it: thinking, nodding or shaking, gasping or puffed up, or flapping after a win. */
function moodOf(d: CodeDemo, j: number): Mood {
  if (d.won) return 'win'
  if (d.busy === j) return 'think'
  if (d.said?.j === j) return d.said.yes ? 'yes' : 'no'
  if (d.caught !== null) return d.caught === j ? 'puff' : 'gasp'
  return 'idle'
}

/** What the owls say right now: the answer's line, the catch after a wrong try, or a cheer from every other owl on a win (as in the game). */
function bubblesOf(d: CodeDemo, taps: number): Bubble[] {
  if (d.said) return [{ id: taps, j: d.said.j, text: (d.said.yes ? OWLS[d.said.j].yes : OWLS[d.said.j].no)[0] }]
  if (d.caught !== null) return [{ id: taps, j: d.caught, text: OWLS[d.caught].caught }]
  if (d.won) return B.fams.flatMap((_, j) => (j % 2 === 0 ? [{ id: taps * 10 + j, j, text: OWLS[j].win }] : []))
  return []
}

function Board(step: CodeStep, { demo: d, taps }: Shot<CodeDemo, CodeTarget>, aim: Aim<CodeTarget>, still: boolean) {
  const code = d.dial.join('')
  const stars = d.won ? starsFor(d.asked.length, B.par, false) : 0
  const bubbles = bubblesOf(d, taps)
  return (
    // Every step has the same rows, so the sheet keeps its height; minHeight is a floor.
    <div style={{ minHeight: 408 }} className="flex flex-col gap-2.5 rounded-3xl bg-bg p-2">
      <div className="flex items-center justify-center gap-2">
        <Mascot mood={d.pi} rest="focus" play={taps} size={44} />
        <div className="flex justify-center gap-3 rounded-3xl bg-card p-2 shadow-[0_5px_0_var(--color-side)]">
          {d.dial.map((v, i) => (
            <div key={i} className="flex w-14"><Dial i={i} value={v} size="sm" disabled={d.won} reduce={still} onTurn={noop} upRef={aim(`dial${i}`)} /></div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-2">
        {B.fams.map((f, j) => {
          const F = FAMILIES[f]
          return (
            <OwlCard key={j} size="sm" j={j} topic={F.topic} rules={F.rules} struck={no} onStrike={noop}
              mood={moodOf(d, j)} blink={false} eye={null} reduce={still} hop={d.asked.filter(q => q.owl === j).length + (d.won ? 1 : 0)}
              bubbles={bubbles.filter(x => x.j === j)} badge={d.said?.j === j ? { ...d.said, id: taps } : null} nudge={false}
              again={d.asked.find(q => q.owl === j && q.code === codeOf(d.dial))} code={code} disabled={d.won || d.busy !== null} onAsk={noop} askRef={aim(`ask${j}`)} />
          )
        })}
      </div>

      <div className="flex min-h-14 items-center gap-3">
        {step.showPar && (
          <div className="flex items-center gap-2.5 text-sm font-extrabold text-muted">
            <span>Asked <b className="num font-display text-lg text-ink">{d.asked.length}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{B.par}</b></span>
            {Array.from({ length: stars }, (_, k) => (
              <motion.span key={k} initial={still ? false : { scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 14, delay: 0.15 + k * 0.12 }} className="-mx-1 text-[#ffc83d]">
                <Icon name="star" size={22} />
              </motion.span>
            ))}
          </div>
        )}
        {/* As in the game, Try goes once the code is cracked. */}
        {!d.won && <span ref={aim('try')} className="block flex-1"><Btn tone="mint" className="w-full py-3" onClick={noop}>Try {d.dial.join(' ')}</Btn></span>}
      </div>
    </div>
  )
}
