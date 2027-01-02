import type { Rng } from './rng'

/**
 * What Pi says as it pushes the die in Roll. A line is picked from the moment
 * alone: nothing here is handed the board, its par or the next move, so Pi
 * can't let slip whether a board can be done or where to go. rollTalk.test.ts
 * holds it to that.
 */
export type Moment = 'open' | 'again' | 'roll' | 'tick' | 'blocked' | 'misfit' | 'undo' | 'claim' | 'hint' | 'idle' | 'knit' | 'wool' | 'wave' | 'proved' | 'home1' | 'home2' | 'home3'
/** How Pi feels as it says a line: one of the body's own feelings. */
export type TalkFeel = 'hello' | 'happy' | 'giggle' | 'oops' | 'think' | 'aha' | 'proud' | 'party' | 'cheeky' | 'shy' | 'star' | 'knit'
export interface Line { text: string; feel: TalkFeel }

export const LINES: Record<Moment, readonly [TalkFeel, readonly string[]]> = {
  open: ['hello', ['Ready? I’ll push!', 'Ooh, so squishy!', 'You point, I push!', 'Fresh from the basket!', 'Sleeves up!']],
  again: ['cheeky', ['I know this one now!', 'Once more, with fluff!', 'My arms are ready!']],
  roll: ['happy', ['Heave… ho!', 'Over she goes!', 'Flump!', 'Hup!', 'Oof, heavy!', 'Roly-poly!', 'Whee!']],
  tick: ['aha', ['Ooh, a green tick!', 'Tick!', 'A match!', 'Ding!']],
  blocked: ['oops', ['Oof! Won’t budge.', 'Bonk!', 'Ow, my nose!', 'Something’s in the way!']],
  misfit: ['think', ['Hmm, it doesn’t fit.', 'Oh. Lumpy side up.', 'It won’t go in like that.', 'Hmm, let me see…']],
  undo: ['shy', ['Oopsie, back we go.', 'Nobody saw that.', 'Un-flump!', 'Let’s try again.']],
  claim: ['cheeky', ['Not so fast!', 'I’m not giving up!', 'Hey, I can still push!']],
  hint: ['aha', ['Psst! Look here.', 'I had a thought!', 'This helps me.']],
  idle: ['cheeky', ['No rush. I’m comfy.', 'La la la…', 'Take your time!', 'It smells of wool here.', 'I could nap on this.', 'Thinking is hard work.']],
  knit: ['knit', ['Knit one, purl one…', 'A scarf for the die!', 'Nearly a sock!']],
  wool: ['giggle', ['Watch this!', 'Hup, hup, hup!', 'Keep it up!']],
  wave: ['hello', ['Hello, me!', 'Who’s that cutie?', 'Hi, mirror Pi!']],
  proved: ['proud', ['Ha! Nobody could!', 'Good eye!', 'I knew it. Well, you did.']],
  home1: ['giggle', ['Phew! My poor arms.', 'We got there!', 'Long way round!']],
  home2: ['happy', ['Snug as a button!', 'In it goes!', 'What a team!']],
  home3: ['party', ['Not one roll wasted!', 'Sew perfect!', 'We’re unstoppable!', 'Best pushers ever!']],
}
/** The line for a moment. `heard` is what was said lately, so Pi doesn't repeat itself while it has something else to say. */
export function talk(m: Moment, rng: Rng = Math.random, heard: readonly string[] = []): Line {
  const [feel, all] = LINES[m], fresh = all.filter(t => !heard.includes(t)), from = fresh.length ? fresh : all
  return { feel, text: from[Math.floor(rng() * from.length)] }
}
/** How long a line stays up, in ms. */
export const sayMs = (text: string) => 800 + text.length * 38
