import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { PageTitle } from '../components/ui'
import { HowToBtn } from '../components/HowTo'
import HexRivalsHowTo from '../components/HexRivalsHowTo'
import { Pond, useMatch } from '../components/HexPond'
import { Bag, Coming, Corners, LostPanel, Meet, RoadBar, Says, WonPanel } from '../components/HexRoad'
import Strategy from '../components/Strategy'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { PI, race, winner, YOU } from '../lib/hex'
import type { News } from '../lib/hexThink'
import {
  apart, beat, CROWN_KEY, crowned, gifts, HEARTS, markFor, newRoad, opening, over, paintable, parseRoad, RIVALS, rivalTurn, ROAD_KEY, roadTag, shoved, shoves, stumble, take, TRICKS, xpForRoad,
  type Act, type Gift, type Rival, type Road, type Trick,
} from '../lib/hexRivals'
import { loadPref, savePref } from '../lib/onboarding'
import { markHowTo, markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { sfx } from '../lib/sound'
import HexClassic from './HexClassic'

/**
 * Hex: a road of six rivals on a pond, each bending one rule. Join hands from
 * your bank to the far one before they join theirs. Three hearts for the whole
 * road; beat a rival and choose something to carry on with. The rivals and the
 * road are in src/lib/hexRivals.ts, the pond in src/components/HexPond.tsx,
 * what is around it in src/components/HexRoad.tsx. The plain boards Hex began
 * with are one tap away (HexClassic.tsx).
 */

const SAVE_KEY = 'mathme:hex:road'
/** The How to play opens by itself once, also for players who knew Hex before the rivals. */
const SEEN_KEY = 'mathme:hex:rivals-howto'
const loadRoad = () => { try { return parseRoad(localStorage.getItem(SAVE_KEY)) } catch { return null } }
const saveRoad = (r: Road | null) => { try { if (r) localStorage.setItem(SAVE_KEY, JSON.stringify(r)); else localStorage.removeItem(SAVE_KEY) } catch { /* private mode: the road just isn't kept */ } }

type Scene = 'meet' | 'match' | 'won' | 'lost'
type End = { reward: Reward; road: Road; best: number; isNew: boolean }

export default function HexPage() {
  const [classic, setClassic] = useState(false)
  return classic ? <HexClassic onBack={() => setClassic(false)} /> : <RivalsPage onClassic={() => setClassic(true)} />
}

function RivalsPage({ onClassic }: { onClassic: () => void }) {
  const d = useData()
  const [road, setRoad] = useState(() => loadRoad() ?? newRoad())
  const [scene, setScene] = useState<Scene>('meet')
  const [choice, setChoice] = useState<Gift[]>([])
  const [go, setGo] = useState(0)
  const [end, setEnd] = useState<End | null>(null)
  const [help, setHelp] = useState(() => loadPref(SEEN_KEY, 0, [0, 1]) === 0)
  const began = useRef(0)
  const closeHelp = () => { setHelp(false); savePref(SEEN_KEY, 1); markHowTo('hex') }
  useImmersive(scene !== 'meet' && !end)

  const r = RIVALS[Math.min(road.at, RIVALS.length - 1)]
  const fresh = () => { saveRoad(null); setRoad(newRoad()); setEnd(null); setScene('meet') }
  const play = () => { sfx.hexHello(r.id); began.current = performance.now(); setGo(g => g + 1); setScene('match') }

  const finish = (x: Road) => {
    saveRoad(null)
    const isNew = x.at > 0 && setBest(ROAD_KEY, x.at)
    if (crowned(x)) setBest(CROWN_KEY, x.hearts)
    const reward = completeOther('hex', { correct: x.at, attempted: x.played, durationMs: x.ms, score: x.at, xp: xpForRoad(x), tag: roadTag(x.at) })
    setEnd({ reward, road: x, best: Math.max(d.best[ROAD_KEY] ?? 0, x.at), isNew })
  }
  const settle = (won: boolean) => {
    const ms = performance.now() - began.current, x = won ? beat(road, ms) : stumble(road, ms)
    if (!won) { sfx.hexHeartLost(); markTried('hex') }
    if (crowned(x) || over(x)) { finish(x); return }
    if (won) {
      const g = gifts(x, Math.random)
      blast(0.6); setChoice(g); setScene('won')
      // Leaving now keeps the win: the first gift is taken for you, and the next rival waits.
      saveRoad(take(x, g[0])); setNext(x)
    } else { setRoad(x); saveRoad(x); setScene('lost') }
  }
  /** The road after this win, before its gift. */
  const [next, setNext] = useState(road)
  const pick = (g: Gift) => { const x = take(next, g); sfx.hexShimmer(); setRoad(x); saveRoad(x); setScene('meet') }

  if (end) {
    const { road: x } = end, all = crowned(x)
    return (
      <Celebrate beatIp={all} best={end.isNew} reward={end.reward} mood={all || end.isNew ? 'party' : 'encourage'} party={all || end.isNew} kicker="HEX · THE ROAD"
        headline={all ? 'The pond is yours!' : `${x.at} of ${RIVALS.length}`}
        sub={all ? `All six rivals beaten with ${x.hearts} ${x.hearts === 1 ? 'heart' : 'hearts'} left` : `${RIVALS[x.at].name} stopped you.${end.isNew ? ' Your furthest yet.' : ` Your best is ${end.best}.`}`}
        onAgain={fresh} againLabel={all ? (x.hearts < HEARTS ? 'Keep more hearts' : 'Walk it again') : 'Set off again'}
        tiles={<>
          <PopTile label="RIVALS" tone="sun">{x.at}</PopTile>
          <PopTile label="HEARTS" tone="pink">{x.hearts}</PopTile>
          <PopTile label="BEST" tone="sky">{end.best}</PopTile>
        </>} />
    )
  }
  const meeting = scene === 'meet'
  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Hex" sub={meeting ? 'Join hands across the pond before your rival does.' : undefined} action={<HowToBtn onClick={() => setHelp(true)} />} />
      <RoadBar road={scene === 'won' ? next : road} />
      {meeting
        ? <Meet key={road.at} r={r} road={road} onGo={play}>
            <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-1 text-sm font-extrabold text-violet-d">
              {road.played > 0 && <button type="button" className="py-1 underline" onClick={fresh}>Start the road again</button>}
              <button type="button" className="py-1 underline" onClick={onClassic}>Play the plain boards</button>
            </div>
          </Meet>
        : <MatchUp key={go} r={r} bag={road.bag} onEnd={settle} />}
      {scene === 'won' && <WonPanel r={r} gifts={choice} onTake={pick} />}
      {scene === 'lost' && <LostPanel r={r} hearts={road.hearts} onAgain={play} />}
      {meeting && (
        <Strategy mode="hex">
          <p className="mt-2 font-semibold leading-relaxed text-body">Two of your friends with two empty hexes between them make a <b>bridge</b>, drawn as dots. If a rival takes one gap, take the other and they still join. Bridges cross the pond almost twice as fast as a straight line.</p>
          <p className="mt-2 font-semibold leading-relaxed text-body">Blocking right next to a chain rarely works on a big pond: it just steps round. Block a little ahead of it, with a hex that is also part of your own.</p>
          <p className="mt-2 font-semibold leading-relaxed text-body">Each rival breaks one of those habits. A bridge is two loose friends to Swipe, and Tic and Toc can take both gaps at once.</p>
        </Strategy>
      )}
      <AnimatePresence>{help && <HexRivalsHowTo onClose={closeHelp} />}</AnimatePresence>
    </div>
  )
}

type Turn = 'deal' | 'you' | 'them' | 'end'
const BRIDGE = 'Bridge! Two ways to join, so one block can’t split them.'

function MatchUp({ r, bag, onEnd }: { r: Rival; bag: readonly Trick[]; onEnd: (won: boolean) => void }) {
  const m = useMatch(r.id, r.n), n = r.n
  const [turn, setTurn] = useState<Turn>('deal')
  const [said, setSaid] = useState(`${r.name} is ready. You go first.`)
  /** Tricks not used yet this match, and the one waiting for its target. */
  const [left, setLeft] = useState<readonly Trick[]>(bag)
  const [aim, setAim] = useState<Trick | null>(null)
  /** Hexes still to play this turn: 2 after a Double. */
  const [plays, setPlays] = useState(1)
  /** What you already played this turn: a Double's hexes can't touch each other. */
  const [laid, setLaid] = useState<readonly number[]>([])
  /** Their turns so far. */
  const [theirs, setTheirs] = useState(0)
  const [mark, setMark] = useState<number | null>(null)
  const [copied, setCopied] = useState<readonly Trick[]>([])
  /** Pip's pond is where a bridge gets explained, the first time you make one. */
  const taught = useRef(r.id !== 'pip'), teach = useRef(false)
  // Deal once, when the match opens.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const ms = m.lay(n, opening(r, Math.random)); m.later(() => setTurn('you'), ms) }, [])

  const cells = m.cells()
  const targets = aim === 'shove' ? shoves(n, cells, YOU).map(s => s.from) : aim === 'paint' ? paintable(n, cells, YOU) : null
  /** Open hexes this turn can't use any more. */
  const near = laid.length ? cells.flatMap((v, i) => (!v && !apart(n, cells, laid).includes(i) ? [i] : [])) : null
  const every = r.every ?? 0, until = every ? every - (theirs % every) : 0

  /** If anyone is across, pass the star and finish. A shove can finish the other side's line, so always ask about both. */
  const done = (): boolean => {
    const w = winner(n, m.cells())
    if (!w) return false
    setTurn('end'); setMark(null); setAim(null); setSaid(w === YOU ? 'All the way across! Pass the star!' : `${r.name} got across first.`)
    m.passStar(w, () => onEnd(w === YOU))
    return true
  }

  /** `note` is something worth saying about the turn they just had. */
  const yourTurn = (d: News | null, k: number, note?: string) => {
    setTurn('you'); setPlays(1); setLaid([])
    const c = m.cells(), next = r.id === 'swipe' && (k + 1) % every === 0 ? markFor(n, c) : null
    setMark(next)
    setSaid(next !== null ? 'Swipe has her eye on that one! Give it a hand to hold.'
      : r.id === 'twins' && (k + 1) % every === 0 ? 'Tic and Toc play two next turn. Bridges won’t hold!'
        : race(n, c, PI).need === 1 ? `Careful! ${r.name} needs just one more.` : note ?? (teach.current ? BRIDGE : d?.cut ? 'Cut off! Is there another way round?' : 'Your turn.'))
    teach.current = false
  }
  const theirTurn = () => {
    setTurn('them'); setAim(null)
    const k = theirs + 1; setTheirs(k)
    const c = m.cells()
    // A rival takes longer over the turns that matter.
    m.ponder(rivalTurn(r, c, k, mark, copied, Math.random), race(n, c, YOU).need <= 2 ? 750 : 420, ({ acts, spent }) => {
      const note = spent ? `Ip used your ${TRICKS[spent].name}!` : mark !== null && acts[0].kind !== 'steal' ? 'Foiled! She can’t take one that’s holding on.' : undefined
      if (spent) setCopied(x => x.filter((_, j) => j !== x.indexOf(spent)))
      if (note) setSaid(note)
      setMark(null)
      const run = (rest: readonly Act[], last: News | null) => {
        const [a, ...more] = rest
        if (!a) { yourTurn(last, k, note); return }
        const then = (d: News | null) => { if (!done()) run(more, d) }
        if (a.kind === 'place') m.drop(a.at, PI, then)
        else if (a.kind === 'shove') m.push(a.from, a.to, PI, () => then(null))
        else m.turn(a.at, PI, () => then(null))
      }
      run(acts, null)
    })
  }

  const spend = (t: Trick) => {
    setLeft(l => l.filter((_, k) => k !== l.indexOf(t))); setAim(null)
    if (r.id === 'pi') { setCopied(c => [...c, t]); setSaid(`Ip is taking notes: ${TRICKS[t].name}.`) } else setSaid(t === 'double' ? 'Two this turn, not touching each other!' : 'Lovely. Now play your hex.')
  }
  /** After a shove or a paint you still have your normal hex to play. */
  const goOn = () => { if (!done()) setTurn('you') }
  const tap = (i: number) => {
    if (turn !== 'you') return
    if (aim === 'paint') { spend(aim); setTurn('them'); m.turn(i, YOU, goOn); return }
    if (aim === 'shove') {
      // Two ways to push the same one: take the push that leaves you closest to home.
      const s = shoves(n, cells, YOU).filter(x => x.from === i).sort((a, b) => race(n, shoved(cells, a), YOU).need - race(n, shoved(cells, b), YOU).need)[0]
      spend(aim); setTurn('them'); m.push(s.from, s.to, YOU, goOn); return
    }
    setTurn('them')
    m.drop(i, YOU, d => {
      if (d.bridge && !taught.current) { taught.current = true; teach.current = true }
      if (done()) return
      const mine = [...laid, i]
      if (plays > 1 && apart(n, m.cells(), mine).length) { setLaid(mine); setPlays(plays - 1); setTurn('you'); setSaid('One more, not touching the last one!') } else theirTurn()
    })
  }
  const use = (t: Trick) => {
    if (turn !== 'you') return
    if (aim === t) { setAim(null); setSaid('Your turn.'); return }
    if (t === 'double') { sfx.hexDouble(); spend(t); setPlays(p => p + 1); return }
    if (!(t === 'shove' ? shoves(n, cells, YOU) : paintable(n, cells, YOU)).length) { sfx.hexNo(); setSaid(t === 'shove' ? 'Nobody next to you has room to be pushed.' : 'Nobody over there is alone right now.'); return }
    sfx.hexShimmer(); setAim(t); setSaid(t === 'shove' ? 'Who gets shoved? Then play your hex.' : 'Who gets painted? Then play your hex.')
  }

  const playing = turn === 'you' || turn === 'them'
  return (
    <div>
      <Says>{said}</Says>
      <Pond v={m.v} crew={r.id} onTap={turn === 'you' ? tap : undefined} only={targets} off={near} mark={mark}>
        <Corners you={race(n, cells, YOU).need} them={race(n, cells, PI).need} crew={r.id} mood={m.v.mood} thinking={turn === 'them' && !m.v.pass && m.v.pieces.at(-1)?.who === YOU && !winner(n, cells)} />
        {playing && <Coming r={r} until={until} copied={copied} />}
        {playing && <Bag left={left} aim={aim} disabled={turn !== 'you'} onUse={use} />}
      </Pond>
      {playing && <p className="mt-2 px-2 text-center text-sm font-bold text-muted">{plays > 1 ? <motion.b initial={{ scale: 1.3 }} animate={{ scale: 1 }} className="inline-block font-display text-lg text-ink">Two hexes this turn</motion.b> : <>{r.name}: {r.rule}</>}</p>}
    </div>
  )
}
