# Characters: a soft-toy cast made in Blender

A plan for giving MathMe's games better characters with Blender, written so an agent can take one step and build it. Started 31 December 2026.

**Status: Pi and Ip are in the app** (Home, the opening, Nim, Hex, Cut and every results screen), from a kit any game can use: see [Using Pi and Ip in a game](#using-pi-and-ip-in-a-game). The Kitchen cast is still only in the lab (`/lab/kitchen-blender`). Numbers marked *proposed* are starting points, not measurements.

**How this fits.** [`docs/blender/`](../blender/README.md) is the goal of redesigning every game with Blender, and holds the order. [`docs/feel/`](../feel/README.md) plans each game's stage and moments. This folder is about who stands on it. When a game is lifted, do its characters with it. `CLAUDE.md` always wins.

---

## What the user said

- First Blender cast for Kitchen, 30 December 2026: "The guests and the tools look scary to look at i want cuteness and welcoming feeling".
- Second cast, the soft toys: "this is much better". Then the ask for this plan.
- Pi with brain folds, 31 December 2026: "looks like a swollen walnut". Pi "should look properly cute, round, welcoming. Nobody should feel scared or disgusted by looking at it". They like Paimon in Genshin Impact, and how she helps you find your way: "I want our Pi to behave like that".
- Cosy Pi, 31 December 2026: "I am loving the direction of the cosy pi but I feel like it does not have that much emotion". Today's Pi "feels like it can be mischievous, happy, party, everything but this one is too cute to do that".
- The twin, 31 December 2026: "whenever the pipe plays against us, we create like an evil version, and when that loses, our current good pipe [comes] ... angel and devil kind of thing, but don't make that exactly like devil". ("Pipe" is Pi, from dictation.)
- From before: loves Hex's characters and Untangle's looks; dislikes characters who all share one face, faces that go still, and dark blue backgrounds. Found a die with eyes for pips scary (`rollArt.ts`).

---

## The look: rules for a character

Every character passes this list before the user sees it.

| | Do | Never |
|---|---|---|
| **Shape** | A big, wide head, at least half the height. A tiny body, stubby arms, round paws | Shoulders, long arms, fingers, muscles |
| **Eyes** | Big and wet, with one big light and one small. Low on the head and wide apart. Lids and brows that move, for cheek and sulks | Bulging eyeballs, pinprick pupils, lids that stay half shut at rest |
| **Range** | Can be naughty as well as nice: plots, teases, sulks, shows off. Cute alone goes flat | One sweet face for everything |
| **Mouth** | Small, close under the eyes. Opens to a round laugh with a tongue | Big lips, rows of teeth (one little fang is fine), a gaping hole |
| **Colour** | Pastel, with one stronger accent (a scarf, a bow) | Dark or dirty skin, strong red |
| **Surface** | Smooth, round and matt | Folds, wrinkles, lumps or anything from inside a body. Shiny plastic, hard black shadows |
| **The back** | As sweet as the front: a tail, a cape, a star | Whatever was left over |
| **Tools** | Pillows of the real thing, no edge or point | Blades, prongs, spikes |
| **Bad news** | Sad, sheepish or worried: small brows, one tear | Anger, glaring, turning red |
| **Waiting** | Breathes, blinks, looks at what's happening | A frozen face |

**Each one is somebody.** Two characters on a screen differ in at least three of: outline, eye shape, mouth, what they wear, how they move. The cat has tall eyes, the frog's are on top of its head, the bunny has one floppy ear. Same rules, different people.

**The squint test.** Shrink it to 64 pixels. Can you still tell who it is and how it feels? If not, make the shapes bigger, not more detailed.

---

## Pi, the guide

Pi is our own character. From Paimon it takes the job, not the looks: a small friend who floats beside you and shows you the way.

- **Always floating**, with a trail of stars when it flies. It looks where it's going, then turns round to you.
- **Goes first.** It flies ahead to a place, points at it, and says one short, warm line about it.
- **The golden π over its head** is Pi's own sign. It shines when Pi has something to tell you.
- **Has company manners.** Never in the way of a board, never talks over your thinking, never waits to be tapped away. Left alone it says something small, then naps. Tap it and it giggles.
- **A bit of a rascal.** It pinches the top block, wears the crown, hides behind a book. Poke it again and again and it teases, then sulks. The mischief is never aimed at the player's mistakes.
- **Acts with all of it.** Lids, brows, mouth, ears, hands, cords and a squash of the body change together, on springs, so a feeling reads from across the room.
- **Never gives a move away.** In a puzzle, Pi's help follows the hint rule in `CLAUDE.md`: a way of looking first, a single move only last.

## Ip, the naughty twin

When a game has an opponent, it's Ip (Pi backwards), never Pi. So you always know who is on your side.

- **Only in games played against you:** Nim and Hex first. Everywhere else there is only Pi, and Pi never plays against you.
- **A rascal, not a devil.** The same little body in a plum hood with cat ears, a berry cape with a collar, amber eyes, and an upside-down π. No horns, tail, pitchfork, flames or anger. It passes the same list as everyone else.
- **Both are at the table.** Ip sits across from you. Pi floats by your side, worries, and cheers.
- **Ip loses badly.** It stamps, says it let you win, and whirls away in a puff. Then Pi takes the middle and celebrates you. If Ip wins, it puts on a crown and Pi comforts you.
- **Ip's face never fibs.** It worries only when the rules say it is losing. It may boast about anything else.
- **It teases about the game, never about the player** being slow or bad at it.

## Acting with the whole body

A feeling is a small performance, not a face. They are in `src/components/buddies/moves.ts`, one short function each.

- **Use the room.** Joy leaps and skips round in a ring, giggles fall on their back, a tantrum drums on the floor, a sulk stomps off and peeks back.
- **Weight.** Crouch before a jump, stretch on the way up, squash and dust on landing.
- **Follow through.** Cape, cords, ears and the golden π trail behind the body and swing past it. Feet step only as fast as the body moves.
- **Leave a face to read.** Turn away for a joke, never for long.
- **Room to suit the place.** The stage gets all of it. At a table or beside a board Pi keeps to its spot, and in the middle of a puzzle it stays small and quiet.
- **Reduced motion:** the face and hands change, nothing travels.

## Using Pi and Ip in a game

`/add-character <game>` walks through it. The short version:

```tsx
import Buddy, { BuddyFace } from '../components/buddies/Buddy'

<Buddy who="ip" feel="think" back="#7c56bd" className="size-28 rounded-3xl" />   // alive, acts the feeling out
<BuddyFace who="pi" feel="happy" size={64} />                                     // a still face
```

- **`Buddy`** for the one who is talking, 80 points or bigger, one on a screen. `crown` puts the crown on. The page shows the still face until it is ready, and for good where 3D can't run.
- **`BuddyFace`** for anything smaller, for several at once, and in How to play. It has the 16 feelings in `faces.ts`; `feelOf(mood)` turns one of the drawn Pi's moods into a feeling.
- **Who:** Pi helps, Ip opposes. A game without an opponent never has Ip.
- **What it costs:** nothing until a screen shows one, then about 220 KB once for all of them together (models 196 KB, code about 20 KB), and about 90 KB for a sheet of still faces.
- **How it stays quick:** `useBuddies.ts` draws only while the canvas is on screen and nothing covers it, at half the frames while they only wait, and `pace.ts` makes the picture simpler when frames come too slowly.

After changing a model: `build.py` (needs Blender's Python), then `pack.py` (needs only numpy), then `pictures.mjs` for the still ones, all in `src/lab/blender/`. `buddies.test.ts` acts out every feeling and scene, and fails if one draws a model the app doesn't ship.

## Next

**The other games.** They still show the drawn Pi (`Mascot.tsx`), so today the app has two Pis. Take them a few at a time, the ones where Pi talks first: Balance, One Lie, Pi Cheats and Boss Battle. The results screen and Cut are done.

**More idle scenes, for a branch of their own.** All ten below are playable drafts at `/lab/scenes` (`?play=kite` and so on opens one), written in `src/lab/idleScenes.ts` and kept out of Home until the user picks. A picked one moves into `SCENES` in `scenes.ts`, and its models move from the lab's `src/lab/blender/scenes.bin` (made by `scenes.py`) into `buddies.bin`. `HomeShow` plays any scene's own hands, props, things to look at, speech bubbles and flat overlays (`act`, `draw`, `eye`, `bare`, `says`, `sketch` on a `Scene`). Thrown things fly on real arcs and bounce and roll to a stop (`toss`, `bounce`, `drop`), and landings squash. Birthday is for a streak of 7, 30 or 100, not the rotation. The stories:

1. **Kite.** Pi flies a kite and hands Ip the string. Ip lets go, the golden π fetches it back, and Ip flies off with it.
2. **Rain.** A drop lands on Pi, who pops open a pink umbrella. Ip runs in soaked, shares it, then jumps in the puddle and splashes Pi. Pi drops the umbrella, jumps in too, and a rainbow comes out.
3. **Hide and seek.** Pi turns its back and counts. Ip crouches behind a flowering bush, π hidden, ears peeking out, and giggles. Pi finds it.
4. **Snowballs.** Ip hits Pi with a sneaky snowball, then builds six. Pi rolls one giant ball, hides behind it, and rolls it over Ip. Ip bursts out: rematch tomorrow.
5. **Paper plane.** Pi throws it. It loops round the sky twice and lands on Ip's head. "It's a hat now."
6. **Fireflies** (night). Pi catches three, Ip grabs and misses, and Pi lets them go so they trail into a π for Ip.
7. **Telescope** (night). Pi looks at the moon through the telescope; Ip's eye looks back. Then they look together.
8. **Balance.** Pi naps. Ip stacks four apples on Pi's head. Pi wakes, they tumble and roll, and Pi eats the one that lands in its hand.
9. **Truce.** Ip snaps a biscuit and gives Pi the tiny half, then swaps. Crunch. "Truce is over!"
10. **Birthday.** Ip brings a cake with seven candles and says it wasn't its idea. Pi blows them out, confetti, and they share it.

## Two ways into a game

Most games aren't real 3D, so a model can't simply be dropped in.

| | **Live** | **Pictures** |
|---|---|---|
| What it is | The model is drawn by the app's own 3D painter every frame | Blender renders the body once from a few sides. The app shows the picture |
| Use it for | Real 3D scenes, and stages where a character turns or tumbles | Flat boards, SVG games, small characters |
| The face | Drawn by code on top | Drawn by code on top, too |
| Size | 25 to 65 KB a character, zipped (Kitchen's models) | About 4 to 6 KB a picture at 256 px (one quick test with the bunny) |
| Without WebGL 2 | Needs a stand-in | Just works |

**The face is always code, never part of the model.** That gives every mood, blink and look for free, and means one body can carry dozens of feelings.

**The model is always a script** (`cast.py`), never a hand-edited `.blend` file. Anyone can change "bigger ears" in one line, and two people can work without clashing.

There's still **no 3D library**. The app's own painter learns two small things: a colour and a share of light for every corner. The lab's `paint.ts` shows how.

---

## The steps

Each step is one branch and one pull request, and ends with something the user can play. Don't start the next group until the user has said yes to the last.

### Group 1: prove it in one real game

| | Step | Done when | Size |
|---|---|---|---|
| **C1** 💡 | **Food to match.** Kitchen's seven foods as soft toys: raw, chopped, fried and baked | You can tell each food and its state at phone size. Added to the lab page | M |
| **C2** 💡 | **Kitchen for real.** Colours and light move into `show/solid3d.ts`, the cast into Kitchen and its How to play. The lab copy is deleted | Rules and tests unchanged. A download of 400 KB or less, zipped (*proposed*; 670 KB today, without food). The flat kitchen still works without WebGL 2 or if the models don't load | M |
| **C3** 💡 | **A real phone.** The user plays it on theirs | No stutter. If there is, fewer triangles before anything else is built | S |

C3 is a gate. Everything after it costs more if the first game is slow.

### Group 2: build the parts once

| | Step | Done when | Size |
|---|---|---|---|
| **C4** 💡 | **The toy workshop.** The Blender script moves to `scripts/characters/`, with one file for each character and shared heads, bodies and paws. `npm run characters` makes everything | A new animal takes one short file. The bear comes out the same as before | M |
| **C5** 💡 | **One set of faces.** Eyes, mouths, cheeks and tears as one shared part, with one list of moods, for live models and pictures alike | A lab page shows every character in every mood, light and dark, at 256 and 64 pixels | M |
| **C6** 💡 | **Pictures.** The script also renders bodies with see-through backgrounds, and a small component puts a live face on top | The bear as a picture and the bear in 3D look like the same bear | M |

### Group 3: Pi

Pi is on nearly every screen, so this is the biggest win and the biggest risk. It is a question for the user, not a decision made here.

| | Step | Done when | Size |
|---|---|---|---|
| **C7** ✅ | **Pi as a soft toy, in the lab.** Three versions beside today's Pi, and a small world where Pi shows you round | The user picks one, or keeps today's Pi | M |
| **C8** ✅ | **Nim, the first game with the new Pi.** It is waiting for its rebuild, and its plan is already "you and Pi at the same table" ([section](../feel/games-1-rebuild.md#nim)) | Nim meets its own list in `docs/feel`, and its sweets are still real buttons. *Done in #193* | L |

If the user picks a new one, the same Pi can then walk onto the stages that already draw Pi on a canvas: Chaser, Gate Runner, Balance, Checkout, Deck Run, Pancakes, Keys and Digit span. They share two drawings today (`drawPi` in `chaserArt.ts` and `stampedeArt.ts`), so most of that work is done twice, not eight times.

Small Pi beside a board stays the drawn one, with its 27 moods, unless the user asks for more. If C7 ends in "keep today's Pi", Nim is built with the drawn Pi and the rest of this plan stands.

### Group 4: game by game

In this order, because each reuses the one before.

| | Game | Who | How |
|---|---|---|---|
| **C9** 💡 | **Dominoes** | Two sleepy faces on each domino. It became real dominoes in #175, drawn by hand ([section](../feel/games-1-rebuild.md#dominoes)) | Live, with the camera rising to straight above for the proof |
| **C10** 💡 | **Bridges** | Its islands' animals, starting from Kitchen's bear, cat, frog and bunny | Pictures. The number on the bib stays the clearest thing |
| **C11** 💡 | **Shopkeeper** | Its customers: Pip, Bea, Mr Fuss, Nana Jo, the twins | Pictures with live faces. They keep who they are |
| **C12** 💡 | **Chaser** | The six sweets and the monsters | In the lab beside today's first: it already scores 12 of 12, so it must be clearly better |

After C9, pick the rest from what players and the user like most. Any game not listed can join: add a row.

---

## Leave these alone

- **Hex and Untangle.** The user loves them as they are: ask first.
- **Fold.** Its animals are printed on paper, and the paper is the game.
- **Achoo.** It is drawn as a comic on purpose.
- **Roll's die.** A die with a face was tried and was scary.
- **Word games, Loop, Mines, Sum Trail.** Letters and numbers have to be read at once.
- **The toy box's little faces.** Too small for a model to show.

---

## How to make one character

1. **Say who it is in one line.** "A proud little chef whose hat is too big for him." If the line is dull, the toy will be.
2. **Sculpt it in the script:** a few round shapes melted into one skin, then colour, then Blender works out the soft shadows. Start with an empty Blender scene: its default cube once shaded everything.
3. **Give it a face from the shared set,** with its own eyes and mouth.
4. **Look at it five ways:** close up, at 64 pixels, in the dark theme, asleep, and at its saddest. The first Kitchen cast looked fine happy and scary asleep.
5. **Check it against [the look](#the-look-rules-for-a-character),** line by line.
6. **Show the user** in `/lab`, beside today's version, playable. Then stop and let them choose.

## Limits (*proposed*)

| | At most |
|---|---|
| Triangles for one character | 7,000 (Kitchen's bear is about 6,400) |
| Triangles for a whole scene | What Kitchen draws today, about 175,000. The Blender lab draws about 140,000 |
| Models or pictures for one game | 400 KB zipped, loaded only when that game opens |
| Wait for them | The game is playable at once with a stand-in, never a blank screen |

Reduced motion: no bobbing or breathing, but faces still change, because they tell the player something.

---

## What isn't known

- **Speed on a real phone.** Only a desktop browser in a test machine has run it. C3 answers this.
- **Whether pictures and live models look alike** side by side. C6 answers this.
- **How well picture bodies turn.** They come from a few fixed sides, so a character that spins needs to be live.
- **Whether a soft-toy Pi is still Pi.** C7 asks the user.

**Status keys:** 💡 planned · 🧪 in the lab · 🔨 building · ✅ shipped (PR) · ❌ dropped (why)

## Log

- 2027-01-01 · `/lab/scenes`: the ten ideas in [Next](#next) as playable drafts beside Home's seven, none of them on Home yet. Each passes the old scenes' checks, and a new one: both of them stay in the picture, on a phone and on a wide card, while they are on.
- 2027-01-02 · `/lab/scenes`, second pass: clearer stories with speech bubbles, new Blender models for every prop (kite, umbrella, bush, snowballs, plane, firefly, telescope, apples, biscuit, cake and candles in `src/lab/blender/scenes.bin`), and arcs, bounces and squash for anything thrown or dropped.
- 2026-12-31 · **Cut** is played against Ip now, alive on the building site itself (`SiteShow`, over the board on a see-through canvas: `clear` in a `Mood`). Two new models, `hardhat` and `saw`. It stands on the dirt in front, so it never covers a beam while you think. Pi keeps the coaching. How to play uses the still faces.
- 2026-12-31 · **The third star has its own finale**, asked for by the user so that full marks feel much better than two. It shivers before Pi goes for it, flies to the middle twice its size in wheeling gold rays, then slams home: a thud, a ring of sparks, all three stars hop in a wave and gold stars rain over the page. It still ends inside four seconds, and reduced motion shows the stars in place as before.
- 2026-12-31 · #193 · **C8: Nim is played at Ip's table**, picked by the user from a playable lab prototype and then built. A cloth, plates, bowls and macarons made in Blender (`table.py`, 18 KB to download), macarons that tumble by real physics, and Ip hopping over to what it wants. The first version stretched Ip's arm across the table and the user found it weird: **an arm never gets longer; walk the character there first** (`grab` on `PiBody`, up to `ARM`). `useBuddies` can now fetch a game's own code and models with them (`also`).
- 2026-12-31 · **The smooth look is in the app**, everywhere Pi and Ip are 3D, and in the still pictures. The user compared it with the old one side by side: "it feels smooth, put this look into the real app". They want things to look smooth, and no fur. `painter.ts` lights them the way Blender's film light does: shadows that soften with distance, light that wraps round skin and cloth, a soft lamp in shiny things. The star, mitten and cloud are rounder. On a test machine with no graphics chip a picture takes about 1.5 times as long to draw; the step for slow phones in `pace.ts` also uses fewer shadow samples, which brings it back near the old cost. The prototype is deleted. It also had 54 sweets falling by Blender's physics, worked out once and kept as positions (60 KB zipped), an idea for Nim's bowl: see `smooth.py` and `smoothToy.ts` in commit 73df41e.
- 2026-12-31 · The user picked **Star catch**, and it's on the results screen of every game (`WinStage.tsx`, `WinShow`). A game passes `stars` to `Celebrate`, or `beatIp` for a duel; `winShowFor` picks the ending. The sound, confetti and level-up wait for the last star, at most four seconds; the score and buttons never do. The prototype is deleted.
- 2026-12-31 · `/lab/win-screen`. Three ways to bring the soft-toy Pi to the results screen every game shares, each with five endings (perfect, solved, new best, beat Ip, not this time): On the page (Pi where the drawn one is today), Star catch (Pi leaps up and knocks the stars you earned alight) and Hilltop (a big scene with the score on a sheet). When you beat Ip it throws a tantrum beside a dancing Pi. The score and buttons never wait for the show.
- 2026-12-31 · The user picked **Follow**, and it's on Home: on a phone the camera is close while Pi talks, then goes back to show both trees and whatever Ip is up to. Wide cards and reduced motion keep still. The prototype is deleted.
- 2026-12-31 · `/lab/home-view`. On their phone Pi was so big that the place round it couldn't be seen: the card is nearly square there, and the camera was set for a wide one. Three framings beside today's: Wide (the camera further back), Tall (a bigger window, edge to edge) and Follow (close to talk, then back to show the hills). Scenes now start past the edge of the picture however wide it is.
- 2026-12-31 · **Pi and Ip are in the app.** The user: "insanely good... start building now this version in the app", without slowing it down. Home's hill with the sunset and seven scenes, the opening, a "Beat Ip" card, and Ip as the opponent in Nim and Hex. The models went from about 520 KB zipped to 175 KB. On a test machine slowed to a quarter, Home is on screen just as soon as before; the code takes 2 to 5 ms a picture, and nothing once you scroll past. **Not measured: a real phone's graphics chip.** That is still C3. They asked for more idle scenes on another branch and for the characters to be usable in every game: see [Next](#next) and `/add-character`.
- 2026-12-31 · Second round on `/lab/home-pi`. The user loves the design and asked for four things. **The theme switch is a sunset:** the sun sinks behind the hill, the moon rises, stars and fireflies come out, and the page fades with it. **Idle scenes** (`src/lab/blender/scenes.ts`): seven little stories played in turn while nobody touches anything, each a list of cues, so a new one is a few lines. They stop at once when the player does something, and never start with reduced motion. **A new feeling, `cross`** (fed up, hands on hips), because Pi looked thoughtful when Ip turned up. **The opening is a conversation:** they turn to each other, answer and react. The rule from this: *the two know each other; neither does anything the other doesn't notice.*
- 2026-12-31 · `/lab/home-pi`: Home with both of them, waiting for the user's word. Pi greets you on a hill and Ip peeps out behind the next one; "Beat Pi" becomes "Beat Ip" with its own card; and an opening of three taps says who is who (Pi guides you, Ip plays against you), once, with a Skip. The old crown "looks like bananas", so it was rebuilt: one gold band with five points, gems, pearls, a velvet cap and sparkles, worn on Ip's head. If this goes in: the text about playing Pi in Nim and Hex has to say Ip, and a browser without WebGL 2 keeps the drawn Pi.
- 2026-12-31 · Second polish, from close-ups: eyes set into the face with a lash line, blush that fades at its edge, real mittens with a thumb, crisp ears, stitching you can see, a standing collar for Ip, warmer shade on skin and a soft edge on cloth. Heads turn towards what they look at. The model file came down to about 435 KB zipped; the aim is 400. Look at every new part close up and from the side: most of these faults didn't show at thumbnail size.
- 2026-12-31 · Eyes settled: white for both Pi and Ip ("I like white eyes for both of them"). Big pupils with two lights keep them from staring. The dark eyes are gone.
- 2026-12-31 · Pi and Ip polished (hems, fluffy collars, boots, elbows, lashes, shade under the hood) and acting with the whole body: 22 performances, a stage, and a short play for two. The model file is now over the 400 KB limit above when zipped, so it needs slimming before a real game.
- 2026-12-31 · Ip, the naughty twin, in the lab: a playable game of Nim with Pi on your side, and both endings.
- 2026-12-31 · C7: the hood was picked, and Pi learned to act: 20 feelings, a trick on every island, and a choice of dark eyes or today's white ones. The user later chose white.
- 2026-12-31 · C7 again, from scratch: Round, Little and Cosy Pi, smooth all round, floating, with six islands (Home's six groups) that Pi flies you to and talks about. The user liked Cosy.
- 2026-12-31 · C7, first try: Pi with brain folds. The user found the back like "a swollen walnut". Dropped.
- 2026-12-31 · Plan written.
- 2026-12-30 · Kitchen lab, second cast: soft toys. The user liked it.
- 2026-12-30 · Kitchen lab, first cast: detailed, shiny, white eyeballs. The user found it scary.
