import { motion } from 'motion/react'
import { PALETTE } from './ui'
import { byCount, countsOf, ENGLISH_ORDER, type Board, type Guess } from '../lib/cipher'

/**
 * The pieces of Cipher, shared by the game and its How to play: the candy
 * tiles that flip over to show a letter, the saying laid out as words of
 * tiles, the keyboard, the letter-count chart (hint 1) and the topic tag.
 */

type Aim = (el: HTMLElement | null) => void

/**
 * One letter of the saying. Face up it is a lilac candy tile with the code
 * letter; once you name its real letter it flips to a white tile showing it,
 * the code letter small in the corner. Locked letters (given or from a hint)
 * are mint. The picked code letter lifts and turns yellow, every copy at once.
 */
export function FlipTile({ c, plain, sel, locked, solved, i, size, delay = 0, still, onTap, aim }: {
  c: string; plain?: string; sel: boolean; locked: boolean; solved: boolean; i: number; size: number
  /** Seconds before this tile turns, so the copies of a letter flip one after another. */
  delay?: number; still?: boolean; onTap?: () => void; aim?: Aim
}) {
  const [face, side] = sel ? PALETTE.sun : PALETTE.lilac
  const backFace = solved ? PALETTE.mint[0] : 'var(--color-card)'
  const backSide = solved ? PALETTE.mint[1] : sel ? PALETTE.sun[1] : locked ? PALETTE.mint[1] : 'var(--color-side)'
  const ink = solved ? PALETTE.mint[2] : locked ? PALETTE.mint[1] : 'var(--color-ink)'
  return (
    <motion.button ref={aim} type="button" onClick={onTap} disabled={!onTap} className="relative shrink-0" style={{ width: size, height: size, perspective: 400 }}
      aria-label={plain ? `${c}, named ${plain}${locked ? ', given' : ''}` : `Code letter ${c}`} aria-pressed={sel}
      animate={{ y: sel ? -4 : solved && !still ? [0, -8, 0] : 0 }}
      transition={solved && !still ? { duration: 0.35, delay: i * 0.03 } : { type: 'spring', stiffness: 600, damping: 24 }}>
      <motion.span className="absolute inset-0" style={{ transformStyle: 'preserve-3d' }} initial={false}
        animate={{ rotateY: plain ? 180 : 0 }} transition={still ? { duration: 0 } : { type: 'spring', stiffness: 380, damping: 24, delay }}>
        <span className="absolute inset-0 grid place-items-center rounded-lg font-display font-bold text-deep"
          style={{ background: face, boxShadow: `0 3px 0 ${side}`, backfaceVisibility: 'hidden', fontSize: size * 0.52 }}>{c}</span>
        <span className="absolute inset-0 grid place-items-center rounded-lg font-display font-bold"
          style={{
            background: backFace, color: ink, boxShadow: `0 3px 0 ${backSide}`, border: sel && !solved ? `2px solid ${PALETTE.sun[0]}` : undefined,
            transform: 'rotateY(180deg)', backfaceVisibility: 'hidden', fontSize: size * 0.58,
          }}>
          {plain}
          <span className="absolute bottom-0 right-0.5 font-extrabold text-muted" style={{ fontSize: Math.max(8, size * 0.24) }}>{c}</span>
        </span>
      </motion.span>
    </motion.button>
  )
}

/**
 * The saying as words of tiles. `glow` rings one word (hint 2); `stamp` is the
 * code letter just named, whose copies flip one after another.
 */
export function SayingTiles({ board, guess, locked, sel, solved, glow, stamp, size, still, onTile, aimTile, shake = 0 }: {
  board: Board; guess: Guess; locked: readonly string[]; sel: string | null; solved: boolean
  glow?: number | null; stamp?: string | null; size: number; still?: boolean; shake?: number
  onTile?: (c: string) => void; aimTile?: (i: number) => Aim
}) {
  let at = 0
  const words = board.code.split(' ').map(w => { const cells = [...w].map(c => ({ c, i: at++ })); at++; return cells })
  // Copies of the letter just named flip one after another, in reading order.
  const nth: Record<number, number> = {}
  if (stamp) { let k = 0; words.flat().forEach(({ c, i }) => { if (c === stamp) nth[i] = k++ }) }
  return (
    <motion.div key={shake} initial={false} animate={shake && !still ? { x: [0, -10, 10, -6, 6, 0] } : { x: 0 }} transition={{ duration: 0.4 }}
      className="flex flex-wrap justify-center gap-x-3 gap-y-3" aria-label="The saying in code">
      {words.map((cells, wi) => (
        <motion.div key={wi} animate={glow === wi && !still ? { rotate: [0, -3, 3, 0] } : { rotate: 0 }} transition={{ duration: 0.5, repeat: glow === wi && !still ? 1 : 0 }}
          className={`flex gap-1 rounded-xl p-0.5 ${glow === wi ? 'ring-4 ring-pink' : ''}`}>
          {cells.map(({ c, i }) => (
            <FlipTile key={i} c={c} plain={guess[c]} sel={sel === c} locked={locked.includes(c)} solved={solved} i={i} size={size} still={still}
              delay={stamp === c ? (nth[i] ?? 0) * 0.045 : 0} onTap={onTile ? () => onTile(c) : undefined} aim={aimTile?.(i)} />
          ))}
        </motion.div>
      ))}
    </motion.div>
  )
}

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']

/** The keyboard of real letters. A letter already named is faded, with the code letter it went to in its corner. */
export function Keyboard({ guess, onKey, onClear, disabled, aimKey }: {
  guess: Guess; onKey: (p: string) => void; onClear?: () => void; disabled?: boolean; aimKey?: (p: string) => Aim
}) {
  const usedBy: Record<string, string> = {}
  for (const [c, p] of Object.entries(guess)) usedBy[p] = c
  const [face, side, text] = PALETTE.lilac
  return (
    <div className="grid gap-1.5" role="group" aria-label="Real letters">
      {ROWS.map((r, ri) => (
        <div key={r} className="flex justify-center gap-1">
          {[...r].map(p => {
            const used = usedBy[p]
            return (
              <motion.button key={p} ref={aimKey?.(p)} type="button" whileTap={disabled ? undefined : { y: 3, boxShadow: `0 0 0 ${side}` }} onClick={() => onKey(p)} disabled={disabled}
                aria-label={used ? `${p}, named for ${used}` : p}
                className={`relative grid h-11 w-[9%] max-w-10 place-items-center rounded-xl font-display text-lg font-bold ${used ? 'opacity-45' : ''}`}
                style={{ background: face, color: text, boxShadow: `0 3px 0 ${side}` }}>
                {p}
                {used && <span className="absolute right-0.5 top-0 text-[9px] font-extrabold">{used}</span>}
              </motion.button>
            )
          })}
          {ri === 2 && onClear && (
            <motion.button type="button" whileTap={disabled ? undefined : { y: 3 }} onClick={onClear} disabled={disabled} aria-label="Take back the letter"
              className="grid h-11 w-[14%] max-w-16 place-items-center rounded-xl bg-card font-display text-base font-bold text-muted shadow-[0_3px_0_var(--color-side)]">⌫</motion.button>
          )}
        </div>
      ))}
    </div>
  )
}

/** Hint 1: how often each code letter appears, tallest first, beside English's usual order. Tap a bar to pick its letter. */
export function FreqChart({ board, sel, onPick }: { board: Board; sel: string | null; onPick?: (c: string) => void }) {
  const n = countsOf(board)
  const sorted = byCount(board)
  const max = n[sorted[0]]
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl bg-soft p-3">
      <div className="mb-2 text-xs font-extrabold tracking-wider text-muted">LETTER COUNTS</div>
      <div className="flex items-end gap-1 overflow-x-auto pb-1">
        {sorted.map((c, i) => (
          <button key={c} type="button" onClick={() => onPick?.(c)} className="flex w-6 shrink-0 flex-col items-center gap-0.5" aria-label={`${c} appears ${n[c]} times`}>
            <span className="num text-[10px] font-extrabold text-muted">{n[c]}</span>
            <motion.span initial={{ height: 0 }} animate={{ height: 40 * n[c] / max }} transition={{ type: 'spring', stiffness: 260, damping: 22, delay: i * 0.03 }}
              className={`w-4 rounded-t-md ${sel === c ? 'bg-sun' : 'bg-violet'}`} />
            <span className="font-display text-sm font-bold text-ink">{c}</span>
          </button>
        ))}
      </div>
      <div className="mt-1 text-xs font-bold text-muted">Most common in English: <span className="font-display tracking-[0.2em] text-ink">{ENGLISH_ORDER}</span></div>
    </motion.div>
  )
}

/** The topic clue on Easy and Medium: "A saying about friends". */
export function TopicTag({ topic, still }: { topic: string; still?: boolean }) {
  return (
    <motion.span initial={still ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20, delay: 0.15 }}
      className="inline-block rounded-full px-3 py-1 text-sm font-extrabold text-deep" style={{ background: PALETTE.sky[0], boxShadow: `0 3px 0 ${PALETTE.sky[1]}` }}>
      A saying about {topic}
    </motion.span>
  )
}

/** The tile size that fits the saying's longest word on a phone. */
export function tileSize(board: Board, width = typeof window === 'undefined' ? 390 : window.innerWidth) {
  const longest = Math.max(...board.code.split(' ').map(w => w.length))
  const room = Math.min(width, 576) - 48
  return Math.max(28, Math.min(40, Math.floor((room - (longest - 1) * 4) / longest)))
}
