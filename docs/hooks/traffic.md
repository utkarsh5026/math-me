# Traffic

> Mode `traffic` · Page `src/pages/Traffic.tsx` · Logic `src/lib/traffic.ts` · How to play `src/lib/trafficHowto.ts`

## The fun

Dragging a car and feeling it stop against the next one, then the moment the road clears and your car drives out with a toot. Par makes you look one car further back: which car do you have to move to make room for the one in your way?

## Why people stop

Read from the design: one lot at a time with nothing carried from one lot to the next, so once a player is solving Normal at par there's little pull to play another.

## Items

| ID | Item | Pull | Status | Branch / PR |
|---|---|---|---|---|
| traffic-1 | Rush hour | streak, escalation | ✅ | `claude/traffic-rush` · #88 |
| traffic-2 | Park it | new rule | ✅ | `claude/traffic-park` · #130 |
| traffic-3 | Who waits on whom | reveal | ✅ | `claude/magical-archimedes-rebr2b` · #140 |
| traffic-4 | Alive, and it drives itself | juice | ✅ | `claude/traffic-alive` · #142 |

Shared systems that matter most here: G1, G3.

---

## traffic-1 · Rush hour

**Status:** ✅ (#88) · **Pull:** streak, escalation

**What the player sees.** A run of lots, each one a step harder (par climbs by one), with a counter of lots cleared at par in a row. Missing par ends the run; the best run is kept.

**Why it hooks.** Each lot is short, and the next one is always just a little harder, so "one more" is easy to say.

**Fairness.** Every lot comes from `makeBoard` with an exact par, so the climb is real; asking for a par range already works, so the run asks for one number at a time.

**Approach.** Reuse `makeBoard(level)` with a level whose par range is a single number; keep the best run in `src/lib/storage.ts`.

**Spec (2026-12-19).** Numbers marked *proposed* were picked while building and are open to change.

- A **Rush hour** choice sits beside the usual levels (*One lot* / *Rush hour*), as Sum Trail's ladder sits beside the climb.
- The run starts at par 3 and each lot cleared at par makes the next lot's par one higher, up to par 16 (Hard's top), after which every lot is par 16 (*proposed*: exact-par lots above 16 can take seconds to make, and the next lot is made on the main thread while you play).
- A lot counts when your car drives out in par moves or fewer. Undo and Restart stay free, so a run only ends when your car drives out over par (or you end it).
- In the run, the hint only lights the cars in your way; the hints that show a move are off, so every lot in the count is your own (*proposed*).
- The score is lots at par in a row; the best run is kept in `best['traffic:rush']`.
- XP (*proposed*): each lot at par gives the XP a 3-star lot of its level gives today, banked when the run ends.

**Look.** The Road look was picked from three in the lab (Road, Chips, Ticket): a row of lot markers with their par, a tick on each lot at par, your car on the lot you're on and a trophy at your best run. Its pieces are `RushRoad` in `src/components/TrafficPieces.tsx`; the logic is `rushPar`, `rushBoard`, `rushXp` and `RUSH_KEY` in `src/lib/traffic.ts`; the two-step sheet is `TRAFFIC_RUSH_HOWTO` in `src/lib/trafficHowto.ts`.

**Still open.** Letting the player start higher than par 3.

---

## traffic-2 · Park it

**Status:** ✅ (#130) · **Pull:** new rule

> Since traffic-4 your car parks itself once it can see the bay, so it no longer drives on past it.

**What the player sees.** The reverse goal: a marked bay somewhere in the lot, and a given car has to end up parked in it.

**Why it hooks.** Same pieces and hands, but the player has to plan towards a spot instead of an exit, which breaks the habit of only clearing one row.

**Fairness.** The goal is a set of positions, so the same breadth-first search gives an exact par.

**Approach.** Generalise `won` in `src/lib/traffic.ts` to a goal check per lot; the generator already searches backwards from every winning position.

**Spec (2026-12-23).** Numbers marked *proposed* were picked while building and are open to change.

- **Park it** sits beside *One lot* and *Rush hour*, with the same Easy, Normal and Hard.
- The given car is always yours (coral, marked YOU), but it can stand in any lane and slide either way. The bay is a place on its lane: at an end or in the middle, ahead of it or behind it. The lot has no exit.
- The lot is done when your car **stops** in the bay. Driving on past it doesn't count.
- Other cars can share your lane here (at the exit that could never be solved). One between you and the bay has to pull on past it.
- Moves, undo, restart, stars and hints work as in *One lot*. The first hint lights the cars between you and the bay, and what's in their way.
- Traffic and par ranges are the ones each level already has (Easy 3–5, Normal 6–9, Hard 10–16) (*proposed*), and so is the XP (*proposed*).

**Fairness.** `won`, `par` and `blockers` take the lot's goal (your car's finishing place; the exit is `GOAL`). `parkBoard` maps every position the traffic can reach once, measures the distance to each place your car could park, and picks a bay with a par in the level's range. The tests check that par against a separate search over pictures of the lot.

**Checked numbers** (150 lots a level): par is in range on all of them, the bay lands in all five places, about half the lots need your car to go backwards, and your car itself has to move more than once on about half of the Hard ones. Lots take about 2 ms (Easy) to 50 ms (Hard) to make.

**Look.** Show lift was picked from three in the lab (*Nap time*, cars with eyes and a bay that's your car's bed; *Sensor*, arrows and beeps on the way in; *Show lift*): the bay is painted on a round plate that turns slowly, a car you bump into gives a little shove, and when you park the plate lifts your car, turns it once and sets it down while the others hop and hoot. The pieces are `BayMark` and `ShowCar` in `src/components/TrafficPieces.tsx`; the logic is `parkBoard` and `parkKey` in `src/lib/traffic.ts`; the two-step sheet is `TRAFFIC_PARK_HOWTO` in `src/lib/trafficHowto.ts`; the sound is `sfx.showLift`.

**Still open.** A Rush hour run of Park it lots; parking a truck.

---

## traffic-3 · Who waits on whom

**Status:** ✅ (#140) · **Pull:** reveal

**What the player sees.** On the win screen, a card headed "Why 8 moves?" replaces "Where does par come from?". While a retry (G1) could still earn the third star, it waits behind a tap ("See why par is 8"), because seeing the route caps a retry at 2 stars. It shows the chain behind a par route: your car waits on A, A waits on B, B waits on C. Then the route plays from the start of the lot. Under it, the player's own moves, one mark each: closer, no closer, or further away, with the move where they left the best way outlined and the best move there one tap away.

**Why it hooks.** It is the moment where the structure shows (principle 4). A par player sees their own route explained; a player over par sees the exact move that cost them, which is a reason to play the next lot.

**Rules.** Nothing about play, stars or XP changes, except that a retry after seeing the route gives 2 stars at most (G1's rule). Numbers and timings are *proposed*.

- The route follows the player for as long as they stayed with par, then plays best moves. Finish at par and the route is your own.
- A move waits on an earlier one when that one took a car off a cell this one drives over.
- The chain shown is the longest line of waiting back from the last move. Moves off that line still show (hanging below the move that needs them).
- It plays once when it scrolls into view, with step and pause buttons. "Next lot" is never held back. With reduced motion nothing plays by itself; the step buttons work.

**Fairness.** The chain is exact for the route shown, and it proves one thing: no move on that route can be skipped. (Keep only the moves the last one needs, straight or through others, and the route is still legal; if that dropped any, it would beat par.) It does **not** prove that no other route is shorter: that comes from the search. The card says both, separately. `blockers()` isn't used: it reads two rings off a standing lot, and the chain needs the moves in order.

**Where it goes.** `src/lib/trafficChain.ts` (built): `parRoute`, `gains`, `chain`, `longest`. The card is `src/components/TrafficQueue.tsx`, shown by `src/pages/Traffic.tsx`; the sound is `sfx.queue`.

**Tests** (built). On 96 lots, exit and Park it, all levels: the route is legal and exactly par; it is the player's own when they finish at par and shares their moves up to the first one that got them no closer; `gains` matches a search from scratch and adds up to the moves over par; the waits match ones read off pictures of the lot; every move but the last is needed by a later one; the longest line matches trying every path.

**Look.** Queue was picked from three in the lab (*Queue*; *Tow ropes*, numbered ropes on the lot that snap; *Rewind*, one "because" at a time, backwards).

**Still open.** Rush hour moves straight on after a lot, so it doesn't show the card. It could at the end, for the lot that ended the run.

---

## traffic-4 · Alive, and it drives itself

**Status:** ✅ (#142) · **Pull:** juice

**What the player sees.** The lot feels alive: every vehicle is its own (a taxi, a pickup, a bus, an ice cream van, a lorry of melons) and reacts to what you do. The moment your car can see all the way to the exit, its lights come on, it crouches, revs and drives itself out. In Park it, it drives (or backs, beeping) into its bay.

**Why it hooks.** Clearing the last car is the moment the puzzle is solved, and dragging your own car out after it was a chore. Now the last clearing slide is the payoff.

**Rules.** Timings are *proposed*.

- The road is clear when your car can reach the goal in one slide (`room` holds `goal`). It launches after a slide that clears the road, about half a second later.
- The drive is the same one move as dragging it was: par counts it, so no par, star or saved best changes. With the road clear, driving out is always a best move, so launching never costs one.
- While it revs, Undo still works and calls it back.
- **Rush hour, over par:** the car waits with its lights on instead, because driving out there ends the run and Undo is how you save it. A tap on your car drives it out.
- Reduced motion: no revving or stretching; the car is simply out (or in its bay).

**Look.** Faces was picked from three in the lab (*Faces*; *Road*, tarmac with a barrier and a traffic light; *Street*, a road outside with pigeons and Pi at the gate), with an ask for richer emotions and different faces to choose from.

**Feelings.** Thirteen, each set off by something that happened: calm, curious (watching the car you hold), whee (you hold it), uh-oh (a car is about to touch it), ouch (bumped), cross (boxed in and you tried to move it), worried (your car, when driving out would be over par), wink (it just got out of your road), wow (your car sees the way out), cool (it drops its shades and goes), cheer (the others see it off), and yawn and asleep when nothing is touched for a while. None of them says which car to move.

**Faces.** Googly was picked from four in the lab: *Cast* (every vehicle its own character), *Movie* (huge eyes with lids and coloured irises), *Cute* (small shiny eyes and pink cheeks) and *Googly* (stick-on eyes whose pupils swing about, over a big mouth).

**Where it is.** `clearRoad` (your car can see its way) and `touches` (the car a slide would run into) in `src/lib/traffic.ts`; the faces, the feelings and the loop that makes an idle lot glance about in `src/components/TrafficFaces.tsx` and `traffic.css`; the vehicles and how they move in `src/components/TrafficPieces.tsx`; the sounds are `sfx.carRev`, `carReverse`, `carVoice` and `carCheer`. All three How to play sheets show the self-launch, and Rush hour's shows the car waiting for a tap. The reveal after a lot (traffic-3) plays its route with the same cars, and ends with yours driving itself out.

**Found on the way.** Park it's bump and show lift are keyed `motion.div`s with `initial={false}`, which tells motion to skip the animation on mount, so in production they jumped straight to the end. Every one-off move is now played on the element itself (`CarMotion`), so the lift and the bump show.

---

## Log

- 2026-12-17 · claude/traffic · Traffic built (Drag): this file started with two ideas.
- 2026-12-19 · claude/traffic-rush · traffic-1 claimed (🧪), spec written, prototype at /lab/traffic-rush with three looks.
- 2026-12-19 · claude/traffic-rush · traffic-1 built with the Road look (#88): Rush hour beside the levels, its own How to play, best run in Stats. Prototype deleted.
- 2026-12-23 · claude/traffic-park · traffic-2 claimed (🧪), spec written, `won`, `par` and `blockers` take a goal, `parkBoard` makes the lots; prototype at /lab/traffic-park with three looks.
- 2026-12-23 · claude/traffic-park · traffic-2 built with the Show lift look (#130): Park it beside One lot and Rush hour, its own How to play, hardest level in Stats. Prototype deleted.
- 2026-12-23 · claude/magical-archimedes-rebr2b · traffic-3 claimed (🧪), spec written, `src/lib/trafficChain.ts` with tests; prototype at /lab/traffic-chain with three looks.
- 2026-12-23 · claude/magical-archimedes-rebr2b · traffic-3 built with the Queue look (#140), behind a tap while a retry can still pay (G1). Prototype deleted.
- 2026-12-24 · claude/traffic-alive · traffic-4 claimed (🧪), spec written, prototype at /lab/traffic-alive with three looks (traffic-3 is on #140).
- 2026-12-24 · claude/traffic-alive · Faces picked; the lab page now has thirteen feelings in four face styles.
- 2026-12-24 · claude/traffic-alive · traffic-4 built with the Googly faces (#142): your car drives itself out or into its bay, every vehicle has a face, and Park it's show lift plays again. Prototype deleted.
