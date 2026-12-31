import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { drawPerson, REST } from './liarsCast'
import { Btn } from './ui'
import { clueText, NAMES, truthText, type Board } from '../lib/liars'

/**
 * Liars' pieces around the gallery (LiarsStage.tsx): the Honest / Liar choice,
 * the clues showing with a face beside each, and the chain of proofs after a
 * solve. Shared by the game (src/pages/Liars.tsx) and its How to play
 * (LiarsHowTo.tsx).
 */

/** The Honest / Liar choice that springs up under a picked person. `aim` lets How to play point at the buttons. */
export function Choice({ open, onPick, aim, still }: {
  open: boolean; onPick: (liar: boolean) => void; aim?: (liar: boolean) => (el: HTMLElement | null) => void; still?: boolean
}) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={still ? false : { opacity: 0, y: 8, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.9 }}
          transition={{ type: 'spring', stiffness: 600, damping: 28 }}
          className="absolute inset-x-0 -bottom-4 z-20 flex justify-center gap-1">
          <span ref={aim?.(false)}><Btn tone="mint" depth={4} className="px-2 py-1.5 text-sm" silent onClick={e => { e.stopPropagation(); onPick(false) }}>Honest</Btn></span>
          <span ref={aim?.(true)}><Btn tone="coral" depth={4} className="px-2 py-1.5 text-sm" silent onClick={e => { e.stopPropagation(); onPick(true) }}>Liar</Btn></span>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** Somebody's face on its own, with a halo or horns if they've been proven. */
function Portrait({ i, mark }: { i: number; mark: number }) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = cv.current?.getContext('2d')
    if (!c) return
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 96, 96)
    c.save(); c.scale(1.45, 1.45); c.translate(33, 38); c.beginPath(); c.roundRect(-33, -38, 66, 66, 16); c.clip()
    drawPerson(c, i, { ...REST, smile: mark === 0 ? 0.8 : 0.55 }, { mark, k: 1 }); c.restore()
  }, [i, mark])
  return <canvas ref={cv} width={96} height={96} aria-hidden="true" className="size-12 shrink-0" />
}

/**
 * The clues showing, newest first. A liar's clue is tagged FALSE; with
 * `flip`, it also says what it really means. With `onPoint` each clue can be
 * pointed at (a mouse over it, the keyboard on it, or a tap, which is `held`),
 * and `pointed` is the one that is.
 */
export function ClueFeed({ b, order, marks, flip, still, pointed = null, onPoint }: {
  b: Board; order: readonly number[]; marks: ArrayLike<number>; flip?: boolean; still?: boolean; pointed?: number | null; onPoint?: (i: number | null, held?: boolean) => void
}) {
  return (
    <div className="grid gap-2">
      <AnimatePresence initial={false}>
        {[...order].reverse().map(i => {
          const liar = marks[i] === 1, look = `flex w-full items-center gap-2 rounded-2xl py-1 pl-1.5 pr-3 text-left text-sm font-bold ${liar ? 'bg-coral-l' : 'bg-card'}`
          const style = { boxShadow: `0 3px 0 ${liar ? '#ff6b6b' : 'var(--color-side)'}`, outline: pointed === i ? '3px solid #7b61ff' : undefined }
          const inside = <>
            <Portrait i={i} mark={marks[i]} />
            <span><span className="font-display">{NAMES[i]}:</span> “{clueText(b, b.clues[i], i)}”
              {liar && <span className="ml-1.5 rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-extrabold text-white">FALSE</span>}
              {liar && flip && <span className="mt-0.5 block text-xs font-bold text-muted">So really: {truthText(b, b.clues[i])}</span>}</span>
          </>
          return (
            <motion.div key={i} layout={!still} initial={still ? false : { opacity: 0, y: -12, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 500, damping: 30 }}>
              {onPoint
                ? <button type="button" aria-pressed={pointed === i} className={look} style={style} onClick={() => onPoint(i, true)}
                    onPointerEnter={e => { if (e.pointerType === 'mouse') onPoint(i) }} onPointerLeave={e => { if (e.pointerType === 'mouse') onPoint(null) }}
                    onFocus={e => { if (e.currentTarget.matches(':focus-visible')) onPoint(i) }} onBlur={() => onPoint(null)}>{inside}</button>
                : <div className={look} style={style}>{inside}</div>}
            </motion.div>
          )
        })}
      </AnimatePresence>
    </div>
  )
}

/** After a solve: each person gets their place in the chain, one by one, with a rising note. */
export function useChain(order: readonly number[], onStep: (i: number) => void) {
  const [step, setStep] = useState(-1)
  useEffect(() => {
    if (step < 0 || step >= order.length) return
    onStep(step)
    const t = setTimeout(() => setStep(s => s + 1), 240)
    return () => clearTimeout(t)
  }, [step, order.length, onStep])
  const badge = (i: number) => { const k = order.indexOf(i); return step >= 0 && k >= 0 && k <= step ? k + 1 : null }
  /** Who is being counted right now. */
  const at = step >= 0 && step < order.length ? order[step] : null
  return { badge, at, play: () => setStep(0), playing: step >= 0 && step < order.length }
}
