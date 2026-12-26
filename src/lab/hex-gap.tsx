import { useEffect, useRef, useState } from 'react'
import { Btn } from '../components/ui'
import { blast } from '../components/Celebrate'
import { BigStar, Corners, Hearts, Panel, Says, type Turn } from './hex-kit'
import { GAPS } from './hex-gaps'
import { PI, race, safeLink, solve, stubborn, winner, YOU, type Cell } from './hex-rules'
import { Stage, useMatch } from './hex-stage'
import { hx } from './hex-sound'

/**
 * Last Gap (lab only): no whole matches, only the moment that decides one.
 * Exactly one hex still wins. Find it and Pi fights on; once the line can't be
 * stopped, your crew finishes it by themselves. Three hearts, and the ponds
 * get harder.
 */
const HEARTS = 3
const parse = (s: string) => ({ n: Math.sqrt(s.length), cells: [...s].map(Number) as Cell[] })

export function GapGame() {
  const m = useMatch('pi', 5)
  const [k, setK] = useState(0)
  const [hearts, setHearts] = useState(HEARTS)
  const [turn, setTurn] = useState<Turn>('deal')
  const [said, setSaid] = useState('')
  const [crossed, setCrossed] = useState<number[]>([])
  const [done, setDone] = useState<null | 'solved' | 'over' | 'all'>(null)
  const [first, setFirst] = useState(0)
  /** The board to come back to after a wrong try. */
  const board = useRef<Cell[]>([])

  const deal = (i: number) => {
    const p = parse(GAPS[i])
    setK(i); setCrossed([]); setDone(null); setTurn('deal'); board.current = p.cells
    setSaid('One hex still wins. Only one.')
    m.later(() => { setTurn('you'); if (race(p.n, p.cells, PI).need === 1) hx.heart() }, m.lay(p.n, p.cells))
  }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { deal(0) }, [])

  const n = m.v.n, cells = m.v.pieces.length ? m.cells() : new Array<Cell>(n * n).fill(0)
  const win = () => {
    setTurn('end'); setSaid('Hand to hand, all the way across!')
    m.passStar(YOU, () => { blast(0.6); if (!crossed.length) setFirst(f => f + 1); setDone(k === GAPS.length - 1 ? 'all' : 'solved') })
  }
  /** The line holds whatever Pi does: play it out quickly, both sides, until it closes. */
  const finish = () => {
    setTurn('end'); setSaid('Nothing can stop that line now!')
    const step = () => {
      const c = m.cells(), held = safeLink(n, c, YOU) ?? new Set<number>(), gap = [...held].find(i => !c[i])
      if (winner(n, c) === YOU || gap === undefined) { win(); return }
      m.drop(gap, PI, () => {
        const twin = race(n, m.cells(), YOU).route.find(i => !m.cells()[i])
        if (twin === undefined) { win(); return }
        m.drop(twin, YOU, d => (d.won ? win() : step()))
      })
    }
    step()
  }
  const tap = (i: number) => {
    if (turn !== 'you') return
    const before = m.cells()
    setTurn('them')
    m.drop(i, YOU, d => {
      if (d.won) { win(); return }
      const c = m.cells(), r = solve(n, c, PI, 20000)
      if (r && r.win === PI) { wrong(i, before, r.need); return }
      if (safeLink(n, c, YOU)) { m.later(finish, 250); return }
      const at = stubborn(n, c, Math.random)
      m.later(() => m.drop(at, PI, () => { board.current = m.cells(); setCrossed([]); setTurn('you'); setSaid('Yes! Pi fights back. What now?') }), 380)
    })
  }
  /** Pi shows why not, then the board goes back and that hex is crossed off. */
  const wrong = (i: number, before: Cell[], plan: Set<number>) => {
    const c = m.cells(), reply = [...plan].map(at => { const x = c.slice(); x[at] = PI; const s = solve(n, x, YOU, 20000); return { at, ok: s?.win === PI, s: race(n, x, YOU).need - race(n, x, PI).need } }).filter(x => x.ok).sort((a, b) => b.s - a.s)[0]
    const back = () => {
      hx.crack(); setHearts(h => h - 1)
      if (hearts <= 1) { setTurn('end'); m.feel('joy'); setSaid('Pi slips through again.'); m.later(() => setDone('over'), 700); return }
      m.later(() => { setCrossed(x => [...x, i]); setSaid('Not that one. Pi slips past it. Try another.'); m.later(() => setTurn('you'), m.lay(n, before)) }, 900)
    }
    if (reply) m.later(() => m.drop(reply.at, PI, () => { setSaid('That lets Pi through.'); back() }), 300); else back()
  }
  const again = () => { setHearts(HEARTS); setFirst(0); deal(0) }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_4px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Pond <b className="num font-display text-lg text-ink">{k + 1}</b> of {GAPS.length}</span>
        <span className="text-sm font-extrabold text-muted">First try <b className="num font-display text-lg text-ink">{first}</b></span>
        <Hearts n={hearts} of={HEARTS} />
      </div>
      <Says>{said}</Says>
      <Stage v={m.v} crew="pi" onTap={turn === 'you' ? tap : undefined} crossed={crossed}>
        <Corners you={race(n, cells, YOU).need} them={race(n, cells, PI).need} crew="pi" mood={m.v.mood} thinking={false} />
      </Stage>
      {done === 'solved' && <Panel>
        <div className="font-display text-2xl font-bold">{crossed.length ? 'Got there!' : 'First try!'}</div>
        <Btn tone="violet" className="mt-3 w-full" onClick={() => deal(k + 1)}>Next pond</Btn>
      </Panel>}
      {done === 'all' && <Panel><BigStar /><div className="mt-2 font-display text-2xl font-bold">Every pond solved!</div><p className="mt-1 font-semibold text-body">{first} of {GAPS.length} on the first try.</p><Btn tone="violet" className="mt-3 w-full" onClick={again}>From the top</Btn></Panel>}
      {done === 'over' && <Panel>
        <div className="font-display text-2xl font-bold">{k} {k === 1 ? 'pond' : 'ponds'} solved</div>
        <p className="mt-1 font-semibold text-body">{first} on the first try.</p>
        <div className="mt-3 flex gap-2"><Btn tone="sun" className="flex-1" onClick={() => { setHearts(HEARTS); deal(k) }}>Try this one again</Btn><Btn tone="violet" className="flex-1" onClick={again}>From the top</Btn></div>
      </Panel>}
    </div>
  )
}
