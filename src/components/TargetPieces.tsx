import { motion } from 'motion/react'
import { Icon } from './icons'

/**
 * Make 24's pieces: the number tiles, the expression box, the value line and
 * the keypad. The tile colours are shared with the page (src/pages/Target.tsx);
 * the How to play (TargetHowTo.tsx) draws its mini board with these, which use
 * the page's exact markup and classes. `size="sm"` is a compact version for
 * the mini board.
 *
 * The page still draws its own tiles and keys inline: another change to
 * Target.tsx was in flight when these were made, so only the colours moved.
 * Switching the page over to these components is a pure lift for later.
 */

export const TILE = ['bg-sky shadow-[0_6px_0_#2a9fd6]', 'bg-pink shadow-[0_6px_0_#d65a8a]', 'bg-sun shadow-[0_6px_0_#d99a00]', 'bg-mint shadow-[0_6px_0_#138a66]']

/** A number tile: pops in, and shrinks and fades once its number is in the expression. */
export function NumTile({ i, n, used, disabled, onClick, still, size }: { i: number; n: number; used: boolean; disabled: boolean; onClick: () => void; still: boolean; size?: 'sm' }) {
  return (
    <motion.button onClick={onClick} disabled={disabled || used}
      initial={still ? false : { scale: 0, rotate: -20 }} animate={{ scale: used ? 0.85 : 1, rotate: 0, opacity: used ? 0.35 : 1 }} whileTap={{ y: 6 }}
      transition={{ type: 'spring', stiffness: 400, damping: 15, delay: i * 0.05 }}
      className={`num grid ${size === 'sm' ? 'size-14 text-3xl' : 'size-16 text-4xl sm:size-20'} place-items-center rounded-2xl font-bold text-white ${TILE[i]}`}>{n}</motion.button>
  )
}

/** The expression as typed, glowing mint once it makes 24 with every number. */
export function ExprBox({ expr, hit, size }: { expr: string; hit: boolean; size?: 'sm' }) {
  return (
    <div className={`num flex ${size === 'sm' ? 'min-h-14 text-2xl' : 'min-h-16 text-3xl'} items-center justify-center rounded-2xl border-4 px-3 text-center font-bold ${hit ? 'border-mint bg-mint-l' : 'border-line bg-soft'}`}>
      {expr || <span className="text-xl text-lilac-d">tap numbers and signs</span>}
    </div>
  )
}

/** Under the box: what's wrong with the expression so far, or its value (a fraction as n/d). */
export function ValueLine({ error, value, hit, usesAll }: { error: string | null; value: readonly [number, number] | null; hit: boolean; usesAll: boolean }) {
  return (
    <div className="h-6 text-center font-bold">
      {error ? <span className="text-muted">{error}</span>
        : value ? <span className={hit ? 'text-mint-d' : 'text-muted'}>= <span className="num">{value[1] === 1 ? value[0] : `${value[0]}/${value[1]}`}</span>{!usesAll && ' · use each number once'}</span> : null}
    </div>
  )
}

/** A sign key: + − × ÷ ( ). */
export function SignKey({ op, disabled, onClick, size }: { op: string; disabled: boolean; onClick: () => void; size?: 'sm' }) {
  return <motion.button whileTap={{ y: 4 }} onClick={onClick} disabled={disabled} className={`num ${size === 'sm' ? 'h-11' : 'h-14'} w-full rounded-2xl bg-lilac text-2xl font-bold text-deep shadow-[0_4px_0_#9a85e6]`}>{op}</motion.button>
}

/** Delete (takes back the last character) and Clear. */
export function DelKey({ onClick, size }: { onClick: () => void; size?: 'sm' }) {
  return <motion.button whileTap={{ y: 4 }} onClick={onClick} aria-label="Delete" className={`grid ${size === 'sm' ? 'h-11' : 'h-14'} w-full place-items-center rounded-2xl bg-card text-ink shadow-[0_4px_0_var(--color-side)]`}><Icon name="del" /></motion.button>
}
export function ClearKey({ onClick, size }: { onClick: () => void; size?: 'sm' }) {
  return <motion.button whileTap={{ y: 4 }} onClick={onClick} className={`${size === 'sm' ? 'h-11' : 'h-14'} w-full rounded-2xl bg-card font-bold text-muted shadow-[0_4px_0_var(--color-side)]`}>Clear</motion.button>
}
