# Hex

> Mode `hex` · Page `src/pages/Hex.tsx` · Logic `src/lib/hexRivals.ts`, `src/lib/hexThink.ts`, `src/lib/hex.ts` · How to play `src/lib/hexRivalsHowto.ts`

## The fun

Your line closes one hex before Pi's does. Every hex that blocks is also a hex that builds, so one good move does both.

## Why people stop

The user, December 2026, on the game as it was before hex-1: it "lacks any kind of feeling like a fun game". Read from the code and from simulated matches, this is why:

- **Joining is the whole game, and it isn't drawn.** Pieces are flat tiles that look the same alone as in a winning chain. Two that touch don't react to each other.
- **The dashes play for you.** Your shortest way is outlined on every turn, so the first idea is always given.
- **Every board starts empty,** so the same first moves come back each time.
- **The big moments are a line of text.** A cut, a threat and a last-second block all look like any other move, and Pi always waits the same second.
- **Full strength isn't.** Pi reads one move ahead. A player who reads a little further beat it in 95 to 100% of simulated matches on 7×7, moving first (40 each), so the last board has nothing more to give.
- **Nothing carries over.** A loss replays the same board, a win unlocks a bigger one.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| hex-1 | Rivals | run, unlock, characters | ✅ | #156 |
| hex-2 | Crossing | rivalry, near miss | 💡 | lab version at c901bd0 |
| hex-3 | Last Gap | near miss, run | 💡 | lab version at c901bd0 |

Shared systems that matter most here: G2, G5 (see [`shared.md`](shared.md)).

---

## The pond (shared by hex-1, hex-2 and hex-3)

The first is being built into the real game (PR #156); the other two were playable in the lab at commit c901bd0. Every number below is *proposed*.

- **The pieces are a crew.** Little hexagon folk, all with different faces. Folk who touch hold hands, and with the bank too, so a chain looks like one. A line of dots joins a bridge. They breathe, and between moves they chat, wink, yawn and tease (`src/lib/hexAntics.ts`). They watch the last hex played, gasp when the other side needs one more, and pass a star along the line when it is whole.
- **The board stands on its tip.** On a phone each hex is about a quarter wider than today, and the corners are free for faces, tricks and counts. You cross from top left to bottom right.
- **Every moment has its own sound and movement:** landing, hands joining one after another, a bridge, a cut, a save, one from losing (two heartbeats), the star going across note by note.
- **A Pi that reads ahead** (`think`): it plays the rest of the board out hundreds of times and keeps what tends to win. The number is fixed, so it is as strong on a slow phone as a fast one, and it thinks a few milliseconds a frame.
- **An exact solver** (`solve`, only in the lab version) for small and half-full boards, checked against brute force on 1,378 random 3×3 and 4×4 positions.
- **Fair starts.** A few hexes are down when a match begins, Pi's in the mirror image of yours. The board is the same for both sides and you move first, so a win always exists for you (strategy stealing), as on an empty board.
- The dashes are gone. "3 to go" stays.

## hex-1 · Rivals

**Status:** ✅ built · **Pull:** run, unlock, characters

**What the player sees.** A road of six rivals, each bending one rule. Beat one and pick one of two tricks to carry on with. Three hearts for the whole road.

| Rival | Board | Bent rule |
|---|---|---|
| Pip | 5×5 | None, but quick to block |
| Dash | 6×6 | Starts two hexes ahead, blocks only once you need three or fewer |
| Swipe | 6×6 | Every third turn she steals a hex that holds nobody's hand. She eyes it a turn before |
| Tic & Toc | 6×6 | Every fourth turn they play two, so a bridge can be broken |
| Hoot | 7×7 | None: reads far ahead |
| Pi | 7×7 | Every trick you use, Pi may use once too |

**Tricks,** once a match each: **Double** (play two that don't touch each other), **Shove** (push a rival hex one step away from yours, then play), **Paint** (a rival hex that touches nothing turns yellow, then play). A heart can take a trick's place once you've lost one.

**Why it hooks.** Each rival makes a different habit fail: Dash punishes not blocking early, Swipe loose hexes, the twins trusting bridges. What's coming is always on show, so a loss has a reason.

**Fairness.** No luck in what a rival's special does. The user found the first rivals very easy, and simulated players agreed: one who reads ahead won 98% against Pip, 97% against Dash and, with one trick, 98% against Swipe. Two causes: Pip played 45% of his moves anywhere, and Double won nearly every match by itself (two that touch are worth a whole turn of tempo and more). How often simulated players win now, with the tricks they would have by then (30 to 60 matches each):

| Rival | Tricks | 30% of moves at random | Reads one move ahead | Reads ahead |
|---|---|---|---|---|
| Pip | 0 | 27% | 63% | 90% |
| Dash | 1 | 28% | 70% | 88% |
| Swipe | 2 | 27% | 23% | 80% |
| Tic & Toc | 3 | 43% | 67% | 80% |
| Hoot | 3 | 23% | 50% | 93% |
| Pi | 3 | 13% | 47% | 57% |

**Built as.** Each rival has a place of their own: Pip's lagoon, Dash's and Hoot's garden, Swipe's and Pi's sunset, the twins' clouds. The road is kept in this browser if you leave halfway. The old boards stay behind "Play the plain boards". The win rates are from simulated players.

**Open questions.** Does the road get harder after a crown? Does Hoot need a softer day for someone new?

## hex-2 · Crossing

**Status:** 💡 not picked; playable at commit c901bd0 · **Pull:** rivalry, near miss

**What the player sees.** One match against Pi, as today, on the pond. Lose, and Pi shows the last moment the match was still yours: "2 turns ago you could still have won for sure." Go back there and find it.

**Fairness.** The turning point is proved by the solver where it can be. On the bigger boards it often can't, and then Pi says you were ahead by its own reckoning, not that it was certain.

**Levels.** Easy 5×5, Medium 6×6, Hard and Expert 7×7. A simulated player who reads ahead wins about 90, 80, 60 and 50%.

## hex-3 · Last Gap

**Status:** 💡 not picked; playable at commit c901bd0 · **Pull:** near miss, run

**What the player sees.** Thirty-six boards where exactly one hex still wins. Find it and Pi fights back; once the line can't be stopped, the crew finishes it by themselves. Three hearts.

**Fairness.** The solver has checked every hex on every board. From the ninth board on, the hex that looks best one move ahead loses.

---

## Log

- 2026-12-27 · claude/hex-alive · File created. Three versions in the lab, waiting on a pick.
- 2026-12-27 · claude/hex-alive · The road of rivals was picked. The pond's dark blue put the player off, so four lighter places (lagoon, garden, sunset, clouds) went to the lab; a mix was picked, one place per rival, the same by day and night. The user found the faces static once landed, so they now keep busy between moves. hex-1 built (#156).
- 2026-12-27 · claude/hex-tougher-start · The first rivals felt very easy: Pip, Dash and Swipe read further, the twins a little, and a Double's hexes can't touch.
