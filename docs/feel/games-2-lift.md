# Lift: keep the board, add weight, a cast or an ending

Read [`README.md`](README.md) and [`kit.md`](kit.md) first.

These games have a board that works. Most need one clear thing, not a new stage, and a section here is one pull request of size S or M. The same rules hold: looks go to the lab first, the user picks, the rules don't change, and the [Done when](README.md#done-when) list applies on top of the lines given here. Ideas are proposals and numbers are *proposed*.

**Wave 4:** [Keys](#keys) · [Chime](#chime) · [Make 24](#make-24) · [Code](#code) · [Dots](#dots) · [Pop](#pop) · [Past Me](#past-me) · [Slide](#slide) · [Curtain](#curtain) · [Wrap](#wrap) · [Dollar Game](#dollar-game)
**Wave 5:** [Cipher](#cipher) · [Cryptic](#cryptic) · [Ladder](#ladder) · [Hive](#hive) · [Trace](#trace) · [Fill-in](#fill-in) · [Word square](#word-square) · [Groups](#groups) · [Pi cheats](#pi-cheats) · [Sum Trail](#sum-trail) · [Liars](#liars) · [Loop](#loop) · [Mines](#mines) · [Glow](#glow)

---

## Keys
**Status:** ✅ #174, in Blender ✅ #223 · **Wave:** 4 · **Today:** 11 of 12 · **Route:** C, a flat canvas with one real camera · **Size:** M

**What it is now.** A torchlit hall with a round door at its end, in the *Rooms* look the user picked from three in the lab, with more depth at their ask. The locks sit on the door, each with a bolt and a torch. Open them all and the wheel spins, the door swings away from you, and you walk through, past what was inside, up to the next, still blank door. That door waits: its numbers only show once the player says go.

- **Depth.** Everything is projected from one eye (`cam` in `keysShow.ts`): tiled floor, blocks in the walls, arches, a stone ring round the doorway, a plinth, dust in the air. The eye drifts, leans towards the lock you chose, and follows a tilted phone or a mouse. It turns *round the door's face*, so the locks never move under a finger. Keys fly from your hand to the door, and a wrong pair is thrown back in your face.
- **Two right keys:** in together, half a turn, and the bolt goes at 0.52 s with a freeze and a thud. Its torch lights, and the hall gets brighter with each one.
- **A wrong pair:** jams, rattles and is thrown back out at 0.58 s, while the lock says "11 is too low". One out, and the bolt budges. The sum says the same, so it gives nothing away.
- **A last use** comes out bent. **An open lock or a worn key** gives a dull knock. **Stuck:** a bar slams across the door, and taking the move back lifts it. **Out of hearts:** the wheel spins backwards and every bolt slams in turn.
- **Nobody waits.** The next key may be tapped at once; whatever still plays jumps to its end.
- **Results** sit under the next door: stars, XP and your pairs. A new level, a badge or the daily chest still gets the full results screen.

**In Blender ✅ #223.** A station on the sea bed, picked by the user. The rules and the timing are the flat hall's; the painting is `keysStation.ts` (models from `src/lab/blender/keys.py`), Pi's acting is `keysPi.ts`, after Roll's, and `KeysSea.tsx` puts it on a page with its own sounds. The flat hall is there where 3D can't be shown or comes late.

| Moment | Now | Deep sea | Pi |
| --- | --- | --- | --- |
| The place | A torchlit hall | A station on the sea bed, darker with every room | Somersaults in; goes to the deck or up on the crate, whichever side your lock is on |
| Hiding the numbers | Tags turn over | Keys on a panel turn face down | Learns them too, eyes along the rows |
| How often a key works | Two dots | Two teeth, one gone with each use | |
| A right pair | Bolt and torch | Clamp slides off, lamp comes on | Leaps up, bashes the clamp, flips down by the next lock |
| Too high | Words | The bead runs past the notch and the lock jets water | Is spun round by it, sees stars, glares at the lock |
| Too low | Words | The bead stops short and the lock only dribbles | Jumps, then thinks (one out: winces) |
| Stuck | A bar | A striped bar, Ip giggling at the window | Hangs off the bar trying to shift it, then stamps and sulks |
| The door | Swings away, walk through | Hatch swings, one room deeper | Rides the wheel round, flips off it, runs in ahead, turns round and dances by your stars |
| Waiting | Pi looks about | Fish, then jellyfish | Mops, blows bubbles, knocks and listens, waves at the fish, yawns |

**Files.** `keysShow.ts` (the show), `keysArt.ts` (keys, wheel, the door that turns, what's inside), `KeysStage.tsx`, `KeysPieces.tsx` (tags), `Keys.tsx`. The tags turn over and never do anything else: remembering where each one is *is* the game.

**Must not give anything away.** Pi looks at the lock the player chose, never at a key, and nothing differs between a right and a wrong pair until both are in the lock. A test pins this.

**Ideas left.** The other two looks, *Big vault* (a steel door that swings towards you) and *Muncher* (the door is somebody, the locks are his teeth), are playable in the lab at `0973f8b`. More things to find inside. A bonus for rooms in a row, which would be a rule change.

---

## Chime
**Status:** ✅ #180 · **Wave:** 4 · **Was:** 4 of 12 · **Now:** 10 of 12 by the builder's own count · **Route:** D · **Size:** M

**What it was.** Pi plays a short groove and you tap it back on the beat. A dark blue dial with a gold hand going round, and a row of plain bells. The sound was the game and it was good. The picture was a chart of it.

**The setting.** Bells hang from a beam under the roof of a tower, over its clock, which is the wheel. Behind them a village and a sky: a light day in the light theme, a warm evening in the dark one, and no dark blue. Each bell has a face and something of its own (a bow, a sprig, glasses, a bobble hat, a daisy). Picked by the user from three lab looks.

**The faces are soft on purpose.** The lab's bells had white eyes, brows and teeth, and the user found that they looked scared. Now: round dark shiny eyes, low and wide apart, small mouths, blush, and light colours inside the bells. Nobody looks startled, not even over a slip.

| Moment | What happens |
|---|---|
| Before you start | Bells asleep, snoring; birds on the roof |
| A big beat, a small beat | The birds hop to it, and the wheel's mark lights |
| Pi's note | The bell leans back 0.27 s ahead, is right over on the note, and rings go out from its mouth |
| Your tap | The bell is over in 45 ms |
| A note locks | A spark flies to its place on the wheel, the bell nods, and swings there by itself from then on; a window lights in the village |
| Too early | Tips left, looking about. On the wheel an orange arrow runs forward from where you tapped to the mark |
| Too late | Sags right, yawning. A blue arrow runs back to the mark |
| No note there, wrong bell | A dead clunk and a shy face; a shake of the head and "not me!" |
| Your loops go by | The sun sinks, all the way down by the end of the third |
| Last note in | The sun comes back up, the tower rocks through the lap, birds leave, a last chord on all the bells. Three stars: a high bell on top, and stars |
| Out of loops | They drop off to sleep one after another, and the missed notes show pale on the wheel |

**Must not give anything away.** The show never holds the groove. It is told about a note only while Pi plays it or once you have locked it, so while you play, two grooves with the same locked notes are the same picture (`chimeShow.test.ts`).

**The clock.** `src/lib/beat.ts` books sounds ahead on the audio clock and tells the picture what is being heard now, with the speaker's own delay taken off. Taps are judged on that same time, from when the finger came down. If the audio stops, time goes on. A right first tap that lands just before your turn begins now locks, where it only rang before; a wrong one there still costs nothing. Otherwise the rules, stars and XP are as they were.

**It reads with the sound off.** A script that saw only the painted frames wrote down Pi's groove right in 48 of 48 grooves, and in 30 of 30 with reduced motion, where a bell leans and holds for a moment instead of swinging.

**Not known.** Nobody has seen it on a phone or heard its new sounds. Painting takes about 6 ms a frame at 540 px without a graphics chip.

**Ideas left.** The other two looks, *Music machine* (the wheel turns, and its pegs pull the bells' ropes) and *Bell ringers* (Chaser's sweets on the ropes, lifted off the floor by their bells), are playable in the lab at `2fc3de0`.

---

## Make 24
**Status:** ✅ #196 · **Wave:** 4 · **Was:** 2 of 12, now 10 · **Route:** D · **Size:** M

**Today.** Four number tiles, a row of signs, and a line of text with the sum you've built (`ExprBox`, `ValueLine` in `TargetPieces.tsx`). Three sounds. The most screen-like of all the puzzles.

**Idea: numbers you squash together.** Drag one number onto another, pick a sign, and the two smash into one new number. 8 and 3 become 24 with a thump. Four things become three, two, one. The last one goes on Pi's scale: 24 rings the bell, 23 is so close that Pi winces.

- **Merge:** they fly in, 85 ms freeze, squash, the answer pops up bigger than either.
- **A fraction:** the ball comes out with a slice missing. It's allowed, and in a fraction trap it's the whole trick.
- **Undo:** it splits back in two.

**Built** as a baker's table in 3D, which the user picked from three lab looks (that, a flat board under Pi's scale, and today's):

| Moment | Before | Now |
|---|---|---|
| Pick up a number | It goes into the line of text | The lump stretches and follows your finger; the one below it gives |
| Two together | A sign is typed between them | They lean on each other and every way to join them is a button, with no answers shown |
| Join | The text gets longer | They melt into one, and a stamp presses the answer in. More numbers, more dough, more golden |
| Undo | One character goes | They spring apart |
| 24 | "= 24" turns green | The lights go down, it crouches and somersaults onto the scale and lands with all its weight. The needle locks, the bell strikes three times, and on each strike the golden 24 leaps in front of beams of light |
| Any other last number | "= 13" | A small hop onto the scale, and the needle swings to where it is |
| 23 | "= 23" | The needle stops a hair short and Pi winces |
| Waiting | Nothing | Pi looks about. It never hints whether 24 is still in reach |

**This changed how you play,** from writing one long sum to joining two at a time, with the user's yes. Any sum of four numbers can be made either way, so nothing about the hands, XP or streaks changed. The sum still goes to the same exact evaluator.

**Files.** `src/lib/targetHand.ts` (a hand, and typing), `targetShow.ts` (the 3D table), `TargetTable.tsx` (the page's table, 3D or flat, with keys), `TargetPieces.tsx` (the flat pieces, also used by How to play), `src/lab/blender/dough.py` (the models). `src/lib/target.ts` untouched.

**Still to do.** Play it on a real phone, and listen to it: nobody has done either yet.

---

## Code
**Status:** ✅ #173 · **Wave:** 4 · **Today:** 10 of 12 · **Route:** A, a flat stage in layers under a camera that moves · **Size:** M

**What it is.** The code opens a door in the owls' own tree. The dials are barrels in its lock, the owls sit on one branch above it, and somebody lives behind it.

| Moment | Before | Now |
|---|---|---|
| A new code | The cards are there | The owls drop onto the branch one after another, and it bounces |
| Turn a dial | The digit slides, tap or − and + only | The barrel rolls with a click for each digit, and cogs under the plate turn with it. Swipe it, throw it, tap it or use the arrow keys. It always stops on a digit |
| A dial moves | The owls glance up | They look down at that barrel, and that is all they do |
| **Ask** | The card's owl leans, 0.52 s, other owls blocked | It flies out towards you and down onto the door, the barrels its topic is about light up, it looks along them, and nods or shakes at 0.56 s. Then it flies home, and its name plate keeps the ✓ or ✗ while that code is on |
| Ask while one is answering | Nothing | It waits its turn and hurries the one before |
| The same question twice | Rolls its eyes | The same, from the branch, with no flight |
| **A wrong try** | The dials shake | The ring stops dead with a clank and a freeze, the whole tree shakes, leaves fall and the toadstools jump. Everyone gasps, and the owl whose rule says no lands on the ring, puffed up |
| A hint names an owl | It waves | It waves, and its name plate and its row turn gold |
| **Open** | Six owls flap on their cards | The barrels light up in turn, the bolt goes, the door swings out past you and the camera moves in. The code goes up over the doorway, whoever lives there comes up out of the nest, and the owls fly once round the tree, small behind it and big in front |
| **Full marks** | The same | It jumps for joy with a spin, two poppers go off, and a wave runs along the branch and back. 4.3 s, and a tap goes straight to the stars |
| Waiting | Blinks, and one dozes after 12 s | They glance at each other, tilt, shuffle, stretch, yawn, turn a head all the way round, and one dozes. Now and then somebody knocks from inside, and two eyes look out of the slot |

**What an owl may never give away.** The show isn't told the secret or the real rules, only one answer at a time. Each of these has a test in `owlShow.test.ts`:

- Where an owl looks comes from its public topic (`cares`).
- A yes and a no are the same picture, frame by frame, until the nod.
- Turning a dial, right code or not, moves nothing but eyes.
- On a wrong try, only the owl that `whoSaysNo` names gives itself away.
- Who lives there isn't picked until the door opens, and the eyes in the slot are the same for everyone.

**Where the depth comes from,** asked for by the user after the lab ("How can we make it more 3d"): five layers that slide against each other as the camera leans (the wood, the leaves and grass, the trunk, the branch, leaves right in front of you), owls that grow as they come nearer, one light with a shadow on the tree for each owl, a trunk that is round, a plate that stands out, and a room whose back wall is really farther off. **The door is where the camera turns, so the barrels never move under a finger**, and the digits always face you.

**Tilt.** The user tried each part of the depth in the lab (`/lab/code-depth`, at `fb89d80`: off, as it is, extra) and picked the depth as it is, plus the phone's tilt. Tilting looks round the tree (`useTilt` in `show/tilt.ts`, the sums in `src/lib/tilt.ts`). It starts on where nobody has to be asked, and an iPhone asks after a tap on **Tilt to look round**. A tap turns it off, and that is remembered. With reduced motion there is none.

**Files.** `owlArt.ts` (the owls and everything drawn), `owlShow.ts` with tests, `CodeStage.tsx` (the buttons over it and the sounds), `CodePieces.tsx` (one row for each owl). The How to play runs the same show. `src/lib/code.ts` untouched.

**Left as ideas.** Two other locks from the lab (at `1024b6d`): **Padlock**, hanging on the branch by its bow and dropping off, and **Swing**, a long lock on two ropes that all the owls ride. A book of who you've met behind the door.

---

## Dots
**Status:** ✅ #181 · **Wave:** 4 · **Today:** 10 of 12 · **Route:** A: one flat canvas with real buttons over the cards · **Size:** M

**What it is now.** A glass lantern on a branch, in the *Fireflies* look the user picked from three in the lab, over the meadow the cards lie on. It has a room for every colour. A card's colours fly up as fireflies; one waits in its room, and when a second one of that colour comes they hold hands and fly out. Whoever is still in is odd. The note asked for a cut gem that wants to be clear, and its moments are all here: only what fills it has changed, because *they leave together* explains two that cancel without a word.

| Moment | Before | Now |
|---|---|---|
| A new deck | Tiles popped in | The lantern comes down on its rope and the cards drop onto the grass |
| Pick a card | It lifted and tilted, wedges popped on | It stays where it is and goes pale. Its fireflies are in the lantern 0.17 s later, 0.04 s apart, and fly under the other cards |
| Two of a colour | A burst | A crack of light in that room, and the two fly round the lantern and off, a heart over them. The others wave |
| One colour left | Nothing | It waves for company and hums. Only from two cards on |
| Take a card back | A shake | The light flies back down, and whoever sat on the branch leaves |
| A group | The prism turned flat | All the light leaves white over the meadow, the lantern turns right round, the used cards sink and the new ones drop in |
| Groups in a row | A number | A couple on the branch for each, up to nine. They hop at the next one |
| The deck runs out | A banner over the prism | Evening falls, and the last group lies in the lantern's light |
| **The deck is clear** | A burst | Everybody dances: a big heart on the meadow if no hint was taken, a ring round the lantern if one was. A tap skips it. The clock stopped, and the result was saved, when the last group went |
| Waiting | Nothing | They look about, blink and hop, never looking at a card. Hills and clouds slide behind as it leans after the finger, the mouse or the tilted phone |

**Read at a glance, and not only by colour.** Every colour has a shape: red heart, orange triangle, yellow star, green square, blue drop, purple moon. It also keeps its place, the same wedge on the card and in the lantern, and the furthest lean leaves more than a third of half a wedge to spare. Renders in grey and as somebody without red and green sees it were looked at by the builder, and the rooms can be told apart in both.

**It's a race, so nothing waits.** The show turns a room over when a firefly lands in it. Turning over is the same sum the rules do, so however many are in the air, the lantern ends up showing exactly the odd colours. A card can be tapped in every frame it can be seen. After a group all the new cards can be tapped within 0.45 s; before, no tap was taken for 0.30 s.

**Must not give anything away.** `DotsShow` is told what a tap did and nothing about groups. One colour left hums whether or not a card on the table would finish it. A test makes the same picks beside other cards and compares everything on show but the cards, frame for frame.

**Drawing** takes 6.6 ms a frame at 540 pixels on a server with a full branch, a little over the guide of 6. **Not seen on a phone, and nobody has listened yet.**

**Files.** `dotsShow.ts` with tests (what happens), `dotsArt.ts` (drawing), `DotsStage.tsx` (canvas, buttons, sounds, tilt), `Prism.tsx` (the colours, their shapes, a card as SVG), `DotsPieces.tsx`. How to play runs the same show. `src/lib/dots.ts` untouched.

**Ideas left.** The two other looks are playable in the lab at `7a1de10`: *Cut gem*, a brilliant cut with splinters of light and a crystal on its rim for each group in a row, and *With a face*, a gem who holds on to the rope and giggles.

---

## Pop
**Status:** ✅ #182 · **Wave:** 4 · **Today:** 10 of 12 · **Route:** D: a flat canvas you look into, with a camera that leans · **Size:** M

**What it is now.** A big tank with a small sea creature in every bubble, in the *Big tank* look the user picked from three in the lab. Ten kinds in seven colours, with their own eyes, mouths and hats. Whoever you let out joins a shoal that swims a ring behind a stone arch and in front of it. Sunny green water in the light theme, lantern light in the dark one, never dark blue. Tilt the phone, or move the mouse, to look round.

| Moment | Before | Now |
|---|---|---|
| A bubble comes up | A disc sprang in | A creature in a wobbling bubble holds the number on a cream plate, and a shine slides round the glass. Same path, speed and sway |
| Waiting | It swayed | They blink, glance, wave and turn, whoever they are. When one bubble pops, all the others look |
| **A right one** | It swelled and faded, six dots | A ring and drops, a happy turn, and off to the shoal, which grows through the run |
| **A wrong one** | It dimmed, with the reason under it | A dull thud. It sulks under a sign with the reason, then leaves in a huff |
| A right one gets away | A chip at the top | Once it is out, it presses its face to the top from outside, with the reason |
| A clean wave | A chip | The chip, and the shoal comes round past your nose |
| Out of hearts | The rest shrank, results after 1 s | The light goes and the last bubbles sink, results after 1.7 s. A tap skips it |
| A tap on plain water | Nothing | A ripple, and everybody looks |

**What nobody in a bubble may give away.** The tank is never told which bubbles fit: `Riser` in `popShow.ts` has no such field, and who is in a bubble comes from the tank's own dice. A test plays 800 runs and checks that no kind, colour, face, hat or habit goes with being right. The far bubbles are plain dots, never a number.

**As easy to read as before.** Numbers are a touch bigger (25 px against 24 for two digits) and always dark on cream, 14 to 1 in contrast against 6 to 11 on the coloured discs. Whatever isn't a bubble you can still pop is drawn behind the ones you can: on 672 numbers read off rendered frames, none was covered.

**Drawing.** With ten bubbles up, the most the rules allow, and a full shoal, about 7 ms a frame in an offscreen render at a phone's width, 11 to 12 ms at double sharpness. That is over the kit's 6. When frames come late for a while, the tank draws fewer of the shoal, never fewer bubbles. **Not seen on a phone yet, and nobody has heard it.**

**Files.** `popShow.ts` with tests (what happens), `popArt.ts` (the creatures), `popTank.ts` (the tank), `PopStage.tsx` (canvas, taps, sounds, tilt, the start screen's tank). How to play runs the same show. `src/lib/pop.ts` and `popHowto.ts` untouched.

**Ideas left.** Two other looks are playable in the lab at `a0c4aa9`: *Lagoon*, a flat sunny tank, and *Balloons*, no glass, everyone puffed up and whizzing off when popped.

---

## Past Me
**Status:** ✅ #208 · **Wave:** 4 · **Today:** 11 of 12 · **Route:** A, the table camera · **Size:** M

**Today.** A film set seen from above (`FilmSet`, `Actor`, `Crate`, `FilmStrips` in `PastMePieces.tsx`). A door is open only while somebody stands on its pad, so you walk to the pad, start another take, and your earlier self holds it for you in sepia. A lovely idea, well done, on a flat plan.

**Idea: a model stage.** Chaser's camera over the same set: crates with height, doors that sink into the floor, pads that go down under your weight. Past selves flicker like old film. Lamps on stands round the edge.

- **Next take:** the clapperboard snaps in front of everything, and the rewind runs with the whole set going backwards: doors rising and falling, dust going back into the ground. This moment makes the game make sense, so it should be the best one.
- **Through a door someone is holding for you:** the two of you nod.
- **A door shuts because its helper left:** it thuds, and whoever's behind it knocks.
- **Out:** the plan plays back with everyone together, as now, from a camera that comes down and follows.

**Files.** `pastMeGarden.ts`, `pastMePlace.ts`, `PastMeStage.tsx`, `pastmeTalk.ts`. `src/lib/pastme.ts` untouched, and the film strips stay as they are. **Done when** you can always tell who is *you now*, and no crate hides a pad.

**Built:** Footprints, picked by the user over Clockwork. The past selves became proper snowmen, so you can always tell which one is you, and they talk to you. A step in the middle of a rewind counts as the new take's first.

| | Footprints | Clockwork |
|---|---|---|
| **Place** | A snowy garden | The top of a giant clock |
| **Light** | Pink dusk, and a lantern in every hand | Low golden sun with long shadows |
| **Material** | Snow and ice | Brass gears and enamel |
| **Camera** | Straight on, from high up | From high up, turned a little |
| **Colours** | Lilac, white, lantern amber | Teal, cream, gold |

| Moment | Before | Footprints and Clockwork |
|---|---|---|
| A step | Slides over | Walks with a small hop. Snow: footprints stay. Clock: the hand and every gear move one turn |
| Into a wall | A bump sound | Leans into it and springs back |
| A shut door | It rattles | It rattles and you jump back |
| On a pad | The pad drops a little | The pad sinks and glows, and lights run to its door |
| The door shuts | It slides up | It comes up and thuds |
| Through a door held for you | Nothing | The one who holds it waves |
| Next take | Stripes over the board | Everybody walks backwards. Snow falls upwards and the footprints fill in, or the hand and the gears turn back |
| Out | A burst | The whole plan again with everyone together, then they all cheer in full colour |
| Can't be done | Colour spreads | The same, square by square, and the stuck pad and its door are ringed |

---

## Slide
**Status:** ✅ #195 · **Wave:** 4 · **Today:** 10 of 12 (was 4) · **Route:** D · **Size:** S

**Before.** Springy tiles and a gap (`Tile`, `Gap`, `LastTile` in `SlidePieces.tsx`). A whole line follows your finger, finished rows shine, the last tile drops in at the end. Five sounds. Nobody around.

**Idea: heavy wooden blocks in a tray.** Each has thickness, and slides with a scrape and a *tock* against its neighbour. Push a line and they knock on one after another instead of moving as one. The gap is a hole with someone in it, peeping out, who ducks when a tile comes and pops up in the new one.

- **A tile is home (Numbers):** it sinks a hair, flush with the tray. In Maths mode it must not, since that would give its value away.
- **A finished row:** a deeper *tock* right along it.
- **Solved:** the last tile drops in and the peeper, out of holes, climbs out on top.

**Built: the toy tray,** picked by the user from three playable looks (the others were a bakery and a music box, in #195's first commit).

| Moment | What happens |
|---|---|
| A new shuffle | The blocks drop into the tray, and Pi comes up in the gap |
| A tapped row | The front block shoots off, the rest follow and knock into it in turn, about 40 ms apart: a row of three sounds like three |
| A dragged row | It follows your finger, each block pushed by the one behind. Let go too early and it springs back |
| The gap | Pi ducks when a block comes and pops up in the new one. A poke makes it giggle |
| A block that can't move | It shakes its head, and Pi winces |
| A block is home | It sinks a hair with a low tock and a note that climbs as the board comes together. **Never in Maths mode while values are hidden** |
| A finished row | Hops along it with a deep tock |
| Solved | A wave of hops, the star block drops in, Pi climbs on top in a crown. A tap skips it |
| New best | The wave runs again, faster |

**Files.** `slideShow.ts`, `SlideTray.tsx`, `slidePrint.ts`, `SlideFlat.tsx`, `SlidePieces.tsx`. **Goes well with** [`slide-4`](../hooks/slide.md), other goals. **Done when** a line of three pushed together sounds like three blocks.

---

## Curtain
**Status:** ✅ #203 · **Wave:** 4 · **Today:** 10 of 12 · **Route:** C · **Size:** S

**Today.** You study a row of cards, they turn face down, Pi the magician does a trick on them, and you sort the row blind. The cards turn in 3D and fly in arcs, with a spotlight, a drum hit for each move and a drumroll at the reveal (`CardRow`, `Spotlight`, `TrickBanner`, `Magician` in `CurtainPieces.tsx`). It's the closest of this group. What it doesn't have is a curtain.

**Idea: a small theatre.** Red cloth either side that really hangs and sways, opens on a new row and drops at the end. Footlights along the bottom, and a row of heads in front who lean to see.

- **Hide:** the house lights go down with the cards.
- **The reveal:** the drumroll stops, a beat of silence, *then* the first card turns. The silence is the new part.
- **Sorted:** the audience stands up, hats in the air, and Pi hands you the wand.
- **Not sorted:** a gasp along the row at the first wrong card, and the curtain drops half way with Pi looking round it.

**Who does the trick:** Ip, not Pi (the user, 31 December 2026: it's the one setting the challenge). Pi watches with you and gives nothing away before the reveal.

**Built:** Front row, picked by the user over a paper shadow play (its models are still in `curtain.py`). They asked for both of them to talk, so Ip and Pi have lines for every moment (`src/lib/curtainTalk.ts`), never told the row. With 3 stars Ip's hat flies to Pi.

| Moment | Today | Front row | Shadow play |
|---|---|---|---|
| New row | Cards slide in | The curtain opens on it | The lantern goes out, then lights the next row |
| Hide | Cards turn, a dark layer comes down | The house lights go down as they turn | A flap shuts the light out of each number |
| Ip's trick | A soft oval of light, a banner | One spotlight finds the cards, Ip's wand dips | The lantern moves behind them |
| Your move | Arcs | The one that goes furthest goes over the top | The same, on sticks |
| Reveal | Drumroll, then the cards | Drumroll, a beat of silence, then the light goes from card to card | The same silence, then the numbers light up |
| Sorted | Mint, a hop | House lights up, the audience jumps, hats fly, Pi flies up to cheer and Ip has a tantrum | Day breaks, and the paper turns to colour |
| Not sorted | Coral, a shake | The light goes to the first wrong card, the curtain sinks in a little, and Ip gloats | The lantern burns red |

**Files.** `curtainTheatre.ts`, `CurtainStage.tsx`, `curtainTalk.ts`, `Curtain.tsx`. **Don't** let the audience react to your moves before the reveal, or they'd be a hint. Cards must still be easy to follow, so nothing passes in front of them. **Done when** a second row starts as quickly as today.

---

## Wrap
**Status:** ✅ #217 · **Wave:** 4 · **Today:** 6 of 12 · **Route:** D · **Size:** S

**Today.** You slide whole rows and columns to bring gumdrop families home, and whoever goes off one edge comes back at the other. The cast (`Gum`, `FAMILY` in `WrapPieces.tsx`) is strong, with voices and lines. The board they ride on is flat, so the way round has to be taken on trust.

**Idea: belts that roll.** Each row and column is a conveyor belt over rollers at its ends. Move it and what goes off one side is *seen* going round underneath and coming up at the other. The rule of the game becomes something you watch.

- **A slide:** the gums on it lean back, then forward, by how fast you pulled.
- **One goes round the edge:** its "Wheee!" goes muffled underneath, and it pops out dizzy.
- **A family is home:** its belt locks with a clunk and they sit down.

**Its moments,** before and in the lab looks.

| Moment | Before | In the lab |
|---|---|---|
| An arrow or a drag | The line slides | Jelly: the line turns into a lime belt and its rollers spin. Burrows: everybody hops a square |
| Somebody goes round | Cut off at one edge and drawn at the other | Jelly: round the roller and back upside down under the glass. Burrows: down a burrow, and a bump under the sand lifts everybody it passes |
| A tap in the middle of a move | Ignored until the move ends | Kept: the board changes at once and the picture catches up |
| Somebody gets home | A smile, a hop | The same, and a ring lights or a flower opens |
| A family is home | A shine, a hop one after another | They hop one after another, with a burst and their line |
| Waiting | Blinks, yawns, a lost one wonders aloud | Blinks and breathing so far. The rest comes over when it is built |
| Solved over par | The same hop for everybody | A hop for everybody |
| Solved in par | The same | Higher hops, and bursts that go on for two seconds |
| A wrong "can't be done" | The board shakes | The same, and everybody and Pi pull a face |
| A right one | Arrows drawn between places | The same arrows, drawn through the scene |

**Files.** `wrapRun.ts` (what happens), `wrapPlace.ts`, `wrapBurrows.ts`, `WrapStage.tsx`, `Wrap.tsx`. `src/lib/wrap.ts` untouched. **Done when** the How to play's first step can lose its sentence about the edges and still make sense.

**Built:** the burrows, picked by the user over the jelly works. How to play's first step lost its sentence about the edges, and its still picture (reduced motion) is caught as somebody pops up. The flat board stayed for where 3D can't be shown; there the way round is still cut off at the edge.

---

## Dollar Game

**Status:** ✅ #214 · **Wave:** 4 · **Today:** 7 of 12 · **Route:** D · **Size:** M

**Today.** Seven well-drawn characters (`Dweller`, `CAST` in `DollarPieces.tsx`) and coins that fly between them (`CoinFlight`) on an empty background.

**Idea: a village.** Each has a house, and the lines between them are paths. Out of debt, the window lights up and smoke comes from the chimney. In debt, it's dark and there's a patch on the roof. Coins roll along the paths and clink on arrival.

- **Giving:** a little dip for each coin that leaves. You feel being generous cost something.
- **Someone comes out of debt:** the door opens, light on the path, the neighbours turn to look.
- **Everyone is:** dusk falls, every window is lit, and they come out and dance.

**Files.** `dollarVillage.ts` (what happens), `dollarBook.ts`, `dollarDrawn.ts`, `DollarStage.tsx`, `Dollar.tsx`. `src/lib/dollar.ts` untouched. **Keep** the graph plain to see: houses are small and paths clear. **Goes well with** the fix to the top rung in the research Doc. **Done when** the state of the village can be read without a number on the easy boards.

**Built:** the pop-up book, picked by the user over a clay canyon and a drawn meadow. The drawn one stayed as the flat village for where 3D can't be shown. A house that stands up or sinks into the page says who owes before you look at a roof. The boards are as they were: the fix to the top rung wasn't asked for.

| | Clay canyon | Pop-up book | Drawn |
|---|---|---|---|
| **Place** | A village on a warm canyon floor, cacti and layered rock round it | An open pop-up book on a teal blanket | A bright meadow |
| **Light** | Low honey sun, then ember dusk with a lamp in every house | A small reading lamp from the front, then light from inside the paper houses | None. Flat colour |
| **Material** | Fired clay, like candle houses | Cut card with a white edge | Drawn, as the villagers are today |
| **Camera** | High over the village | Lower, looking across the page | Straight above |
| **Colours** | Terracotta, sand, sage | Cream, coral, teal | Mint and today's seven |
| **Costs** | Most work. 213 KB, plus the 188 KB Pi already in the app | 142 KB, plus the same Pi | Least work, nothing to download, no depth and no tilt |

| Moment | Before | In the village |
|---|---|---|
| What someone has | A number on a disc | Coins lying at their door, one for each dollar |
| What someone owes | A red number | A dark house with one patch on the roof for each dollar. In the book the house sinks too |
| Giving | Coins fly across | The giver dips once for each coin, and the coins roll down the paths |
| A wrong "Can't be done" | A line of text | They all shake their heads too |
| Left alone | Blinks, and a line about a debt | Glances, yawns, stretches and hops, and now and then a line about a debt |
| A coin lands | It fades | It clinks and joins the row, or pulls one patch off the roof |
| Out of debt | The face changes | The window lights, the chimney smokes, the door swings open, the light reaches the path and the neighbours turn to look |
| Into debt | The face changes | The lamp goes out, the smoke stops, a patch slaps on |
| Everyone is | Confetti | Dusk falls, every door opens and they come out and dance in a ring. Three stars: lights along every path |
| Can't be done | A sum in words | All the coins and patches come down in two rows and pair off. The patches left over are why |

**Found on the way.** A villager's hat hid the patches behind it, so the roof fills from the far side and every patch was checked for being seen. Somebody cut from card vanishes when they turn side on, so in the book they only half turn to look and their eyes do the rest. With the numbers hidden, 12 easy boards were read from pictures alone: 65 of 66 amounts were right, and the one miss was a coin under a name, which has moved. Nobody has felt this on a phone, measured its speed or heard its sounds yet.

---

## Cipher
**Status:** 💡 · **Wave:** 5 · **Today:** 5 of 12 · **Route:** C for tiles, D for the rest · **Size:** S

**Today.** A saying with its letters swapped. Name one and every copy turns over in 3D, a note higher each (`FlipTile`), and there's a count chart (`FreqChart` in `CipherPieces.tsx`). The solving is as it should be. Nobody is waiting for the message.

**Idea: someone who needs it read.** A bottle has washed up with the saying in it. A small sailor sits on the corner and tries to read out what's showing so far, mumbling through the letters that aren't filled in.

- **A word has all its letters:** the sailor reads that word out, right or not. "Tge?" is funny, and it's fair, because you can see it too.
- **The whole board is full but wrong:** the sailor reads it out and looks at you.
- **Cracked:** the sailor stands up and reads the saying properly, word by word, each word lifting as it's said.

**Don't** tilt the tiles or let the sailor know whether a letter is *right*. **Files.** `CipherPieces.tsx`, `Cipher.tsx`. **Done when** the last letter feels like the end of something.

---

## Cryptic
**Status:** 💡 · **Wave:** 5 · **Today:** 3 of 12 · **Route:** D · **Size:** M

**Today.** You sort a clue's words into three slots (the meaning, the signal, the letters), then do the wordplay. `Machine` in `CrypticPieces.tsx` calls itself a machine and is a card with a small gear in the corner.

**Idea: make it the machine it says it is.** Words drop into funnels. The signal pulls a lever, and the lever decides which part runs. The game has three kinds of clue, so it needs three working parts, and watching one work is the lesson:

- **Mix:** a drum spins and the letters tumble out in a new order.
- **Flip:** they ride round a loop of track and come back the other way.
- **Hidden:** the words go flat along a belt with the gaps closed up, and a window slides along until it stops over the answer.

A slip makes it cough and hand the word back. When it's right, the chute delivers the answer, and a light goes on at the meaning end too, because the answer has to fit both.

**Files.** `CrypticPieces.tsx`, `Cryptic.tsx`. The player still does the wordplay by hand: the machine runs it *after*, as now. Letters are large, upright and still when they've landed. **Done when** a beginner can say what "Mix" does after watching one.

---

## Ladder
**Status:** ✅ #213 · **Wave:** 5 · **Was:** 6 of 12, **now** 9 (a guess from the code, nobody has played it yet) · **Route:** D · **Size:** M

**What it is now.** Built straight from the note below, on top of #127 (one phone screen), in `SkyScene`, `SnapRung` and `GoalFlag` in `LadderPieces.tsx`. A rung slots in with a wooden knock (`rungKnock`, a little higher each rung) and Pi hauls itself up onto it: a reach, a pull, a squash on landing. Undo drops it back. Behind the ladder is one tall strip of sky in six bands, grass, roof tops, clouds, high sky, stars and night, and it sinks a band per leg of the relay and a little per rung (`skyDepth` in `src/lib/ladder.ts`, at most half a band, so a leg's band is never reached early). A new board's sky starts where the last one stopped and glides on, so a handoff feels like going up a floor. A word that isn't in the list snaps a plank in two that falls away (`rungSnap`), and Pi swings from the rung below by one hand; other mistakes keep the old bump. A letter that now matches the goal makes the same letter in the goal row pop mint for a moment. On the goal, Pi's flag bounces into the goal row (`flagPlant`), and when the ladder is taller than the view, it runs down to the start and back up while the rungs light bottom to top.

**Careful, kept.** The sky only knows the leg and how many rungs you've climbed, and the snap and the echo only say what the old shake and mint already said, so nothing shows whether a step was on a shortest way until the look back after the leg. The page is still one screen: only the rungs scroll, so ten rungs still fit. The ghost goal row got a see-through card so it reads over the stars. With reduced motion the sky jumps, Pi doesn't haul or swing, the planks fade and the flag just appears. Nobody has seen or heard it in a browser yet.

**Was.** Split-flap letters (`LetterTile` in `LadderPieces.tsx`) that clack over, rungs that spring in above the last with Pi beside the newest, the goal as a ghost row on top, and finished legs that fold into a tower. The parts of a climb are all here. The height isn't: it's a list that grows.

**Idea: feel the height.** Each word slots in with a knock and Pi hauls itself up onto it. The scene behind sinks as you rise: grass, roof tops, clouds, stars, one step of it for each leg of the relay.

- **Not a word:** the rung snaps, Pi grabs the one below and hangs by one hand.
- **A letter that now matches the goal:** the same letter up in the ghost row answers it.
- **There:** Pi plants a flag, and the view goes down the whole ladder and back up.

**Files.** `LadderPieces.tsx`, `Ladder.tsx`. **Don't** show whether a step was on a shortest way until the end. **Done when** ten rungs still fit, because the camera moves and the page doesn't.

---

## Hive
**Status:** ✅ #211 · **Wave:** 5 · **Was:** 5 of 12, **now** 10 (a guess from the code, nobody has played it yet) · **Route:** D · **Size:** M

**What it is now.** A round bee and a meadow, built straight from the note below (`BeeLayer` and `Meadow` in `HivePieces.tsx`, the plan in `src/lib/hiveMeadow.ts`). The bee flies to each letter as you type it and hovers on its corner, a dotted gold trail joins the letters of the word so far, and it picks up one grain of pollen a letter (up to six, three a leg). The meadow is a strip of hills under the buttons with four rows, smaller further back, and 56 places, shuffled by the board so flowers come up all over. A found word takes the next place and never moves.

- **A word that scores:** the bee carries it down (the word hangs under it) and it comes up as a flower as the bee gets there, with a soft pop that's higher for a longer word (`hiveBloom`). The stem is 14 for four letters and 4 longer a letter, up to eight; the colour is the old chip's (lime, mint, sky, pink). The word shows over its flower for a moment.
- **All seven letters:** the bee flies to it and does a waggle dance over a sunflower, the tallest flower, with the old spin, scale and confetti.
- **A bonus word:** a little white daisy, low down.
- **Already found:** the bee flies to that flower and points down at it with a front leg; the flower wiggles and its word shows.
- **Not a word, too short, or a letter that isn't there:** the pollen falls off its legs, a few grains ticking down (`hivePollen`).
- **No middle letter:** it turns to look back at the middle and shakes its head, still holding its pollen.

**Keep.** The meadow is a button: tap it for the list of words, newest first, bonus words after them in lilac. A word also shows as a tooltip on its flower. The end screen shows the meadow again, every flower coming up in turn, above the full list by ending.

**Careful, kept.** The bee only follows the game. Its place is a spring that chases the last letter, so typing never waits for it and a new letter sends it straight back up mid-flight; planting, dancing and pointing never hold a key or a tap back. `beeMode` reads only the word being typed and what Enter said. 40 words fill under three quarters of the places, back rows draw smaller and first, and places in a row stay at least half a step apart, so a Hard board is a meadow and not a pile (`hiveMeadow.test.ts`). With reduced motion the bee jumps, its wings are still, there's no dance or falling pollen, and flowers appear without growing. How to play shows the meadow in place of the chips; the bee isn't in it. Trace still uses the chip `Garden`.

**Not seen in a browser by the builder, and nobody has listened to the new sounds** (`hiveBloom`, `hivePollen`). A throwaway test in a simulated page (jsdom, not committed) typed a whole board with the sound off: the flowers, the list and the end-screen meadow drew, and the bee and its trail were there, but nobody has seen how any of it looks or moves.

**Was.** A flower of seven letters (`Flower`), a `Meter`, and a `Garden` in `HivePieces.tsx` which is a list of coloured chips with words in them.

**Idea: a bee, and a garden that is one.** A round bee flies from letter to letter as you spell, trailing a dotted line, with pollen on its legs. A found word is carried down and planted. It comes up as a flower, taller for a longer word. By the end there's a meadow only you could have made.

- **All seven letters used:** the bee does its dance, and a sunflower comes up.
- **Already found:** the bee flies to that flower and points at it.
- **Not a word:** the pollen falls off. Without the middle letter, the bee looks back at the middle.

**Keep** the list of words, a tap away or on the flowers, since players look back at it. **Goes well with** [`hive-1`](../hooks/hive.md), the daily hive. **Files.** `HivePieces.tsx`, `Hive.tsx`. **Done when** 40 words still make a picture and not a crowd, and fast typing never waits for the bee.

---

## Trace
**Status:** ✅ #210 · **Wave:** 5 · **Was:** 5 of 12, **now** 8 (a guess from the code, nobody has played it yet) · **Route:** D · **Size:** S

**What it is now.** The line is a caterpillar, built straight from the note below (`Caterpillar`, `Leaving` and `Hopper` in `TracePieces.tsx`, its sums in `src/lib/traceCrawl.ts`). It is drawn *under* the tiles, one segment a letter, so it shows as a green band round each tile it's under and fills the gaps between them, and never covers a letter. Its head follows the finger and faces the way it's going; its eyes sit half a tile out, so they peek from the gap, and its feelers reach further. Stripes ripple along it from tail to head. Each traced tile dips under it (its shadow shortens by as much, so its foot stays put) and springs back up with a wobble when it leaves.

- **A good word:** it curls up into its last tile, a ball runs straight down under the board, and it hops out of the board's bottom edge into the garden with the word on its back. The word joins the garden as it lands. A bonus word hops the same way and lets go of its word.
- **Not one** (too short, too long, not a word, found already): it unrolls backwards the way it came, a third of a second at most, and each tile comes back up as the head goes past it.
- **The hidden word:** on top of the gold tiles, sparks, scale and confetti, the body stays under them as a sleeping gold chrysalis, and a butterfly comes out from under the board and carries the word into the garden, then flutters off.
- **The last ten seconds on the clock:** the stripes ripple three times as fast, the head bobs and it sweats.
- **Never over a letter.** Everything on the board is under the tiles, and the hop and the butterfly start at the board's bottom edge and stay below it (`hop` and `flight` in `traceCrawl.ts`, and a test pins it). Letters with no words left are not faded.
- **As quick as today.** `useTraceDrag` is unchanged: the caterpillar only draws the path the drag already has, and nothing waits for an animation. A word that leaves the board can still be leaving while the next one is traced.
- **Reduced motion:** the caterpillar is still drawn, with no stripes moving, dips, unroll, hop or butterfly, and words go straight into the garden as before.

**Not built.** The crumbling tiles idea from the research Doc. No new sounds: the notes and runs are as they were. **Not seen in a browser by the builder.**

**Was.** You drag through touching letters (`TraceBoard`, `useTraceDrag` in `TracePieces.tsx`). The line is good, each tile plays a note, and a word pops its tiles and joins the garden.

**Idea: springy tiles, and a line that is a creature.** A caterpillar follows your finger, one segment a letter. Tiles dip as it goes over them and come up behind it.

- **A good word:** it curls up and hops off into the garden with the word on its back.
- **Not one:** it unrolls backwards the way it came, quickly.
- **The hidden six-letter word:** it turns into a butterfly, on top of today's gold and scale.
- **The last ten seconds on the clock:** it hurries.

**Never** let it cover a letter: it runs underneath them. **Don't** fade letters that no longer have a word in them, since that's a hint. **Goes well with** the crumbling tiles idea in the research Doc. **Files.** `TracePieces.tsx`, `Trace.tsx`. **Done when** fast swipes feel exactly as quick as today.

---

## Fill-in
**Status:** 🔨 heavy type built, waiting to be merged · **Wave:** 5 · **Today:** 3 of 12 · **Route:** D · **Size:** S

**Built.** Words are strips of metal letters on a hook with their length, in the tray. A held strip lifts and swings; a dragged one hangs from the finger, swings as you move, and turns to hang down over a gap that runs down (tapping still works). It lands one block per letter, 75 ms apart, each with its own knock (`sfx.typeKnock`), and a letter it shares with a word already there rings (`sfx.typeRing`). A clash: only the disagreeing letters bump heads, then the strip slides back to the tray. Full: a roller inks the grid, the paper comes down once (`sfx.typePress`), and the results show the printed sheet. Gap glow is unchanged and no strip is marked. Not yet seen or heard by the user.

**Before.** `Grid`, `CardStrip` and `Progress` in `FillinPieces.tsx`. Pick a word card and the gaps it fits pulse. Tap one and its letters drop in, a note each. Tidy and very quiet.

**Idea: heavy type.** Words are strips of metal letters. Pick one up and it hangs from your finger, swinging a little. Near a gap that runs downward, it turns to match. It lands letter by letter like a row of falling blocks, each with its own knock, and a crossing letter rings because two words agree on it.

- **A clash:** the two letters that disagree bump heads, and the strip slides back to the tray. Only those two.
- **Full:** a roller inks the whole grid and it prints onto a sheet of paper.

**Files.** `FillinPieces.tsx`, `Fillin.tsx`. Tapping stays, dragging is extra. **Don't** mark cards that can only go in one place: noticing that is the game. **Done when** dropping a seven-letter word sounds like seven things landing.

---

## Word square
**Status:** ✅ #206 · **Wave:** 5 · **Today:** 4 of 12 · **Route:** D · **Size:** S

**What it is now.** A tile that lands makes its row answer and then its column: a shiver, or a wave out from the tile and a chord for each word it makes. A tile that finishes both at once swells and holds still for 150 ms, then both waves run out together with both chords (`squareDouble`). A full line that isn't a word wobbles like a loose shelf and stays crooked until it's fixed; a square in a word never leans. Easy and Medium end with the rows read out left to right, then the columns top to bottom. Hard ends with the square folding on its diagonal (`diagonalSheet` and `diagonalFoldDeg` in `foldPaper.ts`, 990 ms), every letter on its twin (`squareMeet`), then opening; a tap or a key skips to the results.

**Before.** `SquareGrid`, `TileTray`, `EndMark` in `WordSquarePieces.tsx`. Each tile in the tray goes in once, and every row and column has to be a word. A finished word turns mint and plays a chord.

**Idea: show that every square is in two words.** A tile lands and *both* its lines answer, one after the other: a shiver along the row, then down the column. A word made in one direction is a small wave. One tile that finishes both at once is the best move in the game, so it gets the freeze, the two waves running out from it, and both chords together.

- **A full line that isn't a word:** it wobbles like a loose shelf, as now, and settles crooked until it's fixed.
- **Done on Easy and Medium:** the rows read themselves out left to right, then the columns, top to bottom.
- **Done on Hard,** where the same five words read both ways: the square *folds along its diagonal*, every letter meeting its twin, and opens again. It's a real use of Fold's sheets, and it shows why the board works.

**Files.** `WordSquarePieces.tsx`, `src/lib/foldPaper.ts`. **Done when** the fold takes under 1.2 s and a tap skips it. The words never tilt while you're still solving.

---

## Groups
**Status:** ✅ #205 · **Wave:** 5 · **Was:** 5 of 12, **now** 9 (a guess from the code, nobody has played it yet) · **Route:** D · **Size:** M

**What it is now.** The bins are four hungry creatures, built straight from the note below (`Bin` in `GroupsPieces.tsx`). Each is a box with a lid for a mouth, with eyes on the lid, teeth and something on its head: a dome lid with round eyes and a tuft, a square one with sleepy eyes and cat ears, a peaked one with glasses and an antenna, a bumpy one with lashes and a bow. Who is who goes by the bin's place on the table, never its rule. Cheeks fill up with each word it's given.

- **Holding a word:** every bin with room lifts its lid and looks down at it. The same for any word.
- **Two or three in:** it licks its lips now and then and its eyes slide across to the other bins.
- **The fourth word:** the lid shuts and it chews, three bites with a crunch in one second (`CHEW_MS` in `src/lib/groupsBin.ts`), eyes squeezed, cheeks wobbling. The page has the answer already and holds it back. A move made while it chews hurries it: the answer comes at once and the move goes ahead.
- **Right:** a glug and a hop, the cheeks empty, a big grin, the old plucks and sparks, the sign flips up over its head (a **?** bin's paper bag flies off first), and the words come out on top of its head and do their act.
- **Wrong:** > < eyes, tongue out, spit drops, the words go red and fly back to the pile with a raspberry, and a heart goes.

**Careful, kept.** `binMood` takes only what's plain to see (how many words, a word in hand, chewing, the answer once out), and the chew time depends only on reduced motion. With reduced motion the faces still change but nothing loops, and the chew is 0.35 s.

**Not seen in a browser by the builder, and nobody has listened to the new sounds** (`groupChew`, `groupGulp`, `groupSpit`).

**Was.** Sixteen words into four bins of four. After the user called it boring, words got acts: animals hop, ABC words climb like stairs (`Word` in `GroupsPieces.tsx`). The *words* are alive now. The bins are still rectangles, and they check themselves only when they hold four.

**Idea: the bins are creatures with tastes.** Each is a box with a lid for a mouth and its own face. It opens for the word in your hand, and holds what it's given in its cheeks.

- **The fourth word goes in:** the lid shuts. It chews. One second in which you don't know, and that's the moment this game is missing.
- **Right:** a gulp, a huge grin, its rule flips up, and the words do their act on top of its head.
- **Wrong:** it spits all four back across the table, tongue out, and a heart goes.
- **Two or three in and waiting:** they lick their lips and eye each other's words.

**Careful.** It opens the same way for any word, and chews for the same time whether it's right or wrong. Before the fourth word it knows nothing. A **?** bin wears a bag on its head until you name it by filling it.

**Files.** `Bin` and `Chip` in `GroupsPieces.tsx`, with `Pal`-style faces. **Goes well with** "odd one out" from the research Doc. **Done when** the bins look like four people, not one in four colours.

---

## Pi cheats
**Status:** 💡 · **Wave:** 5 · **Today:** 6 of 12 · **Route:** D · **Size:** S

**The user on the first version:** the aim should be clear at once, not hard, and Pi getting away most of the time felt bad. The jars that are there now came after that.

**Today.** Pi picks a word from the table and keeps changing its mind. You guess, the words left are sorted into jars by how many letters match, and Pi grabs the jar that helps you least (`Jar`, `WordChip`, `Bubble` in `PiCheatsPieces.tsx`). Pi is expressive. The jars are flat, and the grab, which is the cheat, is quick and easy to miss.

**Idea: see the hand.** Glass jars with thickness and a shine, words that drop in and pile up so the fullest one *looks* fullest. Then Pi's paw comes round the side of the table, hovers along the jars, and takes one. The rest tip over and their words roll off the table.

- **Pi swaps its word:** a quick shuffle behind its back, and a face of pure innocence.
- **A guess that splits the words well:** Pi's paw goes from jar to jar and doesn't like any of them. That's the player's reward for a good question, and it teaches what a good question is.
- **One word left:** Pi backs into a corner of the table. The jar comes down over it.
- **Over par:** Pi whistles, then shows the guess that let it slip.

**Files.** `PiCheatsPieces.tsx`, `PiCheats.tsx`. The paw may hesitate only by how good the split really was, from the same numbers the end screen uses. **Done when** someone new can say what Pi is up to after one guess.

---

## Sum Trail
**Status:** ✅ #209 · **Wave:** 5 · **Was:** 7 of 12 · **Route:** D, flat as it was · **Size:** S

**What it is now.** The numbers have weight, on the board shared by the climb and the ladder. The board stays flat and faces you: it's many numbers to read at once.

| Moment | Before | Now |
|---|---|---|
| A trail clears | The tray stood still | The tray jumps, harder for every number in the trail: a nudge for three, a slam for seven, with a thump to match |
| The numbers above fall | One spring each | They fall faster and faster, the low ones letting go first, land with a squash and one bounce, and knock the number they land on. Each landing has its own tock, lower for a bigger number |
| Drawing | The total only on the MAKE card | The running total rides just above your finger and swells as it nears the target. The line gets thicker with every number |
| **Exactly there** | A ping at par length | A combination-lock click, the line pulls tight off your finger to its last number and hums, waiting for you to let go. Mint on the target, gold and a note lower at par |
| **Too much** | The line turned coral | It stretches thin, breaks halfway, and each half whips back to its own end, yanking the end numbers outward. A creak, a crack and two whips |
| **The hunt** | A new board | The last board drops in with a thud and the light goes down to one lamp over it. The rest of the screen dims, the board and the target stay lit |

**Never in the way.** A fall, bounce included, is over in under a second, and the pen is free as soon as the next target is dealt. Nothing about the falls or the lock depends on anything but the board the player can see.

**Files.** `sumtrailFeel.ts` with tests (fall times and order, knocks, landings, jump height, line width, the total's size, where a line snaps), `SumTrailPieces.tsx` (`TrailBoard`, `FingerTotal`, `Snap`), sounds `trailTock`, `trailJump`, `trailLock`, `trailSnap`, `trailHunt` in `sound.ts`. Clear the board has its own board and is unchanged. How to play is unchanged: it passes no target, so its demos stay quiet and play as before.

---

## Liars
**Status:** ✅ #188 · **Wave:** 5 · **Today:** 9 of 12 · **Route:** A, one flat canvas with a real button over each person · **Size:** S

**What it is now.** A wall of portraits that are alive, in the *Gallery* look the user picked from three in the lab (Gallery, House, Class photo). Twenty different people, one for each name, so Ada is always the ginger bob with round glasses. They are bored of waiting.

**Twenty people, no twins.** `PEOPLE` in `liarsCast.ts`. A test says no two share more than one of face, hair, hat, extra and clothes, and each has a few words you'd use to point them out ("the red woolly hat with a bobble"), which a screen reader hears too. A head is a ball: the face slides round it as it turns, the hair in front a little and the hair behind the other way.

| Moment | Before | Now |
|---|---|---|
| Waiting | Nothing | Glance, peek, scratch, yawn (it's catching), whisper and listen, giggle, hum, nod off, wave, tidy hair or glasses, sneeze and be blessed, stretch, puff |
| A clue pointed at | Nothing | Everyone it speaks of looks up, one after another, with a ring; the rest step back. Tapping somebody already found repeats their clue |
| Picked | Lifted 4 pixels | Leans in and looks at you |
| Not proven | A tilt | Stands up over the frame, folded arms, chin up |
| Wrong | A shake | Shakes their head; those who had leaned over sink back |
| Right | Halo or horns | Crouch, jump, halo or horns, and the ones nearby look, in the same way for both |
| Three or more in a row | A higher note | Those already found hop, then lean out of their frames to whoever you pick next |
| **Solved** | Confetti | Liars wave and slide down out of their frames in the order they were caught, the honest hold up what they said. Three stars: a word, paper and a wide chord. A tap skips it |
| The chain on the results | Numbers | Everyone hops as they are counted, still fidgeting |

**Nobody may look guilty.** What they do is dealt by `scene()` in `src/lib/liarsAntics.ts`, which takes the board's shape, who has time and the dice, and has nowhere to pass who lies or who is marked. The stage is never given the answer either, only what has been proven. A halo and horns throw different sparks, so sparks have their own dice. `liarsShow.test.ts` plays a board and the same board with every kind swapped, with the same taps, and compares everybody still unmarked number by number, frame by frame. Nothing they do is what a cartoon does when it has something to hide: no sweating, no whistling, no shifty eyes.

**Files.** `liarsShow.ts` (the show), `liarsCast.ts` (the people), `liarsArt.ts` (the wall and the frames), `LiarsStage.tsx`, `LiarsPieces.tsx` (the choice, the clue feed), `Liars.tsx`. `LiarsHowTo.tsx` plays on the same stage.

**Ideas left.** The other two places, *House* (a neighbour at every window, and a caught liar pulls the blind down) and *Class photo* (everyone on the steps, and the last mark takes the picture), are playable in the lab at `ee5696a`. Recurring habits for each person ([liars-4](../hooks/liars.md)), as long as they never depend on lying.

---

## Loop
**Status:** ✅ #184 · **Wave:** 5 · **Today:** 9 of 12 · **Route:** A, one flat canvas, no camera · **Size:** S

**What it is now.** Strawberry rope with some pull in it, in the *Big scoop* look the user picked from three in the lab. The board lies flat and faces you for as long as there is something to count. Then the whole loop comes up off the tray.

| Moment | Before | Now |
|---|---|---|
| A new piece | It grew across and sprang fat | Across in 0.09 s as before, slack, then it snaps tight. The twist slides along the rope it joins, later and less the further away |
| A piece comes up | It disappeared | What held it springs back, and the slack runs away from the gap |
| A loose end, waiting | Nothing | An S runs along its last piece for a second in every three. The end itself stays in its gumdrop |
| **Closed, right** | A gumball rolled round, then candies | The pull runs all the way round, twice for three stars. A beat of stillness, then the loop and its piece of tray come up, lean, throw the sweets in the air and drop back under them with a thump. The sweets land as candies, and the rest fill in ring by ring |
| **Closed, wrong** | All of it lime at once | It pulls tight, sour runs from that point both ways, and every sweet that isn't happy puffs up and spits |
| Opened again | Pink at once | The same, and whatever was still playing stops |
| After the end | Nothing | Every candy has its own face. They blink, look about, and a hop runs through them. The crossing ray works as before |

**Size follows the stars.** One star: once round, a small toss. Two: higher. Three: twice round, the highest toss, paper, a word, and a wider chord.

**Must not give anything away.** `Rope` is told which gaps have rope in them and nothing else, not the numbers, the ✕s or the answer, and there is no chance in it. A test plays the same moves on different boards and compares every bead. Another checks that the wriggle has one size in every place and leans to neither side. What is boxed in at the end is worked out from the player's own rope.

**Counting sides.** At rest every piece is exactly the straight line it was, and in motion no bead may go further than 5.5 units of the 11 between a rope and a sweet. **Never in the way.** The board is up to date before anything moves, so one piece a frame loses nothing. The ending takes 2.6 s at most, and about 1 s if you tap.

**Also new.** The whole game on the keyboard, which it never had: arrows walk from gumdrop to gumdrop, Space takes the rope along, X and an arrow marks a ✕, Z undoes. A quiet board is only painted when somebody blinks, about one frame in eight.

**Files.** `loopRope.ts` (the rope), `loopShow.ts` with tests (what happens), `loopArt.ts` (drawing), `LoopStage.tsx` (canvas and sounds), `LoopPieces.tsx` (tray, hints, ray). How to play runs the same show. `src/lib/loop.ts` untouched.

**Ideas left.** Two other looks, *Drawstring* (the rope ties itself in a bow) and *Gummy worm* (the rope is somebody who bites their own tail), are playable in the lab at `8794971`.

---

## Mines
**Status:** ✅ #216 · **Wave:** 5 · **Today:** 7 of 12 · **Route:** D, as it is · **Size:** S

**Today.** Candy bombs with a fuse and a pop, hearts, a board that shakes (`CandyBomb`, `Cell`, `Jolt` in `MinesPieces.tsx`), and bombs that turn into wrapped candies when you win.

**Idea: make opening feel like digging.** Each lid cracks, flips up and tumbles away. When a finished number opens the rest around it, they go one after another like a zip.

- **A bomb:** the fuse runs, everything holds still for 200 ms, then it goes off and the lids nearby jump.
- **A flag:** stuck in with a thunk, and it flutters.
- **A long Sweet streak:** the digs ring higher and the crumbs get bigger, because those are cells you *proved*. A lucky guess gets a plain pop.
- **The last safe cell:** half a beat of quiet before the bombs turn into candies.

**Files.** `minesShow.ts` (what happens), `minesGarden.ts`, `minesDrawn.ts`, `MinesStage.tsx`, `Mines.tsx`, `src/lib/minesRound.ts`, `src/lib/minesDig.ts`. `src/lib/mines.ts` untouched. **Don't** let anything on the board behave differently near a bomb, not even while your finger rests there. **Done when** opening eight cells at once is a treat and takes under 0.5 s.

**Built:** the mole's garden, picked by the user over a honeycomb mine and sugar glass. A mole that pushes up one sod after another *is* the zip. A flat garden stands in where 3D can't be shown. Nobody is told where a bomb is, not even the mole: it looks at the cell you touched last, and comes up only where a lid is going anyway.

| | |
|---|---|
| **Place** | A wooden bed of turf, and the mole who lives under it |
| **Light** | Low sun from the left, early. In the dark theme, the last of the evening |
| **Material** | Grass over crumbly soil |
| **Camera** | From straight above. The board faces you dead on, so cells stay square and numbers flat ("Route D, as it is"). Only what comes off it uses the depth, and with the phone's tilt the numbers stay put while the rest slides |
| **Costs** | 143 KB, plus the 188 KB of Pi and Ip already in the app. About 100,000 triangles at rest and 170,000 at the busiest moment (Nim at rest: 89,000) |

| Moment | Before | Now |
|---|---|---|
| Dig one | Two halves slide apart | The lid cracks, its pieces flip up and tumble away. 0.42 s |
| Many at once | Outwards in rings | One after another: round a number like a clock, outwards from a tap. The last lid is gone after 0.47 s, however many there are |
| A Sweet streak | Two notes from the third on | Every proved dig rings a step higher and throws more and bigger crumbs |
| A lucky guess | Three notes and a "?" | A plain pop. No ring, no crumbs, and the "?" stays |
| A flag | Drops in | A thunk, the lid squashes, and the flag flutters |
| A bomb | Fuse, then pop | Fuse, everything holds still for 0.2 s, then it goes off and the lids near it jump |
| A tap while a fuse burns | Fine | Kept, and it hurries the fuse along |
| The last safe cell | Bombs turn to sweets at once | 0.28 s of quiet, then one sweet after another, and they all hop into the basket |
| A tap that does nothing | A shake of the number | The lid or the number shakes, with a low knock |
| Left alone | A shine sweeps over the board | The mole blinks, sniffs and looks about |

**Giving nothing away.** A show only gets what `seenOf` in `src/lib/minesDig.ts` hands it: no bombs, and a number only where its cell is open. A test touches every cell of a board and of the same board with its bombs moved, and every picture and sound is the same. The order of a zip comes from places alone. Daisies follow an even pattern, so nobody takes one for a sign.

**The sound of a guess.** [`docs/sound/games.md`](../sound/games.md) said a dig must sound the same whether or not it was a guess. The user's newer words are above: proved digs ring, a guess pops. It comes only after the cell is open, when the page already says in words that it was lucky, and it is worked out from what the player can see, so it tells nothing new.

**Found on the way.** A number must not come up through the mole's face, so the mole is gone before it shows. Nobody has felt this on a phone, measured its speed or heard its sounds yet.

---

## Glow
**Status:** ✅ #183 · **Wave:** 5 · **Today:** 10 of 12 · **Route:** A: one flat canvas with real buttons over it · **Size:** S

**What it is now.** A wall at dusk, in the *Neighbours* look the user picked from three in the lab. Every light is a bedroom window with somebody in it. Their lamp shines out on the bricks, and the blind comes down when it goes off. At the end the view pulls back and the wall turns out to be a house in the old town, a hollow tree or a big ship, a different one each time. It is still gentle: no shake, no crowd, no fanfare.

| Moment | Before | Now |
|---|---|---|
| A new board | Lights popped in | Windows pop in one after another, and their light and pipes come with them |
| A tap | A squash and a note | The cord is pulled and clicks at once, then a spark runs along the pipes and lands at 0.17 s, as before |
| Taps in a hurry | Fine | Nothing waits: changes overlap, and the last to land goes by the board itself |
| Waiting | Bobbing, blinking | They glance at each other, stretch and turn over in their sleep. A moth shows only where there is light |
| One left awake | Nothing | They look round at everybody, and the others turn over, nearest first, and stay asleep |
| **All asleep** | The faces winked in a wave | The same wave, in time with the music box, while the view pulls back to the place. At par the moon wears a nightcap and a star falls. A tap skips it |
| A tap after that | Nothing | A sleepy *shh*, while the results are on their way |

**How the light works.** The wall is painted twice, by moonlight and by lamplight, and each lamp uncovers a round piece of the second one. So a pool shows what is there instead of laying yellow over it.

**Must not give anything away.**

- **Darker isn't closer.** On 300 boards of each size, 36 to 39% of the best taps woke more lights than they put to sleep, and how many are awake says almost nothing about how many taps are left (correlation -0.06 to 0.18). A board that rewards the dark would teach the wrong thing. So as a pool closes, moonlight comes up in its place: from all awake to all asleep the picture loses 12 points of lightness out of 100, against about 17 in the lab's version that really went dark.
- **One left awake isn't nearly done.** On 3×3 it is 4 or 5 taps from the end, on 5×5 only 5 of the 25 such boards can be cleared at all, in 11 or more, and on 4×4 none can. So that moment is about company, never "almost there", and it plays the same whatever comes next.
- `GlowShow` is told the board and nothing else: not par, not a best tap, not whether it can be cleared. A test reaches one board two ways and compares.

**Without colour, with the pools off:** a simple matcher told awake from asleep on 150 of 150 drawings, in grey and with the brightness evened out. The blind, the nightcap and the eyes do it.

**Drawing** takes 3.6 to 6.5 ms a frame at 540 pixels on a server, the most with all 25 lamps lit. **Not seen on a phone yet.**

**Files.** `glowShow.ts` with tests (what happens), `glowArt.ts` (drawing), `GlowBoard.tsx` (canvas, buttons, hints, sounds), `glow.css` (what lies over the canvas). How to play runs the same show. `src/lib/glow.ts` untouched.

**Ideas left.** [`glow-1`](../hooks/glow.md), pictures to light. Two other looks are playable in the lab at `19fe2a1`: *Lanterns* on strings over the clouds, and a *Pond* of water lilies.

---

## Log

- 2026-12-28 · `claude/feel-roadmap` · All sections written.
