import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { PALETTE } from './ui'

/**
 * The pieces of Pi cheats, shared by the game and its How to play: word
 * chips, Pi's number, Pi's speech bubble and a jar.
 */

/** A word as letter tiles; `hot` marks letters in yellow (letters in the right spot). */
export function Letters({ w, hot, size = 'md' }: { w: string; hot?: boolean[]; size?: 'sm' | 'md' }) {
  const box = size === 'sm' ? 'size-6 text-sm rounded-md' : 'size-8 text-lg rounded-lg'
  return (
    <span className="inline-flex gap-1" aria-label={w}>
      {w.split('').map((c, i) => (
        <span key={i} aria-hidden className={`grid ${box} place-items-center font-display font-bold uppercase ${hot?.[i] ? 'bg-sun text-deep' : 'bg-soft text-ink'}`}>{c}</span>
      ))}
    </span>
  )
}

/** A word on the table. `out` words no longer fit Pi's answers, but can still be guessed. `id` makes it fly between the table and the jars. */
export function WordChip({ w, out, id, hot, tiny }: { w: string; out?: boolean; id?: string; hot?: boolean[]; tiny?: boolean }) {
  if (tiny) return (
    <motion.span layoutId={id} transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      className="rounded-lg bg-card px-1.5 py-0.5 font-display text-[11px] font-bold uppercase tracking-wide text-ink shadow-[0_2px_0_var(--color-side)]">{w}</motion.span>
  )
  return (
    <motion.span layoutId={id} transition={{ type: 'spring', stiffness: 380, damping: 26 }}
      className={`relative inline-flex rounded-xl px-1.5 py-1 ${out ? 'bg-soft opacity-50' : 'bg-card shadow-[0_3px_0_var(--color-side)]'}`}>
      <Letters w={w} size="sm" hot={hot} />
      {out && <span aria-hidden className="absolute inset-x-1 top-1/2 h-0.5 -rotate-6 rounded bg-bad" />}
    </motion.span>
  )
}

/** Pi's answer: a yellow coin, mint when it names your word (all letters in place). */
export function NumChip({ f, full, big }: { f: number; full?: boolean; big?: boolean }) {
  const [face, side] = full ? PALETTE.mint : PALETTE.sun
  return (
    <motion.span initial={{ scale: 0.3, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 16 }}
      className={`num grid shrink-0 place-items-center rounded-full font-display font-bold text-deep ${big ? 'size-14 text-3xl' : 'size-8 text-lg'}`}
      style={{ background: face, boxShadow: `0 ${big ? 4 : 3}px 0 ${side}` }}>{f}</motion.span>
  )
}

/** Pi's speech bubble, popping in each time it says something new. */
export function Bubble({ children }: { children: ReactNode }) {
  return (
    <motion.div key={String(children)} initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}
      aria-live="polite" className="relative max-w-[16rem] rounded-2xl bg-card px-3.5 py-2 text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">
      {children}
      <span aria-hidden className="absolute -left-1.5 top-4 size-3 rotate-45 bg-card" />
    </motion.div>
  )
}

/**
 * A jar: Pi's answer on the lid, the words that give that answer inside.
 * `kept` lifts it with a pink rim (Pi keeps it), `dumped` fades it.
 */
export function Jar({ f, children, n, kept, dumped, still }: { f: number; children: ReactNode; n: number; kept?: boolean; dumped?: boolean; still?: boolean }) {
  return (
    <motion.div initial={still ? false : { y: 30, opacity: 0 }} animate={{ y: kept ? -8 : 0, opacity: dumped ? 0.4 : 1, scale: kept ? 1.06 : 1 }}
      transition={{ type: 'spring', stiffness: 420, damping: 20 }} className="flex w-[4.25rem] flex-col items-center sm:w-20">
      {kept && <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="mb-1 whitespace-nowrap rounded-full bg-pink px-2 py-0.5 text-[10px] font-extrabold text-deep">Pi keeps</motion.span>}
      <div className="num -mb-1 rounded-t-xl bg-sun px-3 py-0.5 font-display text-lg font-bold text-deep shadow-[0_2px_0_#d99a00]">{f}</div>
      <div className="flex min-h-24 w-full flex-col items-center justify-end gap-1 rounded-b-3xl rounded-t-lg border-4 border-line bg-soft px-0.5 py-1.5"
        style={kept ? { borderColor: PALETTE.pink[0] } : undefined}>
        {children}
      </div>
      <div className="mt-1 text-[11px] font-extrabold text-muted">{n} {n === 1 ? 'word' : 'words'}</div>
    </motion.div>
  )
}
