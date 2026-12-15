import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn } from './ui'
import { Icon } from './icons'
import { advance, autoOpen, begin, LEAD_MS, LOOP_MS, rich, stillShot, type HowToStep, type Shot } from '../lib/howto'
import { hasPlayed } from '../lib/onboarding'
import { markHowTo, useData, type Mode } from '../lib/storage'

/**
 * How to play: a puzzle's rules shown with self-playing mini boards instead
 * of a paragraph. Each step is the puzzle's real pieces playing a short
 * script on a loop, a ghost hand doing the taps, and one short caption.
 *
 * A puzzle gives the steps (plain data in src/lib/<mode>Howto.ts, replayed
 * against the real rules in its test) and a `board` that draws one moment.
 * The board marks what the hand can point at with `aim('name')`. This file
 * plays the script, moves the hand and runs the sheet. With reduced motion
 * each step holds its still frame. The demo is silent, so a loop never nags.
 * See .claude/commands/add-howto.md for how to write one.
 */

/** Marks an element the ghost hand can point at. */
export type Aim<T extends string> = (target: T) => (el: HTMLElement | null) => void

/** Whether the sheet is open: by itself on a first visit to an unplayed puzzle, then from the "?" button. */
export function useHowTo(mode: Mode) {
  const d = useData()
  const [open, setOpen] = useState(() => autoOpen(d.howto.includes(mode), hasPlayed(d.sessions, mode)))
  return { open, show: () => setOpen(true), close: () => { setOpen(false); markHowTo(mode) } }
}

/** The "?" that opens How to play, for PageTitle's action slot. */
export function HowToBtn({ onClick }: { onClick: () => void }) {
  return (
    <motion.button type="button" aria-label="How to play" onClick={onClick} whileTap={{ y: 3, boxShadow: '0 1px 0 var(--color-side)' }}
      transition={{ type: 'spring', stiffness: 700, damping: 30 }}
      className="grid size-11 shrink-0 place-items-center rounded-2xl bg-card font-display text-xl font-bold text-lilac-d shadow-[0_4px_0_var(--color-side)]">?</motion.button>
  )
}

/** Plays a step's frames on a loop, or holds its still frame. */
function useDemo<D, T extends string>(step: HowToStep<D, T>, still: boolean): Shot<D, T> {
  const [shot, setShot] = useState<Shot<D, T>>(() => (still ? stillShot(step) : begin(step.start)))
  useEffect(() => {
    if (still) { setShot(stillShot(step)); return }
    let i = 0, t = 0
    setShot(begin(step.start))
    const run = () => {
      if (i >= step.frames.length) {
        i = 0
        setShot(begin(step.start))
        t = window.setTimeout(run, LOOP_MS)
        return
      }
      const f = step.frames[i++]
      setShot(s => advance(s, f))
      t = window.setTimeout(run, f.ms)
    }
    t = window.setTimeout(run, LEAD_MS)
    return () => clearTimeout(t)
  }, [step, still])
  return shot
}

/** A cartoon pointing hand. Its fingertip sits at TIP within the box. */
const HAND = 44
const TIP = { x: 19, y: 5 }

function GhostHand({ at, shown, taps, still }: { at: { x: number; y: number } | null; shown: boolean; taps: number; still: boolean }) {
  return (
    <motion.div className="pointer-events-none absolute left-0 top-0 z-10" initial={false}
      animate={at ? { x: at.x - TIP.x, y: at.y - TIP.y, opacity: shown ? 1 : 0 } : { opacity: 0 }}
      transition={still ? { duration: 0 } : { type: 'spring', stiffness: 170, damping: 22, opacity: { duration: 0.25 } }}>
      <motion.div key={taps} initial={false} animate={taps && !still ? { scale: [1, 0.8, 1], y: [0, 3, 0] } : {}} transition={{ duration: 0.3 }}
        style={{ transformOrigin: `${TIP.x}px ${TIP.y}px`, filter: 'drop-shadow(0 3px 0 rgb(42 31 92 / .25))' }}>
        <svg width={HAND} height={HAND} viewBox="0 0 24 24" aria-hidden>
          <path d="M9 11V4.5a1.5 1.5 0 0 1 3 0V10l5.2 1a2 2 0 0 1 1.6 2.3l-.9 5A3 3 0 0 1 14.9 21H11a3 3 0 0 1-2.4-1.2L5.3 15.4a1.5 1.5 0 0 1 2.2-2L9 15"
            fill="#fff" stroke="#2a1f5c" strokeWidth={1.4} strokeLinejoin="round" strokeLinecap="round" />
        </svg>
      </motion.div>
      {taps > 0 && !still && (
        <motion.span key={`r${taps}`} className="absolute block rounded-full border-[3px] border-[#7b61ff]"
          style={{ left: TIP.x - 14, top: TIP.y - 14, width: 28, height: 28 }}
          initial={{ scale: 0.3, opacity: 0.9 }} animate={{ scale: 1.6, opacity: 0 }} transition={{ duration: 0.5, ease: 'easeOut' }} />
      )}
    </motion.div>
  )
}

/** One step's board, playing, with the hand on top. */
function Stage<D, T extends string, S extends HowToStep<D, T>>({ step, still, board }: {
  step: S; still: boolean; board: (step: S, shot: Shot<D, T>, aim: Aim<T>, still: boolean) => ReactNode
}) {
  const shot = useDemo<D, T>(step, still)
  const box = useRef<HTMLDivElement>(null)
  const targets = useRef<Partial<Record<T, HTMLElement | null>>>({})
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const aim: Aim<T> = t => el => { targets.current[t] = el }

  // Aim the fingertip a little below the middle of whatever the hand points at.
  // A board that measures itself first (Wrap's) draws its targets a frame late, so look again for a few frames.
  useLayoutEffect(() => {
    let id = 0, tries = 0
    const place = () => {
      const el = shot.hand && targets.current[shot.hand], b = box.current
      if (!el || !b) { if (shot.hand && tries++ < 10) id = requestAnimationFrame(place); return }
      const r = el.getBoundingClientRect(), s = b.getBoundingClientRect()
      setAt({ x: r.left - s.left + r.width / 2, y: r.top - s.top + r.height * 0.6 })
    }
    place()
    return () => cancelAnimationFrame(id)
  }, [shot.hand, step])

  return (
    // inert: the pieces may be real buttons, but here they are only a picture.
    <div ref={box} inert className="relative select-none">
      {board(step, shot, aim, still)}
      <GhostHand at={at} shown={shot.hand !== null} taps={shot.taps} still={still} />
    </div>
  )
}

function Rich({ text }: { text: string }) {
  return <>{rich(text).map((r, k) => r.bold ? <b key={k} className="text-ink">{r.text}</b> : r.italic ? <i key={k}>{r.text}</i> : <span key={k}>{r.text}</span>)}</>
}

/** The How to play sheet. Swipe, use the arrow keys or the buttons to move between steps. */
export default function HowTo<D, T extends string, S extends HowToStep<D, T>>({ title, steps, board, onClose }: {
  title: string; steps: readonly S[]; board: (step: S, shot: Shot<D, T>, aim: Aim<T>, still: boolean) => ReactNode; onClose: () => void
}) {
  const still = !!useReducedMotion()
  const [[i, dir], setI] = useState<[number, number]>([0, 1])
  const last = i === steps.length - 1
  const go = (d: number) => {
    const n = i + d
    if (n < 0) return
    if (n >= steps.length) { onClose(); return }
    setI([n, d])
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
      else if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const step = steps[i]

  return (
    <motion.div className="fixed inset-0 z-50 flex items-end justify-center p-3 sm:items-center" role="dialog" aria-modal aria-label={`How to play ${title}`}
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} style={{ background: 'rgb(20 12 50 / .45)' }} onClick={onClose}>
      <motion.div className="w-full max-w-md overflow-hidden rounded-3xl bg-card p-5 shadow-[0_6px_0_var(--color-side)]" onClick={e => e.stopPropagation()}
        initial={{ y: 60, scale: 0.96 }} animate={{ y: 0, scale: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}>
        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm font-extrabold tracking-wide text-muted">HOW TO PLAY · {i + 1}/{steps.length}</span>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="x" size={20} /></button>
        </div>

        <AnimatePresence mode="wait" initial={false} custom={dir}>
          <motion.div key={i} custom={dir}
            initial={{ x: dir * 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: dir * -60, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 500, damping: 36 }}
            drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.25}
            onDragEnd={(_, info) => { if (info.offset.x < -60) go(1); else if (info.offset.x > 60) go(-1) }}
            className="touch-pan-y">
            <Stage<D, T, S> step={step} still={still} board={board} />
            <h2 className="mt-3 text-center font-display text-2xl font-bold leading-tight" aria-live="polite">{step.caption}</h2>
            <p className="mx-auto mt-1 max-w-[34ch] text-center font-semibold text-muted"><Rich text={step.sub} /></p>
          </motion.div>
        </AnimatePresence>

        <div className="mt-4 flex justify-center gap-1.5" aria-hidden>
          {steps.map((_, k) => (
            <motion.span key={k} animate={{ width: k === i ? 22 : 8 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
              className="block h-2 rounded-full" style={{ background: k === i ? '#7b61ff' : 'var(--color-line)' }} />
          ))}
        </div>
        <div className="mt-4 flex gap-3">
          {i > 0 && <Btn tone="white" depth={5} className="flex-1" onClick={() => go(-1)}>Back</Btn>}
          <Btn tone={last ? 'mint' : 'violet'} depth={5} className="flex-[2]" autoFocus onClick={() => go(1)}>{last ? "Let's play" : 'Next'}</Btn>
        </div>
      </motion.div>
    </motion.div>
  )
}
