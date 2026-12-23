import { useEffect, useRef, useState } from 'react'
import HowTo, { type Aim } from './HowTo'
import Mascot from './Mascot'
import { CantBtn } from './PuzzleKit'
import { Net, type Face } from './UntanglePieces'
import { hops, SIZE, tangles, type Pt } from '../lib/untangle'
import type { Shot } from '../lib/howto'
import { UNTANGLE_HOWTO, type UntangleDemo, type UntangleStep, type UntangleTarget } from '../lib/untangleHowto'

/** Untangle's How to play: the steps in src/lib/untangleHowto.ts, drawn with the game's own dots and bands. */
export default function UntangleHowTo({ onClose }: { onClose: () => void }) {
  return <HowTo<UntangleDemo, UntangleTarget, UntangleStep> title="Untangle" steps={UNTANGLE_HOWTO} board={Board} onClose={onClose} />
}

/** Glides the dots from where they were to where the script puts them, as the hand carries one. `key` changes with each new layout (the list itself, if it is kept). */
export function useGlide(pos: Pt[], still: boolean, key: unknown = pos): Pt[] {
  const [shown, setShown] = useState(pos)
  const from = useRef(pos)
  useEffect(() => {
    if (still || from.current.length !== pos.length) { from.current = pos; setShown(pos); return }
    const a = from.current, t0 = performance.now()
    let id = 0
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / 700), e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2
      const now = pos.map((p, i) => ({ x: a[i].x + (p.x - a[i].x) * e, y: a[i].y + (p.y - a[i].y) * e }))
      from.current = now; setShown(now)
      if (k < 1) id = requestAnimationFrame(step)
    }
    id = requestAnimationFrame(step)
    return () => cancelAnimationFrame(id)
  }, [key, still])
  return shown
}

/** A spot on the board the ghost hand can point at, placed over the drawing by percent. */
export const Anchor = ({ at, aim }: { at: Pt; aim: (el: HTMLElement | null) => void }) => (
  <span ref={aim} className="pointer-events-none absolute size-6 -translate-x-1/2 -translate-y-1/2" style={{ left: `${(at.x / SIZE) * 100}%`, top: `${(at.y / SIZE) * 100 - 2}%` }} />
)

function Board(step: UntangleStep, { demo }: Shot<UntangleDemo, UntangleTarget>, aim: Aim<UntangleTarget>, still: boolean) {
  return <Demo step={step} demo={demo} aim={aim} still={still} />
}

function Demo({ step, demo, aim, still }: { step: UntangleStep; demo: UntangleDemo; aim: Aim<UntangleTarget>; still: boolean }) {
  const pos = useGlide(demo.pos, still)
  const t = tangles(step.edges, pos.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) })))
  const n = pos.length
  const faces: Face[] = pos.map((_, v) => (demo.won ? 'happy' : demo.counted ? 'sheepish' : demo.held === v ? 'held' : t.upset.has(v) ? 'worried' : 'calm'))
  const counting = !!step.cant && demo.counted > 0
  return (
    <div style={{ minHeight: 330 }}>
      <div className="mb-1 flex min-h-8 items-center justify-between">
        <Mascot mood={demo.pi} size={44} />
        <span className="text-sm font-extrabold text-muted">
          {counting ? <>Lines <b className="num font-display text-lg text-ink">{demo.counted}</b> · room for <b className="num font-display text-lg text-ink">9</b></>
            : <>Crossings <b className={`num font-display text-lg ${t.count ? 'text-coral' : 'text-mint-d'}`}>{t.count}</b></>}
        </span>
      </div>
      <div className="mx-auto w-[min(100%,15rem)] rounded-3xl bg-soft p-1.5">
        <Net edges={step.edges} pos={pos} faces={faces} still={still}
          bad={counting || demo.won ? undefined : t.bad} pairs={counting || demo.won ? [] : t.pairs}
          held={demo.held} won={demo.won ? { from: 0, hops: hops(n, step.edges, 0) } : null}
          count={counting ? { n: demo.counted, limit: 9, teams: null } : null}>
          {demo.pos.map((p, v) => <Anchor key={v} at={p} aim={aim(`d${v}`)} />)}
          {demo.goal && <Anchor at={demo.goal} aim={aim('goal')} />}
        </Net>
      </div>
      {step.cant && <span ref={aim('cant')} className="mt-3 grid"><CantBtn onClick={() => {}} /></span>}
    </div>
  )
}
