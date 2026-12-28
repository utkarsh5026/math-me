# Groups

> Mode `groups` · Page `src/pages/Groups.tsx` · Logic `src/lib/groups.ts` · How to play `src/lib/groupsHowto.ts`

## The fun

Sixteen words, a trap that looks right, and the moment the four letter rules click into place.

## Why people stop

Every rule is about letters (double letters, mirror words, a hidden number), so once you've learned the ten rules in the book, boards start to feel the same. Read from the design; there's no data yet.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| groups-1 | Meaning bins | reveal, ceiling | ✅ | #132 |

Shared systems that matter most here: G11, G2, G3 (see [`shared.md`](shared.md)).

---

## groups-1 · Meaning bins

**Status:** ✅ (PR #132) · **Pull:** reveal, ceiling

**What the player sees.** New bins about what a word *means*, not how it's spelled: **Is an animal**, **Something you wear**, **Something that moves you** (a vehicle), **Weather**. They mix with the letter rules, so the traps get sneaky: BAT is an animal, BATH *hides* an animal, and BOOT is something you wear with double letters.

**Why it hooks.** It doubles the rule book and gives the "it fits two rules" trap a new flavour: meaning against spelling. Words with two meanings (BAT the animal and the bat you hit with) are the best traps of all.

**Rules (proposed).** A meaning rule is a fixed list of words, like today's `ANIMALS` and `BODY` lists for the hidden-word rules, so its test is plain membership. Easy gets none at first (*proposed*), Medium and Hard draw from them like any other rule.

**Fairness.** Unchanged in kind: the generator keeps a board only when the exact-cover count against the whole rule book is 1, and meaning rules are just more rules in the book. The risk is a word that *really* belongs to a bin but isn't on its list (a player says "a COW is an animal!" and is told no). So each list must be complete over the everyday words, not only correct.

**What the data says** (checked on 2026-12-20, WordNet "is a kind of" over today's 3–6 letter everyday words): taking only each word's main sense, *animal* finds 48 words, *clothing* 22, *vehicle* 12, *body part* 53, *colour* 8; taking any sense, 100, 50, 39, 130 and 17. Both are noisy (PET and BEEF count as animals, GIN as food, DUG and LID as body parts, LOW and QUIET as weather). So WordNet can propose candidates, and **a person must check every list**, keeping words a child would agree with and listing the borderline ones as never-dealt (so they can't be on a board at all, inside or outside the bin).

**Approach.** Lists in `src/data/groups-meaning.json` (*proposed*) with a `never` list per bin; the rules in `src/lib/groups.ts`; a test that every rule's words are everyday, that `never` words are never dealt, and the existing brute-force check of the exact cover. Uses `G11` only to suggest candidates and, on the end screen, to show a trap word's two meanings.

**Open questions.** Which bins? Should Easy get meaning bins (they're easier to see than letter rules, which might suit newcomers better)?

### Spec (2026-12-23)

**Bins.** Four, as proposed: Is an animal, You can wear it, Is a vehicle, Weather. Every level draws them like any other rule. The user chose to give them to Easy too: an animal is easier to spot than a mirror word.

**Lists** (`src/data/groups-meaning.json`; the user looked over every list on 2026-12-23):

| Bin | In the bin | Never dealt |
|---|---|---|
| **Is an animal** | BAT, BEAR, BIRD, BUG, BULL, CAT, CATTLE, COW, CUCKOO, DOE, DOG, DUCK, EAGLE, FISH, FLY, FROG, GOAT, HOG, HORSE, INSECT, LARK, LION, MICE, MOLE, MONKEY, MOUSE, PARROT, PIG, PIGEON, PUP, PYTHON, RABBIT, RAM, RAT, SEAL, SHEEP, SNAIL, TIGER, TOAD, WEASEL, WHALE, WOLF, WOMBAT, WORM, WREN | ANIMAL, BASS, BEAST, BUCK, DRAGON, FLIES, GUINEA, HERD, HUMAN, KID, KIT, LEACH, PET, RAY, SOLE, STEER, TICK, YETI |
| **You can wear it** | ANORAK, BELT, BIB, BOOT, CAP, COAT, CROWN, DRESS, GLOVE, GOWN, HAT, HELMET, JACKET, JEANS, MASK, RING, SCARF, SHIRT, SHOE, SKIRT, SOCK, SUIT, TIE, WATCH | BADGE, BAND, BEARD, BOW, BRIEF, BUTTON, CAST, CHAIN, CLIP, CLOG, CLOTH, CLOTHE, COLLAR, COTTON, FUR, GEAR, GLASS, HEEL, LENS, PAD, PANT, PATCH, PIN, POCKET, PUMP, RIBBON, SHORT, SLIP, SPUR, STOLE, TOP, WEAR, WORE, WORN, WRAP |
| **Is a vehicle** | BOAT, BUS, CAR, COACH, JET, KAYAK, LORRY, METRO, PLANE, ROCKET, SHIP, SUBWAY, TAXI, TRAIN, TRUCK, VAN | CRAFT, CRUISE, CYCLE, ENGINE, ESTATE, FLEET, FLIGHT, FLOAT, JUNK, LAUNCH, LIFT, MOTOR, PUNT, RAIL, RIDE, SAIL, TANK, TUBE, VESSEL |
| **Weather** | BREEZE, CLOUD, FOG, HAIL, MIST, RAIN, SHOWER, SNOW, STORM, SUN, SUNNY, WIND | AUTUMN, BOLT, BRIGHT, CALM, CLEAR, COLD, COOL, DAMP, DRAFT, DREARY, DRY, DULL, FAIR, FINE, FLOOD, FOUL, FREEZE, FRONT, FROZEN, HAZY, HEAT, HOT, ICE, MILD, RAINED, SPRING, SUMMER, WARM, WET, WINTER |

**Two meanings.** 43 of the words in the bins have a second everyday meaning, written by hand because the `G11` file keeps one sense per word. The end screen's trap list shows both when the trap word is one of them.

**Motion.** A word sorted by meaning has no letters to light, so the whole word acts it out: animals hop, clothes swing, vehicles drive in, weather drifts down. Off with reduced motion.

**Differences from the idea.** BAT and BATH can't meet on a dealt board (no word may sit inside another), so that pair is shown in How to play instead.

---

## Log

- 2026-12-23 · `claude/groups-hidden-animals` · Fix: Hides an animal learned 13 animals (CROWN, BOAT, CODE, STAGE and more now count), and lookalike endings (CROWD, CODING, RATING) no longer hide one.
- 2026-12-23 · #132 · groups-1 built. The user okayed the word lists and gave Easy the meaning bins too.
- 2026-12-20 · `claude/nice-pascal-42gwzc` · Created, with groups-1 (meaning bins).
