---
description: Design a new game mode before building it. Brainstorm the look, flow, animations and sounds against MathMe's current style, build throwaway prototypes I can see, and stop for my approval
argument-hint: <mode name and what it trains, e.g. "Fractions: compare two fractions under a timer">
---

Design (do not build) a new game mode for MathMe: $ARGUMENTS

This is the design phase only. The output is a design note and prototypes I can look at and compare. No game logic, tests, routes, Home card or storage changes happen here. `/add-mode` runs this first and only builds after I approve a direction.

Read `CLAUDE.md`, the Modes table in `README.md` and the screenshots in `docs/screenshots/` first, so you know what the app looks and feels like today.

## 1. Understand the idea

Restate the mode in two or three sentences: what the player does, what skill it trains, how a round starts and ends, and what makes it hard. If the idea would make the math easier, give away answers or reward guessing, say so now.

Ask me about anything that changes the design (scoring, timer, levels, how it ends, who it's for). Ask in one short list, then wait for my answers before prototyping.

## 2. Study the current style

Base every design choice on what is already in the app, and name the files you took it from:

- **Colour.** Candy faces with a darker 3D "side" from `PALETTE` in `src/components/ui.tsx` (violet, mint, sun, pink, sky, lime, orange, lilac, coral, white). Theme-aware role tokens in `src/index.css` (`bg`, `card`, `side`, `soft`, `line`, `ink`, `muted`, `body`, `bad`, `deep`), with night values under `html.dark`. Dark text (`text-deep`) on candy faces in both themes. Use these tokens and palette entries only; propose a new colour only if nothing fits, and give its light and dark values.
- **Type and shape.** Fredoka (`font-display`, and `.num` for tabular numbers) for titles and numbers, Nunito for body text. Chunky rounded shapes (`rounded-2xl`/`rounded-3xl`) with a solid bottom shadow in the side colour instead of soft blur shadows.
- **Building blocks.** `Btn`, `BtnLink`, `Card`, `Chip`, `Segmented`, `Tile`, `Ring`, `CountUp`, `Pill`, `PageTitle` in `ui.tsx`; icons in `icons.tsx`; Pi the mascot and its moods (`happy`, `wow`, `sad`, `think`, `cheer`, `sleep`) in `Mascot.tsx`; the answer loop, keypad, combo badge, floating XP and miss sheet in `Drill.tsx`; the end screen in `Results.tsx`/`Celebrate.tsx`.
- **Layout.** Mode pages are one column (`max-w-2xl`): `PageTitle`, a setup screen with chips or a segmented control and one big start button, then an immersive play screen (`useImmersive` hides the tab bar), then results. Home shows modes as a 3-column grid of small square candy cards (icon, title, two-word subtitle), with wider banner cards (like Slide and Trick Dojo) for bigger modes. Look at which tones the Home cards already use so the new card stands apart.
- **Motion.** `motion/react` springs that tell the player something, kept fast so they never slow answering: the press-down `Btn` (stiffness 700, damping 30), problem cards springing in (500/26), the shake on a wrong answer and the pop on a right one in `Drill.tsx`, combo badges, floating `+XP`, Slide's tile `layout` springs, Celebrate's confetti and level-up. `App.tsx` sets `MotionConfig reducedMotion="user"`, so every new animation must still make sense with reduced motion.
- **Sound and haptics.** `sfx` in `src/lib/sound.ts` is synthesized with Web Audio (short oscillator tones, no audio files): `tap`, `correct(run)` rising with the combo, `wrong`, `combo`, `win`, `levelUp`, `chest`. `buzz` vibrates. Both respect the sound toggle.

## 3. Brainstorm the design

Write a short design note covering:

- **Flow:** the screens (setup, play, results, anything new) and what is on each.
- **Look:** layout, which palette tones and components each screen uses, the Home card (grid card or banner, tone, icon, title, subtitle).
- **Feedback moments:** list every moment the player should feel (correct, wrong, streak or combo, time running low, level up, round over, new best). For each, say which existing effect you reuse, or that it needs something new.
- **New animations:** for each one, what triggers it, what it tells the player, how long it takes (keep in-play feedback well under half a second), and what it does with reduced motion. Prefer extending an existing pattern over a new style.
- **New sounds:** for each one, when it plays, why an existing `sfx` sound isn't enough, and how it would be made: by default as a new synthesized `sfx` entry in the same style (give the notes, wave type and length). Never add audio files or third-party sound packs without asking me, and if I agree, say where they come from and their licence.
- **How to play** (puzzles): the 2 to 4 self-playing steps that will teach the rules, as a table (what plays, caption, sub line), following `.claude/commands/add-howto.md`. You don't need to build the demo in the prototype; the step table is what I approve.
- **New icons or Pi moods**, if any, and how they would be drawn in the existing style.
- **Open questions** for me.

Offer two or three genuinely different directions (for example a different layout, a different way of showing progress, or a calmer versus a louder feel), not small tweaks of one idea. Say which you'd pick and why.

## 4. Build the prototypes

Put them in the dev-only prototype lab: one file, `src/lab/<mode>.proto.tsx`, whose default export is a page with a `Segmented` switch between the directions. It appears at `/lab/<mode>`; the lab page already has a light/dark switch.

- Use the real building blocks and tokens above so the prototype looks like the real app, in both themes, at phone width.
- Fake data only. Do not write to storage, call `completeDrill`/`completeOther`, award XP or badges, or import a new `src/lib` module. Do not change any existing file outside `src/lab/`.
- Show each screen of the flow (or a button to step through them) and each feedback moment, with buttons to trigger them ("Correct", "Wrong", "Combo x3", "Time low", "Finish") so I can see and hear every animation and sound.
- Proposed new sounds are played from the prototype with a small local Web Audio helper in the same style as `sound.ts`, behind a "play sound" button, and respect the sound toggle (`getData().sound`). They move into `sfx` only when the mode is built.
- No new dependencies.

Then run `npm run typecheck`. The prototype must type-check, and `npm run build` must still pass (the lab is left out of production builds; Vercel preview builds include it).

## 5. Show me and stop

Tell me how to see it: run `npm run dev` and open http://localhost:5173/lab/<mode>, or, once the branch is pushed and has a pull request, open the `/lab/<mode>` link that the Lab links workflow comments on the pull request once Vercel's preview is ready (give me that link if you can see it). If you can drive a browser here, also take screenshots of each direction in light and dark at about 390px wide and give me their paths, since I may not be able to open your dev server.

Then give me, in a few lines: the directions and which you'd pick, every new animation and sound you're proposing, and your open questions.

**Stop here.** Do not start building the mode until I explicitly approve a direction (for example "go with B" or "build it"). If I ask for changes, update the prototype and show me again. A general "looks nice" is not approval: ask me which direction to build. Once I approve, write down what I chose (direction, colours, animations, sounds, and my answers) as the approved design, because `/add-mode` builds from it.
