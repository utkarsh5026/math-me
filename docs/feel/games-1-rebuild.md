# Rebuild: a new stage for the flattest games

Read [`README.md`](README.md) and [`kit.md`](kit.md) first. Each section stands alone after that.

These games keep every rule. What changes is where they happen. Sizes compare with other work in this repo: **S** a small pull request, **M** like Gears' Unjam, **L** like Chaser's Big Pi.

Every *idea* here is a proposal to try in the lab, not a decision. Every number is *proposed*.

---

## Roll

**Status:** ✅ #160 · **Wave:** 1, the first one · **Was:** 3 of 12, **now** 10 · **Route:** A, the table camera · **Size:** L (it brings in the kit)

**Blender redesign:** ✅ #219, the workbasket, picked by the user over the lamp house (its show and models are in the history at 4b9f4e0). **Now** 11 of 12. The rules, boards, par and stars are untouched.

**What was built.** `rollShow.ts` still runs everything, and the basket (`rollBasket.ts`) paints that same show, so the flat box and the basket can swap in the middle of a roll. The user asked for more from Pi and for Pi to talk, so Pi has its own file (`rollPi.ts`) and its own lines (`src/lib/rollTalk.ts`):

| Moment | Pi |
|---|---|
| New board | Somersaults in over the basket's side, gapes as the die falls, hello |
| Changing sides | Runs, or flips right over the die |
| Blocked | Dizzy, with stars round its head |
| A tick | A fist pump |
| On gold, wrong way up | "Oops", then studies the mirror |
| A wrong "Can't be done" | Fumes, then sulks |
| The proof | Hops with every count, proud at the end |
| Home | Twists up onto the die: a party for three stars, glad for two, relieved for one |
| Waiting | Keeps a ball of wool up, knits a stripy swatch, waves at the mirror, nods off |

**Learned.** From up high a hood hides the face, so Pi leans back whenever it faces you. Big words go under the die, or they cover the dance on top of it. Small talk comes only every few rolls and gives way to anything that happened.

Each look starts from the thing that makes Roll hard to read: **the number that faces away can't be seen**. Each place has its own honest way to show it, and neither shows more than today's mirror does.

| | **Workbasket** | **Lamp house** |
|---|---|---|
| The far number | A mirror in an embroidery hoop on the lid. It is a real second picture of the die from behind | The die is a lantern. The pips on its back throw spots of light on the wall, and dark dots above the gold square show where they have to land |
| Place | An open sewing basket on a window seat | A small bathhouse at night |
| Light | Sun through a window, with the shadow of its bars across the board | The die itself. The light moves as you roll |
| Material | Stuffed felt, stitching, woven cane, cotton reels | Brass, glazed tiles, plaster, soap foam |
| Camera | From high up, turned a little to one side | Straight on and lower, so the wall is in view |
| Colours | Moss green, oat, mustard, a red die | Jade, terracotta, amber on plum |
| What Blender did | The die's sides were puffed up by its cloth simulation; the cane is really woven | The pips are cut through the brass, the foam is many balls melted into one |
| Blocks | Cotton reels | Washtubs of foam, each with a shadow pointing away from the lamp |
| Shares with a finished game | The camera with Wrap (high, turned to one side) | Some colour with Wrap (terracotta beside blue-green). Curtain is dark too, but lit by a fixed spotlight |
| Download | 117 KB and a 6 KB picture | 68 KB and a 2 KB picture |
| Costs | The mirror draws the die a second time each frame. Nobody is in view while Pi pushes toward you, as today | Darker. You have to learn that the spots on the wall are the back of the die, so How to play must show it |

| Moment | Now | In the lab looks |
|---|---|---|
| New board | Tiles pop up, blocks drop in, the die is tossed in | The same. The felt die squashes when it lands; the lamp lights the room as it arrives |
| Press beside the die | The sweet runs round, the die leans, a ghost shows | Pi runs round and leans in with both hands |
| Roll | Slow onto the edge, fast over, thud | The mirror turns with it, or the spots sweep over the wall |
| Blocked | A bump and "Clack!" off the wall | The same, against a reel or a tub |
| A tick turns on | The gold square warms | The tag in the lid turns green, or the dots on the wall fill with light |
| On gold, wrong way up | Sits on the socket, a dull clack | The same, and Pi looks dizzy |
| Home | A leap, a slam and light; the size follows the stars | The same, and the lamp flares |
| Hints | Numbers and an arrow on the floor | Sewn in green thread, or glowing in the tiles |
| "Can't be done", wrongly | The sweet stamps | Pi fumes |
| "Can't be done", rightly | The chessboard count | The same, in felt or in tiles |
| Waiting | The sweet looks about and yawns | Pi does |

Pips are plain dots in both, with nothing round them: a ring round a dot is an eye. The lamp house first had brass rings round the dots on the wall, and they went for that reason.

**Before.** The one game with a real solid in it. The old `Cube` was a proper six-sided die that tips over its edge in 260 ms (`partTurn`), on a board tilted with `rotateX(42deg)`. Everything around it is flat: pale squares, walls that are squares pushed up 14 pixels, `sfx.knock` for every roll, a line of text for a blocked one. Resting on gold gets a short pause and then the results screen.

**What's flat.** The die has no weight: it turns at the same speed the whole way and nothing notices it land. Nobody is in the game. The three ticks above the board carry all the feeling.

**The idea: a solid block on a low toy tray, seen like Chaser's, that somebody cares about.** The first try had the pips as eyes (one pip a cyclops, six a crowd). The user, 28 December 2026: "the dice looks liek a monster so it is scary". So: **nothing on the die looks like a pip but the pips**, and there are never more than two eyes. Three dice to choose from, below. They picked **Friend** the same evening, and it went in on the Mirror tray.

**The number facing away can't be seen.** The goal asks for three things: the square, the number on top and the number on the far side. The die hides the third one behind itself, on the old board and on any board seen from the front, so a player works it out as 7 minus the side they do see, or reads the strip. The mirror shows it.

| Moment | Before | Now |
|---|---|---|
| New board | It is there | Tiles pop up, blocks drop in, the die is tossed in and lands with a thud |
| Press beside the die | A ghost die appears | The sweet runs round and the die leans that way, the ghost stays |
| Roll | Even turn, one knock | Slow up onto the edge, fast over it, thud. The tile dips and the dip rolls through the floor |
| Blocked | "That way is blocked." | It tips a little, bumps the wall with a knock, falls back |
| One of the three ticks turns on | A small tick | The gold square warms up a step |
| "Can't be done", wrongly | A line of text | The sweet stamps its feet |
| Undo | It tips back at the same even speed | It tips back quickly, whatever was playing |
| On gold, wrong way up | Nothing | It sits on the socket and doesn't fit. A dull clack |
| Home | A pause, then the results | A leap and a spin, then it drops into the socket with a slam and light comes up round its edges. Three stars get two spins, slow motion and paper; one star gets a small hop and "Phew!" |
| "Can't be done", rightly | Two counts in cards | The floor turns into a chessboard and the die does its quarter turns above it, counting |
| Waiting | Nothing | The sweet looks about, hops, nudges the die and yawns |

**What was in the lab.** Three dice on three trays, any with any, on one engine (`src/lab/roll-*.ts`, now only in the history at `ce5a3d3`). All have the toss at the start, the lean, the thud that rolls through the floor, the socket that warms, the clack, the leap home and the chessboard count.

| Die | What it is | Costs |
|---|---|---|
| **Pet** | A little animal: ears and feet that pop up when it stands still, and a small two-dot face under the pips. Bunny, cat, bear, frog, chick or mouse, a new one each board | The pips on its front get a little smaller to make room for the face |
| **Friend** (picked) | A plain shiny die. One of Chaser's sweets pushes it, jumps over it to change sides, and rides on top when it's home | It needs somewhere to stand, so it covers a bit of the next square, and it's hidden while it pushes toward you |
| **Plain** | Nobody. Wood, jelly or ivory, all weight and sound | Nothing keeps busy while you think, which scores 0 for Cast |

| Tray | What's different | Costs |
|---|---|---|
| **Mirror** (built) | A deep box. A mirror on the back wall slides along beside the die and shows the face pointing away, with a gold tag of what it has to show. The tag turns green when it does | The tallest picture, so the page needs trimming to fit a phone |
| **Tilt** | A drag tips the tray, the die teeters under the finger, and past the middle it falls. Loose beads run to the low side | How far a finger has to go is a guess until someone has tried it on a phone |
| **Toy** | A low open tray, the clearest view | The number facing away is only on the sign and in the strip |

**What isn't in the game** is kept as ideas in [`docs/hooks/roll.md`](../hooks/roll.md): the Pet and Plain dice, the Tilt and Toy trays.

**Files.** `src/components/rollShow.ts` (the show), `rollArt.ts` (the die from any rotation), `RollStage.tsx` (the page's side) and the kit in `src/components/show/`. `src/lib/roll.ts` is untouched and gives the matrices.

**Learned.** Something that stands in front of the die hides it, so the mirror hangs beside it and the near side of the box is almost flat. The sweet rests on the left or right, never on gold, or it would cover the number. The score is the builder's own; nobody has played it on a phone at the time of writing, and the sounds were written without hearing them.

**Keep.** Press to preview, let go to roll, swipe anywhere, arrows and WASD, the hidden line that says top, far edge and right side.

**Goes well with** [`roll-1` Stamp the board](../hooks/roll.md): one inked face leaves prints. On this stage it's nearly free, and it makes a hard game easier to picture. The research Doc found the obvious habit earns three stars on 17%, 7% and 0% of boards, so many people feel lost before they feel clever.

**Done when.** The die's drawn orientation equals `roll()`'s after 1,000 random rolls and undos. You can tell all six faces apart at a glance on a 5×5 board at 390 pixels.

---

## Dominoes

**Status:** ✅ #175, the **Big run** look, picked by the user from three in the lab · **Wave:** 1 · **Was:** 6 of 12, **now:** 11 · **Route:** A, the table camera, rising to straight above · **Size:** L

**Before.** `DominoBoard` in `DominoesPieces.tsx`: candy tiles spring onto a flat grid with a puff of dust, uncoverable squares show a `!`, and a win tips each domino by 16 degrees in a wave and back (`waveIndex`, `TOPPLE_GAP`). The proof is the best part: chessboard colours wash in and every square finds a partner.

**What's flat.** The word "domino" promises one thing, standing them up and knocking them over. The win hints at it: the tiles lean where they lie and spring back.

**The idea: real dominoes on a table.** Each has thickness, a groove, and two sleepy faces, one on each half. You lay them down with a clack. When the board is covered they all wake, *stand up on end in order*, and the one nearest you leans on the next: the whole tray topples in a real chain, each fall started by the one before.

| Moment | Then |
|---|---|
| First square pressed | One end of a domino stands there, the other end swings toward the free neighbours as your finger moves |
| Laid | Drops the last bit, clack, dust, the two next to it hop |
| Lifted | It peels up from one end |
| A square that can't be covered | The lonely square shivers and the dominoes round it look at it |
| Covered | A breath (120 ms of silence), up they stand, the chain runs, and the last one rings the bell |
| "Can't be covered" | The camera rises to straight above, so the squares are square again, and today's proof plays as it does now |

**Why the camera moves.** Laying is hands, so a table is right. The proof is counting, so it must be seen from above. One smooth rise (0.5 s, cut short by a tap) says "now we count".

**The chain needs a line.** Dominoes stood up where they lay can't all knock each other: they face across one another and holes leave gaps wider than a domino is tall. So each one stands up and hops to a place in a line of its own first, and then the falling is real: `dominoFall.ts` moves a domino only when another touches it. Take one out and the chain stops there.

**Every moment.**

| Moment | Before | Now |
|---|---|---|
| Press a free square | Its neighbours glow | A domino stands there, wide awake, and the neighbours glow |
| Drag towards a free one | Nothing until you cross over | It leans after your finger, casting its shadow where it will lie |
| Drag towards a hole, the edge or a domino | Nothing | It rocks and knocks, and the domino in the way opens its eyes, cross |
| Tap a hole | Nothing | A hollow note and a puff |
| Lay | Squash, clack, dust | It falls flat, clack, dust, the ones beside it hop and peek |
| Lift | Tips and fades | It peels up off the tray |
| Waiting | Nothing moves | One opens an eye, looks about, dozes off. Pi blinks and watches your last move |
| A square nothing can cover | `!`, two sad notes | It shivers, and the dominoes round it and Pi look worried. No more is given away than the `!` says today |
| Covered (the best) | Tiles lean 16 degrees and back | A breath, they wake, line up, fall one onto the next, and the last rings the bell. Then home, and the colours |
| A wrong area (the worst) | Buzz, a line of text | The same, and the dominoes drop back into the tray |
| "Can't be done" | Dominoes fade to a quarter | The camera rises, the dominoes leave, and today's proof plays |
| Two moves at once, or a tap in a scene | Fine; the end can't be skipped | Every domino has its own movement, and a tap goes to the end of any scene |

**The looks.** **Table**: the plan above. **Flat, then fall**: laying is seen from straight above, and only the end uses the table. **Big run** (built): Table, and your dominoes join a line behind the tray that grows with every board covered that day, with the camera riding along behind the fall.

**As built.** `dominoShow.ts` (the tray, the run and the proof), `dominoArt.ts` (a solid domino with two faces, painted back to front by planes that part them), `dominoFall.ts` (the falling, which knows no time), `DominoStage.tsx` (the canvas, fingers, sounds, and a real button on every square). The line is read from today's sessions (`lineOn` in `src/lib/dominoes.ts`), so nothing new is saved; it stops at 48, which keeps the longest run near 3 seconds, and it changes no stars or XP. Full marks end on PERFECT!, rings and paper; fewer stars on a smaller DING. The result is saved the moment the board is covered, so leaving in the middle of the run loses nothing. The timed chain from #169 (`chain`, `fallAt`) is gone, but its sounds are kept and played by the knocks. A big tray is seen from more nearly above, so on Hard the smallest square is still 42 pixels tall on a phone 390 wide; Pi has no room behind it there and speaks from the message line.

**Goes well with** **Last Domino** (from the research Doc, no hook file yet): you and Pi take turns, and whoever lays the last one wins. Pi sits across the table and taps while it thinks. Build it second, on this stage. It's a new way to play, so its rules need the user's yes.

**Done when.** Every domino in the chain is knocked by the one before it, never by a timer that happens to match. Laying two dominoes quickly never drops one. The proof reads as well as today's.

---

## Pancakes

**Status:** ✅ #161 · **Wave:** 1 · **Was:** 5 of 12, **now** 10 · **Route:** A, the table camera almost from the side; now real 3D · **Size:** M

**In Blender:** ✅ #198, the **Flying spatula** look, picked by the user on 31 December 2026, see [below](#pancakes-in-blender-two-looks)

**Before.** `Pancake` in `PancakesPieces.tsx` is a rounded bar with a golden gradient. You press one, slide, let go, and the ones above hop over one at a time (`STEP` 55 ms apart, `HOP` 340 ms), a note higher each. A sorted stack gets syrup and butter, which is lovely.

**What's flat.** They're bars, not pancakes. The stack doesn't care what lands on it. The biggest and the smallest fall the same way.

**The idea: soft, heavy, floppy things.** Thick discs seen from just above, so you see the round top of the first one and the edges of the rest. The number stays on the front edge, where it is now.

| Moment | Before | Now |
|---|---|---|
| New stack | It is there | Pancakes drop onto the plate one by one, a note higher each |
| Press | The ones above shift up 8 pixels | The spatula slides in and everything above sags over its ends. The bigger the load, the more it bends |
| Slide to another | The bar glides | The spatula pulls out with a slap and goes in higher or lower |
| Let go | A hop, the same for all | A dip, then up. The whole lot turns over in the air as one, and the camera steps back for a big one |
| Each lands | The same little squash | It squashes wide and the whole stack below gives. Big ones land low and heavy, small ones flick |
| The stack after | A 1 degree wobble | Leans, sways, settles. It never falls: this isn't a balancing game |
| A biggest one home at the bottom | Nothing | It settles onto the plate with a deep pat, and the plate rings |
| Only the top one picked | A bump and a line of text | It flops over on the spot, looks silly, and Pi shrugs |
| Par used up, not sorted | A line of text | Pi goes wavy-mouthed, with the same line |
| Sorted at par | Syrup and butter | A party of about six seconds, skipped with a tap: a roll call from the plate up, the whole stack leaps and lands in order, the butter drops slowly, syrup, berries on the ledges, a dance, and a strawberry on top with two poppers |
| Sorted over par | Syrup and butter | The roll call, "Yum!", syrup and a short dance. No leap, butter or fruit |
| Waiting | Nothing | Steam, and Pi looks about, licks its lips and yawns |

**What was in the lab.** Three looks on one engine (`src/lab/pancakes-*.ts`, now only in the history at `b518725`). The user picked **Big toss** on 29 December 2026.

| Look | What it is | Costs |
|---|---|---|
| **Cook** | The plan as written. Pi looks over the stack from behind in a hat and ducks when a big lot goes up. The pancakes turn over one after another | A wide pancake on top hides Pi up to the eyes |
| **Big toss** (picked) | Pi rides on top. The whole lot goes over as one, so you see the order turn round, and Pi lands last | A small flip takes about as long as a big one did before. Pi is in front of the pancakes while they turn |
| **Waiter** | Pi holds the plate up from below, and its knees take every landing | The pancakes are 8% thinner to make room, and Pi is the smallest here |

**Little faces** was a switch in the lab: two dots beside the number. On nine pancakes the dots read as part of the number, so they were left out.

**Files.** `src/components/pancakeShow.ts` (the show), `pancakeArt.ts` (a pancake any way up, the plate, the syrup, Pi in the hat) and `PancakeStage.tsx` (the page's side), on the kit in `src/components/show/`. The ticket rail (`Ticket` in `Pancakes.tsx`) and `src/lib/pancakes.ts` are untouched.

**Learned.** The folds on Pi's head look like cracks when a hat covers most of them, so `drawPi` can leave them out (`smooth`). What hangs over a narrow pancake or the spatula is worked out from the plate up, each one taking the shape of the one below, and that is most of what makes them look soft. The score is the builder's own; nobody has played it on a phone at the time of writing, and the sounds were written without hearing them.

### Pancakes in Blender: two looks

Both play on today's show (`PancakeShow`), so the rules, par, hints and stars are the ones in the app. Only the drawing changes, and in the second look the flight too.

| Moment | Today | **Breakfast** | **Flying spatula** |
|---|---|---|---|
| The place | A drawn table | A kitchen: a window with the sun or the moon, a gingham cloth, a syrup bottle and a jug | A picnic hill, trees and a basket, under a day or night sky |
| Pi | Rides on top, drawn flat | Rides on top in a cook's hat, as a soft toy | Flies a spatula with wings beside the stack |
| Press | The spatula slides in | The same, and soft pancakes sag over its ends | Pi swings in at the level your finger is on |
| Let go | The lot turns over as one | The same, for real: they flop, trail and squash | The lot goes up and slips off the top one at a time, each turning over and landing under the next |
| Only the top one | It flops on the spot, Pi shrugs | The same | The same |
| Sorted at par | Roll call, leap, butter, syrup, berries, strawberry | The same, and the butter lands on Pi's hat, slides off and melts, and the bottle flies over to pour | The same, and Pi gets off the spatula and stands on top |
| Sorted over par | Roll call, syrup, a short dance | The same | The same |
| Reduced motion | Pancakes change place | The same | The same |

| Look | What it teaches | Costs |
|---|---|---|
| **Breakfast** | You see the order turn round | Pi is in front of the pancakes while they turn, as today |
| **Flying spatula** | You see *why* it turns round: the top one comes off first, so it lands lowest | Pancakes 16 to 17% smaller, to leave room for Pi. The biggest flip takes about 1.2 seconds, not 0.9. A pancake on its way down covers the stack for a moment. One soft thud more for each landing |

**Built:** Flying spatula. 123 KB of models and 10 KB of pictures, fetched when the game opens. Both looks can be played at the lab commit of #198.

**Files.** `pancakeShow.ts` still runs everything (`seat` puts it on the spatula, `slip` and `slide` are the new flight). `pancakePicnic.ts` paints it in 3D, `pancakePlace.ts` has the camera and the places a finger can press, and `PancakeView.tsx` picks the 3D or the flat picture for the page and How to play.

**Checked off.** Everything in "Done when", except: nobody has measured its speed on a phone, or listened to `pancakeTuck`, the new pat as each one lands. On 390 × 844 the Undo and Hint buttons are partly under the tab bar until the first flip hides it, and an order's bottom pancake too; on 360 × 640 you scroll to the bottom of the stack first. The picture is shorter than the old one, so all three are a little better than before.

**Goes well with** Pancake Tower (from the research Doc): eight stacks with three spare flips to last them all. The tower would grow behind Pi.

**Done when.** With the sound off, you can tell a big flip from a small one. A new flip never waits for the last to finish, as today.

---

## Checkout

**Status:** ✅ #162 · **Wave:** 2 · **Was:** 4 of 12, **now** 11 · **Route:** A, one canvas with a flat board and a falling camera · **Size:** M

**Before.** A flat dartboard that lit the segment under your finger. A dart popped in from a small offset. Three slots below showed what each took off, and a number counted down.

**Said by the user:** "I don't understand this game." That comes first. Livelier darts on a rule nobody can see would miss the point.

**What's flat, and unclear.** Three rules are only in words: get to *exactly* 0, in three darts, with a *double* last. Miss any of them and the card is lost. None of them has a picture.

**The idea: show the score as a height.** Beside the board, a small lift carries Pi. The score is how high up it is. Each dart lets it down by that much. The door at the bottom has a keyhole, and only a double is the key. Go past the bottom, or arrive without the key, and the lift bounces back up with Pi hanging on, and that card is gone. Now the rules are things that happen.

**Added while building the lab versions:**

- **A dart's points land on the lift's roof as a weight.** That is why it sinks, and why it sinks by that much. The weights stay stacked there, so they do the old Tray's job.
- **The doubles ring is gold and so is the lock.** A glint runs round the ring and lights the keyhole at the same moment, so the link is seen before it's needed. It never points at one double.
- **Somebody is waiting.** One of Chaser's sweets stands behind the gate, a new one each card. Each card starts with the lift running off with Pi, so the goal is to get back.
- **Each way to lose looks different:** *Too much!* (into the spring), *No key!* (at the gate, locked), *1 too high!* (hanging just above the ground), *No darts left!* (the lamp goes out).
- **The dashed outline that shows where a dart would leave you is on Easy only.** On Medium and Hard it would do the subtraction for the player.

| Moment | Then |
|---|---|
| Aim | As now, and the label spells a double or treble out (2×16 = 32), with a key on doubles. The next dart in your hand swells and points there. On Easy, a dashed outline shows where the lift would stop |
| Let go off the board | The dart shakes its head and stays in your hand. Before, nothing happened |
| Throw | The dart leaves your hand at the bottom, big, flies with a small arc, shrinking, 220 ms, and sticks with a thock. It quivers, and the board shudders for 60 ms |
| It scores | The points jump out of the segment as a weight, land on the roof, and the lift drops |
| Two darts in the same bed | They knock together |
| The last dart, and a double would do it | On Easy, the keyhole glows, not the double. Which double is for the player |
| Finish | The weight turns into a key and flies to the lock, the gate swings open, and Pi hops out to the friend, who gasped as the dart flew. The bigger the score, the more paper |
| Bust | A slide whistle, the lift springs back up, the darts drop out of the board one by one |
| "Can't be done", rightly (Hard) | The proof as it is now, with the lift stuck between floors |

**What was in the lab.** One engine, three places for the lift (now only in the history at `1633150`). They picked **Ride**.

| Look | What it is | Costs |
|---|---|---|
| **Ride** (built) | The camera falls with Pi through a doll's house of neighbours who turn to watch. Real perspective, full-size board | The gate itself is only in view for about the last ten points. A strip at the side shows Pi, the lock and the friend the whole time |
| **Tower** | The whole shaft beside the board, top to bottom, gate always in view | The board is about a fifth smaller, so the thin rings are harder to hit, and Pi is small |
| **Cable car** | Down a mountain, from far away to right in front of you. Full-size board, the whole trip in view | Pi is tiny on big scores, and "lower" is a slope and not a drop, so the picture is a little less plain |

**Keep the board facing you.** You have to hit a thin ring, so it can't be tilted. All the depth is in the dart.

**Files.** `src/components/checkoutShow.ts` (the show), `checkoutHouse.ts` (the house and its camera), `checkoutArt.ts` (the pieces), `CheckoutStage.tsx` (the page's side). `src/lib/checkout.ts` is untouched. The page scores a dart at the tap and the show stages it after, so the clock never waits. The pauses between cards are the old ones (1.4 s and 2.6 s), and a test holds every ending to them.

**Learned.** A cause beats a counter: points that land as a weight explain the sinking with no words. Give every way to lose its own picture. The page's own words ("Bust!") wait until the lift has told it, or they give the ending away while the dart is in the air. Pi's folds look like cracks under a hat, so `drawPi` leaves them out.

**Goes well with** [`checkout-1` Be the scorer](../hooks/checkout.md): Pi throws first and you watch the lift, which teaches the game by watching.

**Still to ask.** Whether someone who has never seen darts can say what they're trying to do after the first card, without reading. The user was asked to be that person. Nobody has played it on a phone or heard the sounds at the time of writing.

---

## Beat Tables

**Status:** ✅ #218, the pier at sunset, picked by the user · **Wave:** 2 · **Was:** 2 of 12, **now:** 11 · **Route:** E, real 3D · **Size:** M

**Today.** `XyloStage` in `BeatPieces.tsx`: candy bars slide down three lanes at an even speed onto a line, and tapping the right one plays the tune's next note. The tune is good. The screen is three white columns.

**What's flat.** No distance, nobody there, and a perfect run looks like a poor one.

**The idea: the notes come down a road to you, and a band turns up if you keep the beat.** Gate Runner's camera, three lanes, the xylophone at your feet at the near end. Behind it, an empty stage at the far end that fills as you play well.

| Moment | Then |
|---|---|
| A row comes | Small and far, then faster as it nears, as a real thing would. The question sits still above the road |
| Right, on the beat | The bar bursts into the key, the key dips and rings, a spark runs back up the lane |
| Right, a little early or late | The key rings, no spark |
| Wrong or missed | The bar goes grey and bounces off over your shoulder, the right one stays lit |
| Eight clean rows | A drummer hops onto the stage. Eight more, a bass. They play in time |
| A miss with a band on | One of them stops and scratches its head. The rest carry on |
| The last row | The whole band hits the last chord with you |

**The careful bit.** The number on a bar has to be readable *when you need it*, not only at the end. Have the bars come into view already 22 pixels tall, and tune how far away the road begins until there's as much reading time as today. Timing is judged from the audio clock (`beatClock` in `sound.ts`), never from what's drawn, so nothing about scoring changes.

**Every moment.**

| Moment | Before | Now |
|---|---|---|
| The count-in | The card counts 4 3 2 1 and hides the first sum until it is due | The first sum is up from the start, the count beside it |
| A tap with no row near | The key dips | The mallet swings, the key dips, a tap sounds |
| Right, on the beat | The bar shrinks away, a ring | It bursts into the key, stars splash, and a note flies to the band |
| Right, a little off | The same with no ring | A smaller splash and no note |
| Wrong key | The bar shakes | It goes grey and bounces off past you; the right one stays lit; Pi winces; the newest player loses the beat |
| A row let go | The same words | The right one stays lit as it passes |
| Five in a row | Nothing | Somebody leaps on stage and has a beat to themselves; a fish jumps |
| Faster | A word | The word, and the whole band speeds up |
| The end | Cut to the results | One last chord from whoever is there; fireworks for all four. A tap goes on |

**Files.** `beatRun.ts` and `beatMusic.ts` in `src/lib/`; `beatShow.ts`, `beatBand.ts` and `BeatStage.tsx`. Rules and tune in `src/lib/beatTables.ts` untouched. **Tune the beat** stays.

**Goes well with** "a clean run builds the band" from the research Doc, which is this scene plus the sound layers.

**Done when.** The same player scores the same as before, give or take, over ten runs. With reduced motion the bars slide down three plain lanes, as now.

---

## The Drill scene

**Status:** 🔨 #186: all six are built: the plain strip on Tricks' practice, Sprint's race, Survival's climb, Adaptive's garden, Daily Mix's path and Review's box. Left: sounds, and the check under Done when · **Wave:** 2 · **Today:** Sprint 5, Survival 4, Adaptive 3, Tricks 1 · **Route:** D · **Size:** M for the first, S for each after

One piece of work that lifts six screens: **Sprint, Survival, Adaptive, Daily Mix, Review** and the practice part of **Tricks**.

**Today.** `Drill.tsx` and Sprint's own `SurpriseRun.tsx` are the same screen: a bar, a question card, a keypad, Pi's head on the corner of the card. It's quick and clear, which is right. It's also a worksheet with good manners. Hearts are icons, a rival ghost is a chip with a number, and getting better can't be seen.

**The idea: a strip above the card, 96 pixels tall, where your answers happen.** Pi runs along it. Each right answer is a leap. A combo is a faster run and a longer leap. A miss is a stumble. You see it from the corner of your eye while you type.

| Mode | The strip |
|---|---|
| **Sprint** | A race. Your best run is a see-through Pi on the next track, and it's *already there*: `ghostAt` in `src/lib/sprint.ts` says where it was. Passing it is a moment |
| **Survival** | A climb up a cliff with three balloons. A miss pops one and Pi drops a ledge. Every level is a new kind of rock |
| **Adaptive** | Four plants, one per operation, that grow as that operation's level moves (`zen-1` in [its hooks file](../hooks/zen.md)). A miss never harms a plant |
| **Daily Mix** | The path of the day's set, with a flag at the end |
| **Review** | Pi puts solved cards into a box. When it's empty, it shuts the lid and sits on it |
| **Tricks' practice** | The plain strip. Its lessons are good as they are |

**Rules for the strip.**
- It never moves the question or the keypad, and never delays the next one. An answer is scored and the next question is up before the leap has landed.
- It hides on short screens (the `short:` and `tiny:` sizes `SurpriseRun.tsx` uses).
- It only takes events: `leap(combo)`, `stumble()`, `heart(n)`, `level(n)`, `ghost(gap)`. `Drill` doesn't know which strip it has.

**Files.** New `src/components/DrillScene.tsx` with the plain strip and the events. A `scene` prop on `Drill`. One small file per mode's strip. Build the plain strip and Sprint's race first, show the user, then the rest one by one.

**As built.** `runStrip.ts` is the plain strip and the base class, `sprintStrip.ts` the race, `DrillScene.tsx` the canvas with the chips over its sky. A mode's strip is a `MakeScene` handed to `Drill` as `scene`. Pi moves by plain physics with nothing queued, so an answer in mid-air just leaps again. A right answer clears something (a hurdle, a jelly, a doughnut or a present), and the trick grows with the multiplier: a leap, a star jump, a flip, a double flip. The headband heats up with it, and x3 and x4 leave a ribbon and a rainbow. A miss rolls Pi over and sits it down dizzy, up again before the next question. A crowd of Chaser's sweets hops and gasps along. A new level is an arch to run through, and a pass after a real chase spins the ghost round. Drawing is in `runArt.ts`, at about 1 ms a frame on a server. In Sprint the strip stands exactly where the chips and level meter were (104 pixels) and the meter waits in the twist's empty slot, so the question didn't move at all. On `Drill` the card starts lower than without a strip, and stays there. Pi's head on the card goes while the strip is up.

**Survival, as built** (`climbStrip.ts`). One right answer is one ledge up, one miss a ledge down, so the height is the run. A heart-shaped balloon for each heart, bursting with it. A level begins on the ledge its answer jumps to, with a flag and new rock (eight kinds, then round again) and a new sky. On the last heart Pi looks worried; when it goes, a parachute opens. `Drill` got a `level` prop to pass on. The strip has its own cliff and camera and shares `Runner` and the drawing with the others.

**Adaptive, as built** (`gardenStrip.ts`, `gardenArt.ts`). A plant for each operation the player picked, one to six, since squares and percentages can be picked too: a sunflower, bluebells, a cherry tree, peas, a cactus of squares and a flower like a pie. Pi jumps to the plant whose question is up, and a right answer waters it. A plant is as tall as the best level since the run began, so a miss never harms it; the ladybird on its stem sits at the level now, so the drop is still shown honestly. A new whole level gives a badge with its number, confetti and a butterfly that stays. The page hands the strip a way to read the levels (`Garden`), so no new event was needed.

**Daily Mix, as built** (`pathStrip.ts`, `pathArt.ts`). The set is twenty stepping stones over a lake, from dawn to sunset, one for each answer. A right one lights the stone in its operation's colour, a miss leaves it grey and cracked with a fish on Pi's head. A stone shows its operation only once it's answered, so the strip never says what's next. After the last stone Pi hops ashore, the flag goes up and the view draws back over the whole path, with a rainbow if nothing was missed. `Drill` got an `outro` prop for that: the clock and the score stop at the last answer as before, only the results wait 2.4 seconds, and a tap or key skips it. A strip that turns up in the middle of a run (a window made taller) reads the answers so far.

**Review, as built** (`boxStrip.ts`, `boxArt.ts`). A pile of cards on a stool, Pi with the one that's up, and a box with a face. A solved card flies into the box; a card that clears box 5 of the deck flies in gold. The strip follows the page's queue (`Deck`): a first miss puts the card back on the pile, where it's asked again, a second one leaves it on the floor for another day. When none is left Pi hops on to the lid, a heart snaps shut and Pi nods off. End game skips that, since the pile isn't empty.

**Worth knowing.** The strip hides at 760 pixels and under, and a phone browser with its bars showing is often shorter than that, so many phones only show it in the installed app. In Sprint it costs no room, so it could show there on shorter screens too: the user's call.

**Done when.** Answers per minute don't fall: play ten Sprints each way before and after (only the user can: a script measured the wait for the next card, not a person). No layout moves when a strip appears.

---

## Balance

**Status:** ✅ #179 · **Wave:** 3 · **Was:** 5 of 12, **now** 10 · **Route:** A almost from the side, or D · **Size:** M

**Today.** `Seesaw` in `BalancePieces.tsx` is a thin bar that turns on a spring, with `Critter` coins in dashed boxes at each end. The coins have two dots for eyes and no feelings. Pi has good lines while it decides.

**What's flat.** A seesaw is the most physical toy there is, and this one is a line.

**The idea: a real plank in a playground.** A thick board on a log, coins with weight and faces who climb on, sit in a row and hold tight.

| Moment | Today | Then |
|---|---|---|
| A new round | It is all there at once | The coins hop into line one after another; a tap cuts it short |
| A coin is picked up | A ring, 6 pixels up | It stands on tiptoe and looks at the seesaw |
| A coin gets on | It slides there, a clink | It hops up and the plank gives. As today, it leans toward the end with *more coins*, so you can match the numbers, and Pi keeps a hand on it: this isn't the weighing yet |
| Weigh with ends that don't match, or nobody on | The button is dead | Pi shakes its head and the plank knocks twice toward the fuller end |
| **Weigh** | Pi's face, and a wobble of 0.8 s | With equal numbers it sits level. Pi lets go and everyone holds their breath. It trembles for the last 200 ms. This is the whole game in a fifth of a second. Still 0.8 s in all, and a tap hurries it |
| It tips | The bar swings on a spring, the high coins hop | The low end thumps into the grass. The high end flings its coins a little into the air, and they land in a heap on each other |
| Even | The same, without the hop | It sways, both ways, and stops. Everyone breathes out |
| Coins that are cleared | They fade | They sigh, wave, and sit down on their own spot. They can still be put on the seesaw, as coins known to be real |
| Naming: a coin is tapped | A ring | It steps forward |
| The right coin named | A line of text, then the results | It tries to walk off. Pi's trick is up, and it spins to show it's hollow, or lead |
| Named too early | A coral ring on another coin | That coin raises a hand: it could have been that one too |
| Waiting | Nothing | They blink, look about and fidget, all alike |

**Found while reading the game.** On a 390 × 844 phone the page is about 1,300 pixels tall and Weigh is below the fold, so the seesaw and the tray have to become one picture. A How to play already exists (`BalanceHowTo.tsx`, `balanceHowto.ts`), and it uses the same pieces, so it moves over with them. A separate bench would have to hold up to 13 cleared coins at a size you can still tap, and would move coins away from where you last saw them. So each sits down on its own spot instead.

**Was in the lab.** Three looks on one engine, on the real rules, with a button for each big moment and slow motion. The seesaw and the tray are one picture, with real buttons laid over the coins.

| Look | What it is | Costs |
|---|---|---|
| **Playground** | The plan as written: a plank on a log. Pi holds it still from behind, then lets go | Pi is half hidden by the plank, so its face does less |
| **Pi is the scales** (picked) | Pi holds a tray in each hand, screws up its face, and one arm drops. The picture says the rule: Pi decides which way it goes | It isn't a seesaw any more, and the word is in the game's text and How to play. Trays move up and down, so less swing. The two trays reach the edges of a phone |
| **Splash** | A plank over a pond, Pi riding the middle. The low end goes under | The water covers the count on the low end after a weighing. The most to paint each frame |

**It must not give anything away.** Pi hasn't chosen a fake until the end (see the top of `src/lib/balance.ts`). A nervous coin would be a lie. All coins still in question feel the same.

**Files.** `BalancePieces.tsx` (`Critter`, `Seesaw`, `SeesawEnd`), perhaps a `balanceShow.ts`. The three path cards stay HTML: they're the strategy, and they're read. `src/lib/balance.ts` untouched.

**Goes well with** [`balance-1` How far can you push it?](../hooks/balance.md).

**Done when.** The tremble before it tips makes you hold your breath. A test shows no mood depends on which coin Pi might pick.

**Built** (#179), as **Pi is the scales**. The show is `balanceShow.ts`, drawn by `balanceArt.ts` and put on the page by `BalanceStage.tsx`, with a real button over every coin. The rules, the levels and Pi's choice didn't change; only words did (trays, not ends; coins wait in line, not in a tray). What was settled on the way:

- The show is never told which coins Pi could still pick, only which are cleared. Tests hold it to that: every frame of the hush is the same whichever way it will go, and coins still in question in the same place always wear the same face.
- A move made while Pi decides hurries the drop, is kept, and is played after it.
- A win is saved the moment the fake is named, so leaving during the ending keeps it. A tap skips to the results. The ending is bigger without coaching.
- On 390 × 844 it all fits once play starts and the tab bar slides away. On 360 × 640 the paths and buttons are a short scroll below the trays.

**Given more depth at the user's ask.** The tent is seen through a small pinhole camera that turns about the trays, so they stay put while the wall, poles, flags, ring and coins slide by their depth (`see` in `balanceArt.ts`). It leans with the phone or a mouse, drifts a little by itself, and creeps closer in the hush. The trays became dishes you see into, more from above as they drop, each with a shadow that closes in. Coins are thick: they turn to look and tumble end over end when flung. A test holds the lean small enough that a coin never leaves its button.

**Not checked.** The sounds were written without being heard, and neither the tilt nor the game has been on a real phone. Whether the tremble makes you hold your breath is for a player to say.

---

## Bigger

**Status:** ✅ #163 · **Wave:** 3, after Balance · **Today:** 1 of 12 · **Route:** D · **Size:** S

**Today.** Two buttons with a sum on each, a minute on the clock, two sounds. `Compare.tsx` is one short file and the plainest game in the app.

**The idea: big scales.** The two sums sit in two pans, held level. You tap the one you think is heavier. The scales let go, and they tip *by how much it really was*: a clear win slams, 0.62 against 0.625 barely creeps. After a wrong answer you see how close it was, which is the thing worth learning.

- Right: your side drops, the other one's weight pops off the top. A streak makes heavier thuds.
- Wrong: the scales go the other way under your finger.
- Close: they hang for an extra moment. Only here.
- The next pair drops in while they swing back, inside 250 ms. The clock never waits for them.
- Pi stands on the middle and slides down to whichever side wins.

**Files.** `Compare.tsx`, a new `ComparePieces.tsx` with Balance's plank. It has no How to play, and with scales it hardly needs one.

**Done when.** You can feel how close it was with the sound off, and scores over ten runs are no lower.

**Built (#163).** On a seesaw, not scales: after a first plain build the user asked for better, three looks went to the lab (Seesaw pals, Candy scales, Tug of war) and they picked Seesaw pals: two pals on Balance's plank hold up the sums, and the light one is flung on a clear win. Otherwise as above, with three choices made on the way: the next pair is tappable the instant you answer, so the close-call hang only holds the scales behind it; each half of the scales is the tap area, so a moving pan never costs a point; close means under 1.5% (about 1 pair in 10). The user also asked for pairs that aren't obvious, so `src/lib/compare.ts` changed too: no side wins in every part, powers meet products, and fractions meet percentages. Harder pairs mean scores are not comparable with old runs. Not yet played in a browser.

---

## Robots

**Status:** ✅ #167 · **Wave:** 3, after Roll · **Was:** 7 of 12, **now** 11 · **Route:** A, the table camera · **Size:** L

**Today.** The cast is already excellent: Zip, Bop and Pip (`CAST` in `RobotsPieces.tsx`) with moods, blinking, voices, lines, eyes that follow, and reactions to being hit. A robot hitting bricks already jolts them and raises dust. It all happens on a flat chequered square seen from straight above.

**What's flat.** Only the room. That makes it the easiest large win here: the characters come for free.

**The idea: a toy room you look down into.** Chaser's camera, brick walls with height, a polished floor. Robots are little solid boxes on wheels.

| Moment | Then |
|---|---|
| Send one | It leans back, wheels spin, and it shoots off, leaving skid marks |
| Hits a wall | 60 ms freeze, nose flat, then the bricks and dust it has now, with height |
| Hits a robot | Both rock. The one that was hit turns round to complain, and its line comes with it |
| Can't move | It strains against the wall and its wheels spin |
| Bumper, door, portal, sticky pad | Real things: a sprung wedge that twangs, a flap that swings, a hole that swallows and spits out, a puddle that stretches |
| Zip on the star | Zip jumps, the star goes up with it, and whoever helped gets a high five |

**The careful bit.** Walls near you hide the squares behind them. Keep them low (a third of a robot) and see-through on the side toward you. The spots a robot can reach must always show in full.

**Files.** New `robotShow.ts`, `robotArt.ts`, `RobotStage.tsx`, on Roll's floor. The feelings and lines in `Robots.tsx` stay and drive the show. `src/lib/robots.ts` untouched.

**Goes well with** "one room, five stars" from the research Doc: robots stay where they stopped and a new star appears. A room worth looking at is worth staying in.

**Done when.** On the biggest board every wall and every reachable spot is clear at 390 pixels, in both themes.

**Built.** Straight from the user's note, with no lab round. `robotShow.ts` (the show), `robotArt.ts` (robots, bricks, pieces, star), `RobotStage.tsx` (canvas, bubbles placed by the camera, a real button on every spot). How to play is played by the same show. What the build decided:

- Robots hide the squares behind them too, not only walls. So the spots, the trails' ends and the hint squares are painted on the floor and again, faintly, over everything.
- The camera leans back 0.9 (Roll's is 0.86), so a box shows its front and its top about equally.
- Faces sit on each box's front, and the robots always face you (the user asked for more emotion, and a robot turned away hides its face). So the one that was hit winces and jumps instead of turning round.
- After the user's first look ("in the right direction"), the slide became one smooth run along its path, the robots squash and stretch like jelly (soft springs that wobble two or three times), they pull faces for a moment (bracing, a wince, gritted teeth, blushing at a high five), and their lines are speech bubbles drawn in the room that ride along with them.
- "Whoever helped" is every robot but Zip that moved on the board.
- A screen reader hears every line from a hidden live region beside the canvas.
- With reduced motion: short plain slides, no freeze, shake, skids or flying bits, and a resting room isn't repainted.

---

## Deck Run

**Status:** ✅ #172 · **Wave:** 3 · **Was:** 4 of 12, **now** 11 · **Route:** A, the table camera, cards upright · **Size:** M

**Before.** Tidy candy cards (`NumCard`, `OpChip` in `DeckRunPieces.tsx`) that slide into a line. Banking bumps a number.

**What's flat.** No table, nobody across it, and the best part of any card game, watching your line score, is one number changing.

**The idea: a card table with Pi as the dealer.** The table top is tilted, the cards on it stand a little toward you so they stay readable.

| Moment | Before | Now |
|---|---|---|
| Deal | The cards are there | Pi tosses them across and they land on their feet |
| Play a card | It glides to the line | It snaps down with a puff, its neighbours hop, the ones on the line shuffle up |
| The wrong kind of card | A tap sound, nothing moves | It shakes its head, and the ones that can go next put themselves forward |
| Doesn't fit (below 0, doesn't divide) | It shakes in the hand, a line of text | It flies to the line, bumps the last card and slides back into your hand. The same line of text |
| Wild 7 | A picker of ten values | The same picker, over the rail |
| Undo | It glides back | It hops back |
| On target | A sound, the button pulses | The line lifts and hums on a lit strip, the board with the target lights up |
| **Bank** | The number bumps, everything shows at once | Each card scores in turn, 0.17 s apart and getting faster, a note higher each, its chips flying under Pi, who rides them towards the bell. A perk stamps its seal on the card it fired on |
| All in | Hidden in the total | The whole line jumps at once |
| Par | Confetti and a card of text | The last card jumps highest and slams, a freeze, the bell rings, Pi loses its hat, the line dances |
| Under par | The best line, spelled out at once | Pi jumps for the bell and can't reach it, with how far short beside it, then slides over the line you missed, face down. A tap turns it, one card at a time |
| Pass | A card of text | Your cards drop away, then Pi's line, face down |
| Waiting | Pi blinks | Pi flips a chip, looks about, yawns |
| A tap while it counts | Nothing | It finishes at once |

**What was in the lab.** Three looks on one engine (now only in the history at `45e3d65`), on the same rules. The user picked **Chip tower, living cards** on 29 December 2026.

| Look | What it is | Costs |
|---|---|---|
| **Dealer** | The plan as written: flat cards, spins and slides, chips in piles of five in front of you | The calmest one. How close you were to par is only in words |
| **Card folk** | The cards are alive: ten characters and four operators, no two with the same eyes. They hop and jump | The number is a little lower and smaller on the card to make room for eyes |
| **Chip tower** (built) | When you bank, the camera looks up, and each card's chips push Pi towards a bell that hangs at par, in that card's colour | The table is small while it counts. The round's par shows as the count starts, not after it |

**Living cards** was a switch, so the tower could have the characters of Card folk. The tower is the only one where par is something you see.

**One canvas instead of route C.** The plan said CSS cards on a tilted table. The deal, the chips and the tower all cross the table in the air, so it's drawn like Roll and Pancakes, with real buttons laid over the hand ([K7](kit.md#k7--taps-keys-and-screen-readers)).

**Files.** `src/components/deckrunShow.ts` (the show), `deckrunArt.ts` (the cards, Pi, the table), `DeckRunStage.tsx` (the page's side), `src/lib/deckrunScore.ts` (a line's points card by card). `src/lib/deckrun.ts` is untouched. The round is settled the moment it's banked, and the show only counts it out.

**Learned.** Par is a height here, so "how close was I?" needs no words. Eyes stick out over the top edge of a card, so the number stays the biggest thing on it. A single big eye shut for joy looks like a frown, so the one-eyed ones keep theirs open. The score is the builder's own; nobody has played it on a phone at the time of writing, and the sounds were written without hearing them.

**Goes well with** "a bar you have to clear" (the research Doc's first pick of all): today a run can't be lost. It's a rule change, so it needs the user's yes, and it's what would make this table matter. Do the table first or both together.

**Done when.** Scoring a five-card line takes under 1.2 s (1.12 s at most), and a tap finishes it at once. Both are tests.

---

## Nim

**Status:** ✅ #193 · **Wave:** 3 · **Was:** 5 of 12, **now** 11 · **Route:** D · **Size:** M

**Built (2026-12-31).** This idea, in 3D, with Ip across the table (Ip is the opponent now), Pi beside your bowl, and macarons in place of sweets. Picked by the user from a playable lab prototype. They found Ip's stretching arm weird, so Ip goes to the macarons instead: no arm ever gets longer. What's below is the plan as it was. Not measured: a real phone's frame rate.

**Today.** Sweets heaped on plates (`Mound` in `NimPieces.tsx`). What you'd take lifts together, then flies to your bowl. Pi's gulp when you leave it a losing position is a fine touch, and also the only one.

**What's flat.** It's a duel with nobody across from you, and the last sweet goes like every other.

**The idea: you and Pi at the same table.** Pi sits on the far side with its paws on the edge. The plates are between you, a bowl on each side.

| Moment | Then |
|---|---|
| Your finger on a heap | The ones you'd take squeal and hold on to each other |
| You take | They tumble off the top and rattle into your bowl, one after another, and stay there in a heap |
| Pi's turn | A paw comes across, stops over what it wants for half a second as now, then takes. In front of a position it can't win it takes longer and one ear goes down |
| You leave Pi a lost position | Pi freezes with a paw in the air. Gulp |
| One heap left | The table goes quiet, everything else dims |
| The last sweet | It's picked up in slow motion. The winner eats it. The loser watches |

**Be honest with it.** Whatever Pi's face says must be true: `isCold` in `src/lib/nim.ts` already knows. Today's worried mood uses it.

**Files.** `NimPieces.tsx`, `Nim.tsx`, with a small `NimTable.tsx` for Pi and the paw. Every sweet stays a real button.

**Goes well with** [`nim-1` Pi's rule book](../hooks/nim.md). The research Doc measured that one trick wins every duel. New rules need a table where Pi can hold up a card that says what tonight's rule is.

**Done when.** With no text at all, you can tell whose turn it is and who took the last one.

---

## Cut

**Status:** ✅ #178 (Building site) · **Wave:** 3 · **Was:** 4 of 12, **now** 10 · **Route:** D, with the clock from [K2](kit.md#k2--the-timeline) · **Size:** M

**Before.** Candy canes on a cake. A cut made everything that came off drop as one stiff piece, off the bottom of the screen in 0.85 s. Falling is the reward in this game, and it was one shape leaving.

**The idea: it's a tower, so let it fall like one.** The drawing stays flat to look at, because what's joined to what is the whole puzzle. Everything gets weight instead. #166 built that with canes; #170 tried three other places for it, and the user picked the building site.

| Moment | Then |
|---|---|
| A new site | Beams swing in from the ground up, under half a second each. A tap needn't wait |
| Standing | The frame sways a hair, taller towers more |
| You think | Ip looks round, hops its hard hat, plots or naps, by chance alone |
| Your finger on a beam | It bows. What hangs from it trembles in yellow, and the line says what it costs |
| Ip's beam tapped | It knocks twice and Ip says whose it is |
| **The cut** | Two strokes of the saw, 60 ms freeze, a crack |
| It comes down | Each beam on its own with its own turn. It hits, bounces, raises dust and shakes the site by how hard it hit; some stand on their end |
| Four beams, or two of Ip's | A moment of slow motion and TIMBER! |
| You bring down Ip's beams | Ip watches them all the way down, then looks at you |
| Ip's turn | Ip walks to its beam with its own saw and marks it in chalk. A tap makes it run |
| Someone can't cut | They saw at nothing, twice. Then the winner's beams left are counted, one note each, and "nothing to spare" is said out loud |
| You win without coaching | The crane's hook comes down and carries Ip off |

**Where.** `CutPieces.tsx` and `cut.css` (the board), `src/lib/cutFall.ts` (the falls, tested), `Cut.tsx` (Ip's beats, on the kit's `Clock`). `src/lib/cut.ts` is untouched.

**Different from the checklist, on purpose.** A tap while Ip moves hurries Ip but is not kept as your next cut: the frame changes on Ip's turn and there's no undo, so a double tap would cost a beam.

**Done when.** No two falls look alike, and a fallen beam never covers a standing one you need to see. Both are tests in `cutFall.test.ts`.

---

## Digit span

**Status:** ✅ #171 (Toy table) · **Wave:** 4 · **Was:** 3 of 12, **now** 10 · **Route:** A, the road camera, or D · **Size:** M

The page is `Memory.tsx`.

**Before.** Digits popped up in the middle one at a time, then you typed them. Chunks put them on tiles of three, which was a good idea in plain clothes.

**The idea: a train.** Each digit rides past in a wagon and into a tunnel. Then the platform is empty and you call the wagons back in order. It fits this game better than any other because the train *is* the rules:

- **In order:** the train comes out of the far end of the tunnel, engine first.
- **Reversed:** it backs out. The last wagon comes first. Nobody has to explain "backwards" again.
- **Chunks:** wagons are coupled in threes, each three one colour.
- **One more digit:** one more wagon on the platform next time, so you see the train you're working up to.

| Moment | Then |
|---|---|
| A digit | A wagon rolls through, clack-clack on the joints, its digit big on the side |
| You type one | Its wagon rolls out with your digit on it |
| All right | The whole train whistles and goes |
| One wrong | Everything after it bumps up behind it. The wrong wagon shows what it should have been |
| A new best | A flag on the engine, and it stays on |

**It's a memory test, so the test can't change.** Each digit is on screen for exactly as long as today, still, at the centre, at the same size. The train moves *between* digits. No digit on a wagon that's still in view when the next one shows.

**Files.** `MemoryPieces.tsx`, `Memory.tsx`. `src/lib/memory.ts` untouched.

**The time, pinned.** `src/lib/memoryTime.ts` says when each digit can be read, and its test holds that to the timers the page had: forwards and backwards 0.8 s each, one a second. A board has a blind that is up for exactly that long, and the train only rolls while every blind is down.

*Chunks* already kept a digit up until its three were full (3 s, 2 s, 1 s), which "no digit still in view when the next one shows" would cut to 0.8 s and make harder. So its times stay as they were, three wagons stand still together, and the rule holds between one three and the next. The old tile flew off while the next digit was already up; a train can't, so each new three comes 0.2 s later.

**Two traps.** A flag with the best span on it put one more digit next to the ones to remember, so it has a star. A wagon called back moves, sounds and looks the same right or wrong, and its note is its place in the row, never its digit.

**Looks tried.** One train, three places, and the user picked **Toy table** (2026-12-29): the whole track on a table with both ends of the tunnel in view, so in order and reversed explain themselves with no cut. Its cost is that digits typed back are smaller than before (37 px at 4 digits, 27 at 9, on a 390 px phone; it was 48). Not picked: **Station** (from the platform, bigger digits, but in order the view has to travel to the far end) and **Mountain line** (the station, with a map where every right answer climbs a stop; the climb would still fit this look).

**Built.** `trainShow.ts` (the show), `trainArt.ts`, `TrainStage.tsx`, `MemoryHowTo.tsx`. What the build decided:

- The start screen has the train on it, waiting at the end it will come out of, so Forwards and Backwards show what they mean before a run.
- A small train at the top has a wagon for each digit and fills as they pass (it was a row of dots). After a right answer the new wagon drops onto its end.
- There are only as many wagons as digits, so one digit too many is refused with a jerk. Forwards used to let you type past the end.
- The last miss of a run stays up for 1.5 s before the results, as Chunks already did, so you see which wagon slipped. A tap or Enter skips it.
- The flag flies once there is a best, and a new best hoists it again, once a run. On a first run it goes up without the words.
- One wagon wrong is a near miss: a softer brake and SO CLOSE!
- The pals stay quite still while digits are up. They hop while you type, nod off after 9 quiet seconds, cheer and gasp.

**Done when.** The time each digit can be read is the same as before, checked in a test.

---

## Borders

**Status:** ✅ #176 · **Was:** new, **now** 11 of 12 · **Route:** A, the table camera · **Size:** L

**The idea: a layer cake you want to pick up.** Areas are blocks of cake with a real cut between them, on a stand that turns.

| Moment | Then |
|---|---|
| A new cake | Its areas fall onto the stand one by one, each a note higher, while the stand swings round to face you |
| Pick up a square | It lifts with its fruit, which gets a fright. Everyone looks at it, and gold pearls show where it can go |
| Trade | Two squares cut out, fly past each other and turn over once. Their fruit hop out of the way. A short freeze, crumbs, and the squares next door feel it |
| An area changes hands | New icing runs out from the cut, and the fruit that now win jump as it reaches them |
| Not allowed | Both squares strain and drop back, and the ones that would come loose shake inside a red ring |
| A win | The light goes down, each area won stands up with a candle, then the whole cake turns once under "10 beat 15!" |
| Can't be done | The icing goes plain and berries hop into threes. The last three is one short |
| You think | Fruit blink and glance about, and now and then one can't sit still |

**What the build decided.**

- Colour says who wins an area, so it can't also say which area is which. The cuts do that: a real gap, and a rope of cream piped inside every edge.
- Most squares have no legal trade at a given moment, so a small pearl marks those that do. Without it, picking felt like guessing. Which trade is good is still yours to find.
- Fruit only feel what anyone can see: glad in an area they win, hopeful when one short, sad otherwise. They never know whether the cake can be done.
- The candle stands on a blueberry's square, so it never hides a berry.
- Swipe beside the cake to turn the stand. It swings back, so the board is always where you left it.
- With reduced motion: squares change places at once, no turn, shake, freeze or flying bits, and a resting cake isn't repainted.
- About 1 ms a frame (median, desktop browser with no graphics card).

---

## Kitchen

**Status:** ✅ #177, in real 3D (the dinner party), 12 of 12 by the builder's own count; not yet played on a phone · **Size:** L

**The idea: a kitchen that is hungry.** The knife, the pan and the oven are characters. They love to work and fall asleep when they have nothing to do, so an idle station, the thing the puzzle is about, is something you see.

| Moment | Then |
|---|---|
| A new kitchen | The dishes drop onto their plates one by one |
| Send a dish | It hops to its station, which wakes up. The oven gulps it down |
| The clock runs | The cleaver hops along the dish, the pan tosses it over flames, the oven munches. A ring round each counts its minutes down |
| A step is done | The dish hops back changed: sliced, browned, baked. The counter bell rings, a note higher each time |
| Its station is busy | The dish shakes its head, the station frowns, and Pi says for how long |
| Nothing to do | The station nods off, with z's |
| Served | Everyone grins and the dishes jump. At par it's PERFECT! and a shower of stars |
| Late | The stations look worried |
| After | One strip per station, with the chain that decided the finish outlined |

**What the build decided.**

- Time stands still while there is a choice. The puzzle is the order, never how fast you tap.
- When nothing can be sent the clock runs by itself, so Wait is only ever a real decision.
- A tap while the clock runs is kept and hurries it, so a fast player never waits for the show.
- Par is hidden on Medium and Hard, because a missing par would give away a kitchen that can't be done.
- The strips after dinner outline a chain, not "the bottleneck": sometimes the finish is decided by several stations handing over to each other.
- With reduced motion: no tossing, chopping or z's; dishes slide instead of hop, and a resting kitchen isn't repainted.

### Second lift: real 3D

The user, 30 December 2026: "Cam we uplift it add 3d and make it much more fun than we have". The first version has a camera, but every character and dish is a flat drawing standing in it, and all you do is tap.

**What makes it 3D.** `src/components/show/solid3d.ts` is a small WebGL 2 painter written by hand, about 200 lines and no new package: round solids, one sun, real shadows, a camera you can turn. The rules, boards, par and stars don't change, and the timing, waiting taps and undo still come from `kitchenShow.ts`.

| Moment | First version | In both looks |
|---|---|---|
| Send a dish | Tap, and it hops | Tap, or **grab it and throw it** at a cook. It tumbles through the air |
| The wrong cook | Can't happen | It spits the dish straight back |
| A cook is busy | A shake of the head | It turns red and shakes its whole head |
| Cooking | Chips and puffs | Real slices with an inside. The cooks are the band: the knife ticks, the pan shakes, the oven plays bass, and all three at once get a tune. Overlapping work is the point of the puzzle, and now you hear it |
| You think | They sleep | They sleep, look at your finger, and jump when you poke them. Drag to look round |
| Time passes | A clock on the wall | The sun goes down, and touches the edge of the island at 7:00 exactly |
| Perfect | A word and stars | Fire or a party, the camera swings round, paper everywhere |
| Late | Worried faces | It gets dark |
| Can't be done | Numbers on a card | The busiest cook gets every dish that needs it, one on top of the other, counting up past dinner |

**The two looks.**

- **Three-headed dragon.** Each head is a cook: one chops with its teeth, one breathes fire, one swallows a dish whole and spits it out baked. A mouth holds one dish, so the picture *is* the rule.
- **Dinner party.** The knife, pan and oven from the first version made solid, and a guest for every dish: a bear, a cat, a frog, a bunny. Each watches its own dinner, eats it when it's ready, and bangs the table when it's late.

**The pick: the dinner party** (the user, 30 December 2026). The builder had recommended the dragon.

**What the build decided.**

- `kitchenShow.ts` still runs the clock, the waiting taps and undo. `kitchenScene.ts` stages it, so nothing about the puzzle was written twice.
- Without WebGL 2 the first version is drawn instead, from the same show.
- Guests watch their own dish and nothing else, so a face never hints at a good move.
- A throw is only another way to tap. On the wrong cook it changes nothing and costs nothing.
- A finger that starts on a dish picks it up; anywhere else it still scrolls the page.
- The proof adds up at the busiest cook only after "Can't be done" is claimed and right.
- With reduced motion: no tumbling, confetti, shaking, camera swing or snoring, and a resting kitchen isn't repainted.

---

## Log

- 2026-12-30 · #177 · Kitchen added, built on the table camera from the start.
- 2026-12-30 · #176 · Borders added, built as a 3D cake from the start.
- 2026-12-29 · #171 · Digit span built (Toy table).
- 2026-12-29 · #162 · Checkout built (Ride).
- 2026-12-28 · `claude/feel-roadmap` · All sections written.
- 2026-12-30 · #177 · Kitchen rebuilt in real 3D as a dinner party, picked by the user over a three-headed dragon.
