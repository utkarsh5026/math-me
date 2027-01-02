import { dayNumberFromKey } from './dates'

/**
 * What's new: a short, friendly changelog for players, shown on Home as a
 * sheet of cards the first time they come back after something has shipped.
 *
 * Add an entry at the top of NEWS when a change is something a player would
 * notice and want to try: a new game, a new level or way to play, a twist in
 * an old game. Leave out fixes, polish and refactors. Write it the way Home
 * talks: one short title, one sentence that says what to try, no jargon.
 *
 * Who sees what:
 * - A brand-new player sees nothing: everything is new to them, and Home's
 *   "Start here" does that job. Everything already in NEWS counts as seen.
 * - A returning player sees the entries they haven't seen from the last
 *   NEWS_DAYS days, newest first, at most NEWS_MAX of them, once. Closing the
 *   sheet marks everything in NEWS seen: the player is caught up, so older
 *   entries there was no room for don't come back on the next visit. The sparkle button on Home opens recent news again.
 */

export interface NewsItem {
  /** Stable and unique: it is how a player's "seen" list remembers the entry. Never reuse one. */
  id: string
  /** The day it shipped, YYYY-MM-DD. */
  date: string
  /** A whole new game, or something new inside one. */
  kind: 'game' | 'update'
  /** The route the card's button opens; its game gives the card its colour and picture. */
  to: string
  /** Where the button goes instead, for something that isn't inside one game (the Daily Puzzle). */
  open?: string
  title: string
  /** One sentence: what it is and what to try. */
  text: string
}

/** Newest first. */
export const NEWS: readonly NewsItem[] = [
  { id: 'picheats-paw', date: '2027-01-01', kind: 'update', to: '/picheats', title: "Pi cheats: watch Pi's paw",
    text: "The jars are glass now, and you see the cheat: Pi's paw takes the jar that helps you least. Ask a really good question and it can't pick one it likes." },
  { id: 'roll-basket', date: '2027-01-01', kind: 'update', to: '/roll', title: 'Roll: Pi in the sewing basket',
    text: 'The die is soft felt now, and Pi pushes it about, somersaults over it and has plenty to say. Get it home at par and see who dances on top.' },
  { id: 'beat-pier', date: '2027-01-01', kind: 'update', to: '/beat', title: 'Beat Tables: band on the pier',
    text: 'Play the sea-glass keys as the sun goes down. Five right in a row brings a bear, a frog, a cat or a bunny on stage. Can you get the whole band there?' },
  { id: 'mines-mole', date: '2027-01-01', kind: 'update', to: '/mines', title: 'A mole digs in Mines',
    text: 'Tap the grass and the mole pushes it up from below. Finish a number, tap it, and the rest goes like a zip.' },
  { id: 'fillin-type', date: '2027-01-01', kind: 'update', to: '/fillin', title: 'Fill-in: heavy metal type',
    text: 'Words are strips of metal letters now. Drag one onto the grid and listen to it land, letter by letter, and fill the grid to see it printed.' },
  { id: 'wrap-burrows', date: '2027-01-01', kind: 'update', to: '/wrap', title: 'Wrap: down the burrow!',
    text: 'The gumdrops live in an oasis now. Push one over the edge and it dives underground. Watch the bump run back and see who pops up.' },
  { id: 'dollar-popup', date: '2027-01-01', kind: 'update', to: '/dollar', title: 'The Dollar Game pops up',
    text: 'The village is a pop-up book now. Pay off a debt and that house stands up and lights its lamp. Clear them all and everyone dances.' },
  { id: 'ladder-climb', date: '2027-01-01', kind: 'update', to: '/ladder', title: 'Ladder goes up, up, up',
    text: 'Pi hauls itself onto every rung while the grass, the roof tops and the clouds sink away. Get to the top of a relay and you\'re up with the stars.' },
  { id: 'ladder-retry', date: '2027-01-01', kind: 'update', to: '/ladder', title: 'Try that ladder again',
    text: 'Missed par in Ladder? See the exact word where it slipped, then climb the same leg again for three stars.' },
  { id: 'chime-tower', date: '2027-01-01', kind: 'update', to: '/chime', title: 'Chime is a bell tower',
    text: 'Sleepy bells wake up and swing right on their notes, so you can watch the groove as well as hear it. Lock them all and the whole tower rocks.' },
  { id: 'sumtrail-weight', date: '2026-12-31', kind: 'update', to: '/sumtrail', title: 'Sum Trail: numbers with weight',
    text: 'The numbers knock and bounce as they fall now, and the longer your trail, the bigger the board jumps. Land right on the target and feel it click.' },
  { id: 'trace-caterpillar', date: '2026-12-31', kind: 'update', to: '/trace', title: 'Trace: a caterpillar',
    text: 'Your line is a caterpillar now. A word it likes, it curls up and hops into the garden. Find the hidden word and watch what it turns into.' },
  { id: 'hive-bee-meadow', date: '2026-12-31', kind: 'update', to: '/hive', title: 'Hive: a bee and a meadow',
    text: 'A bee flies from letter to letter as you spell, and every word you find comes up as a flower. Fill a board and look at the meadow you made.' },
  { id: 'pastme-garden', date: '2026-12-31', kind: 'update', to: '/pastme', title: 'Past Me: out in the snow',
    text: 'It\'s a snowy garden now, and every earlier you is a snowman that holds the door and has something to say. Tap Next take and watch the snow fall up.' },
  { id: 'groups-hungry-bins', date: '2026-12-31', kind: 'update', to: '/groups', title: 'Groups: the bins are hungry',
    text: 'Each bin has a face now and chews on its fourth word for a second before it gulps it down or spits all four back. Feed them and see who grins.' },
  { id: 'curtain-theatre', date: '2026-12-31', kind: 'update', to: '/curtain', title: 'Curtain: Ip takes the stage',
    text: 'A real theatre now, and Ip does the trick. It teases, Pi whispers back from the seat beside you. Sort a row in par and see what happens to the hat.' },
  { id: 'cut-ip', date: '2026-12-31', kind: 'update', to: '/cut', title: 'Ip has a saw now!',
    text: 'Naughty Ip put on a helmet and moved into Cut. Outlast it without any coaching, and the crane carries it off.' },
  { id: 'pancakes-picnic', date: '2026-12-31', kind: 'update', to: '/pancakes', title: 'Pancakes: Pi can fly!',
    text: 'It\'s a picnic now, and Pi flies the spatula. Watch the pancakes slip off one by one, and see why the pile turns round.' },
  { id: 'liars-gallery', date: '2026-12-31', kind: 'update', to: '/liars', title: 'Liars: bored of waiting',
    text: 'Twenty different people now, and they yawn, whisper and nod off while you think. Tap a clue and everyone it\'s about looks up.' },
  { id: 'dots-fireflies', date: '2026-12-31', kind: 'update', to: '/dots', title: 'Dots: let the fireflies out',
    text: 'Every colour is a firefly with its own shape now. Two of a kind fly off together. Empty the whole deck without a hint and see how they dance.' },
  { id: 'pop-tank', date: '2026-12-31', kind: 'update', to: '/pop', title: 'Pop: who lives in the bubbles?',
    text: 'Every bubble has a small sea creature in it now. Pop the right ones to let them out, and see how big a shoal you can fill the tank with.' },
  { id: 'slide-tray', date: '2026-12-31', kind: 'update', to: '/slide', title: 'Slide: a tray of toy blocks',
    text: 'Real wooden blocks that knock into each other, and somebody living in the gap. Push a whole row, and watch who ducks.' },
  { id: 'make24-dough', date: '2026-12-31', kind: 'update', to: '/target', title: 'Make 24 at the baker’s table',
    text: 'Your four numbers are lumps of dough now. Squash two into one, then the next, and see if the last one rings Pi’s bell.' },
  { id: 'nim-table', date: '2026-12-31', kind: 'update', to: '/nim', title: 'Sit down at Ip’s table',
    text: 'Nim is played over towers of macarons now, and Ip hops across the table to grab its own. Can you eat the last one?' },
  { id: 'meet-ip', date: '2026-12-31', kind: 'update', to: '/nim', title: 'Uh-oh, Pi has a twin!',
    text: 'Pi lives on a hill on Home now, and naughty Ip plays against you in Nim and Hex. Can you make it stamp its feet?' },
  { id: 'glow-windows', date: '2026-12-31', kind: 'update', to: '/glow', title: 'Glow: goodnight, everybody',
    text: 'Every light is somebody\'s bedroom window now. Pull the blinds, put them all to sleep, and find out what the wall belongs to. There are three to see.' },
  { id: 'loop-scoop', date: '2026-12-31', kind: 'update', to: '/loop', title: 'Loop: the big scoop',
    text: 'The strawberry rope snaps and wriggles now. Close it right and the whole loop flies up, tosses its sweets and catches them as candies.' },
  { id: 'pour-flood', date: '2026-12-31', kind: 'update', to: '/pour', title: 'Keep Pi\'s nose dry!',
    text: 'Pour has real water now, and a new Flood run: every move drips into Pi\'s bucket. How many boards can you clear before the cellar fills?' },
  { id: 'daily-path', date: '2026-12-30', kind: 'update', to: '/daily', title: 'Daily Mix crosses a lake',
    text: 'Twenty stepping stones, dawn to sunset, and a flag on the far shore. Light every stone and see what appears over the water.' },
  { id: 'dominoes-run', date: '2026-12-30', kind: 'update', to: '/dominoes', title: 'Knock them all down',
    text: 'Dominoes stand up on a real table now. Cover the tray and they line up and topple, with every one you laid today, all the way to the bell.' },
  { id: 'cut-site', date: '2026-12-30', kind: 'update', to: '/cut', title: 'Timber! Cut is a building site',
    text: 'Saw a beam and everything it held up crashes down, dust and all. Win without coaching and a crane comes for Pi.' },
  { id: 'balance-scales', date: '2026-12-30', kind: 'update', to: '/balance', title: 'Pi is the scales now',
    text: 'Pi holds a dish in each hand and decides which one drops. Load up the coins, hold your breath, and tilt your phone to look round the tent.' },
  { id: 'kitchen', date: '2026-12-30', kind: 'game', to: '/kitchen', title: 'Kitchen',
    text: 'A dinner party in real 3D. Throw food at the knife, the pan and the oven, and find the order that has it all ready by 7:00.' },
  { id: 'borders', date: '2026-12-30', kind: 'game', to: '/borders', title: 'Borders',
    text: 'Ten berries, fifteen blueberries, one cake. Trade squares to move the lines, and let the small team win. Swipe the stand to spin it.' },
  { id: 'adaptive-garden', date: '2026-12-30', kind: 'update', to: '/zen', title: 'Grow a garden in Adaptive',
    text: 'Every operation is a plant. Right answers water it, new levels bring butterflies, and a miss never harms it. How tall can yours get?' },
  { id: 'survival-climb', date: '2026-12-29', kind: 'update', to: '/survival', title: 'Survival is a climb',
    text: 'Three balloons and a cliff. Every right answer takes Pi up a ledge, every miss bursts a balloon. How many kinds of rock can you reach?' },
  { id: 'sprint-race', date: '2026-12-29', kind: 'update', to: '/sprint', title: 'Race yourself in Sprint',
    text: 'Every right answer is a leap, and a hot streak turns it into flips and a rainbow. Your best run is a see-through Pi in the next lane. Get past it.' },
  { id: 'keys-rooms', date: '2026-12-29', kind: 'update', to: '/keys', title: 'What’s behind the round door?',
    text: 'Keys is a row of rooms now. Turn two keys at once, watch the bolts fly back, then walk through to see what’s inside. Tilt your phone to look round the hall.' },
  { id: 'deckrun-table', date: '2026-12-29', kind: 'update', to: '/deckrun', title: 'Pi deals at Deck Run',
    text: 'The cards are alive now, and banking a line lifts Pi on your chips. Reach par and the bell rings.' },
  { id: 'memory-train', date: '2026-12-29', kind: 'update', to: '/memory', title: 'Digit span rides a train',
    text: 'Digits roll past in wagons and into a tunnel. Call them back in order, or play Backwards and watch the train back out.' },
  { id: 'code-door', date: '2026-12-29', kind: 'update', to: '/code', title: 'Who lives in the owls’ tree?',
    text: 'Code is a real lock now. Roll the dials, tap an owl and it flies down to look. Tilt your phone to see round the tree, and open the door to meet somebody new.' },
  { id: 'robots-room', date: '2026-12-29', kind: 'update', to: '/robots', title: 'Robots moved into a toy room',
    text: 'Zip, Bop and Pip are squishy little boxes on wheels now, and they talk back. Get Zip home and the star rides on its head.' },
  { id: 'bigger-scales', date: '2026-12-29', kind: 'update', to: '/compare', title: 'Bigger is on a seesaw',
    text: 'Two pals hold up the sums. Tap the heavier side and watch the seesaw: a slam means it was clear, a creep means it was close. Powers now take on products.' },
  { id: 'checkout-lift', date: '2026-12-29', kind: 'update', to: '/checkout', title: 'Pi is stuck in a lift',
    text: 'In Checkout, every dart sinks Pi’s lift by its points. Bring it down to exactly 0, and finish on a gold double to open the gate.' },
  { id: 'pancakes-toss', date: '2026-12-29', kind: 'update', to: '/pancakes', title: 'Pancakes got soft and heavy',
    text: 'They flop over the spatula, and a big flip throws the whole lot with Pi on top. Sort a stack at par and the butter falls.' },
  { id: 'alibi', date: '2026-12-29', kind: 'game', to: '/alibi', title: 'Alibi',
    text: 'A party, a timeline and one liar. Slide the guests’ candy bars until the stories fit, then catch whoever’s can’t.' },
  { id: 'roll-friend', date: '2026-12-28', kind: 'update', to: '/roll', title: 'Roll has a real, heavy die',
    text: 'A little sweet pushes it round a deep box, and a mirror shows the side you can’t see. Drop it into the gold socket the right way up.' },
  { id: 'chaser-monsters', date: '2026-12-28', kind: 'update', to: '/chaser', title: 'New monsters in Chaser',
    text: 'Four more monsters wait along Chaser’s new trail, each with a move of its own. Keep escaping to find out who is next.' },
  { id: 'chaser-big-pi', date: '2026-12-27', kind: 'update', to: '/chaser', title: 'Pi got big in Chaser',
    text: 'Every stomp shakes the tray now. Hide behind a licorice stick, watch Pi run flat into it, and slam the door in its face.' },
  { id: 'hex-rivals', date: '2026-12-27', kind: 'update', to: '/hex', title: 'Six rivals in Hex',
    text: 'Your hexes are now friends who hold hands, and every rival on the road bends one rule. How far can you get on three hearts?' },
  { id: 'pattern-band', date: '2026-12-26', kind: 'update', to: '/pattern', title: 'Build a song in Pattern',
    text: 'Every pattern you remember is now a part in a band, and it keeps playing while the next one joins in. How many can you get on stage?' },
  { id: 'fold-pals', date: '2026-12-26', kind: 'update', to: '/fold', title: 'Fold has pals now',
    text: 'Stick ears, paws and a tail on flat paper, then fold it up. Get it right and your pal wakes up. Get it wrong and its tail is on its head.' },
  { id: 'gears-unjam', date: '2026-12-26', kind: 'update', to: '/gears', title: 'Gears is all new',
    text: 'The machine is stuck and everyone wants a ride. Pull gears out until they all spin, and see how few it takes.' },
  { id: 'gates-stampede', date: '2026-12-25', kind: 'update', to: '/gates', title: 'Stampede!',
    text: 'Gate Runner’s crowd really runs now. Bring picky monsters the crowd they like, fill the bus, and see how many bosses you can get past.' },
  { id: 'daily-puzzle', date: '2026-12-25', kind: 'update', to: '/pour', open: '/today', title: 'A new puzzle every day',
    text: 'Tear off today’s page and play the same board as everyone else. Then send it to a friend: can they beat your stars?' },
  { id: 'shop-wishes', date: '2026-12-24', kind: 'update', to: '/shop', title: 'Customers with wishes',
    text: 'Pip wants exactly 5 coins, the twins want equal piles, and the Queen won’t touch a 2. Big orders go past 100. Can you please them all?' },
  { id: 'bridges-animals', date: '2026-12-24', kind: 'update', to: '/bridges', title: 'Someone lives on the islands',
    text: 'Every island in Bridges has an animal now. Link them all in long drags and Pi comes to visit by lantern light. Boards take more thought too.' },
  { id: 'traffic-alive', date: '2026-12-24', kind: 'update', to: '/traffic', title: 'Traffic comes alive',
    text: 'Every car has googly eyes and feelings now. Clear the road, and yours puts on its sunglasses and drives itself out.' },
  { id: 'untangle-band', date: '2026-12-24', kind: 'update', to: '/untangle', title: 'Build a band in Untangle',
    text: 'In Free play every ball is now a musician. Tap to add one, throw it, strum the bands, and hear the groove grow to 14 instruments.' },
  { id: 'traffic-queue', date: '2026-12-23', kind: 'update', to: '/traffic', title: 'Who waits on whom?',
    text: 'Finish a Traffic lot and see why par is par: the cars queue up behind yours, then drive off one by one. Which of your moves was the detour?' },
  { id: 'memory-chunks', date: '2026-12-23', kind: 'update', to: '/memory', title: 'Digit span: Chunks',
    text: 'Stuck on the same number of digits? Keep playing forwards, and Pi will show you a trick for holding more.' },
  { id: 'bridges', date: '2026-12-23', kind: 'game', to: '/bridges', title: 'Bridges',
    text: 'Drag plank bridges between islands until every number fits and Pi can walk to them all. Some boards can’t be done. Can you see why?' },
  { id: 'achoo', date: '2026-12-23', kind: 'game', to: '/achoo', title: 'Achoo',
    text: 'Everyone is about to sneeze, one after another, and each sneeze blows somebody back. Nudge them first so every cake stays dry.' },
  { id: 'retry-stars', date: '2026-12-23', kind: 'update', to: '/traffic', title: 'One move off par? Go again',
    text: 'Finish over par and you can retry the very same board for the third star. Start with a lot in Traffic, or try it in a dozen other games.' },
  { id: 'pastme', date: '2026-12-23', kind: 'game', to: '/pastme', title: 'Past Me',
    text: 'Stand on a pad, rewind, and walk through the door your earlier self is holding. Can three of you get out together?' },
  { id: 'cryptic', date: '2026-12-23', kind: 'game', to: '/cryptic', title: 'Cryptic clues',
    text: 'One cryptic clue a day. Tap the meaning, the signal and the letters, then run the wordplay. Practice plays clues from other days.' },
  { id: 'untangle-expert', date: '2026-12-23', kind: 'update', to: '/untangle', title: 'Untangle: Expert and Master',
    text: 'Networks of 14 and 18 dots, with a magnifier over your finger. Some hide a knot in just a few dots: can you spot it?' },
  { id: 'untangle-free', date: '2026-12-23', kind: 'update', to: '/untangle', title: 'Untangle sings, and Free play',
    text: 'Stretch a rubber band and hear it climb. Then try Free play: no goal, no clock, just bands that boing when you let go.' },
  { id: 'rule', date: '2026-12-23', kind: 'game', to: '/rule', title: 'Rule',
    text: 'Only some trios of numbers get into the club. Send any three, work out the hidden rule, then take over the door to prove it.' },
  { id: 'groups-meaning', date: '2026-12-23', kind: 'update', to: '/groups', title: 'Bins that go by meaning',
    text: 'Groups now sorts animals, clothes, vehicles and weather too. BAT is an animal, but BATH only hides one.' },
  { id: 'traffic-park', date: '2026-12-23', kind: 'update', to: '/traffic', title: 'Park it',
    text: 'Traffic has a new goal: park in the bay marked P. Clear the way, and the show lift takes your car for a spin.' },
  { id: 'chaser', date: '2026-12-22', kind: 'game', to: '/chaser', title: 'Chaser',
    text: 'Pi hops twice for every step you take, so you can\'t outrun it. Lure it behind a licorice stick, where it gets stuck, and slip out of the door.' },
  { id: 'deckrun', date: '2026-12-22', kind: 'game', to: '/deckrun', title: 'Deck Run',
    text: 'Lay number and operator cards to land exactly on the target, and pick perks between rounds. Today\'s run is the same for everyone: how close to par can you get?' },
  { id: 'cut', date: '2026-12-22', kind: 'game', to: '/cut', title: 'Cut',
    text: 'Cut your own beams, one at a time, against Pi. Whatever loses the ground falls, and whoever runs out of cuts loses.' },
  { id: 'onelie-two-lies', date: '2026-12-22', kind: 'update', to: '/onelie', title: 'Two lies, and Runs only',
    text: 'Let Pi lie twice, or ask only about runs of neighbours. Then see the road Pi took to dodge you.' },
  { id: 'onelie', date: '2026-12-22', kind: 'game', to: '/onelie', title: 'One Lie',
    text: 'Ask Pi yes or no to find its number, but one answer may be a lie. Corner Pi, then watch its nose grow.' },
  { id: 'untangle-pictures', date: '2026-12-22', kind: 'update', to: '/untangle', title: 'Untangle pictures',
    text: 'Some networks are secretly a house, a fish, a rocket or an owl. Untangle one and watch the dots spring into the picture, then fill your gallery.' },
  { id: 'shopkeeper', date: '2026-12-22', kind: 'game', to: '/shop', title: 'Shopkeeper',
    text: 'Hand back the change in the fewest coins before customers lose patience. Then try the Moon market, where grabbing the biggest coin can lose.' },
  { id: 'balance-plan-tree', date: '2026-12-21', kind: 'update', to: '/balance', title: 'See your Balance plan',
    text: 'Catch the fake and your plan grows into a tree, showing how every result Pi could have picked still ends in one coin.' },
  { id: 'compass', date: '2026-12-21', kind: 'game', to: '/compass', title: 'Compass',
    text: 'Study the buddies on a night sky and plant your pin. The lights go out and the sky turns or flips: can you tap where they all went?' },
  { id: 'balance-pi-lines', date: '2026-12-21', kind: 'update', to: '/balance', title: 'Pi talks back in Balance',
    text: 'After every weighing Pi gloats about the result it picked. Pin the fake down and hear it grumble.' },
  { id: 'word-cards', date: '2026-12-21', kind: 'update', to: '/hive', title: 'What does that word mean?',
    text: 'After any word game, tap a word and it flips over to show what it means, even the ones you missed.' },
  { id: 'cipher', date: '2026-12-20', kind: 'game', to: '/cipher', title: 'Cipher',
    text: 'Every letter of a saying was swapped for another. Name the real letters and watch the tiles flip until it reads right.' },
  { id: 'beat-tables', date: '2026-12-20', kind: 'game', to: '/beat', title: 'Beat Tables',
    text: 'Times tables on a beat: answers land on three xylophone keys, and every right one plays the next note of the tune. How long a run can you keep?' },
  { id: 'glow-cant', date: '2026-12-20', kind: 'update', to: '/glow', title: 'Glow: boards that won\'t clear',
    text: 'On 4×4 and 5×5, one board in four can never go dark. Spot it, tap Can\'t be done, and see the proof light up. Every board now earns stars too.' },
  { id: 'make24-cant', date: '2026-12-20', kind: 'update', to: '/target', title: 'Make 24: mind the trap',
    text: 'Some hands only make 24 through a fraction, and whole numbers alone will never get there. Can you find the way?' },
  { id: 'pancakes-orders', date: '2026-12-20', kind: 'update', to: '/pancakes', title: 'Pancake orders',
    text: 'Customers now bring tickets: flip the stack into the exact order they want, not just smallest on top.' },
  { id: 'sumtrail-clear', date: '2026-12-20', kind: 'update', to: '/sumtrail', title: 'Sum Trail: Clear the board',
    text: 'Four calm boards where every line makes the same target. Use matching neighbours to empty the board in the fewest lines.' },
  { id: 'groups', date: '2026-12-20', kind: 'game', to: '/groups', title: 'Groups',
    text: 'Sort 16 words into four bins by their letters: double letters, mirror words, a number hiding inside. Watch for words that fit two rules.' },
  { id: 'robots-pieces', date: '2026-12-20', kind: 'update', to: '/robots', title: 'New Robots pieces',
    text: 'Bumpers, one-way doors, portals and sticky pads, each with three tiny boards of its own. Finish one to find the next.' },
  { id: 'ladder-relays', date: '2026-12-20', kind: 'update', to: '/ladder', title: 'Ladder relays',
    text: 'Every ladder is now a leg of a relay of five: the word you reach starts the next climb. Can you build the whole tower at par?' },
  { id: 'dominoes', date: '2026-12-20', kind: 'game', to: '/dominoes', title: 'Dominoes',
    text: 'Cover a board full of holes with dominoes. Some boards can\'t be done: mark the spot that proves it.' },
  { id: 'boss-tower', date: '2026-12-20', kind: 'update', to: '/boss', title: 'The endless tower',
    text: 'Boss Battle no longer stops at Grumble. The bosses come back stronger in new gear: how high can you climb, and can you collect every look?' },
  { id: 'curtain-expert', date: '2026-12-19', kind: 'update', to: '/curtain', title: 'Curtain: Expert',
    text: 'Seven cards and a four-move trick from Pi. Remember the row in chunks, then sort it blind at par.' },
  { id: 'chime', date: '2026-12-19', kind: 'game', to: '/chime', title: 'Chime',
    text: 'Pi plays a little groove on the bells. Play it back on the beat, and every right note locks in and plays along.' },
  { id: 'traffic-rush', date: '2026-12-19', kind: 'update', to: '/traffic', title: 'Rush hour',
    text: 'A run of car parks where par goes up by one each lot. Drive out at par to keep going: how far can you get?' },
  { id: 'glow-notes', date: '2026-12-19', kind: 'update', to: '/glow', title: 'Every light sings',
    text: 'Each light in Glow now plays its own note, so a short solve sounds like a tune, and the lights you pressed sing it back when you win.' },
  { id: 'sumtrail-gravity', date: '2026-12-19', kind: 'update', to: '/sumtrail', title: 'Pops, gravity and the Ladder',
    text: 'Matching numbers next to your line now pop with it, the board falls to fill the gaps, and a new Ladder climbs from 10 one target at a time.' },
  { id: 'ladder-opposites', date: '2026-12-19', kind: 'update', to: '/ladder', title: 'Opposite ladders',
    text: 'Every so often a board is a surprise pair: turn COLD into WARM, or HEAD into TAIL.' },
  { id: 'traffic', date: '2026-12-18', kind: 'game', to: '/traffic', title: 'Traffic',
    text: 'Slide the cars and trucks along their lanes until yours can drive out. Can you do it in par?' },
  { id: 'pour-golf', date: '2026-12-18', kind: 'update', to: '/pour', title: 'Pour Golf',
    text: 'Nine holes a day, the same course for everyone. Play it, then share your scorecard.' },
  { id: 'pour-cafe', date: '2026-12-18', kind: 'update', to: '/pour', title: "Pi's Café",
    text: 'A line of thirsty customers, each wanting an exact amount, served from the same two jugs.' },
  { id: 'picheats', date: '2026-12-18', kind: 'game', to: '/picheats', title: 'Pi cheats',
    text: 'Pi hides a word and keeps changing it. Guess so cleverly that Pi runs out of places to hide.' },
  { id: 'wordsquare', date: '2026-12-18', kind: 'game', to: '/wordsquare', title: 'Word square',
    text: 'Fill the grid with letter tiles so every row and every column spells a word.' },
  { id: 'curtain-magic', date: '2026-12-18', kind: 'update', to: '/curtain', title: 'Pi the magician',
    text: 'Once the cards are hidden, Pi does a trick on them. Watch closely, then sort them blind.' },
  { id: 'fold', date: '2026-12-17', kind: 'game', to: '/fold', title: 'Fold',
    text: 'Three flat nets, one cube. Fold them in your head and pick the one that matches.' },
  { id: 'keys', date: '2026-12-17', kind: 'game', to: '/keys', title: 'Keys',
    text: 'Remember the numbers on the keys, then open every lock with two keys that add up.' },
  { id: 'hex', date: '2026-12-17', kind: 'game', to: '/hex', title: 'Hex',
    text: 'A duel against Pi: link your two sides of the board before Pi links theirs.' },
]

/** How far back news is still worth showing a returning player. */
export const NEWS_DAYS = 30
/** The most cards the sheet shows at once. */
export const NEWS_MAX = 6

/** News from the last NEWS_DAYS days up to today, newest first, at most NEWS_MAX. */
export function recentNews(today: string, news: readonly NewsItem[] = NEWS): NewsItem[] {
  const now = dayNumberFromKey(today)
  return news
    .filter(n => { const age = now - dayNumberFromKey(n.date); return age >= 0 && age < NEWS_DAYS })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, NEWS_MAX)
}

/** Recent news the player hasn't seen yet. */
export function unseenNews(seen: readonly string[], today: string, news: readonly NewsItem[] = NEWS): NewsItem[] {
  const s = new Set(seen)
  return recentNews(today, news.filter(n => !s.has(n.id)))
}

/**
 * Whether Home opens the sheet by itself: only for a player who has played
 * before (a newcomer has "Start here" instead) and has news they haven't seen.
 */
export function newsOnOpen(hasPlayed: boolean, seen: readonly string[], today: string, news: readonly NewsItem[] = NEWS): boolean {
  return hasPlayed && unseenNews(seen, today, news).length > 0
}
