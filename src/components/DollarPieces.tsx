import { motion } from 'motion/react'
import { total } from '../lib/dollar'

/**
 * The Dollar Game's pieces, shared by the page (src/pages/Dollar.tsx), its How
 * to play (DollarHowTo.tsx) and the village (dollarVillage.ts): the cast of
 * villagers, how money is written, and the sum the "Can't be done" reveal adds
 * up.
 */

/** A debt's colour. */
export const RED = 'light-dark(#d64545,#ff8a8a)'

export type Hat = 'bow' | 'cap' | 'glasses' | 'flower' | 'beanie' | 'curl' | 'tophat'
export const CAST: { name: string; col: string; side: string; hat: Hat; got: string[]; give: string[]; broke: string[]; free: string; owe: string; win: string }[] = [
  { name: 'Ada', col: '#7b61ff', side: '#4a2fc4', hat: 'bow', got: ['Thank you!', 'Ooh!'], give: ['Here you go!', 'Sharing!'], broke: ['Oh no…', 'Uh oh.'], free: 'Phew!', owe: 'I owe money…', win: 'Hooray!' },
  { name: 'Bo', col: '#ff6b6b', side: '#d64545', hat: 'cap', got: ['Nice!', 'Sweet!'], give: ['Catch!', 'Take it!'], broke: ['Hey, wait…', 'Hmm.'], free: 'Back in the black!', owe: 'Anyone? A dollar?', win: 'Woo!' },
  { name: 'Cy', col: '#6fd3ff', side: '#2a9fd6', hat: 'glasses', got: ['Noted. +1.', 'Excellent.'], give: ['Fair is fair.', 'For you.'], broke: ['Miscalculated…', 'Oh dear.'], free: 'Balanced!', owe: 'My sums are red…', win: 'Splendid!' },
  { name: 'Dee', col: '#22c493', side: '#138a66', hat: 'flower', got: ['Yay!', 'For me?!'], give: ['Share and care!', 'Have one!'], broke: ['Eep!', 'Oh no!'], free: 'I’m free!', owe: 'I feel so poor…', win: 'Yippee!' },
  { name: 'Eli', col: '#ff9f43', side: '#d9761a', hat: 'beanie', got: ['Cool, thanks!', 'Score!'], give: ['No worries!', 'Go on!'], broke: ['Welp.', 'Bummer.'], free: 'All good now!', owe: 'Kinda broke here…', win: 'Let’s go!' },
  { name: 'Fay', col: '#ff7ac6', side: '#d14b97', hat: 'curl', got: ['Lovely!', 'Aww, thanks!'], give: ['A gift!', 'Here, darling!'], broke: ['Oh my…', 'Tsk.'], free: 'Fabulous!', owe: 'This is awkward…', win: 'Marvellous!' },
  { name: 'Gus', col: '#b4e05a', side: '#7ea82a', hat: 'tophat', got: ['Much obliged.', 'Indeed!'], give: ['Charity!', 'On me.'], broke: ['Most irregular!', 'Hmph.'], free: 'Solvent again!', owe: 'I am… short.', win: 'Bravo!' },
]
export const fmt = (x: number) => (x < 0 ? `−$${-x}` : `$${x}`)

/** The "Can't be done" reveal: everyone's money, added up, ending on the total. */
export function MoneySum({ money, still = false }: { money: readonly number[]; still?: boolean }) {
  return (
    <div className="mt-3 flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 font-display text-xl font-bold">
      {money.map((x, i) => (
        <motion.span key={i} initial={still ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.12 }} className="inline-flex items-center gap-1">
          {i > 0 && <span className="text-muted">{x < 0 ? '−' : '+'}</span>}
          <span className="rounded-lg px-1.5" style={{ background: `${CAST[i].col}33`, color: x < 0 ? RED : undefined }}>{i === 0 && x < 0 ? `−${-x}` : Math.abs(x)}</span>
        </motion.span>
      ))}
      <motion.span initial={still ? false : { opacity: 0, scale: 0.6 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: 0.3 + money.length * 0.12, type: 'spring' }}>= <span style={{ color: RED }}>{fmt(total(money))}</span></motion.span>
    </div>
  )
}
