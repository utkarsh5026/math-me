# Keep: already there or close

Read [`README.md`](README.md) first. These games don't need rebuilding, and a rebuild would be a step back: most were rebuilt in the last ten days from looks the user picked themselves.

Each section says what makes it work, so nobody breaks it, and one small thing that would still help. The small things are optional, have no order, and make good first jobs. Size S, all of them.

---

## Chaser

**Status:** ✅ #155, #158 · 12 of 12

**Protect.** The whole of `chaserShow.ts`: rules first and then the staging, the queue, the near miss with its own face, the freeze on a bonk. It's the model for everything in this folder.

The five monsters along the trail are the model for new characters too: each has a move, a catch and sounds of its own.

**One small thing.** None needed. Its [hooks file](../hooks/chaser.md) has what could come next.

## Hex

**Status:** ✅ #156, #157 · 11 of 12

**Protect.** The warm mix of backgrounds (the user turned down dark blue), eight rivals who don't share a face, antics that never stop, one sound for each kind of moment.

**One small thing.** `src/lib/hexAntics.ts` is the best answer in the app to "nothing moves while you think". Pull its general half out for the others ([K6](kit.md#k6--a-cast-that-keeps-busy)). Nothing in Hex should look different.

## Boss Battle

**Status:** ✅ #98 · 11 of 12

**Protect.** Bosses who fight in different ways, the wind-up you can see, the tower, the collection. It's quick because the sum is on a plain card and the show is above it.

**One small thing.** The hit. A freeze of 85 ms and a bigger lean for a critical, with the timings in the [kit](kit.md#timings-that-work).

## Fold

**Status:** ✅ #153 · 11 of 12 · read here as the user's "we created dice"

**Protect.** The paper folds as paper does, face by face on real hinges, and the box wakes up. `src/lib/foldPaper.ts` is small and tested. Use it anywhere something flat becomes solid.

**One small thing.** The parade ends with the run. The pals could stay on a shelf you can visit, each one turning when you touch it.

## Gate Runner

**Status:** ✅ #150 · 11 of 12

**Protect.** Seeing the crowd *be* the number. The road camera. 220 drawn at most, however many there are.

**One small thing.** Near misses. Going through the poorer gate by a hair, or losing all but three, passes without comment. Chaser's `near` and `phew` show how.

## Traffic

**Status:** ✅ #142 · 10 of 12

**Protect.** The googly eyes and how they feel about being stuck (`lotFeelings` in `TrafficFaces.tsx`). Cars must stay exactly on their squares, so no camera.

**One small thing.** Weight by length. A lorry should start slower, stop later and thump. Now a lorry and a small car slide alike.

## Pattern

**Status:** ✅ #154 · 10 of 12

**Protect.** The band's players sound like what they look like, and the stage fills up as you go. The pattern must be shown at exactly the same speed for everyone.

**One small thing.** A little depth in the stage: back row smaller and higher, so the band stands on something.

## Shopkeeper

**Status:** ✅ #144 · 9 of 12 · **Open late is waiting (#147)**

**Protect.** Customers with wishes, coins you actually put down, the user's "much better now".

**One small thing.** After #147: coins with weight. They should clink on what's already on the counter, and a big one should land harder.

## Untangle

**Status:** ✅ #145 · 9 of 12 · "I absolutely love this design"

**Protect.** Everything, Free play and its grooves above all. **No 3D:** the only question is whether two flat lines cross.

**One small thing.** None needed. If a slow day comes, dots that lean toward the ones they're tied to.

## Bridges

**Status:** ✅ #146 · 9 of 12 · called **Islands** in the app

**Protect.** The animals' moods as their bridges come and go.

**One small thing.** The animals run across a new bridge already. Let the bridge know it: planks that bend under them, and a double bridge that sounds sturdier than a single.

## Gears

**Status:** ✅ #148 · 9 of 12

**Protect.** Gears that jam because they really can't turn, riders who go round, Moe the mole. It was rebuilt because the first one wasn't intuitive, so clear beats clever here.

**One small thing.** The first turn after a jam clears should start slowly, groan, and then run. It's the best moment and it's over too soon.

## Rule

**Status:** ✅ #133 · 9 of 12

**Protect.** The door, Bruno, and numbers that get in or don't. Bruno gives away nothing but yes and no.

**One small thing.** The party. There's one behind the door. The trios you got in could be the ones dancing at it, so your evidence is in the picture.

## Achoo

**Status:** ✅ #139 · 9 of 12

**Protect.** The build-up, and a chain that runs exactly as the rules say.

**One small thing.** They're still when nothing is happening. Sniffs, itches and a look at a neighbour while you think ([K6](kit.md#k6--a-cast-that-keeps-busy)).

## Pour

**Status:** 🧪 `claude/pour-water`, `/lab/pour-water` · 9 of 12 as it was (#84, #85)

**Protect.** Ten moods for a jug, the café, the golf course. Levels must be exact to read.

**One small thing.** The pour itself. A jug tips and the levels change, but no water is seen falling between them. A stream, a splash, and a rising note as it fills.

**In the lab.** The user asked how to make Pour more fun and asked to see three ideas. All of them play by the rules in `src/lib/pour.ts`, on the same water (`src/lab/pour-show.ts`, a canvas show):

- **Real water:** a jug tips exactly as far as its water needs (`tipFor` in `pour-body.ts`), the stream falls into the other jug, and the water stays level while the glass moves. Jugs can be carried with a finger as well as tapped.
- **Flood run** ([`pour-5`](../hooks/pour.md)): every move drips into Pi's bucket; once it is full, every move floods the cellar a step.
- **Pi's garden** ([`pour-6`](../hooks/pour.md)): the jug that solved a board waters a sprout.

| Moment | Today | In the lab |
|---|---|---|
| Pick a jug up | It rises | It hops up, the water sloshes, the others look at it |
| Fill, pour, empty | The levels change | The tap slides over, or the jug tips; a stream, a splash, bubbles; the plate counts along |
| A full jug | A tiny ding | The jug swells and blushes too |
| A move it can't make | A wince | A wince and a wobble |
| Six taps at once | Every level jumps | Every move is taken at once. The pours catch up by themselves, faster, never more than three behind |
| Solved | A glow | Fountains, as big as the stars; a rainbow only at par |
| Thinking | Faces blink | They yawn, rock and look round |

**What the note may say.** It rises as a jug fills, like air in a bottle, and follows only how full the jug is, which is printed under it. The show is never told the target before the board is over, so no jug can sound right.

## One Lie

**Status:** ✅ #123, #125 · 8 of 12

**Protect.** Candies that become ghosts when ruled out. Pi must not look guilty about which answer was the lie.

**One small thing.** The moment the lie comes out. A lamp owns up and Pi's nose grows. Show the answer that was the lie as well: its stamp cracks across.

## Compass

**Status:** ✅ #115 · 8 of 12

**Protect.** The dome that turns, and flips right over for a mirror, with the pin riding along. Buddies who doze and pop up grinning: character balls, as the user asked for in place of stars. The turn is the puzzle, so its speed and the still squares after it are fixed.

**One small thing.** A reason to come back. The buddies found could gather somewhere as they do in the toy box.

---

## Kept on purpose

Old versions that stay behind a link need no work: `HexClassic.tsx`, `PatternClassic.tsx`, and Gate Runner's first tracks.

## Log

- 2026-12-28 · `claude/feel-roadmap` · All sections written.
