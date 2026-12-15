// Builds src/data/words.json, the word lists the word games read.
//
//   npm run words
//
// Source: SCOWL (Spell Checker Oriented Word Lists) by Kevin Atkinson, through
// the `wordlist-english` package (a dev dependency, so nothing from it ships
// except the words this script writes). SCOWL's licence lets us copy and
// redistribute the lists as long as its notice comes with them; it is
// reproduced in src/data/WORDS-LICENSE.txt.
//
// Two files, so a game loads only what it needs:
// - words.json:      3 to 6 letters (Ladder, and Hive's short words).
// - words-long.json: 7 to 15 letters, only words Hive can use: no S and at
//                    most seven different letters. That keeps it small.
// Two lists per word length:
// - all:    every word a player may use. SCOWL sizes 10 to 60 (the size a
//           normal spell checker uses), in every dialect SCOWL has (so both
//           COLOR and COLOUR count). Size 70 is left out: it is mostly
//           abbreviations and rare jargon (CSC, DKL, HHD).
// - common: the words boards start and end on. SCOWL sizes 10 and 20, the
//           dialect-neutral English list only.
// Only plain lowercase a–z words: no capitals (names), apostrophes or accents.
// Offensive words are removed from both lists (BLOCK below).

import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'

const require = createRequire(import.meta.url)
const pkg = dirname(require.resolve('wordlist-english/package.json'))
const read = name => JSON.parse(readFileSync(join(pkg, `${name}.json`), 'utf8'))

const SHORT = [3, 4, 5, 6]
const LONG = [7, 8, 9, 10, 11, 12, 13, 14, 15]
const LENGTHS = [...SHORT, ...LONG]
const ALL_SIZES = [10, 20, 35, 40, 50, 55, 60]
const COMMON_SIZES = [10, 20]
const DIALECTS = ['english', 'american', 'british', 'canadian', 'australian']

// Slurs, swear words and sexual words. Kept out of both lists so no player is
// ever shown one or nudged to type one. Add to it rather than remove.
const BLOCK = new Set(`
  anal anus arse arses ass asses bitch bitchy bonk boob boobs booby bugger butt butts
  chink chinks clit cock cocks coon coons cunt cunts crap craps damn dago dagoes dagos dick dicks dike dikes dildo dyke dykes
  fag fags faggot fagot fart farts feck fuck fucks fucked fucker gook gooks gay gays goy goyim gyp gyps
  homo homos honky hooker horny hump humps jap japs jew jews jism jizz kike kikes kraut krauts
  lesbo lez lezzy milf negro nig nigga nips nookie nooky orgy paki pakis pecker penis piss pissed pisses poof poofs poon poop porn porno
  prick pricks pube pubes pussy queer queers rape raped raper rapes rapist sex sexy shag shags shit shits shitty skank slag slut sluts smut
  spic spics spick spik sperm tit tits titty turd turds twat twats wank wanks wanker whore whores wog wogs wop wops
`.trim().split(/\s+/))

const ok = w => /^[a-z]+$/.test(w) && LENGTHS.includes(w.length) && !BLOCK.has(w)
const collect = (dialects, sizes) => {
  const out = new Set()
  for (const d of dialects) for (const s of sizes) {
    let list
    try { list = read(`${d}-words-${s}`) } catch { continue }
    for (const w of list) if (ok(w)) out.add(w)
  }
  return out
}

const all = collect(DIALECTS, ALL_SIZES)
const common = collect(['english'], COMMON_SIZES)
for (const w of common) all.add(w)

const byLength = (set, lengths) => Object.fromEntries(lengths.map(n => [n, [...set].filter(w => w.length === n).sort().join(' ')]))
const source = 'SCOWL via wordlist-english 1.2.1, sizes 10–60 (common: 10–20)'
const out = { source, all: byLength(all, SHORT), common: byLength(common, SHORT) }
const hiveCan = set => new Set([...set].filter(w => !w.includes('s') && new Set(w).size <= 7))
const long = { source: `${source}; Hive only: no S, at most 7 different letters`, all: byLength(hiveCan(all), LONG), common: byLength(hiveCan(common), LONG) }

const here = dirname(new URL(import.meta.url).pathname)
const dataDir = join(here, '..', 'src', 'data')
mkdirSync(dataDir, { recursive: true })
writeFileSync(join(dataDir, 'words.json'), JSON.stringify(out) + '\n')
writeFileSync(join(dataDir, 'words-long.json'), JSON.stringify(long) + '\n')
copyFileSync(join(pkg, 'Copyright'), join(dataDir, 'WORDS-LICENSE.txt'))

for (const f of [out, long]) for (const n of Object.keys(f.all)) console.log(`${n} letters: ${f.all[n].split(' ').length} words, ${f.common[n].split(' ').length} common`)
