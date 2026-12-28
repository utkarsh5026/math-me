/** What Pancakes and its How to play (PancakesHowTo.tsx) both show beside the stack. The stack itself is pancakeShow.ts. */

/** A small flat pancake, for the customer's ticket. */
export const BATTER = 'linear-gradient(to bottom,#c9822f 0,#e0a148 16%,#f9d27e 30%,#fbe0a0 50%,#f9d27e 70%,#e0a148 84%,#c9822f 100%)'

/** The line under the stack when nothing else is going on. */
export const restLine = (sorted: boolean, flips: number) =>
  sorted ? 'Sorted! Breakfast is served.' : flips === 0 ? 'Press a pancake to lift it and everything above it, slide to change, let go to flip.' : 'Smallest on top, biggest at the bottom.'
