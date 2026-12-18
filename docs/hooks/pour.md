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
| pour-2 | Pour golf | goal, habit | 💡 | |
| pour-3 | Jug shelf | collection | 💡 | |
| pour-4 | Fixed water | unlock | 💡 | (already in ROADMAP Phase 3) |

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

**Status:** 💡 · **Pull:** goal, habit

A "course" of 9 boards with a scorecard: strokes over or under par per hole and a total. The same course for everyone on a given day (G2 seeding). Uses existing boards; mostly UI.

## pour-3 · Jug shelf

**Status:** 💡 · **Pull:** collection

Every jug pair solved at par adds that pair to a shelf on the Pour page. Trio trap boards (every pair shares a factor, all three don't) add a shiny jug. Stored as board keys; `best` already keeps stars per board.

## pour-4 · Fixed water

**Status:** 💡 · Already designed in ROADMAP Phase 3 (no tap or sink, a fixed total). Its impossible boards aren't all explained by a gcd, so it needs a visible reveal (the billiard diagram) before it can offer "Can't be done".

---

## Log

- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
- 2026-12-18 · `claude/pour-cafe` · pour-1 claimed; lab prototype at `/lab/pour-cafe` with two looks (Counter, Tickets). Found while checking shifts: planning ahead only ever beat serving one order at a time when some order was a jug's own size (every 3-order shift with jugs up to 11 L), so shifts keep those orders in.
- 2026-12-18 · `claude/pour-cafe` · pour-1 built (PR #84) as the Counter look: Café is a level in Pour's bar, Easy/Normal/Hard shifts of 3–5 customers, serving is free, par from a 0-1 search, every shift checked so one-order-at-a-time costs more than par. Customers' faces blink, watch the jug, hop when it's ready, sip, shake their head at a wrong jug; a shift ends with the crowd's cheer and toast and a printed receipt of You against Pi per customer, stamped. Stats tag is `cafe:` (not `pour:`, which the trap badge reads as a board). Lab prototype removed.
