import type { Ref } from 'react'
import type { Asked } from '../lib/code'
import { OWLS } from './owlArt'

/**
 * Code's rows, shared by the page (src/pages/Code.tsx) and its How to play
 * (CodeHowTo.tsx). The owls, the lock and the door are drawn by the show
 * (owlShow.ts), which both of them run too.
 */

export const GRN = 'light-dark(#138a66,#5fe0b0)', RED = 'light-dark(#d64545,#ff8a8a)'

/**
 * One owl's row: its name, its rules as chips the player can cross out, and a
 * button that asks it, which reads "Yes ✓" or "No ✗" once it has answered about
 * the code on the dials (`again`). The button keeps its width, so nothing moves.
 */
export function OwlRow({ j, topic, rules, struck, onStrike, nudge, again, code, disabled, onAsk, askRef, size }: {
  j: number; topic: string; rules: readonly string[]; struck: (k: number) => boolean; onStrike: (k: number) => void
  nudge: boolean; again: Asked | undefined; code: string; disabled: boolean; onAsk: () => void; askRef?: Ref<HTMLButtonElement>; size?: 'sm'
}) {
  const { name, col } = OWLS[j], sm = size === 'sm'
  return (
    <li className={`flex items-center gap-1.5 rounded-2xl bg-card ${sm ? 'p-1 pl-2' : 'py-1.5 pl-2.5 pr-1.5'} shadow-[0_3px_0_var(--color-side)]`} style={nudge ? { boxShadow: '0 0 0 3px #ffc83d, 0 3px 0 var(--color-side)' } : undefined}>
      <span className={`${sm ? 'w-12 text-[13px]' : 'w-14 text-sm'} shrink-0 font-display font-bold leading-tight`}><i className="mr-1 inline-block size-2.5 rounded-full" style={{ background: col }} />{name}</span>
      <span className="flex min-w-0 flex-1 flex-wrap gap-1" role="group" aria-label={`${name} knows: ${topic}`}>
        {rules.map((rule, k) => {
          const x = struck(k)
          return <button key={k} type="button" aria-pressed={x} aria-label={`${rule}${x ? ', crossed out' : ''}`} onClick={() => onStrike(k)}
            className={`${sm ? 'min-h-6 px-1.5 text-[11.5px]' : 'min-h-8 px-2 text-[12.5px]'} rounded-full bg-soft font-display font-semibold transition-opacity ${x ? 'line-through opacity-40' : ''}`}>{rule}</button>
        })}
      </span>
      <button ref={askRef} type="button" disabled={disabled} onClick={onAsk} aria-label={again ? `${name} said ${again.yes ? 'yes' : 'no'} to ${code}` : `Ask ${name} about ${code}`}
        className={`${sm ? 'min-h-8 w-12 text-[13px]' : 'min-h-10 w-14 text-sm'} shrink-0 rounded-xl font-display font-bold ${nudge ? 'bg-[#ffc83d] text-deep' : 'bg-soft'}`} style={again ? { color: again.yes ? GRN : RED } : undefined}>{again ? (again.yes ? 'Yes ✓' : 'No ✗') : 'Ask'}</button>
    </li>
  )
}
