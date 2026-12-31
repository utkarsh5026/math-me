# The kit: what to build once

Shared parts for the games in this folder. Read [`README.md`](README.md) first.

**The rule for shared code here: build it inside the first game that needs it, share it on the second.** Chaser and Gate Runner were each built alone, and that was right: nobody knew yet what they had in common. Now we do, because the same code is in both. A kit written before a game uses it would be guesses.

---

## Which kind of 3D

The app has no 3D library, and shouldn't get one. Everything the user loves is drawn by hand from flat shapes, which is also why it looks like one app. There are five ways to get depth, all in the repo today.

### First, what makes something look 3D

A screen is flat, so depth is a set of clues. In order of how much they do for how little:

1. **Thickness.** The same shape drawn twice, the darker one a few pixels lower. Every button here does it.
2. **A shadow that comes loose.** When a thing goes up, it moves up the screen while its shadow stays and shrinks. This one clue tells the eye "height" better than any camera.
3. **Overlap.** What's nearer covers what's farther. Draw from the back to the front.
4. **Size with distance.** Real perspective: divide by how far away it is. `f = D / (D − toward you)`, and everything at that spot is drawn `f` times as big.
5. **Light.** Each face of a solid gets one shade, by which way it points. Top lightest, side darker.
6. **Turning.** A solid that rotates shows a face you couldn't see. Nothing says "real" more strongly, and it's what a die, a folding box or a tumbling cane can do.

Chaser uses all six. Hex and Boss Battle use the first three and are just as loved. **Start with 1 to 3 and only go further when the game has a reason:** a floor people walk on, or a solid that turns.

### The five routes

| Route | What it is | Use it for | Costs | Learn from |
|---|---|---|---|---|
| **A. Canvas show** | One canvas, a hand-written camera, everything drawn every frame | Bodies moving about on a floor or a road. Many things in the air at once | No free buttons, focus or screen reader: you add those back ([K7](#k7--taps-keys-and-screen-readers)). Text must be drawn | `chaserShow.ts` (a table seen from the front), `stampedeShow.ts` (a road going away) |
| **B. Folded sheets** | Flat SVG shapes placed by a 3D turn worked out in code | A few solids made of flat faces that turn and must stay sharp and tappable | No perspective unless you add it. You sort the faces yourself | `src/lib/foldPaper.ts` (`hinge`, `sheets`, `spring`, `mm`), `BoxStage` in `FoldPieces.tsx` |
| **C. CSS 3D** | `perspective` and `preserve-3d` on ordinary elements | One thing that turns over or spins: a card, a tile, a dial | Shadows and light are faked by hand. Nested 3D breaks if a parent has `overflow` or `filter` | `FlipTile` in `CipherPieces.tsx`, `KeyTag` in `KeysPieces.tsx`, `Dome` in `CompassPieces.tsx` |
| **D. Thick 2D** | SVG or HTML with sides, shadows, squash and arcs. No camera | Boards that must be read or tapped precisely, and characters | None. It's what the app already does | `HexPond.tsx`, `BossPieces.tsx`, `TrafficPieces.tsx` |
| **E. Solid 3D** | WebGL 2 through `show/solid3d.ts`: solids, one sun, real shadows, a camera that turns | A small scene you look round in, with things to grab and throw | Needs a fallback without WebGL 2. The most work for a phone. No free buttons, like A | `kitchenScene.ts`, `kitchenFood.ts` |

If two of A to D would do, take the later letter: it's simpler and stays accessible for free. E is for a game whose idea needs it.

---

## Timings that work

From Chaser's moment table in [`docs/hooks/chaser.md`](../hooks/chaser.md), which the user picked, and the code behind it. Use them as the starting point (*proposed* for any other game).

| Beat | How long | Why |
|---|---|---|
| Your own move, tap to landed | 0.17 s | Longer and the game feels slow. The next tap may come before it ends |
| Someone else's move | 0.2 s a hop, after yours has landed | Two things moving at once blur into one |
| Wind-up before a big hit | 0.1 to 0.2 s | The eye needs to know something is coming |
| Freeze on the hit | 85 ms | The hit gets heavy. Over about 120 ms it looks like a stutter |
| Squash and spring back | spring `k` 340, damping 13 | Visible wobble, gone in about half a second |
| A big win scene | 1.5 s, and a tap cuts it short | |
| A new board's entrance | 1.1 s, and a move cuts it short | |
| Several small things in a row | 40 to 60 ms apart, each a note higher | Reads as a wave, not a list |
| Hurry when a move is waiting | everything runs 2.6 times as fast | Nobody waits, nothing is skipped |

**The shape of a good moment:** wind up → go fast → hit → freeze → squash → the neighbours feel it → a word if it's worth one → settle. Leaving out the wind-up or the neighbours is why most of today's animations look light.

---

## Phone budget

Nobody has measured a real mid-range phone yet, so these are limits to design to (*proposed*).

- One canvas and one `requestAnimationFrame` loop per page. How to play holds the page's loop still (`held`) while it's open.
- A frame's drawing under 6 ms in the offscreen render. Chaser's was about 3.
- Cap the pixel ratio at 2, as `paintShow` does. The canvas is never wider than 460 CSS pixels.
- Paint what never moves once, onto its own canvas (`backdrop` in `chaserShow.ts`).
- No `shadowBlur`, `filter` or new gradients inside the loop. Draw shadows as flat ellipses.
- At most about 120 flying bits. Gate Runner draws up to 220 Pis and stops there while still counting them all.
- Split a long frame into steps of 1/60 s or less, so a slow phone never skips through a wall (`update` in `stampedeShow.ts`).
- SVG boards: move things with `transform`, memo the pieces that don't change, and put endless small loops in CSS (`hexPond.css`), not in React state.

---

## The parts

New shared files go in `src/components/show/`. Pure ones get a test beside them, as `chaserShow.test.ts` does.

| ID | Part | Build it in | Status |
|---|---|---|---|
| [K1](#k1--the-loop) | The loop and the canvas | Roll | ✅ `show/stage.ts` |
| [K2](#k2--the-timeline) | The timeline: acts, hurry, freeze | Roll | ✅ `show/clock.ts` |
| [K3](#k3--the-two-cameras) | The two cameras | Roll (table), Beat Tables (road) | 🔨 table ✅ `show/camera.ts`, road 💡 |
| [K4](#k4--solids) | Solids: block, disc, ball, die | Roll, Dominoes | 🔨 block and slab ✅ `show/solids.ts`, die ✅ `rollArt.ts`, disc ✅ `show/solids.ts` |
| [K5](#k5--bits-rings-and-words) | Bits, rings and words | Roll | ✅ `show/bits.ts` |
| [K6](#k6--a-cast-that-keeps-busy) | A cast that keeps busy | Liars | ✅ `src/lib/antics.ts`, `liarsAntics.ts` as the pattern |
| [K7](#k7--taps-keys-and-screen-readers) | Taps, keys and screen readers on a canvas | Roll | ✅ pattern, `RollStage.tsx` |
| [K8](#k8--testing-a-show) | Testing a show | already in the repo, as a pattern | ✅ |
| [K9](#k9--sounds) | Sounds | every game | ✅ pattern |

**Order of the pull requests.** Roll's pull request (#160) added K1 to K5 as new files and uses them. A second, small one then moves Chaser and Gate Runner onto them with no change anyone can see: their existing tests must pass untouched. Do that one only when no open pull request is changing `chaserShow.ts`.

### K1 · The loop

`useShowLoop` and `paintShow` in `ChaserStage.tsx` and `useStage` and `paint` in `StampedeStage.tsx` are the same code twice, and Chaser already borrows `makeCanvas` from Gate Runner.

```ts
// src/components/show/stage.ts
export interface Show { update(dt: number): void; draw(c: CanvasRenderingContext2D, w: number, h: number): void
  /** Nothing is moving and nothing will until something happens: the loop may rest. */ resting?: boolean }
export function useShow(show: RefObject<Show | null>, held?: RefObject<boolean>): RefObject<HTMLCanvasElement | null>
export const makeCanvas: (w: number, h: number) => HTMLCanvasElement
/** Sound only once the page has been touched, or the browser logs an error. */
export const mayPlay: () => boolean
```

One thing to add: **let it rest.** Today the loop repaints 60 times a second for as long as the page is open. With reduced motion, when `resting` is true, skip `draw`. That's battery for nothing otherwise.

### K2 · The timeline

The heart of `ChaserShow`, and the reason it never blocks anyone. Lift these as a base class or a small object the show owns, keeping their names:

| Piece | What it does |
|---|---|
| `act(at, dur, run, start)` | Plays `run(k)` with `k` from 0 to 1, starting `at` seconds from now. A whole scene is a list of these |
| `queue`, `hurry` | Up to two moves wait their turn, and the clock runs 2.6 times as fast while one does |
| `freeze(s)` | Stops the clock for a hit |
| `slowdown(k, s)` | Slow motion, skipped if a move is waiting |
| `jolt(k)` | Shake, which dies away by itself |
| `spring` | `src/lib/foldPaper.ts` already has one: `spring(v, k, c)` and `step(s, dt)` |

`calm` (reduced motion) turns off `freeze`, `slowdown` and `jolt` in one place, so no game has to remember.

The rule that keeps it honest: **ask the rules first, then stage the answer.** `play(m)` in `chaserShow.ts` calls `turn()` from `src/lib/chaser.ts`, updates `you`, `pi` and `hist` at once, and only then lays out the acts. The state is always already right, so undo, a second move or a test never meets a half-finished one.

### K3 · The two cameras

**A table in front of you** (Chaser). `lens(n, w, h)` fits an n × n board to the canvas, `see(n, S, X, Y, z)` turns a point on the board into a point on the screen with its size, and `cellAt(px, py)` goes backwards for taps. `squareSpot` gives a square's place in percent for the How to play hand. Make the tilt an argument: Dominoes needs to rise to straight above, and Pancakes looks almost from the side.

**A road going away** (Gate Runner). `at(x, z, y)` in `stampedeShow.ts`. For Beat Tables. (Digit span's train needed a camera that flies from one wagon out to the whole table, so it has its own small `Lens` in `trainArt.ts`: look at a point, tilt, distance, pixels to a unit.)

Test each by going there and back: `cellAt(see(cell))` is `cell` for every square, at every tilt used, which `chaserShow.test.ts` does for Chaser.

### K4 · Solids

Pure functions that take a camera and draw a lit solid with its shadow. One light, from above and a little to the left, everywhere.

- `block`: a box with rounded-looking corners: three visible faces, top lightest. Walls, bricks, dominoes, crates.
- `disc`: a thick round thing at any tilt, as bent as you like: you say where a point of it is, it fills the edge and the face that looks at you. Pancakes, coins, checkers. `oval` is a flat one.
- `ball`: `ball` in `chaserArt.ts` with a shine and a shadow that shrinks as it rises.
- `cube(R, face)`: a block turned by a rotation matrix. `src/lib/roll.ts` already gives the matrix (`mul`, `TURN`) and `partTurn` in `rollArt.ts` the in-between. `drawDie` there draws only the faces that point at the camera.

### K5 · Bits, rings and words

`spray`, `ring`, `shout` and their drawing in `chaserShow.ts`, plus `word` in `chaserArt.ts` (the fat outlined cartoon word). Keep the kinds (`puff`, `ring`, `dash`, `paper`, crumbs) and the gravity and drag of each. A word is for the best and worst thing that can happen in a game, and is at most three short words.

### K6 · A cast that keeps busy

The app has seven sets of faces already: `HexFolk.tsx`, `Pal.tsx`, `TrafficFaces.tsx`, `BossPieces.tsx`, `GearsPieces.tsx` (riders), `OneLiePieces.tsx` (candy faces) and `UntanglePieces.tsx`. **Use one before drawing an eighth.** `Pal` makes a different character for any key (59 are named in `src/lib/pals.ts`), and is the quickest cast for a new game.

What makes a cast feel alive, from Hex:

1. **They look at what matters.** Eyes follow the last move, the held piece or the danger. Two numbers, `lx` and `ly`.
2. **Their face is about the board, not about right and wrong.** In Hex they gasp when the other side needs one more.
3. **No two are the same.** Different eyes, mouth, hat. The user noticed at once when they were.
4. **They keep busy while you think.** `scene()` in `src/lib/hexAntics.ts` deals a small scene (a glance, a yawn, a tease) every few seconds. It's pure and tested. What every game's scenes share (`Part`, somebody doing something `alone`, and who is `busyAt` a moment) is in `src/lib/antics.ts`; `liarsAntics.ts` is the second game on it.
5. **They never give anything away.** A coin that sweats because it's fake would be an answer. Check every mood against what the player is supposed to work out.

### K7 · Taps, keys and screen readers

A canvas is one picture to a browser. Give back what it takes away:

- `role="img"` and an `aria-label` that says the state in words, as `ChaserStage` does, plus a polite live line for each move, as `RollStage` does.
- Every move on the keyboard, handled by the page.
- **When a board has many places to tap, lay real invisible buttons over the canvas,** placed by the camera (`left`, `top`, `width` in percent). They bring focus, names and a target of 44 pixels. Keep the names the old buttons had.
- In SVG, give an invisible tap layer a fill of `transparent`. A shape with no fill at all is drawn black: Hex's lab version went black on the user for exactly this reason.
- How to play uses the real show with fixed boards and points its hand with the camera, so it can never drift from the game.

### K8 · Testing a show

`chaserShow.test.ts` and `stampedeShow.test.ts` are the pattern, and need nothing installed. A show has no page in it, so a test can make one, play a thousand moves and look at where everybody is.

Every show has these tests:

1. After any legal move from any dealt board, everyone stands where `src/lib/` says, and nothing is still moving.
2. Moves made too fast are all played, in order.
3. Undo in the middle of an animation lands on the state before.
4. Every illegal move is told, and changes nothing.
5. Each big moment is told exactly once.
6. A tap on a square means that square.
7. The How to play ends where its script says.
8. All of it again with reduced motion on.

**Seeing it without a browser.** A show draws on whatever canvas it's given, so a script can paint frames into pictures: a sheet of 12 frames across a big moment shows more than a screenshot. If the machine you're on has a canvas package for Node, use it from a scratch folder outside the repo. Adding one to `package.json` needs the user's yes. For SVG pages, render the markup to a picture, and keep *every* layer in it.

Neither replaces a real phone. Say what you didn't see, and that you haven't heard the sounds.

### K9 · Sounds

The voice proposed for each game, and the rules every sound follows, are in [`docs/sound/`](../sound/README.md). `src/lib/sound.ts` makes every sound from `tone`, `hiss` and `boom` (`src/lib/audio.ts`), with no audio files. For each game:

- One sound per kind of moment, named `<game><Moment>` (`chaseBonk`, `hexJoin`). Reuse an old one only when it means the same thing.
- **Weight is low and short with a little hiss** (`chaseStomp`: 110 Hz falling to 40, plus noise). Use `boom` for the low note, so a phone speaker plays it too. A light thing is high and dry.
- Things in a row climb a scale (`chaseBonk(row)`).
- `buzz` in step with the hit: about 8 to 15 for a small tap, 35 to 60 for a thud, 90 to 130 for a loss.
- **Four endings, the same everywhere:** `sfx.solved(full)` when a board is done (`perfect` with full marks), `newBest` only for a record, `roundOver` when a clock or shift runs out. Never a win for that last one. `Celebrate` picks through `endingFor` in `src/lib/ending.ts`: pass `rang` when the page already played its solve sound, `perfect` when that sound didn't tell full marks apart, `best` when the screen says it's a new best, and `over` for a timed round.
- Never two sounds within 45 ms of each other when they come in a stream (`useSounds` in `StampedeStage.tsx`).

---

## Log

- 2026-12-31 · #180 · Chime used the loop, bits, words and `useTilt`. New: `src/lib/beat.ts`, one clock for sound and picture, for any game that has to keep time; and a show whose movement is a plain function of the time (`swingAt`), so it can't fall behind and a test can ask where anything is at any moment. Bells are solids of revolution drawn from hoops, and one hanging still is a picture of itself with a live face, which cut the painting from about 10 ms a frame to 6.
- 2026-12-31 · #188 · Liars used the loop, clock, bits, words and `useTilt`, and pulled the shared half of Hex's antics into `src/lib/antics.ts` (K6). New ideas in it: everything somebody does is one `Pose` of numbers, `want()` says the pose they'd like, and springs take them there, so any act can cut into any other; somebody standing quietly is copied from a picture and only the busy ones are painted; and what people do and what sparks do have separate dice, so an effect can't change behaviour. It takes what the page knows as props, so the game, its How to play and the results share one stage.
- 2026-12-31 · #181 · Dots used the loop, clock, bits, words and `useTilt` on a flat scene. New ideas in it: for a race, let every flying piece change its own bit of the picture as it lands, so the order and the overlap never matter and nothing has to queue; draw everything that flies under what the player reads, and leave that out of the jolt; and `Pose3` in `dotsArt.ts`, a small object that turns in depth over a flat picture and says where any point of it is.
- 2026-12-31 · #182 · Pop uses the loop, the clock, the bits and the tilt as they are. New ideas in `popShow.ts`: a bubble's wobble is one painted picture stretched along a line that turns, much cheaper than drawing a wobbly rim, and a watch on the frame rate that draws fewer extras when a phone can't keep up (`CROWD`).
- 2026-12-31 · #183 · Glow used the loop, clock, bits and `useTilt` on a flat scene. New ideas in it: light that shows things, by painting the backdrop twice (moonlit and lamplit) and letting each lamp uncover a round piece of the second one; somebody at rest kept as two or three pictures that slide against each other, for depth that costs almost nothing; and `due`, a count of changes still on their way to a light, so the last one to land always goes by the board itself.
- 2026-12-31 · #184 · Loop used the loop, clock, bits and words on a flat scene. New ideas in it: a canvas bigger than its board, laid over it and never taking a tap, so things can fly out over the frame (`LoopCanvas`); `resting` without reduced motion, by comparing what still changes on a quiet board (blinks, looks) with the last picture, which paints about one frame in eight; and `Rope`, beads that pull on each other, for anything that should feel strung together.
- 2026-12-31 · #185 · Pour used the loop, clock, bits, words, `hull` and `useTilt`. Its `Eye` (in `pourArt.ts`) is the smallest camera yet: whatever stands at depth 0 stays put as the eye moves, so buttons over the canvas stay true, and everything nearer or further slides. A jug is drawn from rings in its own frame, so it can tip, turn and squash and still look round; its water is the outline round the surface and the foot. `DemoStage` in `PourStage.tsx` plays a How to play script on the real show: it finds the move between two moments by itself.
- 2026-12-30 · #175 · Dominoes used the loop, clock, bits, words and `hull`. It has no queue: every domino has its own movement, so fast laying has nothing to wait for. New in `dominoArt.ts`: `Eye`, a camera that can rise to straight above and ride along, and `sorted`, which paints leaning solids in the right order by finding a plane that parts each pair. `dominoFall.ts` is the pattern for a chain that must be real: things move only when touched, and the sounds are told by the touch.
- 2026-12-30 · #179 · Balance used the loop, clock, bits, words and `useTilt`, with Keys' trick of a camera that turns about one plane (here the trays). For speed: copy the backdrop at whole pixels and leave it out of any zoom, and paint each coin's numbered side once.
- 2026-12-30 · #177 · Kitchen used the loop, table camera, boxes, ovals, bits and words as they are. It has no scenes to queue: everything on screen follows from the list of started steps and the minute shown, so undo is just another minute. The three stations are drawn by hand in `kitchenShow.ts`.
- 2026-12-30 · #176 · Borders used the loop, clock, table camera, bits, words and `useTilt`. The camera gained `yaw` (turn the table), `zoom`, `near` (sort from back to front when it is turned) and `floorAt` (the spot under a finger). New in `bordersArt.ts`: `outline` and `drawBlock`, squares of layered cake that join into one piece where they belong together. It has no queue: a move made during a scene plays the rest of that scene out at once (`rush`), which is simpler when every scene ends in a known place.
- 2026-12-29 · #174 · Keys used the loop, clock, bits, words and `useTilt`. Its room is a small pinhole camera (`cam` in `keysShow.ts`): moving the eye by `lean` and the pivot by the same amount keeps one plane, the door's face, exactly still, so buttons laid over it stay true while the rest slides. A mouse feeds the same `tilt` as a phone.
- 2026-12-29 · #171 · Digit span uses the loop, the clock and the bits (which now say when they're `busy`). New in `trainArt.ts`: `Lens`, a camera you can move and zoom, and `block`, a box that can head any way, for things that run along a path. When a timing must be exact, give the show the real clock (`now`), because the loop caps a slow frame at 50 ms.
- 2026-12-29 · #173 · Code used the loop, clock, bits and words on a flat scene, with its own eye for `Bits` (a unit is 34 pixels). Depth comes from layers painted once with some room to spare and copied at whole pixels, only the parts that have something on them: that halved the painting time against copying whole layers. New in the kit: `useTilt` (`show/tilt.ts`) hands a show where the player looks from as the phone tilts, with the switch and the iPhone's question taken care of.
- 2026-12-29 · #167 · Robots used the loop, clock, table camera, bits and `slab` as they are, and added `prism` (any footprint, its faces see-through by direction) in `robotArt.ts`. The second game on the table camera; it leans further back than Roll's (0.9) and a robot's face is laid on its front with `lay` and `upright`. Its queue of waiting moves stays in the show too, as in Roll.
- 2026-12-29 · #161 · Pancakes added `disc`, `oval` and `CIRCLE` to `solids.ts`, and a `top` for `drawWords` so words stay in view when a scene is drawn smaller. Its flips don't use the queue in K2: a new one throws whatever is in the air again from where it is, each pancake with its own flight, so there is nothing to wait for.
- 2026-12-28 · #160 · Built inside Roll: the loop, the clock, the table camera, boxes and slabs, bits and words, each with tests in `show/show.test.ts`. The queue of waiting moves stays in the show (`go` in `rollShow.ts`), because each game decides what a waiting move is. `resting` works: with reduced motion a still board isn't repainted.
- 2026-12-28 · `claude/feel-roadmap` · Written from Chaser, Gate Runner, Hex, Boss Battle and Fold as they stand at `4b24a9d`.
- 2026-12-30 · #177 · Route E, solid 3D, built inside Kitchen and kept in `show/solid3d.ts`. One painter serves the whole app and its picture is copied to each canvas, so `useShow`, words and rings work as before.
