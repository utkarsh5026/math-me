# Blender: redesigning the games we have

**The goal: every game MathMe has today gets redesigned with Blender, as far as its puzzle allows.** Real, soft, smooth things you want to pick up, in a place that somebody lives in. Set by the user on 31 December 2026, after Nim: "we need to [be] very ambitious and we will design our current games with it".

Ambitious means a new idea for the game, not a nicer picture of the old one. Nim didn't get better sweets. It got a table, towers, weight, and Ip hopping over to take its share.

**Where this fits.** Three plans meet in every redesign. `CLAUDE.md` always wins.

| Plan | Answers |
|---|---|
| This page | Which game next, what Blender does for it, how to make the models |
| [`docs/feel/`](../feel/README.md) | What the level is (9 of 12 or better), each game's idea and moments, the "Done when" list |
| [`docs/characters/`](../characters/README.md) | Who Pi and Ip are, and the look every character must pass |

To start a game: `/lift <game>`. Everything in the tables below is an **idea to try in the lab, not a decision**. The user picks from playable looks.

---

## What the user wants to see

- **Smooth.** "Make sure that everything [is] smoother." Round, soft light. **No fur.**
- **Cute and welcoming, never scary.** The rules are in [the look](../characters/README.md#the-look-rules-for-a-character).
- **Natural movement.** A long stretching arm looked weird. A character walks to what it wants.
- **Something to play with,** not a picture: the lab version runs on the real rules.

## What Blender gives a game

1. **Shapes that can't be drawn by hand:** cloth with folds, a biscuit's ruffled edge, a carved letter, dough.
2. **Soft shade in every corner,** worked out once in Blender and stored in the model, so a phone does no work for it.
3. **One cast for the whole app.** The same Pi and Ip in every game. The world around them is each game's own: see [A world of its own](#a-world-of-its-own).
4. **Pictures as well as models.** Blender can also render a thing once, for flat boards and for phones without 3D.

What it doesn't give: feelings, sound, a good idea. Those are still ours.

## A world of its own

**Every game gets its own world. Pi and Ip are what they share.** The user, 31 December 2026, after the first four: the Blender games had started to feel the same, where the 2D ones each had a place of their own. Side by side it was plain. All four use the same sun from the same side, the same smooth, slightly shiny pastel, and two have the same hills and round trees.

**Before any modelling, write down five choices for the game:**

| Choice | Ask | Not only |
|---|---|---|
| **Place** | Where are we, and who lives here? | A table or a hill under a blue sky |
| **Light** | What is the lamp, where does it stand, what time is it? | `LIGHT` and `DARK` with a new sky colour |
| **Material** | What would it feel like in your hand? | Smooth and slightly shiny |
| **Camera** | Where are you standing? | Looking down at a table |
| **Colours** | Which two or three does the whole picture live in? | Every pastel at once |

**The rule:**

1. A new game may match any one finished game in **at most one** of the five. Check it against every row below.
2. **The light is never the one that matches.** It changes a picture the most.
3. **The lab looks differ from each other in the same way:** another world, not another colour.
4. **The side-by-side test.** Put a phone screenshot of the game next to every finished one. With the title covered, you should know at once which game it is. Show the user that picture with the lab looks.

**What never changes:** Pi and Ip and [their look](../characters/README.md#the-look-rules-for-a-character), smooth with no fur, cute and never scary (a dark place is cosy, not creepy), and a puzzle that is easy to read. Both themes still work: a world that is always night can stay night in the light theme, as long as it reads well in both.

**Taken so far.** Add a row when a game ships.

| Game | Place | Light | Material | Camera | Colours |
|---|---|---|---|---|---|
| **Nim** | Ip's garden table, hills and trees | The shared soft daylight | Macarons, cloth, smooth bowls | Across the table | Pink, lilac, sky blue |
| **Slide** | A toy tray on a playroom floor | The shared soft daylight | Painted wood | From high above | Mint, with yellow, pink and blue blocks |
| **Make 24** | A baker's table | The shared soft daylight | Dough, a wooden board, cloth | Down at the table | Cream and pale blue |
| **Pancakes** | A picnic on a hill, trees and clouds | The shared soft daylight | Thick, soft pancakes | From the side, low | Sky blue, green, gold |
| **Curtain** | A small theatre, from the stalls | A dark house, one spotlight and warm footlights | Velvet, brass, old boards | Straight on, from behind the audience | Crimson, plum, gold |
| **Past Me** | A snowy garden | Pink dusk behind everybody, and a warm lantern in every hand | Snow, ice, fir | Straight on, from high up | Lilac, white, fir green, lantern amber |
| **Dollar Game** | An open pop-up book on a blanket | A small reading lamp, then light from inside paper houses | Cut card with a white edge | Across the page, from above | Cream, coral, teal |
| **Beat Tables** | A pier over the sea, a bandstand at its end | A low sun behind the stage that sets with the song; a rising moon in the dark theme | Frosted sea glass on weathered boards | Down the length of the pier | Coral, gold, deep teal |
| **Mines** | A wooden bed of turf, with a mole's hill beside it | Low sun from the left, just after dawn | Turf over crumbly soil | Straight above | Grass green, soil, cream |
| **Roll** | An open sewing basket on a window seat | Sun through a window, with the shadow of its bars across the board | Stuffed felt, stitching, woven cane | High, turned a little to one side | Moss green, oat, mustard, red |
| **Keys** | A station on the sea bed, a room deeper behind every hatch | Light off the waves, a warm lamp over your shoulder, a green one for each open lock; bluer and darker the deeper you go | Painted steel, brass, water on the glass | Straight on, leaning round the hatch | Submarine yellow, teal, red wheel |
| **Wrap** | An oasis, from above and a little to one side | A hard high noon sun with sand throwing light back up; the last gold hour in the dark theme | Thrown clay, turquoise glaze, sand | High, turned to one side | Sand, turquoise, terracotta |

These four were made before the rule and share a light. That daylight is now used up: the next game brings its own.

**The painter has to learn some of this.** Today it has one sun and is best at soft things. Curtain's lab looks added a spotlight, up to eight small lamps (`spot` and `lamps` in a mood), paper that a lamp shines through (`thin`) and hanging cloth (`hang`). Beat Tables' pier added frosted glass that light comes through (`glass`, see-through with an `alpha`), a sea that mirrors the sky (`sea`), and a sky rendered in Cycles as one 24 KB picture (`src/lab/blender/beat_sky.py`). Clear glass you can see things through is still to be added. Build each inside the first game that needs it, then share it.

## Use all of Blender

**Don't hold back on which parts of Blender to use.** The user, 31 December 2026: we should not restrict ourselves when deciding which Blender capability we can use. So far we have only used sculpting by script, baked shade and one physics test. That is where we started, not where we stop.

Start from the best idea for the game, then find how to get it onto a phone. "A phone can't run that" is rarely the end: Blender does the heavy work once, on our side, and the app plays back the result.

| Blender can | For example | How it could reach the phone |
|---|---|---|
| **Sculpt and shape** (modifiers, geometry nodes) | A whole village, a hundred different biscuits | Models |
| **Simulate** solid things, cloth, soft bodies, water, smoke | A tower that topples, a curtain that falls, syrup that runs | Movement worked out once and stored, or a short run of pictures. Tried once: 54 falling sweets took 60 KB |
| **Animate** with bones and shape keys | A character that walks, dough that squashes | Stored poses that the app blends between |
| **Paint and texture** | Wood grain, glaze, crumbs | Colours in the model, or small pictures wrapped round it |
| **Light and render like a film** (Cycles) | Glass, glowing windows, a sunset | Light baked into the model, or finished pictures and backgrounds |
| **Draw in 3D** (Grease Pencil) | A comic that moves | Pictures or lines |

Only the first row, baked shade and that one simulation have been tried here. The rest are ideas to prove in the lab.

- **If our painter can't show it yet, teach the painter.** That is part of the job, not a reason to choose something smaller.
- **Ambitious in the lab, careful in the app.** A lab look may break the size limits below to find out whether an idea is worth it. What ships has to run well on a phone.
- **What stays fixed** is there for the player, not to limit Blender: the puzzle can be read, the rules don't change, nothing is scary, and it is smooth, with no fur.
- **Stored movement never decides anything.** The rules say what happens; a simulation only shows it.

---

## The three ways in

A camera costs clarity, so how much of a game turns 3D depends on what the player has to read.

| | Way | When | Example |
|---|---|---|---|
| **W** | **Whole game in 3D.** The board and its pieces are Blender models | The pieces are solid things you handle, and nothing small has to be read | Nim, Kitchen |
| **S** | **3D stage, clear board.** Somebody and something in 3D beside, behind or after a board that stays flat | Numbers, letters, crossings or a count must be read exactly | Pi catching stars on the results screen |
| **P** | **Pictures.** Blender renders each piece from a few sides, and the page shows the pictures | Many small characters on a flat board | None yet: step C6 in the characters plan |

If W and S both work, try both in the lab. The way given for each game below is a first guess. A lab look that keeps the board just as easy to read may go further.

---

## Every game

**Today** is the score out of 12 in [`docs/feel`](../feel/README.md#where-every-game-stands). Status: 💡 idea · 🧪 in the lab · 🔨 building · ✅ shipped (PR) · ❌ dropped (why).

### 1. First: the most to gain

Flat today, or already in 3D with the models half made. In this order.

| | Game | Today | Way | The idea |
|---|---|---|---|---|
| ✅ #193 | **Nim** | 11 | W | Macaron towers at Ip's own table |
| 🧪 | **Kitchen** | 12 | W | The soft-toy cast the user liked is in the lab. Left: food to match, then into the real game (steps C1 and C2) |
| ✅ #195 | **Slide** | 10 | W | A wooden toy tray: painted blocks with the numbers cut in, that knock into each other one after another, and Pi living in the gap |
| ✅ #196 | **Make 24** | 2 | W or S | Four lumps of dough with their numbers pressed in. Squash two together and they become one. The last goes on Pi's scale, and 24 rings the bell. Numbers always face you |
| ✅ #218 | **Beat Tables** | 2 | W | A sea-glass xylophone at the end of a pier at sunset, answers rolling down the boards to it, each throwing its colour ahead of it, and a soft-toy band that arrives as you keep the beat. The sun sets as you play and the finish is under the stars |
| ✅ #208 | **Past Me** | 8 | W | A snowy garden at dusk. Past selves are snowmen that talk to you, everyone carries a lantern and leaves footprints, and in a rewind the snow falls up |
| ✅ #203 | **Curtain** | 7 | W | A small dark velvet theatre seen from the stalls. Ip is the magician, Pi sits with you, and they both talk |
| ✅ #217 | **Wrap** | 6 | W | Burrows: clay gumdrops in glazed dishes at an oasis. Whoever is pushed over the edge dives down a burrow, a bump runs back under everybody and lifts them as it passes, and they pop up at the other end |
| ✅ #214 | **Dollar Game** | 7 | W | A village in a pop-up book. Out of debt, a house stands up, its window lights and its chimney smokes. In debt it sinks into the page with patches on its roof. Coins roll along the paths, and at the end everybody dances at dusk |

### 2. Solid things that are drawn by hand today

Already lifted and liked. The show, its timings and its tests stay; Blender models replace the drawings. Each goes to the lab **beside today's version** and must be clearly better to go in.

| | Game | Today | Way | The idea |
|---|---|---|---|---|
| ✅ #198 | **Pancakes** | 10 | W | A picnic: Pi flies a winged spatula beside thick, soft pancakes, and the lot slips off it one at a time, so you see why the order turns round |
| 💡 | **Dominoes** | 11 | W | Real dominoes with sleepy faces. The camera still rises to straight above for the proof |
| 💡 | **Borders** | 11 | W | A layer cake with cream, sponge and berries you could eat |
| 💡 | **Pour** | 12 | W | Blown-glass jugs with moods. The levels stay exact to read |
| ✅ #219 | **Roll** | 11 | W | A sewing basket: Pi pushes a stuffed felt die, with a mirror in the lid that really shows its far side. **Never eyes for pips:** the user found that scary |
| 💡 | **Robots** | 11 | W | Zip, Bop and Pip as wind-up toys in a playroom |
| 💡 | **Balance** | 10 | W | Pi is the scales, with real trays and thick coins that tumble |
| 💡 | **Bigger?** | 1 | S | The two pals and their seesaw. The sums stay flat. (The score is from before #163) |
| 💡 | **Deck Run** | 11 | S | Pi the dealer, a felt table and real chips. The cards stay flat and sharp |
| 💡 | **Digit span** | 10 | W | A wooden train on a table. How long each digit can be read must not change |
| 💡 | **Checkout** | 11 | S | Pi's lift as a toy. The dartboard still faces you |
| 💡 | **Code** | 10 | S | The owls and their tree door. The dials stay put under a finger |
| ✅ #223 | **Keys** | 10 | W | A station on the sea bed, a room deeper behind every hatch, picked by the user over mouse-sized rooms behind the skirting board |

### 3. The board stays flat

What's to be read is the puzzle. Blender goes into who is watching, what you win and how it ends.

| | Game | Today | Way | The idea |
|---|---|---|---|---|
| 💡 | **Bridges** | 9 | P | Island animals as soft toys (step C10) |
| 💡 | **Shopkeeper** | 9 | P | The customers, and coins with weight (step C11) |
| 💡 | **Boss Battle** | 11 | S | The bosses as big soft toys above the sum card |
| 💡 | **Cut** | 10 | S | Ip on the other side of the building site. *Ip is in since #192, over the flat board; the rest of the site is still drawn* |
| 💡 | **Pi cheats** | 6 | S | Glass jars that fill up. The cheat plays against you, so it should be Ip, and its paw takes the jar |
| 💡 | **One Lie** | 8 | S | Pi on the lie detector, and the nose that grows |
| 💡 | **Rule** | 9 | P | Bruno at his door, and the party behind it |
| 💡 | **Pattern** | 10 | P | The band as soft toys on a real stage |
| 💡 | **Traffic** | 10 | P | Toy cars seen from above, exactly on their squares |
| 💡 | **Gears** | 9 | P | Painted wooden gears with their riders |
| 💡 | **Compass** | 8 | P | The buddies you find, and a shelf where they gather |
| 💡 | **Fold** | 11 | S | Only the shelf of finished pals. The paper is the game |
| 💡 | **Achoo** | 9 | S | Only its ending: it is a comic on purpose |
| 💡 | **Glow** | 10 | P | Who is in the windows, and the house at the end |
| 💡 | **Loop** | 9 | S | The scoop of ice cream at the end, for real |
| ✅ #216 | **Mines** | 7 | S | A mole's garden. You tap, and the mole pushes the sod up from below; many at once go like a zip. The sweets you saved hop into a basket |
| 💡 | **Sum Trail** | 7 | S | A bowl the cleared balls tumble into (Nim's falling macarons, again) |
| 💡 | **Liars** | 9 | P | Portraits. *#188 painted twenty of them on a flat canvas; start from that* |
| 💡 | **Dots** | 10 | S | *#181 built a flat lantern of fireflies; start from that* |
| 💡 | **Pop** | 6 | P | Sea creatures. *#182 built them in a flat tank; start from that* |
| 💡 | **Chime** | 10 | W | Bells that swing. *#180 built a tower of them on a flat canvas; start from that* |
| 💡 | **Sprint**, **Survival**, **Adaptive**, **Tricks** | 1 to 5 | S | The strip above the card (#186), with the soft-toy Pi running along it. (Scores are from before #186) |
| 💡 | **Hive**, **Trace** | 5 | S | One garden both games plant: flowers that grow from the words you found |
| 💡 | **Ladder** | 6 | S | Pi climbing past roofs, clouds and stars |
| 💡 | **Cipher** | 5 | S | A bottle on a beach, and a little sailor who needs it read |
| 💡 | **Cryptic** | 3 | S | The machine it says it is: funnels, a lever, moving parts |
| 💡 | **Fill-in** | 3 | S | Heavy metal type that drops into its frame |
| 💡 | **Word square** | 4 | S | Wooden letter blocks. Letters stay flat and facing you |
| 💡 | **Groups** | 5 | S | Four hungry boxes with lids for mouths |

### 4. Ask first

The user loves these as they are. Nothing starts here without their word.

| | Game | Today | Way | If they say yes |
|---|---|---|---|---|
| 💡 | **Hex** | 11 | S | The rivals. Ip is already there |
| 💡 | **Untangle** | 9 | S | Nothing on the board: whether two flat lines cross is the whole puzzle |
| 💡 | **Chaser** | 12 | W | The sweets and the monsters (step C12) |
| 💡 | **Gate Runner** | 11 | W | A crowd of soft-toy Pis. 220 at once is the hard part |

---

## How to redesign one

Nim is the example to copy: its lab version, its change of mind and its build are all in #193.

1. **Find the idea.** Read the game, its section in `docs/feel/` and what the user has said about it. Say in one line what the player will want to touch. Then write its five choices and check them against [A world of its own](#a-world-of-its-own).
2. **Sculpt it in a script** in `src/lab/blender/`, never a hand-edited `.blend`. `table.py` is a short one to start from; `slide.py` has carved numbers and a picture of wood painted by Blender (`picture`), which a model wears with `pic`. For words that change, print them on the spot as `slidePrint.ts` does.
3. **Two or three playable looks** in `/lab`, on the real rules. **Stop and let the user choose.**
4. **Rules in time, apart from the picture.** One file in `src/lib/` says what happens and when, with tests. The 3D only shows it (`nimDuel.ts` and `nimShow.ts`).
5. **Build it on the shared parts:** `useBuddies` (it stops drawing when nothing moves or nobody can see it, simplifies on a slow phone, and fetches a game's own code and models through `also`) and `painter.ts` (light and shadow).
6. **A flat version of the same game,** for browsers without 3D and while the models load. The 3D can take over in the middle of a game.
7. **A real button for every piece,** so keys and screen readers play the whole game.
8. **Test the show against the rules:** it draws only models the app ships, a tap takes exactly what is under the finger, and nothing is lost (`nimShow.test.ts`).
9. **Fit every phone.** A camera at a fixed distance cuts things off on a narrow or short screen, and worst at the end, when it moves in and everybody jumps. List what must stay in the picture and let the camera work out how far back to stand (`MUST` and `aim` in `nimShow.ts`). Test it with the real models through a whole game on five shapes of screen.
10. **Finish** as `/lift` says, then set ✅ here, add the game's row to "Taken so far" and add to the Log.

Build a shared part inside the first game that needs it, and share it on the second. The likely ones: things that fall and settle (from Nim: Sum Trail, Mines, Pi cheats), cloth (Curtain), carved numbers and letters (Slide, Make 24, Word square).

## Limits

| | At most | Nim, for scale |
|---|---|---|
| Models or pictures for one game | 400 KB zipped, and aim for far less | 18 KB, plus Pi and Ip (188 KB, shared by every game). Slide: 120 KB |
| First download of the app | Nothing. A game's models load when it opens | Nothing |
| Time to the first move | A second or two, with the flat version until the 3D is ready | 1.5 s |

**A gate: the first real phone.** No game in real 3D has had its speed measured on a phone yet. The user plays Nim's Hard level on theirs. If it stutters, fix that before the next game goes in, because every game after it uses the same painter. Lab work can go on meanwhile.

## Log

- 2027-01-02 · #223 · **Keys** is a station on the sea bed in the app. 175 KB of models and 8 KB of light through waves. New: each vault settles on one picture, sea or flat, before its clock starts, so a slow download never changes the board under somebody's memory (`useSea` in `KeysSea.tsx`); How to play may change over whenever the sea comes. Learned: once a use is a tooth on a key, no button may lie over the keys, so Tilt moved under the picture. Nobody has measured its speed on a phone.
- 2027-01-02 · **Keys**: the user picked the sea and asked for Pi to act the way it does in Roll first (`src/components/keysPi.ts`). Learned: give Pi a hand in what happens rather than a face about it. It bashes the clamp as it opens, rides the wheel round, hangs off the bar and gets the jet when a sum is too high (too low only dribbles). In a memory game its eyes need watching too: a test caught it glancing at the next lock before this one had answered. The wall's show is in git at f5a742d, its models still in `keys.py`.
- 2027-01-02 · **Keys** is in the lab in two worlds, waiting for the user to choose. In both, a key has a tooth for each use it has left; in the sea one, the sum is also a bead that stops short of a notch or runs past it. 140 KB and 137 KB of models. Learned: a camera that leans round one plane keeps that plane still, so flat buttons can lie on a 3D door; a turned shape (`lathe`) closes its ends, so a ring needs a shape of its own (`hoop`); a picture beats modelled speckles for cork (56,000 triangles saved); and a memory game must not colour a key before its answer shows. Nobody has measured its speed on a phone, and its sounds are still today's.
- 2027-01-01 · #219 · **Roll** is a sewing basket in the app, picked by the user over a lamp house (its models are still in `rolls.py`, its show in 4b9f4e0). 144 KB of models and a 7 KB felt. New: a mirror that is a real second picture from the same painter; and a character's acting in a file of its own (`rollPi.ts`), with tricks turned about its middle and things to hold, such as a ball of wool and knitting. Nobody has measured its speed on a phone.
- 2027-01-01 · **Roll** is in the lab in two worlds, waiting for the user to choose. Both start from what the player can't see, the number facing away, and give the place a reason to show it. Learned: a show that keeps its timing apart from its painting can be repainted in 3D by one small class; the same painter can draw a second view for a mirror in the same frame; a bar that is see-through still throws its shadow, which makes a window without one; and a ring round a dot is an eye.
- 2027-01-01 · #218 · **Beat Tables** is a pier at sunset in the app, picked by the user after one lab look that replaced three earlier ones. 246 KB of models and a 24 KB sky. New: a run that knows nothing of the picture (`beatRun.ts`), so the pier, the flat lanes and How to play all show the same one. Learned: a rhythm game must not change its picture in the middle, so the song waits up to 2.5 s for the 3D and otherwise stays flat to the end; every game's models share one list of names, and the pier's `shell`, `pool` and `bulb` would have clashed with Nim's, Pancakes' and Curtain's (a test now compares every file, and `pack.py` renames); and thirty wheels at once is where the triangles go, so small things that come in crowds need models made of very little (241,000 down to under 200,000). Nobody has measured its speed on a phone.
- 2027-01-01 · #216 · **Mines** is a mole's garden in the app, picked by the user over a honeycomb mine and flat sugar glass (the mine's models are still in `mines.py`, its show in a45e4d6). 143 KB of models. New: a camera like a window (`Pane` in `minesGarden.ts`), where whatever lies on the board stays under your finger while the phone tilts and only what stands in front of it or behind it slides. Learned: a board of squares can be 3D without losing its squares, if only what comes off it has depth. Nobody has measured its speed on a phone.
- 2027-01-01 · #217 · **Wrap** is an oasis of burrows in the app, picked by the user over a jelly works (its models are still in `wrap.py`, its show in e948f89). 67 KB of models. New: the run keeps its own clock (`WrapStage.tsx`), so a win counts even if nothing is being drawn; and the camera and the arrows are worked out apart from the models (`wrapPlace.ts`), so the buttons work before anything has been fetched. Learned: weigh the whole picture, not the models. Hard drew 300,000 triangles, most of them in dishes, burrow rims and smiles nobody looks at; 173,000 look the same. Nobody has measured its speed on a phone.
- 2027-01-01 · **Wrap** is in the lab in two worlds, waiting for the user to choose. Nobody has seen it on a phone. New: a sun that stands under the floor (`light` pointing up, with nothing big casting a shadow) makes `glass` glow from below with no change to the painter. Learned: thick carved digits close up when they're small, so numbers are printed on a tag from one picture for all 25; a low camera let hats hide the numbers behind them, so measure how much of each tag shows (now 96% or more at 5×5); and a `lathe` that doesn't start at the middle gets a lid, which flickers against a flat sheet.
- 2027-01-01 · #214 · **Dollar Game** is a pop-up book in the app, picked by the user over a clay canyon and a drawn meadow (the canyon's models are still in `village.py`, its show in 107ce4b). 143 KB of models. New: two pictures of one show, so the flat stand-in does everything the 3D one does and a tap always answers the same; and the real page can be played without a browser, with jsdom and a software WebGL in a scratch folder, which caught the villagers turning side on and vanishing. Learned: give an effect that repeats forty times (paper flowers along the paths) a model of its own size. Nobody has measured its speed on a phone.
- 2027-01-01 · **Dollar Game** is in the lab in two worlds and a drawn one, waiting for the user to choose. Learned: something a player has to count must be counted as the camera sees it, so each coin and patch was drawn alone and then in place, and the two compared (a hat hid three of nine patches); hills and round trees are already in three games, so a village needed another ground; and a cut-out that twirls needs a printed back. The painter now lights up to eight small lamps, one for each house.
- 2026-12-31 · #208 · **Past Me** is a snowy garden in the app, picked by the user over the top of a giant clock (its models are still in `pastme.py`, its show in 739329f). 83 KB of models. New: the page reads taps and places speech bubbles from a small camera file (`pastMePlace.ts`), so both work before the 3D arrives; `useSpeech.ts` runs the talk here and in Curtain. Learned: white paint alone didn't make a past self different enough from Pi, but a carrot nose, twigs and a scarf did; and with the sun behind them, faces need a little light of their own. Nobody has measured its speed on a phone.
- 2026-12-31 · **Past Me** is in the lab in two worlds, waiting for the user to choose. In both, the world explains the rule: a past self is something that only repeats (a wind-up toy) or something you left behind (footprints). Learned: a character can be turned into another material by tinting each of its parts by what that part lacks, so snow and brass Pis cost no new models; from above, a character has to lean back about 24 degrees before you see its face.
- 2026-12-31 · #203 · **Curtain** is a velvet theatre in the app, picked by the user over the paper shadow play. 68 KB of models. New: a spotlight, small lamps and hanging cloth in the painter; a show that is handed the whole scene and works out the moves itself, so nothing can get out of step; and characters who talk (`curtainTalk.ts`). Learned from the user: Pi never sets the challenge, Ip does; and a face must have its own light in a dark place. Nobody has measured its speed on a phone.
- 2026-12-31 · **Curtain** is in the lab in two worlds, waiting for the user to choose. Each fits the new rule: no finished game shares its light. Learned: a face with glowing eyes on a dark body is spooky, so Pi's shadow is a puppet of coloured paper; black cards that cross melt into one shape unless each has a lit rim; and a number that is hidden must not be drawn at all, or its edges show.
- 2026-12-31 · The user: the Blender games were starting to feel the same. Added [A world of its own](#a-world-of-its-own): five choices for every game, and at most one shared with any finished game. "One look for the whole app" is now "one cast".
- 2026-12-31 · #198 · **Pancakes** is a picnic with Pi on a flying spatula, picked by the user from two playable looks (the other was a kitchen). One show runs the game and two pictures paint it, so 3D can take over from the flat one in the middle of a flip. Nobody has measured its speed on a phone. New shared parts: a finish that bends a round soft model on the phone's graphics chip (`bend` in `show/solid3d.ts`), so one stiff model from Blender can flop in every way; `picture`, `outline` and `solid` moved from `slide.py` into `build.py` for every script; a rug dropped over a hill by Blender's cloth physics (`cakes.py`; a cloth over a round table, a plate, a jug and a glass are in that file in #198's lab commit). Learned: when you look down at round things of different widths, the band you press for each one doesn't meet the next unless both use the same edge. Sweep every pixel in the test, not only the numbers. And ask the camera at rest, not the one that has stepped back for a big flip, or fast players lose presses.
- 2026-12-31 · #195 · **Slide** is a wooden toy tray, picked by the user from three playable looks (toy tray, bakery, music box). New shared parts: numbers cut through a face (`slide.py`), models that wear a picture (`loadPicture`, and `putPicture` for one made on the spot). A tablecloth that Blender let fall over a table, glazed cakes and a music box are in `slide.py` in #195's first commit, for whoever needs them (Curtain, Pancakes, Chime).
- 2026-12-31 · #196 · **Make 24** is in the app as the baker's table, picked by the user from the three lab looks. Nobody has measured its speed on a phone.
- 2026-12-31 · **Make 24** was in the lab in three looks: a baker's table, a flat board under Pi's scale, and today's. Two things to reuse: numbers pressed with the app's own font (`dough.py`), and two lumps becoming one, worked out in Blender as nine shapes and played like a flip book.
- 2026-12-31 · On their phone the user saw Nim's ending cut off at the edges. The camera now measures what it must show, and step 9 above is new.
- 2026-12-31 · The user: don't restrict which Blender capabilities we use. Added [Use all of Blender](#use-all-of-blender).
- 2026-12-31 · The plan was written, with an idea for every game we have. Nim (#193) is the first one done.
