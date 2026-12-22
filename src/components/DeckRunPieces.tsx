import { motion } from 'motion/react'
import type { Ref } from 'react'
import { PALETTE, type Tone } from './ui'
import { GLYPH, type Hand, type LineState, type Op, type Placed } from '../lib/deckrun'

/**
 * Deck Run's pieces, shared by the page and its How to play: candy number
 * cards, round operator tokens, the line on the table with the running total
 * under each number, and the hand at the bottom.
 */

const OP_TONE: Record<Op, Tone> = { '+': 'mint', '-': 'sky', '*': 'pink', '/': 'orange' }
const NUM_TONE: Tone[] = ['sun', 'lilac', 'lime']
const numTone = (face: number): Tone => NUM_TONE[(face - 1) % 3]

/** A number card. `v` is what a wild 7 is played as; the card then shows that value with a small 7★ tag. */
export function NumCard({ face, v, small, dim }: { face: number; v?: number; small?: boolean; dim?: boolean }) {
  const [bg, side, ink] = PALETTE[numTone(face)]
  return (
    <span className={`relative grid place-items-center rounded-2xl font-display font-bold num transition-opacity ${small ? 'h-14 w-10 text-2xl' : 'h-[72px] w-[52px] text-3xl'} ${dim ? 'opacity-40' : ''}`}
      style={{ background: bg, color: ink, boxShadow: `0 4px 0 ${side}` }}>
      {v ?? face}
      {v !== undefined && v !== face && <span className="absolute -right-2 -top-2 rounded-full bg-card px-1.5 text-[10px] text-ink shadow-[0_2px_0_var(--color-side)]">7★</span>}
    </span>
  )
}

/** An operator token. */
export function OpChip({ op, small, dim }: { op: Op; small?: boolean; dim?: boolean }) {
  const [bg, side, ink] = PALETTE[OP_TONE[op]]
  return (
    <span className={`grid place-items-center rounded-full font-display font-bold transition-opacity ${small ? 'h-9 w-9 text-xl' : 'h-12 w-12 text-3xl'} ${dim ? 'opacity-40' : ''}`}
      style={{ background: bg, color: ink, boxShadow: `0 4px 0 ${side}` }}>{GLYPH[op]}</span>
  )
}

/** The line on the table: cards in the order laid, with the running total under each number after the first. */
export function TableLine({ hand, line, st, still, banked }: { hand: Hand; line: readonly Placed[]; st: LineState; still?: boolean; banked?: boolean }) {
  let n = 0
  return (
    <div className="rounded-[26px] p-2" style={{ background: `radial-gradient(circle at 50% 35%, ${banked ? '#ffc83d55' : '#22c49330'}, transparent 72%)` }}>
      <div className="flex min-h-[96px] flex-wrap items-start justify-center gap-1.5">
        {line.length === 0 && <p className="self-center text-sm font-bold text-muted">Tap a number card to start your line</p>}
        {line.map((c, k) => {
          if (c.kind === 'op') return (
            <motion.span key={`o${c.i}`} layoutId={still ? undefined : `o${c.i}`} className="mt-2.5"><OpChip op={hand.ops[c.i]} small /></motion.span>
          )
          const total = st.totals[n++]
          return (
            <span key={`n${c.i}`} className="flex flex-col items-center gap-1">
              <motion.span layoutId={still ? undefined : `n${c.i}`}><NumCard face={hand.nums[c.i]} v={c.v} small /></motion.span>
              {k > 0 && (
                <motion.span key={total} initial={still ? false : { scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                  className={`num rounded-full px-1.5 text-xs font-extrabold ${total === hand.target ? 'bg-mint text-deep' : 'bg-soft text-ink'}`}>={total}</motion.span>
              )}
            </span>
          )
        })}
      </div>
    </div>
  )
}

/**
 * The hand: number cards on top, operator tokens below, a dashed gap where a
 * card has gone to the line. Cards that can't go next are dimmed.
 */
export function HandTray({ hand, line, wantsNum, onTap, shake, aim, still }: {
  hand: Hand; line: readonly Placed[]; wantsNum: boolean
  onTap: (kind: 'num' | 'op', i: number) => void
  /** The card that was just refused (it shakes), with a counter so it shakes again. */
  shake?: { key: string; n: number } | null
  aim?: (target: `n${number}` | `o${number}`) => Ref<HTMLButtonElement>
  still?: boolean
}) {
  const used = (kind: 'num' | 'op', i: number) => line.some(c => c.kind === kind && c.i === i)
  return (
    <div className="grid gap-3">
      <div className="flex justify-center gap-2">
        {hand.nums.map((face, i) => used('num', i)
          ? <span key={i} className="h-[72px] w-[52px] rounded-2xl border-2 border-dashed border-line" />
          : (
            <motion.button key={i} type="button" ref={aim?.(`n${i}`)} layoutId={still ? undefined : `n${i}`} aria-label={`Number ${face}`}
              onClick={() => onTap('num', i)} whileTap={{ y: 3 }}
              animate={shake?.key === `n${i}` ? { x: [0, -8, 8, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.3 }}>
              <NumCard face={face} dim={!wantsNum} />
            </motion.button>
          ))}
      </div>
      <div className="flex justify-center gap-3">
        {hand.ops.map((op, i) => used('op', i)
          ? <span key={i} className="h-12 w-12 rounded-full border-2 border-dashed border-line" />
          : (
            <motion.button key={i} type="button" ref={aim?.(`o${i}`)} layoutId={still ? undefined : `o${i}`} aria-label={`Operator ${GLYPH[op]}`}
              onClick={() => onTap('op', i)} whileTap={{ y: 3 }}>
              <OpChip op={op} dim={wantsNum} />
            </motion.button>
          ))}
      </div>
    </div>
  )
}
