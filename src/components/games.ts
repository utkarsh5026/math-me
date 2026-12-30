import type { IconName } from './icons'
import type { Tone } from './ui'
import type { PuzzleMode } from '../lib/puzzleStats'

/** The games on Home, shared with Stats so names, icons and colours match everywhere. */
export type Game = { to: string; title: string; sub: string; icon: IconName; tone: Tone }

/** The puzzles: the heart of the app, shown first as wide banners, each with a tiny picture of its board (MiniArt). */
export const PUZZLES: (Game & { mode: PuzzleMode })[] = [
  { mode: 'slide', to: '/slide', title: 'Slide', sub: 'Slide the tiles into order', icon: 'tiles', tone: 'violet' },
  { mode: 'glow', to: '/glow', title: 'Glow', sub: 'Switch every bulb off', icon: 'lightbulb', tone: 'sun' },
  { mode: 'sumtrail', to: '/sumtrail', title: 'Sum Trail', sub: 'The longest line that adds up', icon: 'trail', tone: 'mint' },
  { mode: 'pour', to: '/pour', title: 'Pour', sub: 'Measure with two jugs', icon: 'jug', tone: 'sky' },
  { mode: 'nim', to: '/nim', title: 'Nim', sub: 'Take the last candy from Pi', icon: 'gem', tone: 'orange' },
  { mode: 'hex', to: '/hex', title: 'Hex', sub: 'Six rivals, one pond to cross', icon: 'hex', tone: 'sky' },
  { mode: 'cut', to: '/cut', title: 'Cut', sub: 'Snip your canes, outlast Pi', icon: 'scissors', tone: 'pink' },
  { mode: 'onelie', to: '/onelie', title: 'One Lie', sub: 'Find the number. Pi lies once', icon: 'onelie', tone: 'pink' },
  { mode: 'balance', to: '/balance', title: 'Balance', sub: "Find Pi's fake coin", icon: 'scale', tone: 'lilac' },
  { mode: 'dots', to: '/dots', title: 'Dots', sub: 'Make every colour even', icon: 'prism', tone: 'lime' },
  { mode: 'roll', to: '/roll', title: 'Roll', sub: 'Tip the die onto the goal', icon: 'die', tone: 'coral' },
  { mode: 'pancakes', to: '/pancakes', title: 'Pancakes', sub: 'Flip the stack into order', icon: 'pancakes', tone: 'sun' },
  { mode: 'robots', to: '/robots', title: 'Robots', sub: 'Slide Zip onto the star', icon: 'robot', tone: 'sky' },
  { mode: 'dollar', to: '/dollar', title: 'Dollar Game', sub: 'Get every villager out of debt', icon: 'coins', tone: 'mint' },
  { mode: 'code', to: '/code', title: 'Code', sub: 'Ask the owls, find the code', icon: 'owl', tone: 'lilac' },
  { mode: 'rule', to: '/rule', title: 'Rule', sub: 'Who gets in? Find the hidden rule', icon: 'door', tone: 'violet' },
  { mode: 'wrap', to: '/wrap', title: 'Wrap', sub: 'Slide the gumdrops round home', icon: 'wrap', tone: 'lime' },
  { mode: 'mines', to: '/mines', title: 'Mines', sub: 'Find every candy bomb by logic', icon: 'mine', tone: 'coral' },
  { mode: 'liars', to: '/liars', title: 'Liars', sub: "Who's honest, and who lies?", icon: 'liars', tone: 'lilac' },
  { mode: 'alibi', to: '/alibi', title: 'Alibi', sub: 'Fit the timeline, catch the liar', icon: 'alibi', tone: 'pink' },
  { mode: 'loop', to: '/loop', title: 'Loop', sub: 'Draw one loop round the numbers', icon: 'loop', tone: 'orange' },
  { mode: 'bridges', to: '/bridges', title: 'Bridges', sub: 'Link every island', icon: 'bridges', tone: 'mint' },
  { mode: 'curtain', to: '/curtain', title: 'Curtain', sub: 'Remember the row, sort it blind', icon: 'curtain', tone: 'pink' },
  { mode: 'pattern', to: '/pattern', title: 'Pattern', sub: 'Remember each part, build a song', icon: 'pads', tone: 'violet' },
  { mode: 'compass', to: '/compass', title: 'Compass', sub: 'The sky turns, find the buddies', icon: 'compass', tone: 'lilac' },
  { mode: 'chime', to: '/chime', title: 'Chime', sub: 'Hear the groove, play it back', icon: 'bell', tone: 'mint' },
  { mode: 'untangle', to: '/untangle', title: 'Untangle', sub: 'Drag dots till no lines cross', icon: 'untangle', tone: 'lime' },
  { mode: 'dominoes', to: '/dominoes', title: 'Dominoes', sub: 'Cover the board, or prove you can\'t', icon: 'domino', tone: 'pink' },
  { mode: 'keys', to: '/keys', title: 'Keys', sub: 'Remember the keys, open the locks', icon: 'keys', tone: 'sun' },
  { mode: 'fold', to: '/fold', title: 'Fold', sub: 'Fold paper into a pal and wake it up', icon: 'fold', tone: 'sky' },
  { mode: 'chaser', to: '/chaser', title: 'Chaser', sub: 'Outsmart five hungry monsters', icon: 'chaser', tone: 'orange' },
  { mode: 'pastme', to: '/pastme', title: 'Past Me', sub: 'Hold the door for yourself', icon: 'film', tone: 'orange' },
  { mode: 'achoo', to: '/achoo', title: 'Achoo', sub: 'Keep the cakes dry', icon: 'sneeze', tone: 'coral' },
  { mode: 'borders', to: '/borders', title: 'Borders', sub: 'Fewer berries, more cake', icon: 'borders', tone: 'pink' },
  { mode: 'kitchen', to: '/kitchen', title: 'Kitchen', sub: 'One oven, four dishes, dinner at 7', icon: 'pan', tone: 'orange' },
  { mode: 'traffic', to: '/traffic', title: 'Traffic', sub: 'Slide the cars until yours drives out', icon: 'car', tone: 'orange' },
  { mode: 'gears', to: '/gears', title: 'Gears', sub: 'Unjam the machine so everyone spins', icon: 'gear', tone: 'orange' },
  { mode: 'target', to: '/target', title: 'Make 24', sub: 'Four numbers, one target', icon: 'plus', tone: 'pink' },
]

/** Word games: the same fair, par-scored puzzles, played with letters. Shown on Home in their own row. */
export const WORDS: (Game & { mode: PuzzleMode })[] = [
  { mode: 'ladder', to: '/ladder', title: 'Ladder', sub: 'Change one letter at a time', icon: 'ladder', tone: 'pink' },
  { mode: 'hive', to: '/hive', title: 'Hive', sub: 'Seven letters, how many words?', icon: 'flower', tone: 'sun' },
  { mode: 'fillin', to: '/fillin', title: 'Fill-in', sub: 'Every word has one home', icon: 'crossword', tone: 'sky' },
  { mode: 'trace', to: '/trace', title: 'Trace', sub: 'Drag letters into words', icon: 'trace', tone: 'violet' },
  { mode: 'wordsquare', to: '/wordsquare', title: 'Word square', sub: 'Every row and column a word', icon: 'wordsquare', tone: 'lime' },
  { mode: 'picheats', to: '/picheats', title: 'Pi cheats', sub: "Corner Pi's dodging word", icon: 'jar', tone: 'mint' },
  { mode: 'groups', to: '/groups', title: 'Groups', sub: 'Sort words by spelling or meaning', icon: 'groups', tone: 'orange' },
  { mode: 'cipher', to: '/cipher', title: 'Cipher', sub: 'Crack the swapped-letter saying', icon: 'cipher', tone: 'lilac' },
  { mode: 'cryptic', to: '/cryptic', title: 'Cryptic', sub: 'One clue a day: take it apart', icon: 'cryptic', tone: 'pink' },
]

/** Every puzzle, maths and words, for Stats. */
export const ALL_PUZZLES = [...PUZZLES, ...WORDS]

/** Training: the mental-math games, shown below the puzzles as the same banners with a little picture. */
export const TRAINING: Game[] = [
  { to: '/sprint', title: 'Sprint', sub: 'Race the clock', icon: 'clock', tone: 'sun' },
  { to: '/survival', title: 'Survival', sub: 'Three hearts. How far?', icon: 'heart', tone: 'coral' },
  { to: '/zen', title: 'Adaptive', sub: 'Always at your level', icon: 'infinity', tone: 'lilac' },
  { to: '/pop', title: 'Pop', sub: 'Pop what fits the rule', icon: 'bubble', tone: 'pink' },
  { to: '/gates', title: 'Gate Runner', sub: 'Lead the stampede past the bosses', icon: 'gate', tone: 'mint' },
  { to: '/beat', title: 'Beat Tables', sub: 'Tap the right answer on the beat', icon: 'xylo', tone: 'sky' },
  { to: '/checkout', title: 'Checkout', sub: 'Darts down to exactly 0', icon: 'target', tone: 'coral' },
  { to: '/shop', title: 'Shopkeeper', sub: 'Fewest coins for the change', icon: 'coins', tone: 'sun' },
  { to: '/boss', title: 'Boss Battle', sub: 'Answer fast, beat the boss', icon: 'crown', tone: 'violet' },
  { to: '/deckrun', title: 'Deck Run', sub: 'Play cards onto the target', icon: 'cards', tone: 'sun' },
  { to: '/compare', title: 'Bigger?', sub: 'Spot the bigger side, fast', icon: 'swap', tone: 'sky' },
  { to: '/memory', title: 'Memory', sub: 'Remember the digits', icon: 'grid', tone: 'orange' },
  { to: '/tricks', title: 'Tricks', sub: '12 shortcuts, explained', icon: 'book', tone: 'lime' },
]
