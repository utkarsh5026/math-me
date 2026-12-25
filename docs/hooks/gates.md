# Gate Runner

> Mode `gates` · Page `src/pages/GateRunner.tsx` (Stampede), `src/pages/GateTracks.tsx` (Short tracks) · Logic `src/lib/stampede.ts`, `src/lib/gateRunner.ts` · How to play `src/lib/stampedeHowto.ts`, `src/lib/gateRunnerHowto.ts`

## The fun

Leading a crowd of Pis that really runs, and finding the number each monster wants.

## Why people stopped

Findings on the short tracks, which Stampede (gates-3) answers:

- **One habit solves it** (400 boards a level, simulated, Dec 2026). On Easy, the default, "take the bigger gate" is par every time. On Medium and Hard, checking one row further ahead breaks the wall on 86% of boards; on Expert 96%.
- **It's over in 4 to 8 taps** and nothing carries on: a big win and a narrow one leave you in the same place.
- **Nothing runs.** The crowd is a number with at most 12 dots round it, and it hops from row to row.
- No badge.

Players of the best-known crowd runner say the same in its poor reviews: levels never get harder, bosses are one boss repainted, and the ending is the same however big the crowd is.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| gates-1 | A crowd you can see | spectacle | ✅ | #150 (in Stampede) |
| gates-2 | Plan & run | mastery | 💡 | (ROADMAP) |
| gates-3 | Stampede | run, mastery, spectacle | ✅ | #150 |

Shared systems that matter most here: G3 (see [`shared.md`](shared.md)).

gates-2 is 💡: an idea and an approach. Write the full spec (see [`_template.md`](_template.md)) before building.

---

## gates-1 · A crowd you can see

**Status:** ✅ in Stampede, which draws every Pi up to 220 (#150) · **Pull:** spectacle

**What the player sees.** Big crowds look big: Pis pile up, wear party hats past 1,000, and the wall bursts into confetti at par. A best crowd per level on the banner.

**Fairness.** Cosmetic.

**Approach.** Crowd rendering scales with size (draw a capped number of Pis plus a count).

---

## gates-2 · Plan & run

**Status:** 💡 · **Pull:** mastery

**What the player sees.** Study the track, then run it with the crowd size hidden.

**Fairness.** Same par.

**Approach.** Blind mode (ROADMAP Phase 5).

---

## gates-3 · Stampede

**Status:** ✅ #150 · **Pull:** run, mastery, spectacle

**What the player sees.** A crowd that really runs, every Pi a different character, down one long road. Rows of three gates, picky monsters between them, and a boss at the end of every stretch. How many bosses can you get past?

**Why it hooks.** The bigger crowd is often the wrong crowd, so a gate asks "which number do I need?" and not "which is more?". What you save rides the bus and gets you out of trouble later, so every stretch matters to the next.

**What the reading said** (Dec 2026).
- Poor reviews of [Count Masters](https://appsupports.co/1568245971/count-masters-crowd-runner-3d/negative-reviews): too easy, the same boss in new skins, the same ending whatever the crowd. So: harder stretches, a different boss each time, and leftovers that count.
- [A study of 1,699 players](https://spiral.imperial.ac.uk/entities/publication/253c32f5-d124-4a23-88b5-9aaaf114608d): effects pull people in when they depend on doing well, and louder effects on everything lowered motivation. So: the rising chime and sparks come only with a choice that keeps the best crowd in reach.
- [How runners build difficulty](https://gamedeveloper.com/design/studying-gameplay-progression-on-runners): a rest between hard parts, and a new twist after it. So: the boss scene is the breather, and each new monster turns up on its own first.

**Rules.**
- Ten Pis set off on every stretch. Three lanes, one lane sideways between rows, as in Gate Runner.
- **Monsters** wait behind some rows and like only some crowds: Twosie an even one, Star fives, Trio threes, Dozy one small enough not to wake it. A crowd it likes, and it joins you (worth 10 at the boss). Any other, and it eats half.
- **Boss:** takes as many Pis as its number. The extras ride the bus (40 seats, 10 riders at the start), and the bus makes up a shortfall. Still short, or nobody left on the road: run over. The score is bosses beaten.
- **Difficulty:** 3 to 5 rows, one new thing at a time up to boss 7, bosses from 55% of the best possible crowd up to 96%. From boss 2, "bigger every time" must miss the boss's number; from boss 8, so must looking one row ahead.
- **Paces:** *Run* never stops (3.6 s a row, down to 2.3 s); *Walk* waits at each row. Tapping your own lane dashes.

**Fairness.** Every stretch starts from ten and its boss is at or under the best crowd, found by trying every route, so any boss can be beaten whatever came before. Nothing is random after a stretch is dealt. After a loss, the card shows the first choice that let the best crowd slip.

**Measured** (40 simulated runs each, median bosses beaten): bigger every time 3, one row ahead 8, two rows ahead 10, best play with 1 choice in 10 random 11.

**Look.** *Behind* was picked from two in the lab (*Behind*, a camera behind the crowd with the boss looming at the end of the road; *From above*, flatter with bigger gates). Four worlds, a new one every three bosses, and no two bosses in a row alike.

**Settled while building.** Stampede is what Gate Runner opens with; the four short tracks stay as a link under START. Run and Walk keep separate bests. Leaving after at least one boss counts the run. *Same road again* never sets a best.

**Ideas left.** One shared road a day (G2), bosses with a taste of their own, a badge.

---

## Log

- 2026-12-25 · #150 · Why it was too easy, measured. gates-3 (Stampede) prototyped in two views, *Behind* picked, built; gates-1 comes with it.
- 2026-12-17 · `claude/charming-ptolemy-2iauza` · Created.
