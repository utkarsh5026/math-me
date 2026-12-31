import { moveLabel, type Move } from './curtain'
import type { Rng } from './rng'

/**
 * What Ip and Pi say in Curtain. Ip is the magician and teases you; Pi sits in
 * the audience on your side.
 *
 * Nobody may give the row away. So a line is picked from the moment and from
 * what everybody can already see on the page (`Seen`), never from the cards:
 * nothing here is handed the row, and the drumroll sounds the same whether you
 * are right or wrong. curtainTalk.test.ts holds it to that.
 */
export type Who = 'ip' | 'pi'
export type Moment = 'welcome' | 'open' | 'again' | 'hide' | 'yours' | 'idle' | 'par' | 'peek' | 'roll' | 'ok' | 'perfect' | 'bad' | 'replay' | 'back' | 'done' | 'pokeIp' | 'pokePi'
/** How Pi feels as it says a line. */
export type PiFeel = 'sad' | 'cross' | 'proud' | 'cheeky'
export interface Line { who: Who; text: string; feel?: PiFeel }
/** What the page shows anyway. */
export interface Seen { /** The one peek is spent. */ peeked: boolean; /** Once a wrong row is face up: how many cards are in their place. */ home?: number; /** Once a wrong row is face up: how many are not. */ off?: number }

/** Who speaks at each moment, in order, what they may say, and how it feels. */
export const LINES: Record<Moment, readonly (readonly [Who, readonly string[], PiFeel?])[]> = {
  welcome: [['ip', ['Welcome to my magic show!']], ['pi', ['Remember the row. I’m with you!']]],
  open: [
    ['ip', ['You’ll never follow this one!', 'Ready to be fooled?', 'My next trick is my best!', 'Eyes open? You’ll need them!', 'Nobody has beaten this one!']],
    ['pi', ['We’ve got this!', 'Take all the time you like.', 'Look for numbers in a run.', 'Say the row in your head.']],
  ],
  again: [['ip', ['Back for more? Ha!', 'Same trick. Still too hard!']], ['pi', ['We know this one now!', 'This time we’ll get it!']]],
  hide: [['ip', ['Abracadabra!', 'Hocus pocus!', 'Watch my wand…', 'Now you see them…']]],
  yours: [['ip', ['Ta-da! Now sort that!', 'Beat that, if you can!', 'All yours. Good luck!']], ['pi', ['Smallest on the left!', 'Your turn. You can do it!', 'You saw every move!']]],
  idle: [
    ['ip', ['Tick, tock…', 'Lost already?', 'I can wait. I’ve got snacks.', 'Give up? No? Hmph.']],
    ['pi', ['No rush. Think it through.', 'Go over the moves once more.', 'Don’t listen to Ip!']],
  ],
  par: [['pi', ['That’s par. Reveal when ready!', 'Par used. Happy with it?']]],
  peek: [['ip', ['Hey! No peeking!', 'That’s cheating! Sort of.']]],
  roll: [['ip', ['Drumroll, please…', 'The moment of truth…', 'And now…']]],
  ok: [['pi', ['We did it!', 'Sorted! Ta-da!', 'Every card in place!']], ['ip', ['What?! How did you do that?', 'You can’t have seen that!', 'Grr! Again!']]],
  perfect: [['pi', ['Perfect! The hat is ours!', 'Best magician? You!']], ['ip', ['Hey! Give me back my hat!', 'My hat! My lovely hat!']]],
  bad: [['ip', ['Ha! Fooled you!', 'And THAT is magic!', 'Hee hee! Gotcha!']], ['pi', ['Grr, Ip! We’re not done yet!', 'Stop laughing, Ip! Just you wait!', 'Hmph! Nobody fools us twice!'], 'cross']],
  replay: [['ip', ['Fine. This is how I did it…', 'A magician never… oh, fine.']]],
  back: [['pi', ['Ooh, I see it! Let me try!', 'My turn! Hold my popcorn!'], 'proud']],
  done: [['pi', ['Aha! Now we’ve got you, Ip!', 'So THAT’s how! Let’s get Ip!'], 'cheeky']],
  pokeIp: [['ip', ['Hands off the magician!', 'Hey! That tickles!', 'Not the hat!']]],
  pokePi: [['pi', ['Hee hee! Hi!', 'Shh, watch the stage!', 'I brought popcorn.']]],
}
/** At these only one of them speaks, whoever it happens to be. */
const EITHER: ReadonlySet<Moment> = new Set(['idle'])
/** Pi's first words over a wrong row. It minds as much as you do, and still sees what you got right. */
const ouch = (home: number, off: number) => (home === 0 ? 'Oh no… Ip got us good!' : off === 2 ? 'Nooo! Just 2 cards out!' : `Aww… but we got ${home} right!`)
/** Kept back until the peek is spent, or gone. */
const PEEK = 'You still have a peek!'

const pick = (from: readonly string[], rng: Rng, heard: readonly string[]) => { const fresh = from.filter(t => !heard.includes(t)), of = fresh.length ? fresh : from; return of[Math.floor(rng() * of.length)] }
/** The lines for a moment, in order. `heard` is what was said lately, so nobody repeats themselves while they have something else to say. */
export function talk(moment: Moment, seen: Seen, rng: Rng = Math.random, heard: readonly string[] = []): Line[] {
  const all = LINES[moment], turns = EITHER.has(moment) ? [all[Math.floor(rng() * all.length)]] : all
  const said = turns.map(([who, from, feel]): Line => ({ who, ...(feel && { feel }), text: pick(moment === 'idle' && who === 'pi' && !seen.peeked ? [...from, PEEK] : from, rng, heard) }))
  if (moment === 'bad' && seen.home !== undefined) said.splice(1, 0, { who: 'pi', feel: 'sad', text: ouch(seen.home, seen.off ?? 0) })
  return said
}
/** Ip calls each move of the trick as it lands. */
export const call = (m: Move): Line => ({ who: 'ip', text: `${moveLabel(m)}!` })
/** How long a line stays up, in ms: long enough to read twice. */
export const sayMs = (text: string) => 900 + text.length * 48
