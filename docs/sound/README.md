# Sound: one language, a voice for every game

The plan for giving each of MathMe's games its own sounds, written so an agent can pick one game and build it without asking what was meant. Started 28 December 2026. **Nothing here is built yet unless its status says so.** Wave 0, Dominoes and Glow are built.

**Start here if you're an agent:** read this page, then your game's row in [`games.md`](games.md). `CLAUDE.md` always wins.

| File | What's in it |
|---|---|
| This page | The idea, the rules, the shared work, the order, how to do one game |
| [`games.md`](games.md) | Every game: what it plays today, the voice proposed for it, what to watch out for, its status |

**How this fits with the other plans.** [`docs/feel/`](../feel/README.md) is how a game looks and moves, [`docs/hooks/`](../hooks/README.md) is what happens next in it. **Sound belongs with the look.** If a game is about to be lifted (`/lift`), do its sound in that same pull request, to match the look the user picks. A game that isn't waiting for a new look can get its sound alone.

---

## What the user asked for

- On 28 December 2026 they shared a research plan on game sound and asked what we could add. Its main point: sound should say *how well* you did, not just that something happened.
- After the shared endings were built (#164) they said every game has a different design, so the sounds need to move accordingly. Then they asked for this roadmap first, before any building.

So the shared endings are the base, not the goal.

---

## The idea

**The meaning is the same in every game. The voice is the game's own.**

*Meaning* is what a player learns once. *Voice* is what the sound is made of: owls in Code, dominoes in Dominoes.

| Moment | Means | The same everywhere | Free for each game |
|---|---|---|---|
| Move | "Done" | Short, quiet, lands with the picture | What it's made of |
| Not allowed | "Can't" | Low, soft, short | What gets bumped |
| Wrong | "Not right" | Falls, never harsh | Who sighs |
| Progress, streak | "Closer" | Climbs with each step, up to a ceiling | The instrument |
| Solved | "Done!" | Comes to rest on a home note | Everything else |
| Perfect | "Full marks" | Clearly bigger or higher than that game's own solve | How it gets bigger |
| New best | "You beat yourself" | A wide leap up. Only ever for a record | The instrument |
| Round over | "Time's up" | Two soft notes settling. Never a win | The instrument |
| Lost | "Not this time" | Falls, then stops. Never mean | Who's sorry |

**The test for a voice:** with your eyes shut, can you tell which game it is? And whether it was a solve or a perfect?

---

## Rules

1. **Size follows quality.** A perfect gets the big sound, a sloppy finish gets a nod. In a study of 1,699 players (Kao et al., CHI 2024, an action game on PC), effects that fired only on success raised how capable players felt, and bigger effects on every action lowered it.
2. **Never a win for something that isn't one.** Not for time running out, not for watching Pi's solution.
3. **Never give anything away.** A sound may only say what the player can already see. Traps we've already found:
   - *Pancakes, a rising note for each pancake in its right place.* On 400 Hard boards only 43% of the best flips raised that count, and nearly every board also offered a worse flip that did. It would teach the wrong moves.
   - *Glow, a chime that climbs as the board gets darker.* It was in the game until #169, and it did the same: see its row in `games.md`.
   - *Make 24, a sound for getting closer to 24.* 8 ÷ (3 − 8 ÷ 3) goes through 1/3 on the way. Closer isn't better.
4. **Once per ending.** `endingFor` in `src/lib/ending.ts` decides what the results screen plays. See [K9](../feel/kit.md#k9--sounds) for `rang`, `perfect`, `best` and `over`.
5. **Quiet while they think.** No loops and no idle noise, unless the music *is* the game (Pattern, Chime, Untangle's Free play).
6. **In step with the picture.** On the frame something lands, or a hair after, never before. Taps sound at once.
7. **Every sound works on a phone.** Phone speakers barely play anything under about 250 Hz. A deep thud needs a part between 300 Hz and 2 kHz on top.
8. **Frequent means small.** The more often it plays, the shorter and quieter. Think of the hundredth time.
9. **Never the only channel.** The game must be clear with the sound off.
10. **No audio files, no new packages.** Everything is made from `tone`, `hiss` and `boom` in `src/lib/audio.ts`. Use `boom` for anything deep (rule 7). Don't copy a tune from another game or song.
11. **Honest claims.** Never say a sound "releases dopamine" or trains the brain. Nobody has measured that for game sounds.

---

## Shared work

Build a part inside the first game that needs it, as the [kit](../feel/kit.md) says, except S1 to S3, which stand alone.

| ID | Part | Why | Status |
|---|---|---|---|
| S0 | **Honest endings.** Four shared endings and `endingFor` | Win tunes for lost rounds, and the same tune twice | ✅ #164 |
| S1 | **A safe output.** One gain and a compressor (both built into Web Audio) between every sound and the speaker, a 3 to 5 ms fade-in for `hiss`, and a wake-up on the first touch | Sounds pile up with no cap, `hiss` starts at full volume and may click, and early sounds may be lost on phones | ✅ in `audio.ts`: `out`, `wakeOnTouch`. The compressor's own boost is cancelled, so a sound alone is as loud as before |
| S2 | **Lows that phones can play.** An upper part for the deep sounds: Hex's heartbeat (45 to 78 Hz), `rollLand` and `rollHome`, `chaseSlam` and `chaseCaught`, the pancake thuds | These are the heaviest moments, and probably the faintest on a phone | ✅ `boom`. Still faint above 300 Hz: `thud`, `clunk`, `crumble`, `curtainLights`, `gearJam`. Fix each with its game |
| S3 | **Everyday sounds.** A softer `wrong` (it's two harsh square waves today, called from about 40 places) and a `tap` that varies by 2 or 3% | They're the ones heard most | ✅ Listen in `/lab/sound-shared` |
| S4 | **Endings in the game's own voice.** Let a page hand `Celebrate` its own sounds for perfect, new best and round over, falling back to the shared ones | Today those are the same in nearly every game. **Needed by the first game that wants them** | ✅ #169: `voice` on `Celebrate`, as in `Dominoes.tsx` |
| S5 | **A vibration switch** of its own, shown only where the device can vibrate | Turning sound off leaves vibration on, with no way to stop it | 💡 |
| S6 | **Climbs that sound like music.** `plink`, `pluck` and `ripple` go up in whole tones, which never arrive home. Try five-note steps, like `hexJoin` | Long runs sound aimless. Check every game that uses them first | 💡 |
| S7 | **A sound bench in the lab.** Buttons for each moment, a ×100 button at real playing speed, and the "can you tell them apart?" quiz | Every game below needs the same page | ✅ `src/lab/SoundBench.tsx` (`useCues`, `Hundred`, `Quiz`). The Dominoes page in #169's history (`sound-dominoes.proto.tsx`) shows a whole game on it |

---

## The order

| Wave | What | Why now |
|---|---|---|
| **0** ✅ | Merge #164, then S1 to S3 | Everything after is judged by ear, so the output has to be right first |
| **1** ✅ | **Dominoes** (with S4 and S7) | The user loves it, and it still ends on the plain win tune. Checkout and Pancakes already got their own sounds with their new looks |
| **2** | **Robots**, **Glow** ✅, **Dollar Game** ✅, **Wrap** ✅ | A strong cast or mood already on screen, and still the plain win tune at the end. Code got its own in #173 |
| **3** | **The Drill scene**, **Bigger?**, **Digit span**, **Make 24** | The plainest sounds in the app, heard the most often |
| **4** | The other games marked **shared** in [`games.md`](games.md) | One clear voice each |
| **5** | The games marked **half** | They have a solve sound. They need a perfect that belongs to it |
| **Leave alone** | The games marked **own** | Only S1 and S2 touch them |

Go one game at a time. If a game's look is being built, its sound moves up with it. Re-order freely, and say why in the log.

---

## How to do one game

1. **Check it's free.** Look at open pull requests and the game's status in `games.md`. Set 🔨 and your branch in a small first commit.
2. **List what plays today.** Every `sfx` call in its page, its pieces and its stage. If the row is wrong, trust the code and fix the row.
3. **Fill in the moments** from the table under [The idea](#the-idea): what plays now, what should. Leave out moments the game doesn't have.
4. **Two or three voices in the lab,** different in *what they're made of*, not only in pitch. Show the real pieces moving with them, and put today's sounds beside them. Say which you'd pick. **Stop and let the user choose by ear.** Status 🧪.
5. **Build the pick.** Sounds go in `sfx`, named `<game><Moment>`. Delete the lab file.
6. **Check it.** In a browser, record the notes each moment plays (wrap `AudioParam.prototype.setValueAtTime`), and make sure every ending plays exactly once.
7. **Finish.** `npm test`, `npm run build`, status ✅ with the pull request number, a line in the log. **Say plainly that you couldn't hear it.** An agent can check notes, timing and counts, never whether it sounds good.

**Status keys:** 💡 plan written · 🧪 in the lab · 🔨 building · ✅ shipped (PR) · ❌ dropped (why)

### Done when

- [ ] The user picked it by ear, on a phone speaker.
- [ ] Solve and perfect are easy to tell apart without looking.
- [ ] Every ending plays once, and none plays for a loss.
- [ ] No sound tells the player something they can't already see.
- [ ] The most frequent sound is still pleasant after ×100.
- [ ] With reduced motion the same sounds play, at the right moment.
- [ ] With the sound off nothing is lost.

### Working side by side

`src/lib/sound.ts` is the file everyone edits. Keep a game's sounds together in one block, add them in one commit, and expect to sync with `main`.

---

## What isn't known

- **How any of it sounds.** Everything here was read from code. No agent has heard a single sound.
- **Every voice in `games.md` is *proposed*.** None has been picked by the user.
- **Loudness on real phones,** and how late sounds arrive on them.
- **How many people play with the sound off.**
- **Where the research stops.** It gives firm numbers for delay only (20 to 70 ms after a touch feels right). Pitch, length and loudness are craft, so the lab decides.

## Log

- 2027-01-01 · #218 · Beat Tables' band is in the game: drums, bass, horn and maracas, one more for every five right in a row, and a last chord from whoever is there. **Nobody has checked the mix on a phone.**
- 2026-12-31 · #181 · Dots got its own sounds with its new look: a chirp on its own note for each colour, and a clear glass ping when two leave. The hum for one left says only what is lit. **Nobody has listened yet.**
- 2026-12-31 · #196 · Make 24 got its own sounds with its new look: dough, a stamp, a scale and a bell. A join sounds the same whether it helps or not, and every miss sounds the same. They skipped the pick-by-ear step, and nobody has listened yet.
- 2026-12-31 · #187 · The Drill scene got its sounds. The user picked Place (each strip's own material) and the quiet keypad tick from three voices and three ticks in the lab. All were rendered offline and matched to the loudness of the old right answer, since the first marimba was twice as loud as the rest and louder tends to win. A strip now says what happens in it (`say` in its `Look`), so its sounds can't drift from the picture.
- 2026-12-31 · #185 · Pour got water that sounds like water: noise through a band that follows the air note of the jug, and drops on top. It replaces the glugs and the swallow. The jugs' rims are its ending.
- 2026-12-30 · #175 · Dominoes got its new look. Its wood sounds stayed, now played by each knock as it lands, and new small ones joined them: standing up, a way that's blocked, a hole, waking, lining up, and a bell over the last knock. The run back for full marks went; full marks still end on the whole chord. Nobody has listened yet.
- 2026-12-29 · #169 · Glow became a music box, picked from three in the lab. Counting showed that its climbing chime was a trap, so it's gone.
- 2027-01-02 · #223 · Keys' station got a voice of its own, straight into the game with no lab round: struck steel, pressure, a ship's bell and sonar. **Nobody has listened yet.**
- 2026-12-29 · #174 · Keys got its own sounds with its new look: heavy wood, a note that climbs with each bolt, and the light coming out as its ending. Full marks answers with three higher notes.
- 2026-12-29 · #171 · Digit span got its train sounds with its new look. The digits themselves sound as they did.
- 2026-12-28 · #169 · Wave 0 (S1 to S3), the bench (S7) and three voices for Dominoes. Every sound was rendered offline in Chromium, before and after. Eighteen big sounds at once peaked at about 6 to 7 times full scale and now peak under 0.8. Quiet sounds kept their loudness (median 1.00). Hex's heartbeat has nearly three times as much above 300 Hz. **Nobody has listened yet.** Untangle's Free play and Pattern's Band keep their own audio, which has its own compressor. The user picked Wood for Dominoes, now in the game with S4.
- 2026-12-28 · #164 · Written after the shared endings, from the code and the user's research plan. No game's voice has been started.
