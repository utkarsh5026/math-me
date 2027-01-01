import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { Btn } from './ui'
import { Icon } from './icons'
import { checks, DIR_WORD, distance, far, mul, PIPS, top, transpose, turnParity, type Board, type Dir, type Pos } from '../lib/roll'

/**
 * Roll's pieces around the board: the goal strip, the arrows and the two
 * counts of the "Can't be done" reveal. Shared by the page (src/pages/Roll.tsx)
 * and its How to play (RollHowTo.tsx). The board itself is a canvas: see
 * rollShow.ts and RollStage.tsx.
 */

/** The goal and the die now (or after the previewed roll), with a tick for each part that matches. */
export function GoalStrip({ board, shown, previewing, moves, onRestart, farLabel = 'In the mirror' }: { board: Board; shown: Pos; previewing: boolean; moves: number; onRestart: () => void; /** What shows the number facing away. */ farLabel?: string }) {
  const ck = checks(shown, board.goal), away = distance(shown, board.goal)
  const cells: { k: keyof typeof ck; label: string; want: ReactNode; have: ReactNode }[] = [
    { k: 'square', label: 'Square', want: <span className="block size-9 rounded-lg bg-sun shadow-[inset_0_0_0_3px_#d99a00]" />, have: <span className="num grid size-7 place-items-center rounded-md bg-card font-display text-sm font-bold text-muted shadow-[inset_0_0_0_2px_var(--color-line)]">{ck.square ? '' : away}</span> },
    { k: 'top', label: 'On top', want: <Pips n={top(board.goal.R)} className="size-9 rounded-lg bg-sun" />, have: <Pips n={top(shown.R)} className="size-7 rounded-md bg-white shadow-[inset_0_0_0_2px_#e2d9ff]" /> },
    { k: 'far', label: farLabel, want: <Pips n={far(board.goal.R)} className="size-9 rounded-lg bg-sun" />, have: <Pips n={far(shown.R)} className="size-7 rounded-md bg-white shadow-[inset_0_0_0_2px_#e2d9ff]" /> },
  ]
  return (
    <div className="rounded-3xl bg-card px-3 pb-3 pt-1.5 shadow-[0_5px_0_var(--color-side)]">
      <div className="mb-1 flex items-center justify-between gap-2 px-1">
        <span className={`text-sm font-extrabold ${previewing ? 'text-violet' : 'text-muted'}`}>{previewing ? 'After this roll' : 'Goal · your die'}</span>
        <span className="flex items-center gap-2 text-sm font-extrabold text-muted">
          Rolls <b className="num font-display text-lg text-ink">{moves}</b>
          <button type="button" aria-label="Restart this board" onClick={onRestart} className="grid size-10 place-items-center rounded-xl text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
        </span>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {cells.map(c => (
          <div key={c.k} className={`relative rounded-2xl bg-soft px-1 py-1.5 text-center ${previewing ? 'ring-2 ring-violet' : ''}`}>
            <div className="mb-0.5 text-xs font-extrabold text-muted">{c.label}</div>
            <div className="flex items-center justify-center gap-1.5" aria-label={`${c.label}: ${ck[c.k] ? 'matched' : 'not yet'}`}>{c.want}{c.have}</div>
            <motion.span initial={false} animate={{ scale: ck[c.k] ? 1 : 0.7 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}
              className={`absolute -right-1 -top-1 grid size-6 place-items-center rounded-full font-display text-sm font-bold ${ck[c.k] ? 'bg-mint text-white' : 'border-2 border-line bg-card text-transparent'}`}>✓</motion.span>
          </div>
        ))}
      </div>
    </div>
  )
}

export function Pips({ n, className = '' }: { n: number; className?: string }) {
  return (
    <span className={`grid grid-cols-3 grid-rows-3 p-[16%] ${className}`} aria-hidden>
      {Array.from({ length: 9 }, (_, i) => <i key={i} className={`m-auto aspect-square w-[70%] rounded-full bg-deep ${PIPS[n].includes(i) ? '' : 'invisible'}`} />)}
    </span>
  )
}

/** Four big arrows in a row. A press shows where the die would land, release rolls, sliding off cancels. */
export function Arrows({ disabled, onPreview, onMove }: { disabled: boolean; onPreview: (d: Dir | null) => void; onMove: (d: Dir) => void }) {
  const glyph: Record<Dir, string> = { N: '↑', S: '↓', E: '→', W: '←' }
  return (
    <div className="mt-3 grid grid-cols-4 gap-2">
      {(['W', 'N', 'S', 'E'] as const).map(d => (
        <Btn key={d} tone="white" silent depth={5} disabled={disabled} aria-label={`Roll ${DIR_WORD[d]}`} className="!px-0 !py-2 !text-2xl"
          onPointerEnter={e => { if (e.pointerType === 'mouse') onPreview(d) }} onPointerDown={() => onPreview(d)} onPointerLeave={() => onPreview(null)}
          onClick={() => onMove(d)}>{glyph[d]}</Btn>
      ))}
    </div>
  )
}

/**
 * The heart of the "Can't be done" reveal: the two counts side by side. Rolls
 * to the gold square go by the chessboard colour; quarter turns by the die.
 */
export function Counts({ board, still = false }: { board: Board; still?: boolean }) {
  const rolls = distance(board.start, board.goal) % 2, turns = turnParity(mul(board.goal.R, transpose(board.start.R)))
  const word = (odd: number) => (odd ? 'odd' : 'even')
  const counts = [
    { label: 'Rolls to the gold square', text: `always ${word(rolls)}`, why: 'Each roll changes the colour under the die.' },
    { label: 'Quarter turns to the goal die', text: `always ${word(turns)}`, why: 'Each roll is exactly one quarter turn.' },
  ]
  return (
    <div className="mt-3 grid grid-cols-2 gap-2">
      {counts.map((c, i) => (
        <motion.div key={c.label} initial={still ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 + i * 0.25 }} className="rounded-2xl bg-soft p-2.5">
          <div className="text-xs font-extrabold text-muted">{c.label}</div>
          <div className="font-display text-xl font-bold">{c.text}</div>
          <div className="text-xs font-semibold text-muted">{c.why}</div>
        </motion.div>
      ))}
    </div>
  )
}
