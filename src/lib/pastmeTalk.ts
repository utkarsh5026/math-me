import type { Rng } from './rng'

/**
 * What Pi says in Past Me, and what Pi's earlier selves say back: everybody in
 * the garden is you. A line is picked from the moment alone. Nothing here is
 * handed the room or its par, so nobody can let slip whether it can be done or
 * where to go; pastmeTalk.test.ts holds it to that.
 */
export type Moment = 'open' | 'again' | 'pad' | 'next' | 'held' | 'locked' | 'sorry' | 'idle' | 'won' | 'out' | 'perfect'
/** You now, or an earlier you. */
export type Speaker = 'me' | 'past'
/** How they feel as they say it, one of the body's own feelings. */
export type TalkFeel = 'happy' | 'cheeky' | 'giggle' | 'sad' | 'shock' | 'proud' | 'hello' | 'party'
export interface Line { who: Speaker; text: string; feel: TalkFeel }

/** Who speaks at each moment, in order, how it feels, and what they may say. */
export const LINES: Record<Moment, readonly (readonly [Speaker, TalkFeel, readonly string[]])[]> = {
  open: [['me', 'hello', ['Ooh, snow!', 'Brr! I want my cocoa.', 'Look, a light!', 'Crunchy snow!']]],
  again: [['me', 'cheeky', ['I know this one now!', 'This time for sure!']]],
  pad: [['me', 'proud', ['I’ll hold this one.', 'Something moved!', 'This one’s mine.']]],
  next: [['past', 'hello', ['Hi! I’m you, before.', 'Hello, new me!', 'Brr. I’m all snow!']], ['me', 'giggle', ['Is that me?!', 'I look so cold!', 'Hello, me!']]],
  held: [['past', 'happy', ['After you!', 'I’ve got the door!', 'Go, go, go!']], ['me', 'happy', ['Thanks, me!', 'I’m so kind!', 'Best me ever!']]],
  locked: [['me', 'shock', ['Frozen shut!', 'It won’t budge!', 'Ow! Solid ice.']]],
  sorry: [['me', 'sad', ['Oh no… I gave up on us.', 'Aww. Sorry, everyone.']]],
  idle: [['me', 'cheeky', ['My toes are cold.', 'I spy… snow.', 'No rush. I’ve got a lamp.', 'Mmm, snowflakes.']]],
  won: [['me', 'party', ['I’m out! I’m out!', 'So warm in here!']]],
  out: [['past', 'party', ['We all did it!', 'Cocoa for everyone!']], ['me', 'party', ['Thank you, all of me!']]],
  perfect: [['past', 'party', ['Not one step wasted!', 'We were perfect!']], ['me', 'party', ['I make a great team!', 'High five, me!']]],
}
const pick = (from: readonly string[], rng: Rng, heard: readonly string[]) => { const fresh = from.filter(t => !heard.includes(t)), of = fresh.length ? fresh : from; return of[Math.floor(rng() * of.length)] }
/** The lines for a moment, in order. `heard` is what was said lately, so nobody repeats themselves while they have something else to say. */
export const talk = (m: Moment, rng: Rng = Math.random, heard: readonly string[] = []): Line[] => LINES[m].map(([who, feel, from]) => ({ who, feel, text: pick(from, rng, heard) }))
/** How long a line stays up, in ms. */
export const sayMs = (text: string) => 800 + text.length * 38
