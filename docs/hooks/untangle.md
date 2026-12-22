# Untangle

> Mode `untangle` · Page `src/pages/Untangle.tsx` · Logic `src/lib/untangle.ts` · How to play `src/lib/untangleHowto.ts`

## The fun

The most toy-like puzzle in the app: rubber bands that thin and wobble, dots with faces, crossings popping with sparks, the win wave.

## Why people stop

No par, only a time. Every network is random dots and lines, so one solve looks like the last.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| untangle-1 | Untangle into a picture | reveal, collection | ✅ | #121 |
| untangle-2 | Bands that sing | juice | 🔨 | `claude/untangle-sing-free` |
| untangle-3 | Bigger networks | ceiling | 🧪 | `claude/untangle-expert` |
| untangle-4 | Free play | toy | 🔨 | `claude/untangle-sing-free` |

Shared systems that matter most here: G5, G2.

---

## untangle-1 · Untangle into a picture

**Status:** ✅ #121 · **Pull:** reveal, collection

**What the player sees.** Some boards are secretly a picture: a house, a star, a fish, a cat, Pi's face, a rocket. The player untangles as usual. On the win, the dots glide (spring) from wherever the player left them into the picture's shape, the bands draw the picture, and its name pops up: **"A house!"** The picture goes into a gallery on the Untangle page ("7 / 24 pictures").

**Why it hooks.** "Untangled" is an abstract goal; a picture is a reward you can see and collect, and the gallery's empty frames make you want the next board.

**Rules (proposed):**
- About 1 in 3 solvable boards is a picture. Impossible boards are never pictures.
- Any untangled layout wins, as now; the player doesn't have to find the picture. The glide shows that this network *can* be drawn as that picture.
- A picture counts toward the gallery on the first solve.

**Fairness.** Solvable boards are already built from a drawing with no crossings (`planar()` returns `edges` and a `solution`). A picture is just a hand-made drawing used as that solution, so the board is solvable by construction. Nothing else changes.

**Where it goes.**
- `src/lib/untanglePictures.ts` (new): a list of `{ name, pts: Pt[], edges: Edge[] }` in the same `SIZE` coordinates. Pictures must match each level's dot count (`RULES[level].n`: 6, 8, 11) and line range (`RULES[level].lines`).
- `src/lib/untangle.ts`: `generate` takes an option to use a picture: `{ edges: pic.edges, solution: pic.pts }`, then the same circle start and tangle search. Thresholds updated.
- `src/pages/Untangle.tsx`: the glide and name on win (needs `/prototype-mode` for the look), the gallery strip, `mathme:untangle-gallery` storage.

**Tests.** Every picture: no two lines cross (using `crosses`), no line runs over another dot (`runsOver`), dot and line counts fit its level, it's connected. Every picture board starts with at least `minTangles` tangles and is marked solvable. Seeded picture choice is locked in.

**Done when.** At least 6 pictures per level; gallery persists; reduced motion shows the picture without the glide.

**Open questions.** Which pictures? Should the gallery show silhouettes of unfound pictures?

**Built (#121).** The user picked the Pop-out look in the lab: candy fills spring up behind the happy dots after the glide, details pop on, a sun banner names the picture with a New! sticker on a first find, and `sfx.untanglePicture` plays a C E G C ta-da. 19 pictures: Learn house, fish, rocket, heart, gem, boat, tree; Easy cat, butterfly, crown, car, gift, umbrella; Hard star, turtle, castle, owl, whale, pine. The gallery is a card on the Untangle page, one row per level, with grey silhouettes for pictures not found (as the Pop-out prototype showed). A new board prefers a picture not yet in the gallery. Found pictures are kept in `Data.untanglePics` (like Boss Battle's `bossLooks`, so they travel with the backup export) rather than a separate `mathme:untangle-gallery` key.

---

## untangle-2 · Bands that sing

**Status:** 🔨 · **Pull:** juice

**What the player hears.** While a dot is dragged its bands sing one soft note that climbs as they stretch and falls as they relax. A crossing coming undone plays a small major chord, a step higher for each one in the same drag. Hold still and it goes quiet; let go and the twang starts from the note the bands were on.

**Why it hooks.** Dragging becomes a toy in itself, before any crossing clears.

**Rules.** The pitch is `singHz(stretch(...))` in `src/lib/untangle.ts`: G3 (196 Hz) when the held dot's bands average 100 units, G5 (784 Hz) at 900, two octaves in even musical steps. One voice only, a low-passed triangle at about a third of the volume of the other sounds, louder for a faster drag. The chords are three neighbouring notes of C major (C E G, E G C, G C E…).

**Fairness.** Sound only: nothing about a board changes, and nothing is given away that the coral bands don't already show.

**Where it goes.** `sfx.untangleSing` / `untangleHush` in `src/lib/sound.ts` (the app's first note with a continuous pitch; it fades and stops by itself, so it can't get stuck on), `untangleClear` and `untangleTwang` changed. Both respect the sound toggle.

## untangle-3 · Bigger networks

**Status:** 💡 · **Pull:** ceiling

Expert levels with 14 and 18 dots. Needs the board to fit a phone (smaller dots, pinch-zoom) and the impossible-board maker to scale its hidden patterns.

## untangle-4 · Free play

**Status:** 🔨 · **Pull:** toy

**What the player does.** Picks **Free play** at the end of the level picker and pulls. The bands are springs: neighbours are tugged after the held dot, and letting go makes the whole network boing back into shape, still singing as it wobbles, with music notes floating off. **New bands** deals the next of five networks, which bursts open from the middle.

**Why it hooks.** It's what people do with this kind of toy anyway.

**Rules.** No goal, clock, score, XP, stars or saved data. Nothing turns coral. The last puzzle level is what the next visit opens on, not Free play.

**Where it goes.** `src/lib/untangleFree.ts` (networks and springs, tested), `src/components/UntangleFree.tsx` (the board). Reduced motion: a dot stays where it is dragged.

---

## Log

- 2026-12-23 · `claude/untangle-sing-free` · untangle-2 and untangle-4 specced and built together (Free play sings too).
- 2026-12-21 · #121 · untangle-1 built in the Pop-out look: 19 pictures, glide and reveal, gallery with silhouettes, What's new card. Lab prototype removed.
- 2026-12-21 · `claude/untangle-pictures` · untangle-1 claimed; three looks in the lab at /lab/untangle-pictures (Pop-out, Sketchbook, Night sky).
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
