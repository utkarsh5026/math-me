---
description: Bring one existing game up to the look and feel of Chaser and Hex, from its section in docs/feel
argument-hint: <game, like roll or dominoes, or "next">
---

Lift this game: $ARGUMENTS

The plan is in `docs/feel/`. Read `docs/feel/README.md` (the level, the order, the checklist), then `docs/feel/kit.md`, then the game's own section, then the game's row in `docs/blender/README.md` (every game is to be redesigned with Blender: what to model, and whether the board itself may be 3D). `CLAUDE.md` always wins over the plan. If the argument is `next`, take the first game in the order of `docs/blender/README.md` that is still 💡 there (never one under "Ask first"), say which, and carry on.

1. **Check it's free.** Look at open pull requests and the section's Status line. If it's 🔨 on a branch with commits in the last two weeks, stop and tell me. A ✅ in `docs/feel/` only means it was lifted by hand; its Blender redesign has its own status. Otherwise set 🔨 and your branch, in its own small commit.
2. **Read the game itself:** the page, its pieces, its rules in `src/lib/`, its How to play, its row in `README.md`, and its file in `docs/hooks/` if it has one. If the section is wrong about the game, fix the section first.
3. **List its moments:** every tap that works, every tap that doesn't, waiting, a near miss, the best and worst thing that can happen, the start and the end. What happens now, and what should. Put the table in the section.
4. **Two or three looks in the lab,** at least one of them made with Blender, using whatever part of it the idea needs (see "Use all of Blender" in `docs/blender/README.md`), the way `/prototype-mode` does: playable, on the real rules, different in kind and not only in colour, each with its own place, light, material, camera and colours as "A world of its own" in `docs/blender/README.md` says (at most one of the five shared with any finished game, and never the light), with buttons that jump to each big moment. Show me each look beside the finished Blender games in one picture. Say which you'd pick and what each costs. Set 🧪. **Stop and let me choose.**
5. **Build the one I pick.** Ask the rules first and stage the answer after. Share code the way `kit.md` says. How to play uses the real pieces. Delete the lab file.
6. **Test it** the way K8 in `kit.md` says, and look at rendered frames of every big moment in light, dark and reduced motion. Tell me plainly what you couldn't see or hear.
7. **Finish.** Go through "Done when" in `docs/feel/README.md` and in the section, line by line. Run `npm test` and `npm run build`. Update the game's row in `README.md`, add a What's new card in `src/lib/news.ts`, set ✅ with the pull request number, score the game again in the table, set its status and its "Taken so far" row in `docs/blender/README.md`, and add a line to the Log.

## Ground rules

- The rules, boards, par and stars don't change here. If the lift needs one to, ask me, then go the `/change-math` way.
- A character or an effect never gives away an answer. When in doubt, write a test for it.
- No new dependency without asking me.
- An effect is as big as the move was good. Don't add noise to everything.
