import { useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, Segmented } from '../components/ui'
import { Icon } from '../components/icons'
import Mascot, { type Base, type Reaction } from '../components/Mascot'
import { HEARTS, STARTS, type Start } from './pattern-rules'

/** The frame Pattern's three lab versions share: hearts and scores on top, Pi's line, the rules, and the end card. */

/** Loops written in CSS, so dozens of small things can move at once without React; all of them rest with reduced motion. */
export const CSS = `
.pt-bob{animation:pt-bob 2.6s ease-in-out infinite}
.pt-flapL,.pt-flapR,.pt-flapT,.pt-flapB{transform-box:fill-box;animation-duration:.42s;animation-timing-function:ease-in-out;animation-iteration-count:infinite;animation-direction:alternate}
.pt-flapL,.pt-flapR{animation-name:pt-fx}.pt-flapT,.pt-flapB{animation-name:pt-fy;animation-duration:.8s}
.pt-flapL{transform-origin:100% 50%}.pt-flapR{transform-origin:0 50%}.pt-flapT{transform-origin:50% 100%}.pt-flapB{transform-origin:50% 0}
.pt-spin{transform-box:fill-box;transform-origin:50% 50%;animation:pt-spin 7s linear infinite}
.pt-roam{animation:pt-roam 9s ease-in-out infinite}
.pt-blink{transform-box:fill-box;transform-origin:50% 50%;animation:pt-blink 4.2s infinite}
.pt-flow{animation:pt-flow 7s linear infinite}
.pt-beam{transform-origin:50% 0;animation:pt-beam 5.2s ease-in-out infinite alternate}
@keyframes pt-bob{50%{transform:translateY(-3px)}}
@keyframes pt-fx{to{transform:scaleX(.42)}}
@keyframes pt-fy{to{transform:scaleY(.72)}}
@keyframes pt-spin{to{transform:rotate(360deg)}}
@keyframes pt-roam{0%,100%{transform:translate(0,0) rotate(-6deg)}25%{transform:translate(16px,-12px) rotate(8deg)}50%{transform:translate(-6px,-20px) rotate(-4deg)}75%{transform:translate(-18px,-4px) rotate(6deg)}}
@keyframes pt-blink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}
@keyframes pt-flow{to{transform:translateX(-60px)}}
@keyframes pt-beam{from{transform:rotate(-16deg)}to{transform:rotate(16deg)}}
@media (prefers-reduced-motion:reduce){.pt-bob,.pt-flapL,.pt-flapR,.pt-flapT,.pt-flapB,.pt-spin,.pt-roam,.pt-blink,.pt-flow,.pt-beam{animation:none}}
`

export function Hud({ hearts, items }: { hearts: number; items: [string, ReactNode][] }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
      <span className="flex gap-1" role="img" aria-label={`${hearts} of ${HEARTS} hearts left`}>
        {Array.from({ length: HEARTS }, (_, i) => (
          <motion.span key={i} initial={false} animate={i < hearts ? { scale: 1, opacity: 1 } : { scale: 0.7, opacity: 0.25 }} transition={{ type: 'spring', stiffness: 500, damping: 14 }} className="inline-flex text-coral">
            <Icon name="heart" size={22} fill={i < hearts ? 'currentColor' : 'none'} />
          </motion.span>
        ))}
      </span>
      {items.map(([k, v]) => (
        <span key={k} className="text-sm font-extrabold text-muted">{k} <motion.b key={String(v)} initial={{ scale: 1.5 }} animate={{ scale: 1 }} className="num inline-block font-display text-lg text-ink">{v}</motion.b></span>
      ))}
    </div>
  )
}

export function Coach({ pi, children }: { pi: { mood: Base | Reaction; rest: Base; play: number }; children: ReactNode }) {
  return (
    <div className="mt-3 flex items-center gap-3">
      <Mascot {...pi} size={56} />
      <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{children}</p>
    </div>
  )
}

/** The rules in three short steps, each with a small picture, and where to start. */
export function Ready({ steps, go, onGo, note }: { steps: [ReactNode, string, string][]; go: string; onGo: (s: Start) => void; note: Record<Start, string> }) {
  const [start, setStart] = useState<Start>('Normal')
  return (
    <Card>
      <h2 className="font-display text-lg font-bold">How to play</h2>
      <ol className="mt-2 grid gap-2">
        {steps.map(([art, head, line], i) => (
          <motion.li key={head} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.08 * i, type: 'spring', stiffness: 400, damping: 26 }} className="flex items-center gap-3">
            <span aria-hidden className="grid size-14 shrink-0 place-items-center rounded-2xl" style={{ background: '#2a1f5c' }}>{art}</span>
            <span className="min-w-0"><b className="block font-display">{head}</b><span className="block text-sm font-semibold text-body">{line}</span></span>
          </motion.li>
        ))}
      </ol>
      <div className="mt-4 text-center">
        <Segmented value={start} onChange={setStart} options={STARTS.map(v => ({ v, label: v }))} />
        <p className="mt-2 text-sm font-bold text-muted">{note[start]}</p>
      </div>
      <Btn tone="violet" className="mt-3 w-full" silent onClick={() => onGo(start)}>{go}</Btn>
    </Card>
  )
}

export function Over({ show, big, unit, line, children, onAgain }: { show: boolean; big: ReactNode; unit: string; line: string; children?: ReactNode; onAgain: () => void }) {
  return (
    <AnimatePresence>
      {show && (
        <motion.div key="over" initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 26, delay: 0.7 }} className="mt-4">
          <Card className="text-center">
            <div className="num font-display text-5xl font-bold">{big}</div>
            <div className="font-extrabold text-muted">{unit}</div>
            <p className="mt-2 font-semibold text-body">{line}</p>
            {children}
            <Btn tone="violet" className="mt-3 w-full" onClick={onAgain}>Play again</Btn>
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
