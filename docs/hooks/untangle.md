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
| untangle-3 | Bigger networks | ceiling | 💡 | |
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

**Status:** 💡 · **Pull:** juice

A band's pitch rises as it stretches while you drag, and a crossing coming undone plays a chord step (it already plays a rising note). Makes dragging a toy in itself. A new `sfx` voice with a continuous pitch; respect the sound toggle; keep it quiet.

## untangle-3 · Bigger networks

**Status:** 💡 · **Pull:** ceiling

Expert levels with 14 and 18 dots. Needs the board to fit a phone (smaller dots, pinch-zoom) and the impossible-board maker to scale its hidden patterns.

## untangle-4 · Free play

**Status:** 💡 · **Pull:** toy

A board with no goal and no clock, just bands to pull. Cheap, and it's what people do with this kind of toy anyway.

---

## Log

- 2026-12-21 · #121 · untangle-1 built in the Pop-out look: 19 pictures, glide and reveal, gallery with silhouettes, What's new card. Lab prototype removed.
- 2026-12-21 · `claude/untangle-pictures` · untangle-1 claimed; three looks in the lab at /lab/untangle-pictures (Pop-out, Sketchbook, Night sky).
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
