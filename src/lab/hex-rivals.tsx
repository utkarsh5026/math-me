import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card } from '../components/ui'
import { blast } from '../components/Celebrate'
import { CREW, Portrait, TRICK_ART } from './hex-art'
import { BigStar, Corners, Hearts, Panel, RivalFace, Says, type Turn } from './hex-kit'
import { markFor, opening, paintable, RIVALS, rivalTurn, shoves, TRICKS, type Act, type Rival, type Trick } from './hex-crews'
import { PI, race, winner, YOU, type News } from './hex-rules'
import { Stage, useMatch } from './hex-stage'
import { hx } from './hex-sound'

/**
 * Rivals (lab only): a road of six, each bending one rule of Hex. Three hearts
 * for the whole road. Beat a rival and pick a trick to carry on with; every
 * trick you hold can be used once a match. What a rival is about to do is
 * always shown a turn ahead, so it can be answered.
 */
const HEARTS = 3
type Scene = 'road' | 'match' | 'won' | 'lost' | 'over' | 'crown'
type Gift = Trick | 'heart'

export function RivalsGame() {
  const [at, setAt] = useState(0)
  const [hearts, setHearts] = useState(HEARTS)
  const [bag, setBag] = useState<Trick[]>([])
  const [scene, setScene] = useState<Scene>('road')
  const [gifts, setGifts] = useState<Gift[]>([])
  const [go, setGo] = useState(0)
  const r = RIVALS[at]

  const meet = () => { hx.hello(r.id); setGo(g => g + 1); setScene('match') }
  const won = () => {
    if (at === RIVALS.length - 1) { setScene('crown'); blast(1.6); return }
    blast(0.6)
    const pool: Gift[] = (['double', 'shove', 'paint'] as Trick[]).filter(t => !bag.includes(t))
    if (hearts < HEARTS) pool.push('heart')
    // Everything in the bag already: a second go of something.
    while (pool.length < 2) pool.push((['double', 'paint', 'shove'] as Trick[]).filter(t => !pool.includes(t))[0])
    setGifts([...pool].sort(() => Math.random() - 0.5).slice(0, 2)); setScene('won')
  }
  const lost = () => { hx.crack(); setHearts(h => h - 1); setScene(hearts <= 1 ? 'over' : 'lost') }
  const take = (g: Gift) => { hx.shimmer(); if (g === 'heart') setHearts(h => h + 1); else setBag(b => [...b, g]); setAt(a => a + 1); setScene('road') }
  const restart = () => { setAt(0); setHearts(HEARTS); setBag([]); setScene('road') }

  return (
    <div>
      <Road at={at} hearts={hearts} crowned={scene === 'crown'} />
      {scene === 'road' && <Meet key={at} r={r} bag={bag} onGo={meet} first={at === 0 && hearts === HEARTS} />}
      {scene !== 'road' && <MatchUp key={go} r={r} bag={bag} onWon={won} onLost={lost} over={scene !== 'match'} />}
      {scene === 'won' && <Panel>
        <div className="flex items-center justify-center gap-2"><Portrait crew={r.id} mood="dizzy" size={48} /><p className="font-bold">“{r.lose}”</p></div>
        <div className="mt-2 font-display text-xl font-bold">Pick one to take with you</div>
        <div className="mt-3 grid grid-cols-2 gap-3">{gifts.map((g, k) => <GiftCard key={`${g}${k}`} g={g} k={k} onTake={() => take(g)} />)}</div>
      </Panel>}
      {scene === 'lost' && <Panel>
        <div className="flex items-center justify-center gap-2"><RivalFace crew={r.id} mood="joy" size={52} /><p className="font-bold">“{r.win}”</p></div>
        <Btn tone="violet" className="mt-3 w-full" onClick={meet}>Again! {hearts} {hearts === 1 ? 'heart' : 'hearts'} left</Btn>
      </Panel>}
      {scene === 'over' && <Panel>
        <div className="font-display text-2xl font-bold">{r.name} stopped you</div>
        <p className="mt-1 font-semibold text-body">{at === 0 ? 'Right at the first bend.' : `You got past ${RIVALS.slice(0, at).map(x => x.name).join(', ')}.`} {RIVALS.length - at} to go.</p>
        <Btn tone="violet" className="mt-3 w-full" onClick={restart}>Set off again</Btn>
      </Panel>}
      {scene === 'crown' && <Panel>
        <BigStar />
        <div className="mt-2 font-display text-2xl font-bold">The whole pond is yours!</div>
        <p className="mt-1 font-semibold text-body">All six beaten with {hearts} {hearts === 1 ? 'heart' : 'hearts'} left.</p>
        <Btn tone="violet" className="mt-3 w-full" onClick={restart}>Do it with more hearts</Btn>
      </Panel>}
    </div>
  )
}

function Road({ at, hearts, crowned }: { at: number; hearts: number; crowned: boolean }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-2 rounded-3xl bg-card px-3 py-2 shadow-[0_4px_0_var(--color-side)]">
      <div className="flex flex-1 items-center justify-between" role="img" aria-label={`Rival ${at + 1} of ${RIVALS.length}`}>
        {RIVALS.map((r, k) => (
          <motion.span key={r.id} initial={false} animate={{ scale: k === at && !crowned ? 1.25 : 0.92, opacity: k > at ? 0.45 : 1 }} transition={{ type: 'spring', stiffness: 420, damping: 16 }} className="relative grid size-9 place-items-center">
            <Portrait crew={r.id} mood={k < at || crowned ? 'dizzy' : k === at ? 'sly' : 'sleep'} size={34} />
          </motion.span>
        ))}
      </div>
      <Hearts n={hearts} of={HEARTS} />
    </div>
  )
}

/** Meeting the next rival: who, and the one rule they bend. */
function Meet({ r, bag, onGo, first }: { r: Rival; bag: Trick[]; onGo: () => void; first: boolean }) {
  return (
    <motion.div initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 24 }}>
      <Card className="overflow-hidden text-center">
        <div className="-mx-5 -mt-5 grid place-items-center pb-2 pt-5" style={{ background: CREW[r.id].light }}><div className="hx-bounce"><RivalFace crew={r.id} mood="sly" size={124} /></div></div>
        <div className="mt-3 font-display text-3xl font-bold">{r.name}</div>
        <p className="mt-1 font-semibold text-muted">“{r.hello}”</p>
        <p className="mt-3 rounded-2xl bg-soft px-3 py-2.5 font-display text-lg font-semibold">{r.rule}</p>
        {first && <p className="mt-3 text-[15px] font-semibold text-body">Tap a hex to put a friend out. Friends who touch hold hands. Make an unbroken line from your yellow bank to the far one before they join theirs.</p>}
        {bag.length > 0 && <div className="mt-3 flex items-center justify-center gap-2 text-sm font-extrabold text-muted">In your bag {bag.map((t, k) => <TrickIcon key={k} t={t} />)}</div>}
        <Btn tone="violet" className="mt-4 w-full" onClick={onGo}>Play {r.name}</Btn>
      </Card>
    </motion.div>
  )
}
const TrickIcon = ({ t, size = 28 }: { t: Trick; size?: number }) => <svg width={size} height={size} viewBox="0 0 24 24" aria-label={TRICKS[t].name}>{TRICK_ART[t]}</svg>

function GiftCard({ g, k, onTake }: { g: Gift; k: number; onTake: () => void }) {
  const [name, line] = g === 'heart' ? ['A heart', 'Get one heart back.'] : [TRICKS[g].name, TRICKS[g].line]
  return (
    <motion.div initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ delay: 0.15 + 0.14 * k, type: 'spring', stiffness: 260, damping: 18 }}>
      <Btn tone={k ? 'sky' : 'sun'} silent className="flex h-full w-full flex-col items-center px-3 py-3" onClick={onTake}>
        {g === 'heart' ? <Hearts n={1} of={1} /> : <TrickIcon t={g} size={44} />}
        <span className="mt-1 block text-lg">{name}</span>
        <span className="block font-sans text-sm font-bold leading-snug">{line}</span>
        {g !== 'heart' && <span className="mt-1 block font-sans text-xs font-bold opacity-75">Once a match</span>}
      </Btn>
    </motion.div>
  )
}

function MatchUp({ r, bag, onWon, onLost, over }: { r: Rival; bag: Trick[]; onWon: () => void; onLost: () => void; over: boolean }) {
  const m = useMatch(r.id, r.n)
  const [turn, setTurn] = useState<Turn>('deal')
  const [said, setSaid] = useState(r.rule)
  /** Tricks not used yet this match. */
  const [left, setLeft] = useState(bag)
  /** The trick waiting for its target. */
  const [aim, setAim] = useState<Trick | null>(null)
  /** Hexes still to play this turn: 2 after a Double. */
  const [plays, setPlays] = useState(1)
  const [theirs, setTheirs] = useState(0)
  /** Pip's pond is where a bridge gets explained, the first time you make one. */
  const taught = useRef(r.id !== 'pip'), teach = useRef(false)
  const [mark, setMark] = useState<number | null>(null)
  const [copied, setCopied] = useState<Trick[]>([])
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { const ms = m.lay(r.n, opening(r, Math.random)); m.later(() => setTurn('you'), ms) }, [])

  const n = r.n, cells = m.cells()
  const targets = aim === 'shove' ? shoves(n, cells, YOU).map(s => s.from) : aim === 'paint' ? paintable(n, cells, YOU) : null
  const every = r.every ?? 0, until = every ? every - (theirs % every) : 0

  const end = (yours: boolean) => {
    setTurn('end'); setMark(null); setAim(null); setSaid(yours ? 'All the way across! Pass the star!' : `${r.name} got across first.`)
    m.passStar(yours ? YOU : PI, yours ? onWon : onLost)
  }
  const yourTurn = (d: News | null, done: number) => {
    setTurn('you'); setPlays(1)
    const c = m.cells(), next = r.id === 'swipe' && (done + 1) % every === 0 ? markFor(n, c) : null
    setMark(next)
    const them = race(n, c, PI).need
    setSaid(next !== null ? 'Swipe has her eye on that one! Give it a hand to hold.'
      : r.id === 'twins' && (done + 1) % every === 0 ? 'Tic and Toc play two next turn. Bridges won’t hold!'
        : them === 1 ? `Careful! ${r.name} needs just one more.` : teach.current ? 'Bridge! Two ways to join, so one block can’t split them.' : d?.cut ? 'Cut off! Is there another way round?' : 'Your turn.')
    teach.current = false
  }
  const theirTurn = () => {
    setTurn('them'); setAim(null)
    const k = theirs + 1; setTheirs(k)
    const c = m.cells()
    m.ponder(rivalTurn(r, c, k, mark, copied, Math.random), race(n, c, YOU).need <= 2 ? 750 : 420, ({ acts, spent }) => {
      if (spent) { setCopied(x => { const y = x.slice(); y.splice(y.indexOf(spent), 1); return y }); setSaid(`Pi uses your ${TRICKS[spent].name}!`) }
      if (mark !== null && acts[0].kind !== 'steal') setSaid('Foiled! She can’t take a hex that’s holding on.')
      setMark(null)
      const run = (rest: Act[], last: News | null) => {
        const [a, ...more] = rest
        if (!a) { yourTurn(last, k); return }
        const next = (won: boolean, d: News | null) => { if (won || winner(n, m.cells()) === PI) end(false); else run(more, d) }
        if (a.kind === 'place') m.drop(a.at, PI, d => next(d.won, d))
        else if (a.kind === 'shove') m.push(a.from, a.to, PI, () => next(false, null))
        else m.turn(a.at, PI, () => next(false, null))
      }
      run(acts, null)
    })
  }

  const spend = (t: Trick) => { setLeft(l => l.filter((_, k) => k !== l.indexOf(t))); setAim(null); if (r.id === 'pi') { setCopied(c => [...c, t]); setSaid(`Pi is taking notes: ${TRICKS[t].name}.`) } }
  /** After a shove or a paint you still have your normal hex to play. */
  const goOn = () => { if (winner(n, m.cells()) === YOU) end(true); else { setTurn('you'); if (r.id !== 'pi') setSaid('Lovely. Now play your hex.') } }
  const tap = (i: number) => {
    if (turn !== 'you') return
    if (aim === 'paint') { spend('paint'); setTurn('them'); m.turn(i, YOU, goOn); return }
    if (aim === 'shove') {
      // Two ways to push the same one: take the push that leaves you closest to home.
      const s = shoves(n, cells, YOU).filter(x => x.from === i).sort((a, b) => race(n, cellsAfter(a), YOU).need - race(n, cellsAfter(b), YOU).need)[0]
      spend('shove'); setTurn('them'); m.push(s.from, s.to, YOU, goOn); return
    }
    setTurn('them')
    m.drop(i, YOU, d => {
      if (d.bridge && !taught.current) { taught.current = true; teach.current = true }
      if (d.won) end(true)
      else if (plays > 1 && m.cells().includes(0)) { setPlays(plays - 1); setTurn('you'); setSaid('And one more!') }
      else theirTurn()
    })
  }
  const cellsAfter = (s: { from: number; to: number }) => { const c = cells.slice(); c[s.to] = c[s.from]; c[s.from] = 0; return c }
  const use = (t: Trick) => {
    if (turn !== 'you') return
    if (aim === t) { setAim(null); setSaid('Your turn.'); return }
    if (t === 'double') { hx.double(); spend(t); setPlays(p => p + 1); setSaid(r.id === 'pi' ? 'Two this turn! Pi is taking notes.' : 'Two this turn!'); return }
    const some = t === 'shove' ? shoves(n, cells, YOU).length : paintable(n, cells, YOU).length
    if (!some) { hx.no(); setSaid(t === 'shove' ? 'Nobody next to you has room to be pushed.' : 'Nobody over there is alone right now.'); return }
    hx.shimmer(); setAim(t); setSaid(t === 'shove' ? 'Who gets shoved? Then play your hex.' : 'Who gets painted? Then play your hex.')
  }

  return (
    <div>
      <Says>{said}</Says>
      <Stage v={m.v} crew={r.id} onTap={turn === 'you' ? tap : undefined} only={targets} mark={mark}>
        <Corners you={race(n, cells, YOU).need} them={race(n, cells, PI).need} crew={r.id} mood={m.v.mood} thinking={turn === 'them' && !m.v.pass && m.v.pieces.at(-1)?.who === YOU && !winner(n, cells)} />
        {every > 0 && turn !== 'end' && turn !== 'deal' && (
          <motion.div key={until} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="pointer-events-none absolute bottom-2 left-2 w-20 rounded-2xl px-1.5 py-1.5 text-center text-xs font-extrabold leading-tight text-deep" style={{ background: CREW[r.id].light, boxShadow: `0 2px 0 ${CREW[r.id].side}` }}>
            {r.id === 'swipe' ? (until === 1 ? 'Steals next turn!' : `Steals in ${until}`) : until === 1 ? 'Plays two next turn!' : `Plays two in ${until}`}
          </motion.div>
        )}
        {copied.length > 0 && <div className="pointer-events-none absolute bottom-2 left-2 flex w-20 flex-wrap items-center justify-center gap-1 rounded-2xl px-1 py-1.5 text-center text-xs font-extrabold leading-tight text-deep" style={{ background: CREW.pi.light }}>Pi can use{copied.map((t, k) => <TrickIcon key={k} t={t} size={22} />)}</div>}
        {!over && left.length > 0 && (
          <div className="absolute bottom-2 right-2 flex w-[4.5rem] flex-col gap-1.5">
            {(Object.keys(TRICKS) as Trick[]).filter(t => left.includes(t)).map(t => { const k = left.filter(x => x === t).length; return (
              <button key={t} type="button" onClick={() => use(t)} disabled={turn !== 'you'} aria-pressed={aim === t} className="flex flex-col items-center rounded-2xl bg-card px-1 pb-0.5 pt-1 text-xs font-extrabold text-ink active:translate-y-0.5" style={{ boxShadow: aim === t ? '0 0 0 3px #7b61ff' : '0 3px 0 var(--color-side)' }}>
                <TrickIcon t={t} size={26} />{TRICKS[t].name}{k > 1 ? ` ×${k}` : ''}
              </button>
            ) })}
          </div>
        )}
      </Stage>
      <AnimatePresence>{plays > 1 && turn === 'you' && <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0 }} className="mt-2 text-center font-display text-lg font-bold">Two hexes this turn</motion.div>}</AnimatePresence>
    </div>
  )
}
