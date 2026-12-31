# Make 24

> Mode `target` · Page `src/pages/Target.tsx` · Logic `src/lib/target.ts` · A hand: `src/lib/targetHand.ts` · How to play: `src/lib/targetHowto.ts`

## The fun

The moment four numbers suddenly make 24, especially through a trick (a fraction, a division you didn't expect).

## Why people stop

The weakest loop in the app: "Show me" gives the whole answer away (teaching people to give up), the streak breaks on one hard hand, and there's no progression or par.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| target-1 | Hand album | collection | 📝 | |
| target-2 | Hint ladder | (fix) | 📝 | |
| target-3 | Find another way | depth | 💡 | |
| target-4 | 24 Rush (opt-in, timed) | arcade | 💡 | |
| target-5 | Other targets | variety | 💡 | |
| target-6 | ❌ "Can't be done" | | ❌ | see below |

Shared systems that matter most here: G3, G1.

---

## target-1 · Hand album

**Status:** 📝 · **Pull:** collection

**What the player sees.** An **Album** button on the Make 24 page opens a grid of every hand that can make 24, stamped when you've solved it yourself, with a counter: **"57 / 404"** for 1–9 and **"57 / 1,362"** for 1–13. Inside are pages for special sets, with empty slots you can see:

- **Fraction traps:** hands that only work through a fraction. **7** in 1–9, **16** in 1–13 (counts from the solver; the existing *Fraction Trap* badge is one slot of this page).
- **Needs division**, **has a 1**, **all the same number**, and so on, each found by the solver.

After a solve, the results line says what it added: "New hand! 58 / 404" or "Page complete: Fraction traps!".

**Why it hooks.** An album with a few empty slots is very hard to leave alone, and every slot is earned by thinking, not luck.

**Rules.**
- A hand is the sorted four numbers (`3,3,8,8`). Solving it without "Show me" or the last hint step stamps it.
- The deal stays random (`newPuzzle`), but optionally leans toward hands not yet stamped (proposed: 2 in 3 deals are new hands while any are left).

**Fairness.** Counts come from the exact rational solver (`solve`, `needsFraction`), already tested against brute force over all 1,820 hands.

**Where it goes.**
- `src/lib/target.ts` or a new `src/lib/targetAlbum.ts`: `handKey(nums)`, `allHands(max)`, `pages(max)` (each page a predicate and its hands), `dealFresh(rng, max, stamped)`.
- Storage: `mathme:make24-album`, a list of hand keys.
- `src/pages/Target.tsx`: Album sheet, stamping on solve, the results line.

**Tests.** `allHands(9).length === 404`, `allHands(13).length === 1362`; fraction-trap page has 7 and 16 hands and matches `needsFraction`; `handKey` ignores order; `dealFresh` only deals unstamped hands while some are left, and every dealt hand is solvable.

**Done when.** Album opens from the page; pages show filled and empty slots; stamps persist.

**Open questions.** Lean deals toward new hands, or keep them random?

---

## target-2 · Hint ladder

**Status:** 📝 · **Pull:** (fix; already planned in ROADMAP "Beginner experience")

Replace "Show me" with three steps from the solver's expression: (1) a pair that makes 24 at the top (for example "4 × 6"), (2) the first operation to do, (3) the whole answer. Steps open after a first try (principle 4), use the shared `HoldBtn`, and step 3 caps the streak. Needs the solver to return its expression tree, not only a string.

## target-3 · Find another way

**Status:** 💡 · **Pull:** depth

After a solve, a small bonus for a second solution that's really different (not the same tree with operands swapped by commutativity). Needs a canonical form for expressions so the solver can tell solutions apart; test against brute force on small hands.

## target-4 · 24 Rush (opt-in, timed)

**Status:** 💡 · **Pull:** arcade

How many hands in 2 minutes; skip allowed but costs 10 seconds. Opt-in only (principle 2 allows timed variants).

## target-5 · Other targets

**Status:** 💡 · **Pull:** variety

Make 10, Make 36, make today's date number. `solve(nums, target)` already takes a target.

## target-6 · "Can't be done" (dropped)

**Status:** ❌ · 458 of the 1,820 hands can't make 24, but the only proof is an exhaustive search, which the player can't see. Principle 1 requires a visible reason, so don't offer it unless someone finds one for a clear family of hands. It was in the game for a while and was taken out at the user's request: only hands that can make 24 are dealt.

---

## Log

- 2026-12-31 · `claude/relaxed-brown-wl7060` · target-6: took "Can't be done" and the impossible hands out of the game. Fraction traps stay.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created. Album counts (404 and 1,362 hands; 7 and 16 fraction traps) computed with `solve` and `needsFraction`.
