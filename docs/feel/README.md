# Feel: bringing every game up to Chaser and Hex

A plan for making all of MathMe's games as alive as the ones the user loves most, written so an agent can pick one game and build it without asking what was meant. Started 28 December 2026.

**Start here if you're an agent:** read this page, then [`kit.md`](kit.md), then the one section for your game. That is all you need besides `CLAUDE.md`, which always wins. To start a game, run `/lift <game>`.

| File | What's in it |
|---|---|
| This page | What the level is, where every game stands, the order, how to do one game |
| [`kit.md`](kit.md) | The parts to build once and share, which kind of 3D to use, timings that work, phone budgets |
| [`games-1-rebuild.md`](games-1-rebuild.md) | The flattest games with the most to gain: a new stage each |
| [`games-2-lift.md`](games-2-lift.md) | Games that keep their board and need weight, a cast or a real ending |
| [`games-3-keep.md`](games-3-keep.md) | Games already there or close: what to protect, and one small thing each |

**How this fits with the other plans.** [`docs/blender/`](../blender/README.md) is the goal of redesigning every game with Blender: which game next, and what is modelled for it. [`docs/hooks/`](../hooks/README.md) is about *what happens next* (runs, rivals, collections, daily boards). This folder is about *how it feels while it happens*. [`docs/sound/`](../sound/README.md) is the voice each game should have: do it together with the look. `ROADMAP.md` is for new games. A game often wants one item from each, and the sections here name the hook that goes well with it. Build the feel first: a rule change is easier to judge on a stage that already works.

---

## What the user asked for

On 28 December 2026 the user said they love the 3D in Chaser, the boss fight and "the game like where … we created dice", and that Chaser and Hex are "much more fun to play, like much more interactive". The ask: check every game, work out how to match that level, and write it down so future agents can do it.

What they've said about looks before, which holds for everything here:

- **Likes** characters and animations (Hex), grooves and Free play in Untangle, Dominoes ("I love this", with more animations), cute balls that react (Compass).
- **Dislikes** dark blue backgrounds (Hex: "offputting"), characters who all share one face (the toy box: "looks weird"), faces that go still once they land (Hex), a screen that looks "boring" (Groups, Pattern) or "one dimensional" (the old Fold), and a game whose rules they can't see (Checkout: "I don't understand this game").
- **Picks from versions.** New looks go to `/lab` first, as two or three playable directions, and they choose.

"Created dice" is read here as Fold, where flat paper folds up into a box that wakes up. Roll, which has an actual die, is the other reading, and it is first in the order anyway.

---

## The level

What do Chaser, Hex, Boss Battle, Fold and Gate Runner have that the others don't? It isn't 3D by itself. Boss Battle and Hex have no camera at all. Reading their code side by side, six things repeat. Score a game 0, 1 or 2 on each.

| | 0 | 1 | 2 | Where to see a 2 |
|---|---|---|---|---|
| **Weight** | Things appear and disappear | They spring and squash | They wind up, fly, land, and what's around them feels it | `land()`, `leap()`, `stomp()` in `chaserShow.ts` |
| **Space** | A flat card with a grid on it | Some thickness, or one part that turns | A place, with near and far, that you look into | `see()` and `lens()` in `chaserShow.ts`, `BoxStage` in `FoldPieces.tsx` |
| **Cast** | Nobody | Pi beside the board, or faces that don't change | Someone *in* the board who looks at what's happening, feels it, and keeps busy while you think | `Folk` in `HexFolk.tsx`, `src/lib/hexAntics.ts` |
| **Answers** | Some taps do nothing, or only show a line of text | Every legal move moves and sounds | So does every *illegal* move, every wait, and every near miss, each with its own sound | the `Tell` list at the top of `chaserShow.ts` |
| **Moments** | The best thing that can happen looks like any other move | A burst at the end | The key moment is staged: a freeze, slow motion, a word, the camera, and it's bigger when you did better | `bonk()`, `catchYou()`, `escape()` in `chaserShow.ts` |
| **Stakes** | Boards one after another | A clock, hearts or a rival | A journey you can see: a road, a tower, a stage filling up | `HexRoad.tsx`, `ChaserTrail.tsx`, `Tower` in `BossPieces.tsx` |

**A game is there at 9 of 12, with at least 1 for Weight, Answers and Moments.** Space may be 0: Untangle has none and is one of the most loved.

Two gates come before any score. A game that fails one isn't finished, however good it looks.

1. **Never in the way.** A move made during an animation is kept and hurries it along (`queue` and `hurry` in `ChaserShow.update`). Nobody ever waits for a show.
2. **Still the same game.** The rules, boards, par and stars come from `src/lib/`. The show stages what the rules decided and never decides anything.

**Feedback has to be earned.** The research Doc behind [`docs/hooks`](../hooks/README.md) found a study of 1,699 players in which extra effects by themselves lowered motivation, and feedback that depended on success raised it. So the size of an effect follows the quality of the move: a par finish gets the big scene, a sloppy one gets a nod. Don't add noise to everything.

---

## Where every game stands

Read from the code at `4b24a9d`: every page and its pieces, and the reference games in full. **These scores are a judgement, not data.** No game was played in a browser for this, and there are no player numbers in the repo. Columns: Weight, Space, Cast, Answers, Moments, Stakes.

| Game | W | S | C | A | M | St | /12 | Plan |
|---|---|---|---|---|---|---|---|---|
| Chaser | 2 | 2 | 2 | 2 | 2 | 2 | 12 | [keep](games-3-keep.md#chaser) |
| Hex | 2 | 1 | 2 | 2 | 2 | 2 | 11 | [keep](games-3-keep.md#hex) |
| Boss Battle | 2 | 1 | 2 | 2 | 2 | 2 | 11 | [keep](games-3-keep.md#boss-battle) |
| Fold | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [keep](games-3-keep.md#fold) |
| Gate Runner | 2 | 2 | 2 | 1 | 2 | 2 | 11 | [keep](games-3-keep.md#gate-runner) |
| Robots | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done](games-1-rebuild.md#robots) |
| Borders | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done](games-1-rebuild.md#borders) |
| Kitchen | 2 | 2 | 2 | 2 | 2 | 2 | 12 | [done](games-1-rebuild.md#kitchen) |
| Checkout | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done](games-1-rebuild.md#checkout) |
| Deck Run | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done](games-1-rebuild.md#deck-run) |
| Roll | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done](games-1-rebuild.md#roll) |
| Digit span (Memory) | 2 | 2 | 1 | 2 | 2 | 1 | 10 | [done](games-1-rebuild.md#digit-span) |
| Code | 2 | 2 | 2 | 2 | 2 | 0 | 10 | [done](games-2-lift.md#code) |
| Cut | 2 | 1 | 2 | 2 | 2 | 1 | 10 | [done](games-1-rebuild.md#cut) |
| Traffic | 2 | 1 | 2 | 2 | 2 | 1 | 10 | [keep](games-3-keep.md#traffic) |
| Pattern | 1 | 1 | 2 | 2 | 2 | 2 | 10 | [keep](games-3-keep.md#pattern) |
| Shopkeeper | 1 | 1 | 2 | 2 | 2 | 1 | 9 | [keep](games-3-keep.md#shopkeeper) |
| Untangle | 2 | 0 | 2 | 2 | 2 | 1 | 9 | [keep](games-3-keep.md#untangle) |
| Bridges (Islands) | 1 | 1 | 2 | 2 | 2 | 1 | 9 | [keep](games-3-keep.md#bridges) |
| Rule | 1 | 1 | 2 | 2 | 2 | 1 | 9 | [keep](games-3-keep.md#rule) |
| Achoo | 2 | 1 | 2 | 1 | 2 | 1 | 9 | [keep](games-3-keep.md#achoo) |
| Gears | 2 | 1 | 2 | 2 | 1 | 1 | 9 | [keep](games-3-keep.md#gears) |
| Pour | 2 | 2 | 2 | 2 | 2 | 2 | 12 | [keep](games-3-keep.md#pour) |
| One Lie | 1 | 0 | 2 | 2 | 2 | 1 | 8 | [keep](games-3-keep.md#one-lie) |
| Compass | 1 | 2 | 2 | 1 | 2 | 0 | 8 | [keep](games-3-keep.md#compass) |
| Pancakes | 2 | 2 | 2 | 2 | 2 | 0 | 10 | [done](games-1-rebuild.md#pancakes) |
| Past Me | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done, #208](games-2-lift.md#past-me) |
| Curtain | 2 | 1 | 2 | 2 | 2 | 1 | 10 | [done, #203](games-2-lift.md#curtain) |
| Dollar Game | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done, #214](games-2-lift.md#dollar-game) |
| Glow | 2 | 1 | 2 | 2 | 2 | 1 | 10 | [done](games-2-lift.md#glow) |
| Liars | 2 | 1 | 2 | 2 | 2 | 0 | 9 | [done](games-2-lift.md#liars) |
| Mines | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done, #216](games-2-lift.md#mines) |
| Sum Trail | 1 | 0 | 1 | 2 | 2 | 1 | 7 | [done, #209](games-2-lift.md#sum-trail) |
| Dominoes | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done](games-1-rebuild.md#dominoes) |
| Wrap | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done, #217](games-2-lift.md#wrap) |
| Loop | 2 | 1 | 2 | 2 | 2 | 0 | 9 | [done](games-2-lift.md#loop) |
| Pi cheats | 1 | 0 | 2 | 1 | 2 | 0 | 6 | [lift](games-2-lift.md#pi-cheats) |
| Ladder | 1 | 1 | 1 | 1 | 1 | 1 | 6 | [lift](games-2-lift.md#ladder) |
| Pop | 2 | 1 | 2 | 2 | 1 | 2 | 10 | [done](games-2-lift.md#pop) |
| Balance | 2 | 1 | 2 | 2 | 1 | 2 | 10 | [done](games-1-rebuild.md#balance) |
| Nim | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done](games-1-rebuild.md#nim) |
| Sprint | 0 | 0 | 1 | 1 | 1 | 2 | 5 | [rebuild](games-1-rebuild.md#the-drill-scene) |
| Keys ✅ | 2 | 2 | 2 | 2 | 1 | 2 | 11 | [lift](games-2-lift.md#keys) |
| Dots | 2 | 1 | 2 | 2 | 2 | 1 | 10 | [done](games-2-lift.md#dots) |
| Hive | 1 | 1 | 2 | 2 | 2 | 2 | 10 | [done](games-2-lift.md#hive) |
| Trace | 2 | 0 | 1 | 2 | 2 | 1 | 8 | [lift](games-2-lift.md#trace) |
| Groups | 2 | 0 | 2 | 2 | 2 | 1 | 9 | [done](games-2-lift.md#groups) |
| Cipher | 1 | 1 | 0 | 1 | 2 | 0 | 5 | [lift](games-2-lift.md#cipher) |
| Survival | 0 | 0 | 1 | 1 | 1 | 1 | 4 | [rebuild](games-1-rebuild.md#the-drill-scene) |
| Chime ✅ | 2 | 1 | 2 | 2 | 2 | 1 | 10 | [lift](games-2-lift.md#chime) |
| Slide | 2 | 2 | 2 | 2 | 1 | 1 | 10 | [done](games-2-lift.md#slide) |
| Word square | 1 | 0 | 0 | 1 | 2 | 0 | 4 | [lift](games-2-lift.md#word-square) |
| Adaptive | 0 | 0 | 1 | 1 | 1 | 0 | 3 | [rebuild](games-1-rebuild.md#the-drill-scene) |
| Fill-in | 1 | 0 | 0 | 1 | 1 | 0 | 3 | [lift](games-2-lift.md#fill-in) |
| Cryptic | 1 | 0 | 0 | 1 | 1 | 0 | 3 | [lift](games-2-lift.md#cryptic) |
| Beat Tables | 2 | 2 | 2 | 2 | 2 | 1 | 11 | [done](games-1-rebuild.md#beat-tables) |
| Make 24 | 2 | 2 | 2 | 1 | 2 | 1 | 10 | [done](games-2-lift.md#make-24) |
| Bigger? | 0 | 0 | 0 | 1 | 0 | 0 | 1 | [rebuild](games-1-rebuild.md#bigger) |
| Tricks | 0 | 0 | 0 | 1 | 0 | 0 | 1 | [rebuild](games-1-rebuild.md#the-drill-scene) |

Daily Mix and Review aren't games of their own. They play on the Drill screen and get its scene.

**What the flat ones have in common.** The same five gaps come up again and again:

1. **The board is a card.** Tiles on a pale rectangle, seen straight from above.
2. **Pi watches from outside.** In most games the only character sits beside the board and reacts to right and wrong, never to what's on it.
3. **The key moment is a line of text or a sound.** The die rests on gold, the cane falls, the last candy goes: each is over in a blink.
4. **Things that should have weight don't.** A dart appears in the board, a stack of canes falls as one piece.
5. **Nothing moves while you think.**

---

## Where 3D would hurt

A camera costs clarity: far things get small, near things hide what's behind them, and square cells stop being square. Don't tilt a board when:

- **Letters or many numbers have to be read at once.** All the word games, Loop, Mines, Sum Trail, Make 24, Cipher. Tilt what's *around* the letters, never the letters.
- **The shape itself is the puzzle and it's flat.** Untangle (do two lines cross?), Cut (what's joined to what?), Loop.
- **You have to aim exactly.** Checkout's board faces you. The dart gets the depth.
- **A symmetry or a count has to be seen.** Pattern, Glow, Word square, and the proof half of Dominoes. A camera that starts low can rise to straight above for the counting part.
- **It's against the clock and all reading.** The Drill games: put the scene beside the question.

What lifts those instead is written in their sections: a cast, weight, and an ending.

---

## The order

Sorted by how sure we are the user will like it, how big the gap is, and what it unlocks for the next one. Re-order freely; say why in the log.

| Wave | Games | Why now |
|---|---|---|
| **0** | [K1 to K3 and K5](kit.md#the-parts) of the kit, built *inside* the first game | Chaser and Gate Runner each have their own copy of the same loop. A third copy is where it goes wrong. Building the kit alone would be guessing |
| **1** | **Roll**, **Dominoes**, **Pancakes** | Solid things you handle, which is what the user praised. Roll already has the real 3D die, on the flattest board in the app, and only 4×4 or 5×5 squares. Dominoes they already love and asked to see livelier. Pancakes is all about weight |
| **2** | **Checkout**, **Beat Tables**, **the Drill scene** | Checkout is the one they said they don't understand, and a scene can show the rule. Beat Tables reuses Gate Runner's road camera. The Drill scene lifts Sprint, Survival, Adaptive, Daily Mix, Review and Tricks' practice in one go |
| **3** | **Balance**, then **Bigger?** · **Robots** · **Deck Run** · **Nim** · **Cut** | Bigger? reuses Balance's scales. Robots reuses Roll's floor. Deck Run, Nim and Cut are duels or runs that also have a strong hook waiting |
| **4** | **Digit span**, **Keys**, Chime, Make 24, Code, Dots, Pop, Past Me, Slide, Curtain, Wrap, Dollar Game | One clear idea each on the board they have |
| **5** | The word games, Glow, Sum Trail, Liars, Loop, Mines | Words need the lightest hand. The others already work |
| **Any time** | The one small thing in each [keep](games-3-keep.md) section | Good first jobs, a few hours of care each |

Waves 1 to 3 can run side by side once the first game has the kit in. See [working side by side](#working-side-by-side).

---

## How to do one game

`/lift <game>` walks through this.

1. **Check it's free.** Look at open pull requests and at the **Status** line in the game's section. `grep -rn "Status:" docs/feel/games-*.md` lists them all. Set 🔨 and your branch name in a small first commit.
2. **Read the game before the plan.** The page, its pieces, its `src/lib/` rules, its How to play, its hooks file if it has one, and any words from the user in there. Then read the plan. If the code has moved on since, trust the code and fix the section.
3. **Write down the flat moments.** Every tap, legal or not, every wait, the best and worst thing that can happen, the first and last second of a board. For each: what happens today, what should. `docs/hooks/chaser.md` has the model table.
4. **Two or three looks in the lab** (`src/lab/<mode>-<name>.proto.tsx`), playable with the real rules, with buttons that jump to each big moment. Make them different in kind, not in colour. Say which you'd pick. **Stop and let the user choose.** Status 🧪.
5. **Build the pick into the real game.** A show class with no page in it, thin stage, thin page. Draw the How to play with the real stage. Move the lab's sounds into `sfx`. Delete the lab file.
6. **Test the show against the rules** ([K8](kit.md#k8--testing-a-show)): after every move, everybody stands where `src/lib/` says.
7. **Look at it.** Render frames ([K8](kit.md#k8--testing-a-show)) in light, dark and reduced motion, and look at every big moment. Say plainly what you couldn't see or hear.
8. **Finish.** `npm test`, `npm run build`, README row, a What's new card, status ✅ with the PR number, a line in the log below. Score the game again in the table above.

**Status keys:** 💡 plan written · 🧪 in the lab · 🔨 building · ✅ shipped (PR) · ❌ dropped (why)

### Done when

Every section adds its own lines to this list.

- [ ] 9 of 12 or better, with nothing below 1 in Weight, Answers and Moments.
- [ ] An illegal move, a wait and a near miss each have their own answer on the board, not only in text.
- [ ] Mashing moves never loses one and never waits.
- [ ] Undo works at any point in an animation.
- [ ] With reduced motion: short plain slides, the same words, no shake, zoom, freeze, slow motion or flying bits.
- [ ] Light and dark both look right, and dark isn't a dark blue board.
- [ ] Touch, mouse and keyboard all play the whole game, and a screen reader hears every move ([K7](kit.md#k7--taps-keys-and-screen-readers)).
- [ ] The board, the buttons and Pi fit on a 390 × 844 screen without scrolling, and on 360 × 640 nothing needed is cut off.
- [ ] Within the [frame budget](kit.md#phone-budget).
- [ ] A newcomer can tell the goal from the picture alone. If the user once said they didn't understand the game, that comes first.
- [ ] Rules, boards, par and stars unchanged, or changed on purpose the `/change-math` way with the user's yes.

### Working side by side

Several agents work in this repo at once. What bites is always the same few files.

- **One game, one branch, one pull request.** Kit changes that others need go in their own small pull request first.
- **Files everyone edits:** `src/lib/news.ts`, `src/lib/sound.ts`, `README.md`, `ROADMAP.md`, `docs/hooks/README.md`. Touch them last, in one commit, and expect the second pull request to need a sync with `main`.
- **Status lives in the game's own section,** not in the table above, so two agents starting two games don't collide. Update the table only when a game ships.
- **Chaser moves fast.** Its four new monsters (#158) landed on 28 December 2026, the day this was written. Before moving code out of `chaserShow.ts` or `chaserArt.ts`, check nothing else is open on them.

---

## What isn't known

- **How any of this feels to play.** Only the code was read. The scores for the games the user has praised lean on what they said.
- **Speed on a real phone.** Chaser's show took about 3 ms a frame in an offscreen render on a server. Nobody has measured a mid-range phone.
- **Whether livelier games get played more.** [`M1`](../hooks/shared.md#m1--event-counts) (event counts) would tell, and it needs the user's OK first.
- **Every timing and number in these files marked *proposed*** is a starting point to try in the lab.

## Log

Newest first: date, branch or PR, what changed.

- 2027-01-01 · #218 · **Beat Tables** is on a pier at sunset with a band that turns up as you keep the beat, from 2 to 11 of 12 by the builder's own count.
- 2027-01-01 · #217 · **Wrap** became an oasis of burrows (picked from two lab worlds: Jelly works, Burrows), from 6 to 11 of 12 by the builder's own count. You see where somebody goes when they leave the board, so How to play no longer has to say it. A win finishes a handful of lines at once, and each had its own burst, so the sloppiest win was as loud as the best; bursts at the end are now for 3 stars only.
- 2026-12-31 · #188 · **Liars** became a gallery of twenty different people who fidget while you think (picked from three lab looks: Gallery, House, Class photo), from 7 to 9 of 12 by the builder's own count. What they do can't depend on who lies: the show is never told, and a test swaps every kind and compares the frames. When a character mustn't give something away, don't promise it, leave it nowhere to come in.
- 2027-01-01 · #216 · **Mines** became a mole's garden in 3D (picked from three lab looks: Mole's garden, Honeycomb mine, Sugar glass), from 7 to 11 of 12 by the builder's own count. Hide a secret at the door, not in every effect: the show is handed only what the player can see, so nothing in it can hint, and a test moves the bombs and compares every frame and sound.
- 2026-12-31 · #181 · **Dots** became a lantern with a room for every colour, and its colours became fireflies (Fireflies, picked from three lab looks: Cut gem, With a face, Fireflies), from 5 to 10 of 12 by the builder's own count. Two of a colour cancel, and *they leave together* says that without a word. Every colour got a shape and keeps its place, so nothing needs colour alone. In a race the player is faster than any scene: each firefly turns its own room over when it lands, so however many are in the air the picture ends up right, and no tap ever waits.
- 2026-12-31 · #182 · **Pop** got a sea creature in every bubble and a tank you look into, from 6 to 10 of 12 by the builder's own count. Picked from three lab looks (Big tank, Lagoon, Balloons).
- 2026-12-31 · #195 · **Slide** became a wooden toy tray in 3D with Pi living in the gap, picked from three playable looks, from 4 to 10 of 12 by the builder's own count. Blocks that touch pass a push on in an instant, so a row would sound like one block: sending the front one off first is what makes it three.
- 2026-12-31 · #196 · **Make 24** on a baker's table in 3D: you squash two numbers into one instead of typing a sum (picked by the user from three playable lab looks). From 2 to 10 of 12 by the builder's own count.
- 2026-12-31 · #193 · **Nim** at Ip's table in 3D, from a playable lab prototype the user picked. From 5 to 11 of 12 by the builder's own count. It is the first of the [Blender redesigns](../blender/README.md), which now cover every game.
- 2026-12-31 · #180 · **Chime** became a bell tower whose bells swing on the sound's own clock (picked from three lab looks: Bell tower, Music machine, Bell ringers), from 4 to 10 of 12 by the builder's own count. The faces were made softer at the user's ask: white eyes, brows and teeth had looked scared.
- 2026-12-31 · #183 · **Glow** became a wall of bedroom windows at dusk that turns out to be a house, a tree or a ship (Neighbours at dusk, picked from three lab looks: Neighbours, Lanterns, Pond), from 7 to 10 of 12 by the builder's own count. The note asked for a board that gets darker as you win. Counting showed that darker isn't closer, so moonlight comes up where a pool closes. Count what a picture would teach before you paint it.
- 2026-12-31 · #184 · **Loop** got a rope with some pull and a scoop for an ending (picked from three lab looks: Big scoop, Drawstring, Gummy worm), from 6 to 9 of 12 by the builder's own count. The rope isn't told the numbers, so its loose ends can't hint. A flat board that lifts only once there's nothing left to count is a way to give depth to the games under [Where 3D would hurt](#where-3d-would-hurt).
- 2026-12-31 · #185 · **Pour** got real water in glass jugs that stand in a room, and the Flood run, with Pi in a cellar below (picked from three lab looks: Real water, Flood run, Pi's garden), from 9 to 12 of 12 by the builder's own count. The levels, the Café and Golf share one show, and so do their How to plays. Given more animation and depth at the user's ask.
- 2026-12-30 · #186 · **The Drill scene** started: the plain strip on Tricks' practice and Sprint's race against your ghost, built straight from the user's note with no lab round, then given a real run cycle, tricks, a tumble and a crowd when they asked for much better animations. Then Survival's climb, Adaptive's garden, Daily Mix's path and Review's box, which makes all six. Not scored again until the user has seen it. No new sounds yet.
- 2026-12-30 · #175 · **Dominoes** became real dominoes on a table that stand up and fall in one long run (Big run, picked from three lab looks), from 6 to 11 of 12 by the builder's own count.
- 2026-12-30 · #178 · **Cut** moved to a building site (picked from three lab looks in #170: Building site, Balloons, Icicles; the falls come from #166), from 4 to 10 of 12 by the builder's own count. A flat SVG board whose duel runs on the kit's `Clock`, so a tap hurries Pi. The tap is never kept as a move: in a duel with no undo, a double tap would throw a beam away.
- 2027-01-02 · #223 · **Keys** is in real 3D, from 10 to 11 of 12 by the builder's own count: a station on the sea bed, and Pi, who bashes the clamps open, rides the wheel and gets the water in the face.
- 2027-01-01 · #219 · **Roll** is in real 3D, from 10 to 11 of 12 by the builder's own count: a felt die in a sewing basket, and Pi, who acts and talks.
- 2026-12-30 · #179 · **Balance**: Pi is the scales, a tray in each hand (picked from three lab looks: Playground, Pi is the scales, Splash), from 5 to 10 of 12 by the builder's own count. Tests hold the show to giving nothing away: the hush is the same frame for frame whichever way it will go. Then given more depth at the user's ask: a leaning camera, dishes, thick coins that tumble.
- 2026-12-30 · #177 · **Kitchen**, a new game, built straight onto the table camera: 11 of 12 by the builder's own count. The user picked cooking as you go and the hungry kitchen from the lab round.
- 2026-12-30 · #176 · **Borders**, a new game, built straight onto a 3D cake: 11 of 12 by the builder's own count. The lab round picked how to play (trading squares) and the cake; at the user's ask the flat version was skipped and the lift done with the build.
- 2026-12-29 · #174 · **Keys** became rooms you walk through, one round door after another (picked from three lab looks: Big vault, Muncher, Rooms), from 5 to 10 of 12 by the builder's own count. Given more depth at the user's ask: one real camera that leans round the door's face, so the locks stay put under a finger.
- 2026-12-29 · #172 · **Deck Run** at a card table with Pi dealing, in the Chip tower look with living cards, from 4 to 11 of 12 by the builder's own count.
- 2026-12-29 · #171 · **Digit span** on a toy train (picked from three lab looks: Toy table, Station, Mountain line), from 3 to 10 of 12 by the builder's own count. How long each digit can be read is pinned by a test, since here the timing is the game.
- 2026-12-29 · #173 · **Code** moved to a door in the owls' tree, from 6 to 10 of 12 by the builder's own count. Picked from three lab looks (Tree door, Padlock, Swing), then given more effects and depth at the user's ask. The first flat stage with a camera: layers that slide against each other round a door that never moves, so buttons laid over it stay true.
- 2026-12-29 · #167 · **Robots** moved into a toy room on Roll's floor and camera, from 7 to 11 of 12 by the builder's own count. Built straight from the user's note, no lab round. Spots and hint squares are painted twice, on the floor and again faintly over everything, because robots hide squares as well as walls do.
- 2026-12-29 · #163 · **Bigger?** on a seesaw with two pals (picked from three lab looks: Seesaw pals, Candy scales, Tug of war), with less obvious pairs at the user's ask.
- 2026-12-29 · #162 · **Checkout** rebuilt round Pi's lift, in the Ride look, from 4 to 11 of 12 by the builder's own count. `Bits` now takes any flat scene, not only the table camera.
- 2026-12-31 · #198 · **Pancakes** is in real 3D, from 9 to 10 of 12 by the builder's own count: a place to be in, and a flip that shows why the order turns round.
- 2026-12-29 · #161 · **Pancakes** shipped with the Big toss look, from 5 to 9 of 12 by the builder's own count. The kit gained a thick round thing that can bend (`disc` in `show/solids.ts`).
- 2026-12-28 · #160 · **Roll** shipped with the Friend die on the Mirror tray, from 3 to 10 of 12 by the builder's own count. The kit's loop, clock, table camera, boxes and bits are in `src/components/show/`.
- 2026-12-28 · `claude/feel-roadmap` · Folder created: the level, all 57 games scored, the kit, a section for every game, the order.
- 2026-12-30 · #177 · **Kitchen** again, the first game in real 3D (route E in the kit): 12 of 12 by the builder's own count. The user picked the dinner party over a three-headed dragon.
