/**
 * One line about the mathematics behind a game, shown on its loading screen
 * once a load has run FACT_AT ms (src/lib/pageLoad.ts). Each is a true
 * statement a player can check, about the structure the game is built on;
 * none gives away a move. A game without a line shows nothing rather than
 * a filler.
 */
export const LOAD_FACTS: Readonly<Record<string, string>> = {
  '/slide': 'Swap any two tiles and the board can never be solved: every slide keeps a hidden parity.',
  '/glow': 'Pressing a light twice undoes it, and order never matters, so no light ever needs more than one press.',
  '/pour': 'Two jugs only ever make multiples of their gcd: 4 L and 6 L can never make 5 L.',
  '/nim': 'Write each heap in binary. Leave Pi heaps whose bits pair up evenly and you can always win.',
  '/hex': 'Hex can never end in a draw: once the board is full, someone has always linked their sides.',
  '/balance': 'Each weighing has three outcomes, so three weighings can tell apart at most 27 cases.',
  '/dominoes': 'Every domino covers one light and one dark square, so unequal colours mean no tiling.',
  '/code': 'A yes-or-no answer can at best halve the codes still possible.',
  '/mines': 'Each number counts the bombs touching it. Two numbers side by side often settle the squares between them.',
  '/picture': 'Every board here can be solved one line at a time, which also proves it has only one answer.',
  '/traffic': 'Before you move a blocker, ask what blocks it: the plan grows backwards from the exit.',
  '/target': 'Some hands only reach 24 through a fraction, like 8 ÷ (3 − 8 ÷ 3).',
  '/sprint': 'Adding 9? Add 10, then take 1 away.',
}

/** The loading-screen line for a route, if it has one. */
export const loadFact = (path: string): string | undefined => LOAD_FACTS[path]
