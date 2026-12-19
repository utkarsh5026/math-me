# Boss Battle

> Mode `boss` · Page `src/pages/BossBattle.tsx` · Logic `src/lib/bossBattle.ts` · How to play `src/lib/bossHowto.ts`

## The fun

Weak spots, parries, combos, knocking a boss out.

## Why people stop

Four bosses, then the tower was done. Since boss-1 the tower is endless.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| boss-1 | Endless tower | goal | ✅ | #98 |
| boss-2 | A badge per boss | collection | 💡 |  |

Shared systems that matter most here: G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## boss-1 · Endless tower

**Status:** ✅ (#98) · **Pull:** goal

**What the player sees.** After the four bosses the tower goes on with stronger versions; your best floor is your score. Each new boss beaten joins a boss collection with its look.

**Why it hooks.** Today the run ends at Grumble, so a strong player has nothing left to chase. A floor count has no top, every floor is one more boss away, and a new look on the next floor is something to see.

**Fairness.** Damage from right answers and speed only, as now.

**Approach.** `bossBattle.ts`: boss scaling by floor; new boss looks through `/prototype-mode`.

**Rules (2026-12-19).** Numbers marked *proposed* are open to change.

- Floors 1 to 4 are Gloop, Pinch, Hoot and Grumble, exactly as today. Beating Grumble no longer ends the run: floor 5 comes next.
- From floor 5 the bosses come round again, stronger each lap: floor `f` is boss `(f − 1) mod 4` on lap `L = ⌊(f − 1) / 4⌋` (lap 1 is floors 5 to 8). A boss keeps its weak spot and shield on every lap, so what you learned about it still counts.
- Health: the boss's health × (1 + 0.3·L), rounded to 10 (*proposed*). Gloop is 130 on floor 5, Grumble 300 on floor 8 and 370 on floor 12.
- Clock: the boss's pace × 0.9^L, never below 1.6 (*proposed*), so with the clock on a boss strikes a little sooner each lap, still scaled by your own fluent answer time. With No clock the boss still strikes every 3 answers; only its health grows.
- Hearts fill back to 3 for each boss, as today (*proposed*; see open questions).
- The score is the floors you clear. Today's "Most bosses" best (`boss:<style>:beaten`) is the same number, so old bests carry over as best floor.
- Collection: each boss look you beat for the first time is kept (in either style). How many looks there are depends on the direction picked in the lab.
- XP is unchanged: right answers earn it by the usual Training rule.

**Look.** The Gear look was picked from three in the lab (Gear, New monsters, Ribbon), with the ask for livelier bosses: each boss now has an idle move of its own (Gloop wobbles, Pinch side-steps and snaps its claws, Hoot tilts its head, Grumble sways), blinks and looks around, and the gear moves too (the crown tips and sparkles, armour rivets glint, flames flicker). Arriving on a floor shows a window of the tower with Pi springing up onto it and a trophy on your best floor; a boss look beaten for the first time sparkles into the boss collection (4 bosses × 5 looks = 20), which opens from the setup screen. New sounds: `sfx.bossClimb` and `sfx.bossCollect`.

**Decided.** Hearts fill back to 3 for each boss, and every run starts on floor 1 (the defaults above, kept while building).

**Where it goes.** `src/lib/bossBattle.ts`: `bossAt(floor)` giving a floor's boss, health, pace and look; `matchup`, `strikeMs`, `startFight` and `nextBoss` take the floor; the `'won'` phase goes. The look in `src/components/BossPieces.tsx`. The collection in `src/lib/storage.ts`. The page's intro, climb and results in `src/pages/BossBattle.tsx`; How to play gains a line or step on the tower.

**Tests.** Floors 1 to 4 match today's table; health and pace for later floors follow the formulas (pace never below its floor); a boss keeps its weak spot and shield on every lap; beating any boss leads to the next floor and never to a win; damage stays a function of speed, matchup and combo only.

**Still open.** Hearts carrying over (one back per boss beaten), and starting a run above floor 1.


---

## boss-2 · A badge per boss

**Status:** 💡 · **Pull:** collection

**What the player sees.** Beat each boss without losing a heart.

**Fairness.** Skill only.

**Approach.** BADGES or G3.

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
- 2026-12-19 · `claude/boss-tower` · boss-1 claimed (🧪), spec written, prototype at /lab/boss-tower with three looks.
- 2026-12-20 · `claude/boss-tower` · boss-1 built with the Gear look (#98): endless floors, best floor as the score, a 20-look collection, livelier bosses. Prototype deleted.
