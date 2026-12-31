# Pour

> Mode `pour` · Page `src/pages/Pour.tsx` · Logic `src/lib/pour.ts` · How to play `src/lib/pourHowto.ts`

## The fun

The glug, the jugs' faces, and a sequence you worked out clicking into place. The model puzzle: exact par, provable "Can't be done", a three-step hint, Trio's trap boards and their arc reveal.

## Why people stop

Once the gcd idea lands, every board feels like the same puzzle with new numbers. Boards are anonymous and nothing ties one to the next.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| pour-1 | Pi's Café | depth, session | ✅ | #84 |
| pour-2 | Pour golf | goal, habit | ✅ | #85 |
| pour-3 | Jug shelf | collection | 💡 | |
| pour-4 | Fixed water | unlock | 💡 | (already in ROADMAP Phase 3) |
| pour-5 | Flood run | stakes, session | ✅ | #185 |
| pour-6 | Pi's garden | collection | 💡 | (shown in the lab for #185, not picked) |

Shared systems that matter most here: G1, G2, G4. Pour has the most data to build the kit on; build G1 here first.

---

## pour-1 · Pi's Café

**Status:** ✅ PR #84 · **Pull:** depth, session

**What the player sees.** A **Café** level. A queue of customers (little faces, like the jugs) each wants an amount: "4 L please", then "7 L", then "2 L". You have the same two jugs, a tap and a sink for the whole **shift**. To serve, tap a jug holding exactly what the front customer wants and then tap the customer: the jug pours into their cup and is empty. **Water stays where you left it between orders**, so the real question is "what should I leave in the jugs for the next customer?". A shift is 4 orders; par is for the whole shift. The end screen shows your pours against Pi's shortest shift.

**Why it hooks.** It turns one target into a plan across several, which is deeper than any single board, and a shift is a session with a beginning, a rush and an end. "Perfect shift" is a goal worth a retry.

**Rules (proposed):**
- Moves: the existing fill, empty, pour, plus **serve** (jug holding exactly the front order → that jug becomes 0, queue advances). Serve counts as a move.
- Shift: 4 orders from jug pairs in the Medium pool (`PAIR_LEVELS`). Every order is reachable (a multiple of the gcd, at most the bigger jug).
- Par: the fewest moves for the whole shift.
- **Planning must matter:** keep a shift only if serving each order by its own shortest path from wherever you are (greedy) takes more moves than par. Otherwise it's four separate boards.
- Stars from `starsFor(moves, par)`; XP from `boardXp` with a Café bonus (*proposed*: as Hard).

**Fairness.** Par is an exact BFS over states `(a, b, orderIndex)`, a small space (at most 16 × 16 × 5). No impossible orders in v1, so no proof is needed.

**Where it goes.**
- `src/lib/pourCafe.ts` (new): `type Shift = { caps: [number, number]; orders: number[] }`, `step(state, move)`, `solveShift(shift)` (BFS, returns par and a path), `greedyMoves(shift)`, `generateShift(rng)`. Thresholds updated.
- `src/pages/Pour.tsx` (or a thin `PourCafe` component inside it): the queue of customers, serve on tap, the shift end screen. Customer faces through `/prototype-mode`.

**Tests.** `solveShift` against a brute force over move sequences on small jugs; every generated shift is reachable and has `greedyMoves > par`; serve only works on an exact match; seeds locked in.

**Done when.** A shift plays start to end with tap and keyboard; par shown at the end with Pi's path; README's Pour row updated.

**Open questions.** Should serving be its own move or free? Should later Café rungs add an impossible order with the gcd ladder as proof?

---

## pour-2 · Pour golf

**Status:** ✅ #85 (Course look) · **Pull:** goal, habit

**What the player sees.** A **Golf** level in Pour's bar, after the Café. Today's **course** is 9 holes, and each hole is an ordinary Pour board: make the amount, every move is a stroke. A scorecard shows each hole's par and your strokes. A hole at par scores **Par**; each move over adds one (**+1 bogey**, **+2 double**…). After hole 9 the card adds up: **E** (even) is a perfect round, **+4** means four moves over par in all. Everyone gets the same course on the same day, so "I went +3 today" means something.

**Why it hooks.** A board alone is over in a minute; a round is a small story with a total to beat, and a fresh course tomorrow. "Can I go round in E?" is a goal worth a second round, and the daily course gives a reason to come back.

**Rules (proposed):**
- Course: holes 1–3 Easy, 4–7 Medium, 8 Hard and 9 Trio (the "signature hole"). Only boards that can be done (a "Can't be done" hole has no stroke count to compare). No board twice in a course.
- Seed: `hashSeed(`pour-golf:${dayKey()}`)` with `seeded()` from `src/lib/rng.ts`, as G2 proposes. Over every date of 2026, course par ran 62–94 moves.
- A stroke is a move. Hole par is the board's exact par, so the best a hole can score is Par: nobody goes under, because par is already the fewest moves there are. Score per hole is strokes minus par; the round is the sum.
- Hints: after the first stroke a free hint makes the pieces of the next move glow. Holding for Pi plays that move and adds **one penalty stroke**.
- Restart a hole: the jugs go back to empty, strokes already taken stay on the card.
- One scored round per day: the first finished round is the day's score, kept with the date. The course can be played again for practice (no XP, card marked "practice"). A round in progress is saved, so leaving the page doesn't lose it.
- Stars and XP per hole as a normal board at its level (`starsFor`, `xpForBoard`), on the scored round only.
- A **Share** button copies a line that gives no board away, e.g. `MathMe Pour Golf · 18 Dec · +3 (81)` and one coloured square per hole.

**Fairness.** Every hole comes from the existing level pools, so its par is exact BFS and it can always be done. The course is a pure function of the date.

**Where it goes.**
- `src/lib/pourGolf.ts` (new): `COURSE_PLAN`, `course(day)` → holes `{ level, board, par }`, `holeScore(strokes, par)`, `scoreLabel(diff)`, `roundTotal(card)`, `shareLine(day, card)`. Progress and the day's result in their own storage key.
- `src/components/PourGolf.tsx` (new, like `PourCafe.tsx`): the scorecard, a hole, the hole-out moment, the round's end.

**Tests.** Same date → same course; a year of dates gives only solvable boards with no repeats and levels in plan order; `holeScore` never below 0; the share line has no jug sizes or targets; one fixed date's course locked in, so a generator change that alters courses shows up on purpose.

**Done when.** A round plays from hole 1 to the card with tap and keyboard, survives leaving the page, and the README's Pour row mentions Golf.

**Decided when built.** Nine holes with a Trio finish, Pi's move as one penalty stroke, and the first finished round of the day as the scored one.

## pour-3 · Jug shelf

**Status:** 💡 · **Pull:** collection

Every jug pair solved at par adds that pair to a shelf on the Pour page. Trio trap boards (every pair shares a factor, all three don't) add a shiny jug. Stored as board keys; `best` already keeps stars per board.

## pour-4 · Fixed water

**Status:** 💡 · Already designed in ROADMAP Phase 3 (no tap or sink, a fixed total). Its impossible boards aren't all explained by a gcd, so it needs a visible reveal (the billiard diagram) before it can offer "Can't be done".

## pour-5 · Flood run

**Status:** ✅ PR #185 · **Pull:** stakes, session

**What the player sees.** The cellar under the jugs, with Pi in it. Every move drips into a bucket. When it is full, every further move floods the cellar a step. A board done without a spill lets Pi bail a step out. The run ends when the water is at Pi's nose: Pi blows up a rubber ring and floats out. The score is boards cleared, and the best run is kept.

**Rules (`src/lib/pourFlood.ts`).** The bucket holds par. Eight steps to the nose. Boards 1 and 2 Learn, 3 to 5 Easy, 6 to 9 Medium, then Trio and Hard in turn. A wrong "Can't be done" lets in two steps and the board goes on; a right one counts as cleared. The move that finishes a board can't be the one that ends the run. After 12 boards a storm comes, and from there nothing can be bailed out. Each board pays the XP it would pay outside a run, when the run ends or the player walks away.

**Fairness.** Par is hidden on levels where some boards can't be done, and a bucket would give it away. So every board has a bucket: one that can't be done gets the par of a board of the same level with the same jugs, or else the same biggest jug, and always the same one. Checked over every board: guessing "can't be done" from the bucket and the biggest jug together is right at most 1 point more often than from the biggest jug alone (Easy 90.1 against 90.0%, Medium 82.1 against 81.3%, Hard 76.7 against 76.3%, Trio no better).

**How long a run lasts, by simulation, not by players.** Somebody who finds the best move 7 times in 10 clears about 3 boards, 9 in 10 about 6 to 10. Somebody who never slips is never flooded.

**Left open.** There is no hint in the run. Perfect play never ends it; the storm only makes every slip count for good.

## pour-6 · Pi's garden

**Status:** 💡 · **Pull:** collection

Shown in the lab next to the Flood run, which was picked. Could come later as the place where solved boards go.

**What the player would see.** A bed under the jugs with a thirsty sprout that asks for the board's amount. The jug that has it waters it. Three stars bring full bloom, two or one a smaller plant to come back for. The level sets the kind (daisy, tulip, sunflower, tree, bells) and the board its colour. A board that can't be done turns out to be a garden gnome. A bee, a snail, a bluebird and a frog move in at 2, 5, 9 and 14 in bloom. Nothing ever withers. The drawings are in the history of `claude/pour-water` (`src/lab/pour-art.ts` at `14fcb3c`).

**Open questions.** What to do with a garden of more than two dozen plants, and whether boards solved before should be in it from the start (`best` has their stars).

---

## Log

- 2026-12-31 · #185 · pour-5 built as Pour's Flood level, with real water in every level, the Café and Golf. The user picked it from three ideas in the lab ("Show me all three"); the garden (pour-6) went back to an idea. The storm after 12 boards is new since the lab.

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
- 2026-12-18 · `claude/pour-cafe` · pour-1 claimed; lab prototype at `/lab/pour-cafe` with two looks (Counter, Tickets). Found while checking shifts: planning ahead only ever beat serving one order at a time when some order was a jug's own size (every 3-order shift with jugs up to 11 L), so shifts keep those orders in.
- 2026-12-18 · `claude/pour-cafe` · pour-1 built (PR #84) as the Counter look: Café is a level in Pour's bar, Easy/Normal/Hard shifts of 3–5 customers, serving is free, par from a 0-1 search, every shift checked so one-order-at-a-time costs more than par. Customers' faces blink, watch the jug, hop when it's ready, sip, shake their head at a wrong jug; a shift ends with the crowd's cheer and toast and a printed receipt of You against Pi per customer, stamped. Stats tag is `cafe:` (not `pour:`, which the trap badge reads as a board). Lab prototype removed.
- 2026-12-18 · `claude/pour-golf` · pour-2 claimed and specced; lab prototype at `/lab/pour-golf` with two looks (Scorecard, Course).
- 2026-12-18 · #85 · pour-2 built as Pour's Golf level in the Course look (course map, fairway bar, ball-in-the-cup hole-out), with How to play; prototype removed.
