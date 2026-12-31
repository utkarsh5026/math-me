import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import bin from '../components/buddies/buddies.bin?url'
import { loadModels, loadPicture } from '../components/buddies/painter'
import { LAYS, W } from '../components/pourArt'
import { homesFor, type Pour, type PourShow } from '../components/pourShow'
import PourStage from '../components/PourStage'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { capsOf, generate, hasTarget, LEVELS, par, solve, starsFor, step, targetOf, type Board, type Level } from '../lib/pour'
import type { Stars } from '../lib/puzzle'
import { useTheme } from '../lib/theme'
import pourUrl from './blender/pour.bin?url'
import planks from './blender/pour-planks.webp'
import { ELE_LAY, ElephantLook, GlassLook, type Look, type PourLook } from './pourLooks'

/**
 * Pour with Blender, two looks beside today's. Playable, on the real rules and
 * the real show; nothing is saved.
 */
type Pick = Look | 'now'
const models = () => Promise.all([loadModels(bin, true), loadModels(pourUrl), loadPicture('planks', planks)])

export default function PourBlender() {
  const [ready, setReady] = useState<boolean | string>(false)
  useEffect(() => { models().then(() => setReady(true), (e: Error) => setReady(e.message)) }, [])
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pour, by Blender" sub="The same puzzle in glass, with elephants, and as it is today." back="/lab" />
      {ready === true ? <Looks /> : <p className="font-semibold text-muted" role="status">{ready ? `The models didn't load (${ready}).` : 'Fetching the models…'}</p>}
    </div>
  )
}

function Looks() {
  const [look, setLook] = useState<Pick>('glass'), [level, setLevel] = useState<Level>('Medium'), [board, setBoard] = useState<Board>([5, 3, 4]), [round, setRound] = useState(0)
  const deal = (l: Level) => { setLevel(l); let b = generate(l, Math.random, board); while (par(b) === null) b = generate(l, Math.random, b); setBoard(b); setRound(n => n + 1) }
  return (
    <div className="grid gap-2">
      <Segmented value={look} onChange={setLook} options={[{ v: 'glass', label: 'Glass' }, { v: 'elephants', label: 'Elephants' }, { v: 'now', label: 'Today' }]} />
      <Segmented value={level} onChange={deal} options={LEVELS.map(v => ({ v, label: v }))} />
      <Play key={`${look}-${round}`} look={look} board={board} onNew={() => deal(level)} onAgain={() => setRound(n => n + 1)} />
    </div>
  )
}

function Play({ look, board, onNew, onAgain }: { look: Pick; board: Board; onNew: () => void; onAgain: () => void }) {
  const caps = capsOf(board), target = targetOf(board), best = par(board), dark = useTheme() === 'dark', calm = !!useReducedMotion()
  const [s, setS] = useState(() => caps.map(() => 0)), [sel, setSel] = useState<number | null>(null), [moves, setMoves] = useState(0), [over, setOver] = useState(false), [msg, setMsg] = useState('')
  const show = useRef<PourShow | null>(null), paint = useRef<PourLook | null>(null), live = useRef(s), busy = useRef(0), timer = useRef(0)
  useEffect(() => { if (paint.current) paint.current.dark = dark }, [dark, calm])
  useEffect(() => () => clearInterval(timer.current), [])
  const act = (m: Pour) => {
    if (m.k === 'serve' || busy.current < 0) return false
    const n = step(caps, live.current, m); setSel(null)
    if (!n) { show.current?.no(m.i); show.current?.select(null); return false }
    live.current = n; busy.current++; setS(n); setMoves(busy.current); setMsg(''); show.current?.play(m, n)
    if (hasTarget(n, target)) { show.current?.win(n.indexOf(target), starsFor(busy.current, best, false) as Stars); busy.current = -1; setOver(true) }
    return true
  }
  const tap = (i: number) => { if (sel === null) { setSel(i); show.current?.select(i); setMsg('Now tap where its water goes.') } else if (sel === i) { setSel(null); show.current?.select(null) } else act({ k: 'pour', i: sel, j: i }) }
  const playAll = () => { const path = solve(caps, live.current, target) ?? []; let i = 0; clearInterval(timer.current); timer.current = window.setInterval(() => { if (i < path.length) act(path[i++]); else clearInterval(timer.current) }, 1100) }
  const end = (i: number, stars: Stars) => { if (over) return; busy.current = -1; setOver(true); show.current?.win(i, stars) }
  return (
    <>
      <div className="flex items-center justify-between font-display font-bold"><span className="rounded-2xl bg-sun px-3 py-1.5 text-deep">Make {target} L</span><span className="text-muted">Moves {moves} · Par {best}</span></div>
      {/* An elephant's head is above its jug's button, so a tap there counts too. */}
      <div onClick={e => { if (look !== 'elephants' || over || (e.target as Element).closest('button')) return; const r = e.currentTarget.getBoundingClientRect(), wide = Math.min(430, r.width), x = ((e.clientX - r.left - (r.width - wide) / 2) / wide) * W, i = homesFor(caps, ELE_LAY).findIndex(h => Math.abs(h.x - x) < h.w / 2 + 14); if (i >= 0) tap(i) }}>
      <PourStage show={show} caps={caps} s={s} sel={sel} off={over} lay={look === 'elephants' ? ELE_LAY : LAYS.full}
        onStart={p => { paint.current = look === 'now' ? null : new (look === 'glass' ? GlassLook : ElephantLook)(p); if (paint.current) paint.current.dark = dark }}
        onTell={e => paint.current?.hear(e)} onJug={tap} onStation={k => { if (sel === null) setMsg('Pick a jug first.'); else act({ k, i: sel }) }} onMove={act} onHold={setSel} />
      </div>
      <p className="min-h-6 text-center font-bold text-muted" aria-live="polite">{msg || (over ? 'Done! Try another board.' : 'Tap a jug, or carry it.')}</p>
      <div className="grid grid-cols-3 gap-3">
        <Btn tone="mint" disabled={over} onClick={playAll}>Play it</Btn>
        <Btn tone="sun" onClick={onNew}>New board</Btn>
        <Btn tone="white" onClick={onAgain}>Again</Btn>
        <Btn tone="coral" disabled={over} onClick={() => show.current?.no(0)}>Can't</Btn>
        <Btn tone="pink" disabled={over} onClick={() => end(0, 3)}>Perfect!</Btn>
        <Btn tone="lilac" disabled={over} onClick={() => end(-1, 3)}>Can't be done</Btn>
      </div>
    </>
  )
}
