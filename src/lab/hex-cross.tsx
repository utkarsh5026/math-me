import { useEffect, useRef, useState } from 'react'
import { Btn, Chip } from '../components/ui'
import { blast } from '../components/Celebrate'
import { Corners, Panel, Says, type Turn } from './hex-kit'
import { mirrored, PI, race, think, turningPoint, winner, YOU, type Cell, type News } from './hex-rules'
import { Stage, useMatch } from './hex-stage'
import { hx } from './hex-sound'

/**
 * Crossing (lab only): Hex as it is, one match against Pi, made to feel alive.
 * Every pond starts with a few friends already out, yours and Pi's in mirror
 * places, so the first move is a new question each time and still a fair one.
 * Lose, and Pi shows the last moment the match was still yours: play on from
 * there.
 */
const LEVELS = [
  { name: 'Easy', n: 5, k: 1, sims: 60, wild: 0.3 },
  { name: 'Medium', n: 6, k: 1, sims: 90, wild: 0.2 },
  { name: 'Hard', n: 7, k: 2, sims: 500, wild: 0 },
  { name: 'Expert', n: 7, k: 2, sims: 2600, wild: 0 },
] as const

export function CrossGame() {
  const [lv, setLv] = useState(0)
  const [streak, setStreak] = useState(0)
  const L = LEVELS[lv], m = useMatch('pi', L.n)
  const [turn, setTurn] = useState<Turn>('deal')
  const [won, setWon] = useState<boolean | null>(null)
  const [said, setSaid] = useState('')
  const [slip, setSlip] = useState<{ board: Cell[]; sure: boolean; keys: number | null; ago: number } | null | 'looking'>(null)
  const [back, setBack] = useState(false)
  const turns = useRef<Cell[][]>([])
  /** What a bridge is, said the first time one is made. */
  const taught = useRef(false), teach = useRef(false)

  const deal = (level: number) => {
    const { n, k } = LEVELS[level]
    turns.current = []; setWon(null); setSlip(null); setBack(false); setTurn('deal')
    setSaid('Join hands from your bank to the far one, before Pi gets across.')
    m.later(() => setTurn('you'), m.lay(n, mirrored(n, k, Math.random)))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { deal(0) }, [])
  const pickLevel = (k: number) => { setLv(k); setStreak(0); deal(k) }

  const end = (yours: boolean) => {
    setTurn('end'); setSaid(yours ? 'You did it! Pass the star!' : 'Pi got across first.')
    if (!yours) {
      setSlip('looking')
      // Look back while Pi's star goes across.
      m.ponder(turningPoint(L.n, turns.current, Math.random), 400, t => setSlip(t && { board: turns.current[t.turn], sure: t.sure, keys: t.keys, ago: turns.current.length - t.turn }))
    }
    m.passStar(yours ? YOU : PI, () => { setWon(yours); if (yours) { blast(0.8); setStreak(s => (back ? s : s + 1)) } else setStreak(0) })
  }

  const piTurn = () => {
    setTurn('them')
    const cells = m.cells(), mine = race(L.n, cells, PI)
    const go = (at: number) => m.drop(at, PI, d => {
      if (d.won) { end(false); return }
      setTurn('you'); setSaid(d.close ? 'Careful! Pi needs just one more.' : teach.current ? 'Bridge! Two ways to join, so one block can’t split them.' : d.cut ? 'Pi cut you off. Is there another way round?' : 'Your turn.'); teach.current = false
    })
    const open = cells.flatMap((v, i) => (v ? [] : [i]))
    if (mine.need === 1) m.later(() => go(mine.route.find(i => !cells[i])!), 420)
    else if (Math.random() < L.wild) m.later(() => go(open[Math.floor(Math.random() * open.length)]), 480)
    // Pi takes longer over the turns that matter.
    else m.ponder(think(L.n, cells, PI, L.sims, Math.random), race(L.n, cells, YOU).need <= 2 ? 800 : 420, r => go(r.move))
  }

  const after = (d: News) => {
    if (d.won) { end(true); return }
    if (d.bridge && !taught.current) { taught.current = true; teach.current = true }
    piTurn()
  }
  const tap = (i: number) => {
    if (turn !== 'you') return
    turns.current.push(m.cells())
    setTurn('them'); m.drop(i, YOU, after)
  }
  const rewind = () => {
    if (!slip || slip === 'looking') return
    const { board, keys, sure } = slip
    turns.current = turns.current.slice(0, turns.current.length - slip.ago)
    setBack(true); setWon(null); setSlip(null); setTurn('deal')
    setSaid(keys === 1 ? 'Exactly one hex still wins. Which one?' : keys ? `${keys} hexes still win from here. Find one.` : sure ? 'You can still win from here. How?' : 'Pi liked your chances here. Where now?')
    hx.double(); m.later(() => setTurn('you'), m.lay(L.n, board))
  }

  const cells = m.v.pieces.length ? m.cells() : new Array<Cell>(m.v.n * m.v.n).fill(0)
  return (
    <div>
      <div className="mb-3 flex flex-wrap justify-center gap-1.5" role="group" aria-label="Level">{LEVELS.map((x, k) => <Chip key={x.name} on={k === lv} tone="sun" onClick={() => pickLevel(k)}>{x.name}</Chip>)}</div>
      <Says>{said}</Says>
      <Stage v={m.v} crew="pi" onTap={turn === 'you' ? tap : undefined}>
        <Corners you={race(m.v.n, cells, YOU).need} them={race(m.v.n, cells, PI).need} crew="pi" mood={m.v.mood} thinking={turn === 'them' && !winner(m.v.n, cells) && m.v.pieces.at(-1)?.who === YOU} />
        <div className="pointer-events-none absolute bottom-2 left-3 text-sm font-extrabold text-ink">Streak <b className="num font-display text-lg">{streak}</b></div>
      </Stage>
      {won === true && <Panel>
        <div className="font-display text-2xl font-bold">You're across!</div>
        <p className="mt-1 font-semibold text-body">{back ? 'Won from the turning point. Now try a whole one.' : `${streak} in a row. Every pond starts differently.`}</p>
        <div className="mt-3 flex gap-2"><Btn tone="violet" className="flex-1" onClick={() => deal(lv)}>Next pond</Btn>{lv < LEVELS.length - 1 && <Btn tone="sun" className="flex-1" onClick={() => pickLevel(lv + 1)}>Harder</Btn>}</div>
      </Panel>}
      {won === false && <Panel>
        <div className="font-display text-2xl font-bold">{slip && slip !== 'looking' && slip.sure ? 'You had it!' : 'Pi got across'}</div>
        <p className="mt-1 font-semibold text-body">{slip === 'looking' ? 'Looking back over the match…' : slip ? `${slip.ago === 1 ? 'On your last turn' : `${slip.ago} turns ago`} ${slip.sure ? 'you could still have won for sure.' : 'you were ahead, by Pi’s own reckoning.'}` : 'A new pond asks a new question.'}</p>
        <div className="mt-3 flex gap-2">
          {slip && slip !== 'looking' && <Btn tone="sun" className="flex-1" onClick={rewind}>Go back there</Btn>}
          <Btn tone="violet" className="flex-1" onClick={() => deal(lv)}>New pond</Btn>
        </div>
      </Panel>}
    </div>
  )
}
