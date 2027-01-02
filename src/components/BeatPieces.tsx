import type { Ref } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { PALETTE, type Tone } from './ui'
import { LANES, type Mark } from '../lib/beatTables'

/**
 * Beat Tables' flat pieces, in the Xylophone look, for reduced motion and where
 * the pier (beatShow.ts) can't be shown: answer bars ride down three lanes onto
 * three candy xylophone keys (pink, mint, sky), the left key tallest like a
 * real xylophone. The question card is above either stage.
 */

export const LANE_TONES: Tone[] = ['pink', 'mint', 'sky']
const KEY_H = [64, 56, 48]
/** The hit line, as a share of the stage height. */
export const LINE = 0.78
const face = (t: Tone) => PALETTE[t][0], side = (t: Tone) => PALETTE[t][1]

export interface StageRow { i: number; y: number; opts: number[]; lane: number; mark: Mark; hitLane: number | null }
/** One strike of a key: `n` counts strikes so the press replays; `kind` is how it was judged. */
export interface KeyHit { n: number; kind: Mark }
/** The word shown over a lane after a tap or a miss. */
export interface Said { n: number; lane: number; text: string; good: boolean }

export function XyloStage({ rows, keys, said, onTap, height = 400, reduce = false, aim }: {
  rows: StageRow[]; keys: KeyHit[]; said: Said | null; onTap: (lane: number) => void
  height?: number; reduce?: boolean; aim?: (lane: number) => Ref<HTMLSpanElement>
}) {
  const quiet = reduce
  return (
    <div className="relative select-none overflow-hidden rounded-3xl bg-card shadow-[0_5px_0_var(--color-side)]" style={{ height }}>
      {[1, 2].map(l => <div key={l} className="absolute inset-y-0 w-0.5 bg-line" style={{ left: `${(l * 100) / LANES}%` }} />)}
      {/* A beat line rides down with each row, so the beat can be seen as well as heard. */}
      {rows.map(r => <div key={`g${r.i}`} className="absolute inset-x-0 h-0.5 bg-line" style={{ top: `${r.y * LINE * 100}%` }} />)}
      <div className="absolute inset-x-0 h-1 bg-ink/70" style={{ top: `${LINE * 100}%` }} />
      {rows.map(r => r.opts.map((n, l) => {
        const done = r.mark !== 'open', mine = r.hitLane === l
        const hit = done && mine && r.mark !== 'miss', wrong = r.mark === 'miss' && mine
        // After a miss, the right bar stays lit so you see where it was.
        const shown = !done || mine || (r.mark === 'miss' && l === r.lane)
        return (
          <motion.div key={`${r.i}:${l}`} className="num absolute grid h-[52px] place-items-center rounded-2xl font-display text-xl font-bold text-deep"
            style={{
              left: `calc(${(l * 100) / LANES}% + 10px)`, width: `calc(${100 / LANES}% - 20px)`, top: `calc(${r.y * LINE * 100}% - 26px)`,
              background: face(LANE_TONES[l]), boxShadow: `0 4px 0 ${side(LANE_TONES[l])}`, opacity: shown ? 1 : 0.3,
              outline: r.mark === 'miss' && l === r.lane && !mine ? '3px dashed var(--color-ink)' : undefined,
            }}
            initial={false}
            animate={hit ? (quiet ? { opacity: 0 } : { scaleX: [1, 1.15, 0.2], opacity: [1, 1, 0] }) : wrong && !quiet ? { x: [0, -6, 6, 0] } : {}}
            transition={{ duration: 0.25 }}>{n}</motion.div>
        )
      }))}
      {Array.from({ length: LANES }, (_, l) => (
        <button key={l} type="button" aria-label={`Lane ${l + 1}`} onPointerDown={e => { e.preventDefault(); onTap(l) }} onClick={e => { if (e.detail === 0) onTap(l) }}
          className="absolute bottom-0 z-10 touch-none" style={{ left: `${(l * 100) / LANES}%`, width: `${100 / LANES + 0.01}%`, height: `${(1 - LINE) * 100 + 14}%` }}>
          <motion.span ref={aim?.(l)} key={keys[l].n} className="absolute left-2 right-2 top-[22px] block rounded-xl"
            style={{ height: KEY_H[l], background: `linear-gradient(${face(LANE_TONES[l])}, ${side(LANE_TONES[l])})`, boxShadow: `0 5px 0 ${side(LANE_TONES[l])}` }}
            initial={false} animate={keys[l].n && !quiet ? { y: [0, 5, 0] } : {}} transition={{ duration: 0.14 }}>
            <span className="absolute left-3 top-1/2 size-2.5 -translate-y-1/2 rounded-full bg-white/70" />
            <span className="absolute right-3 top-1/2 size-2.5 -translate-y-1/2 rounded-full bg-white/70" />
            {keys[l].kind === 'perfect' && !quiet && (
              <motion.span key={`s${keys[l].n}`} initial={{ opacity: 1, scale: 0.6 }} animate={{ opacity: 0, scale: 1.8 }} transition={{ duration: 0.35 }}
                className="absolute inset-0 rounded-xl ring-4 ring-sun" />
            )}
          </motion.span>
        </button>
      ))}
      <AnimatePresence>{said && (
        <motion.div key={said.n} initial={quiet ? false : { y: 6, opacity: 0, scale: 0.7 }} animate={{ y: -14, opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          transition={{ type: 'spring', stiffness: 600, damping: 24 }}
          className={`pointer-events-none absolute z-20 text-center font-display text-lg font-bold ${said.good ? 'text-ink' : 'text-bad'}`}
          style={{ left: `${(said.lane * 100) / LANES}%`, width: `${100 / LANES}%`, top: `${LINE * 100 - 16}%` }}>{said.text}</motion.div>
      )}</AnimatePresence>
    </div>
  )
}

/** The question card: the sum whose answers are next to reach the line. */
export function QuestionCard({ text, k, still = false }: { text: string; k: string | number; still?: boolean }) {
  return (
    <AnimatePresence mode="popLayout">
      <motion.div key={k} initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
        className="num rounded-2xl bg-violet px-4 py-2 font-display text-2xl font-bold text-white shadow-[0_4px_0_var(--color-violet-d)]">{text}</motion.div>
    </AnimatePresence>
  )
}
