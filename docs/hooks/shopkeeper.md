# Shopkeeper

> Mode `shop` · Page `src/pages/Shopkeeper.tsx` · Logic `src/lib/shopkeeper.ts` · How to play `src/lib/shopHowto.ts`

## The fun

Reading a customer, then finding the coins that suit them, with the counter reacting to every coin.

## Why people stop

Read from the design, not from players. Before shop-1, one habit (take the biggest coin that fits) was right for all 40 changes in the Corner shop and all 68 in the Market, and a perfect shift always scored 240, so there was nothing left to find out or to beat. The Moon market has traps, but only 4 coin sets with 3 or 4 trap amounts each, so it can be memorised.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| shop-1 | Customers with wishes | variety, characters | ✅ | #144 |
| shop-2 | Open late | goal, personal best, depth | 🧪 | `claude/shopkeeper-open-late` |
| shop-3 | "Got a 2?" | reveal | 💡 | |
| shop-4 | Short of change | depth | 💡 | |
| shop-5 | The odd shop | reveal | 💡 | |
| shop-6 | Pick a coin | run | 💡 | |
| shop-7 | Fresh and fair moon coins | variety | 💡 | |
| shop-8 | More customers and big orders | variety, characters, depth | ✅ | #144 |

Shared systems that matter most here: G2, G3 (see [`shared.md`](shared.md)).

Items marked 💡 are an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building. Numbers marked *checked* came from a script run against `src/lib/shopkeeper.ts` in December 2026.

---

## shop-1 · Customers with wishes

**Status:** ✅ #144 · **Pull:** variety, characters

**What the player sees.** Most customers in the Corner shop and the Market want their change a certain way. **Pip** the kid wants exactly 4, 5 or 6 coins, **Bea** the bus rider needs three 2s, and **Mr Fuss** won't take a 5. Built in the **Pockets** look (picked over a speech bubble and a paper slip): the customer fills the counter and holds the holes the coins drop into.

**Why it hooks.** You have to read the person before you reach for a coin, and they become characters you recognise.

**Rules.**
- A shift is still 10 customers. Places 2, 4, 5, 6, 8, 9 and 10 have a wish: Pip is always the first one; shop-8 fills the rest. The Moon market has no wishes.
- Pip asks for 1 to 3 coins more than the fewest, between 4 and 6. Any way of making it is par. For Bea and Mr Fuss par is the fewest coins that meet the wish.
- A met wish tips 15 times the combo, and a wish gets 8 more seconds of patience.
- The right total without the wish doesn't hand over: they say what's missing and the coins stay, at no cost.

**Fairness.** A wish is only dealt when an exact search meets it in at most 7 coins (8 for the twins) and biggest-first doesn't. Wishes sit in the same places every shift, so a perfect shift always scores the same.

---

## shop-2 · Open late

**Status:** 🧪 lab prototype (`/lab/open-late`, branch `claude/shopkeeper-open-late`) · **Pull:** goal, personal best, depth

Changed from the first idea (an endless line with shrinking patience) after the player's note that the shop still wasn't challenging enough to get hooked on. In the other shops you can't lose and no customer affects the next. Here both change, and the clock goes. It takes the till from shop-4 and a small part of shop-6.

**What the player sees.** The shop at night. You see the whole queue and how many of each coin the till has, and it isn't refilled until tomorrow. A customer you can't serve costs one of three hearts. Each night one of three helpers joins you. Your score is the day you reach.

**Why it hooks.** Every coin you give is one somebody behind can't have, so there is always a better plan to find, a loss you can explain, and a next day to reach.

**Rules** (all *proposed*).
- Any coins that make the change, the way the customer wants it, will do. Fewest coins no longer matters.
- Customers come in order. Days grow from 3 people to 6; the same customers as the Corner shop join one day at a time. From day 5 one order is over 100.
- No clock. *Send away* costs a heart and is always allowed.
- The shelf holds 3 helpers. Coins (a spare 1, 2, 5 or 10, or an odd 3 or 4 in every till) or tools, once a day each: **Pot of tea** (a customer forgets their wish), **Coin cutter** (a coin becomes smaller ones), **Come back!** (undo the last customer).
- A lost heart is only offered back after a day with everyone served.
- After a day with someone lost, a card shows where it slipped: what you gave, and what would have kept everyone happy.

**Fairness.** The till is stocked from one way of serving everybody, plus a few spare coins, and an exact search checks it. From day 2, always giving the fewest coins leaves somebody out, even with your helpers' coins. A day's difficulty is the chance that any right change, without looking down the queue, serves everyone: about 50% on day 1, 6% on day 5, under 1% from day 9.

*Checked* with simulated players, 80 runs each: always giving the fewest coins ends around day 4, checking the next customer around day 10, checking the next two around day 21.

**Open questions.** Which queue look (Faces or Tickets)? Is the start too easy or too hard? A daily run where everyone gets the same days (G2)?

---

## shop-3 · "Got a 2?"

**Status:** 💡 · **Pull:** reveal

**What the player sees.** The customer shows a small coin or two. Ask for one and hand back rounder change: for 18, take a 2 and give one 20 instead of 10 + 5 + 2 + 1.

**Why it hooks.** A real shopkeeper's trick that feels clever every time.

**Fairness.** Par is the fewest coins crossing the counter, counting theirs. *Checked:* with a 1, a 2 or a 5 in their hand, asking helps for 28% of changes, and "always round up to a 5 or 10" is no help half the time.

**Approach.** Par is the smaller of `par(change)` and `1 + par(change + coin)`.

---

## shop-4 · Short of change

**Status:** 💡 · **Pull:** depth

**What the player sees.** A calm level with no clock. The drawer holds a few coins that run out, and the whole line is visible. Serve everyone. With one 1, six 2s and four 5s, and customers needing 5, 6, 7, 3 and 5, giving 5 + 1 for the 6 leaves nobody a 1 for the 3.

**Why it hooks.** Today's best answer can ruin a customer you can already see (the pull of Pour's Café).

**Fairness.** An exact search proves each line can be served. *Checked:* random lines mostly play themselves, so keep only lines where biggest-first and fewest-coins-now both get stuck (17% of servable lines with the drawer above).

---

## shop-5 · The odd shop

**Status:** 💡 · **Pull:** reveal

**What the player sees.** Every coin is odd (1, 3, 5, 9), customers want an exact number of coins, and some asks can't be done: 14 in 3 coins never works.

**Why it hooks.** Spotting the impossible, with a reason in one line: odd coins pair up into even numbers, so 3 of them always make an odd total.

**Fairness.** *Checked:* with these coins, whether the count and the change are both odd or both even decides every ask from the fewest coins up to 4 more. It fails for 1, 5, 25, so the coin set matters.

---

## shop-6 · Pick a coin

**Status:** 💡 · **Pull:** run

**What the player sees.** A run of a few days. Each night tomorrow's orders go up and you add one of three new coins to your drawer.

**Why it hooks.** The best coin is rarely a round one, and it creates new traps, so tomorrow is harder because of your choice.

**Fairness.** An exact count scores every pick, as Deck Run does for its perks. The biggest build here.

---

## shop-7 · Fresh and fair moon coins

**Status:** 💡 · **Pull:** variety

**What the player sees.** A different set of moon coins most shifts, and always 5 traps in the same places.

**Fairness.** Today the best possible Moon score runs from 240 to 360 depending on the traps dealt, which is luck. *Checked:* 62 coin sets with coins up to 12 have traps on 25% to 60% of changes; the game uses 4.

---

## shop-8 · More customers and big orders

**Status:** ✅ #144 · **Pull:** variety, characters, depth

**What the player sees.** Four new customers in the Corner shop and the Market, and three harder orders in every shift.

- **Nana Jo** wants two 5s, two 10s or two 20s, one for each grandchild.
- **Dot and Dash**, the twins, want two equal piles. Each coin you give waits for its match in the other bowl.
- **Maggie** the magpie wants at least 4 or 5 different coins.
- **The Queen** closes every shift: an exact number of coins (5 to 7), and one coin she won't touch.
- **Big orders** are the 4th, 7th and last customers. The change is 101 to 199, paid with a 200 (or a 500 in the Market). In the Moon market it is 20 to 40, since the coins there only go up to 10.

**Why it hooks.** Asked for by the player: more conditions, more characters, and harder orders in between. Each wish needs a different trick: halve it, break a coin for variety, or do without your favourite.

**Rules.** Everyone with a wish comes once a shift: Pip first, the Queen last, the others in any order. A big order tips 5 more before the combo and gets 6 more seconds. A perfect shift is 375 in the Corner shop and the Market.

**Fairness.** As in shop-1: an exact search meets every wish dealt, and biggest-first never does. The coin the Queen bans is always one biggest-first would reach for.

---

## Log

- 2026-12-24 · `claude/shopkeeper-wishes` · File created from a study of the mode. shop-1 built (Pockets look, livelier animations); prototype removed.
- 2026-12-24 · `claude/shopkeeper-wishes` · shop-8 added and built on the same branch.
- 2026-12-25 · `claude/shopkeeper-open-late` · shop-2 respecified around a till that runs out, prototype at /lab/open-late.
