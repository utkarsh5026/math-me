---
description: Put Pi or Ip in a game, or make a new soft-toy character in Blender and bring it into the app without slowing it down
argument-hint: <game, like balance or cut, or a new character for a game>
---

Characters for: $ARGUMENTS

Read `docs/characters/README.md` first: the look every character must pass (cute and welcoming, never scary), who Pi and Ip are, and the limits. `CLAUDE.md` always wins.

## Putting Pi or Ip in a game

1. **Decide who.** Pi is on the player's side: it guides, worries, cheers and coaches. Ip only plays *against* the player. A game with no opponent never has Ip. If Pi is the opponent today, Ip takes over that part and Pi keeps the coaching.
2. **List the moments** and give each a feeling (`Feel` in `src/components/buddies/body.ts`): waiting, thinking, a good move, a mistake, losing, winning. Two rules: a face never gives an answer away, and it never fibs about the state of the game. Teasing is about the game, never about the player.
3. **Use the kit,** `src/components/buddies/Buddy.tsx`:
   - `<Buddy who feel back className />` for the one who talks: alive, 80 points or bigger, one on a screen.
   - `<BuddyFace who feel size />` for small ones, several at once, lists and How to play. `feelOf(mood)` turns a `Mascot` mood into a feeling.
   - Never import `shows.ts`, `painter.ts` or `body.ts` for their values from a page: that puts the 3D code in the first download. `import type` is fine.
4. **Change every word that names them:** the page, How to play and its test, the game's line in `src/components/games.ts`, badges, `README.md`. Search for the old name when you think you're done.
   The results screen brings its own Pi: pass `stars` to `Celebrate`, or `beatIp` when Ip was the one who lost.
5. A stage of its own (both of them, or a board they stand on) is a new class on `PiShow` in `shows.ts`, run with `useBuddies`. Prototype it in `/lab` and let me choose first. Give it `resting` and `quiet` so it can stop drawing.

## Making a new character or prop

1. Say who it is in one line and show me two or three looks in `/lab` before building one for real. Stop and let me choose.
2. **Sculpt it in a script,** never a hand-edited `.blend`: `model('name', ...)` in `src/lab/blender/pi.py` or `cast.py`, with the tools in `build.py` (`ball`, `lathe`, `tube`, `melt` for one soft skin, `hard` for crisp parts). At most 7,000 triangles for a whole character.
3. **Build:** `python src/lab/blender/build.py pi` (a Python with Blender's `bpy` and numpy), add the name to `src/lab/blender/ship.json`, then `python src/lab/blender/pack.py` (numpy only).
4. **Look at it** close up, from behind, at 64 pixels, in the dark theme, asleep and at its saddest. Check it line by line against the look.
5. If a face or a hill changed, run `node src/lab/blender/pictures.mjs` with the dev server up, to redraw the still pictures.

## A new idle scene for Home

Add it to `src/components/buddies/scenes.ts` (a list of cues for Pi and for Ip) and try it at `/lab/scenes`. Pi ends where it began, Ip ends out of sight, and a tap stops it at once. Ideas are listed in `docs/characters/README.md`.

## Before you finish

- `npm test` (`buddies.test.ts` acts out every feeling and scene and fails on a model that isn't shipped or a pack over 200 KB) and `npm run build`. Check that the main chunk didn't grow by more than a few KB.
- Look at rendered frames in light, dark and reduced motion, on a phone size, and with WebGL 2 off: the still face must be there.
- Say plainly what you couldn't check, such as speed on a real phone.
- Update `docs/characters/README.md` (Log, and the list under Next) and the game's row in `README.md`.
