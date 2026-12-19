# Boss Battle

> Mode `boss` · Page `src/pages/BossBattle.tsx` · Logic `src/lib/bossBattle.ts` · How to play `src/lib/bossHowto.ts`

## The fun

Weak spots, parries, combos, knocking a boss out.

## Why people stop

Four bosses, then the tower is done.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| boss-1 | Endless tower | goal | 🧪 | `claude/boss-tower` |
| boss-2 | A badge per boss | collection | 💡 |  |

Shared systems that matter most here: G3 (see [`shared.md`](shared.md)).

Items here are 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## boss-1 · Endless tower

**Status:** 🧪 · **Pull:** goal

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

**Look.** Three directions in the lab at `/lab/boss-tower`:

- **Gear:** the four bosses come back wearing gear (horns, then armour, then a crown, then flames), so you see a stronger version at a glance. Between floors you climb a tower with your best floor flagged. Collection: 4 bosses × 5 looks = 20.
- **New monsters:** floors 5 to 8 bring four new creatures with their own weak spots and shields, then all eight come back with stars. Collection: a sticker album of 8, each with its best star.
- **Ribbon:** no new art; a floor ribbon and a star rank on the four bosses, and a shelf of their heads. The smallest change.

**Where it goes.** `src/lib/bossBattle.ts`: `bossAt(floor)` giving a floor's boss, health, pace and look; `matchup`, `strikeMs`, `startFight` and `nextBoss` take the floor; the `'won'` phase goes. The look in `src/components/BossPieces.tsx`. The collection in `src/lib/storage.ts`. The page's intro, climb and results in `src/pages/BossBattle.tsx`; How to play gains a line or step on the tower.

**Tests.** Floors 1 to 4 match today's table; health and pace for later floors follow the formulas (pace never below its floor); a boss keeps its weak spot and shield on every lap; beating any boss leads to the next floor and never to a win; damage stays a function of speed, matchup and combo only.

**Open questions.** Which direction. Whether hearts fill back each floor (as now) or carry over with one back per boss beaten (tenser, shorter runs). Whether a run can start above floor 1 once you've cleared it.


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
