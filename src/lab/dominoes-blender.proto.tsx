import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import DominoStage, { FRESH, player, type Now } from '../components/DominoStage'
import { DominoShow, showHeight, type Tell } from '../components/dominoShow'
import { useBuddies } from '../components/buddies/useBuddies'
import { deal, judge, LEVELS, missWords, proofWords, squares, tiling, type Deal, type Domino, type Level } from '../lib/dominoes'
import { useTheme } from '../lib/theme'
import type { World } from './blender/dominoSolid'
import bin from './blender/dominoWorlds.bin?url'
import windowPic from './blender/domino-window.webp'
import leavesPic from './blender/domino-leaves.webp'
import linenPic from './blender/domino-linen.webp'
import stonePic from './blender/domino-stone.webp'
import grainPic from '../components/slide-grain.webp'

/**
 * Dominoes made in Blender, in two worlds beside today's picture. All three run
 * the same DominoShow on the game's own rules and boards (src/lib/dominoes.ts).
 * Nothing is saved, and there's no XP.
 */
type Look = World | 'today'
const LOOKS: { v: Look; label: string; line: string }[] = [
  { v: 'bed', label: 'Bedtime', line: 'Early sun through the window. They would all rather sleep in.' },
  { v: 'fig', label: 'Fig tree', line: 'Clay dominoes on a stone table, in the shade of a fig tree.' },
  { v: 'today', label: 'Today', line: 'The drawn table that is in the app now.' },
]
/** What plays by itself when a board opens. */
type Auto = 'stuck' | 'cover' | 'plain' | 'proof' | 'miss'
interface Setup { id: number; level: Level; deal: Deal; line: number; stars: number; auto?: Auto }
let ids = 0
const fresh = (level: Level, can?: boolean): Setup => { let d = deal(level); for (let i = 0; can !== undefined && i < 400 && !d.tiling !== !can; i++) d = deal(level); return { id: ++ids, level, deal: d, line: 0, stars: 3 } }
const MOMENTS: { label: string; of: (l: Level) => Setup }[] = [
  { label: 'A square is stuck', of: l => ({ ...fresh(l, true), auto: 'stuck' }) },
  { label: 'Covered, 3 stars', of: l => ({ ...fresh(l, true), auto: 'cover' }) },
  { label: 'Covered, 2 stars', of: l => ({ ...fresh(l, true), stars: 2, auto: 'plain' }) },
  { label: 'The long run (48)', of: l => ({ ...fresh(l, true), line: 48, auto: 'cover' }) },
  { label: 'Can’t be done', of: l => ({ ...fresh(l, false), auto: 'proof' }) },
  { label: 'A wrong area', of: l => ({ ...fresh(l, true), auto: 'miss' }) },
]
/** A domino that leaves one of its neighbours with nobody. */
function trap(d: Deal): Domino[] {
  const { board } = d, all = squares(board), out: Domino[] = []
  const free = (i: number) => !board.hole[i] && !out.some(p => p.includes(i)), by = (i: number) => [i % board.w ? i - 1 : -1, i % board.w < board.w - 1 ? i + 1 : -1, i - board.w, i + board.w].filter(j => j >= 0 && j < board.hole.length && free(j))
  const alone = [...all].sort((a, b) => by(a).length - by(b).length)[0]
  for (const n of by(alone)) { const on = by(n).find(j => j !== alone); if (on !== undefined) out.push([n, on]) }
  return out
}

export default function DominoesBlender() {
  const [look, setLook] = useState<Look>('bed'), [set, setSet] = useState<Setup>(() => fresh('Learn'))
  const open = (s: Setup) => { setSet(s); window.scrollTo({ top: 0 }) }
  return (
    <div className="mx-auto max-w-xl select-none">
      <PageTitle title="Dominoes" back="/lab" sub="Cover it all, or prove you can't." />
      <div className="mb-1 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS.map(l => ({ v: l.v, label: l.label }))} /></div>
      <p className="mb-1 text-center text-sm font-bold text-muted">{LOOKS.find(l => l.v === look)!.line}</p>
      <Board key={`${look}${set.id}`} look={look} set={set} onNext={() => { open(fresh(set.level)) }} />
      <Card className="mt-5">
        <p className="mb-2 font-bold text-muted">Watch a moment</p>
        <div className="flex flex-wrap gap-2">{MOMENTS.map(m => <Btn key={m.label} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => { open(m.of(set.level)) }}>{m.label}</Btn>)}</div>
        <p className="mb-2 mt-4 font-bold text-muted">New board</p>
        <Segmented value={set.level} onChange={l => { open(fresh(l)) }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </Card>
    </div>
  )
}

function Board({ look, set, onNext }: { look: Look; set: Setup; onNext: () => void }) {
  const { board } = set.deal, show = useRef<DominoShow | null>(null), [now, setNow] = useState<Now>(FRESH), [note, setNote] = useState(''), timers = useRef<number[]>([]), ran = useRef(false)
  const later = useCallback((f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }, [])
  useEffect(() => () => { timers.current.forEach(clearTimeout); ran.current = false }, [])
  const sync = () => { if (show.current) setNow(show.current.now()) }
  const check = useCallback(() => {
    const s = show.current, v = s && judge(board, s.marked); if (!v) return
    s.prove(v); setNote('Let’s colour it like a chessboard and count…'); asked.current = v
  }, [board])
  const asked = useRef<ReturnType<typeof judge>>(null)
  const hear = (e: Tell) => {
    sync()
    if (e.k === 'stand' || e.k === 'drop') setNote('')
    if (e.k === 'covered') setNote(`Here go ${Math.min(48, set.line) + show.current!.tiles.length} dominoes. Tap to skip.`)
    if (e.k === 'done') setNote('Covered! Every domino sits on one dark and one light square.')
    if (e.k === 'verdict' && asked.current) setNote(e.proves ? `Proved it! ${proofWords(asked.current)}` : missWords(asked.current))
  }
  const ready = useCallback(() => {
    const s = show.current; if (!s || ran.current) return
    ran.current = true
    if (import.meta.env.DEV) (window as unknown as { domino: unknown }).domino = { s, d: set.deal }
    if (!set.auto) return
    if (set.auto === 'stuck') trap(set.deal).forEach(([a, b], i) => { later(() => { s.stand(a) }, 600 + i * 700); later(() => { s.lay(a, b) }, 900 + i * 700) })
    else if (set.auto === 'cover' || set.auto === 'plain') tiling(board)!.forEach(([a, b], i) => { later(() => { s.lay(a, b) }, 600 + i * 150) })
    else { later(() => { s.claim(); sync() }, 600); later(() => { if (set.auto === 'proof') { s.marked = new Set(set.deal.proof!.many); sync() } else s.markAll() }, 1400); later(check, 2100) }
  }, [set, board, check, later])
  useEffect(() => { if (look === 'today') ready() }, [look, ready])
  const stage = { show, board, line: set.line, full: set.stars === 3, onTell: hear }
  const msg = note || (now.state === 'mark' ? 'Mark squares that can’t all be covered, then Check.' : now.stuck ? 'That square has no partner left. Tap a domino to lift it.' : now.laid.length ? 'Fill the tight corners first.' : 'Drag across two squares to lay a domino.')
  return (
    <div>
      {look === 'today' ? <DominoStage {...stage} now={now} held={false} onDone={onNext} /> : <WorldStage {...stage} kind={look} onReady={ready} onDone={onNext} />}
      <p aria-live="polite" className="mt-3 grid min-h-10 place-items-center rounded-2xl bg-soft px-3 py-1.5 text-center text-[15px] font-bold">{msg}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {now.state === 'mark' ? <><Btn tone="sky" depth={5} className="px-2 text-base" onClick={() => { show.current?.markAll(); sync() }}>Whole board</Btn><Btn tone="coral" depth={5} className="px-2 text-base" disabled={!now.marked} onClick={check}>Check</Btn></>
          : now.state === 'done' ? <Btn className="col-span-2" onClick={onNext}>Next board</Btn>
          : <><CantBtn disabled={now.state !== 'play'} onClick={() => { setNote(''); show.current?.claim(); sync() }} /><Btn tone="white" depth={5} className="px-2 text-base" disabled={!now.laid.length || now.state !== 'play'} onClick={() => show.current?.clear()}>Clear</Btn></>}
      </div>
    </div>
  )
}

/** The worlds' own code, models, light and materials, fetched when the lab page opens. */
const world = async () => {
  const [m] = await Promise.all([import('./blender/dominoSolid'), import('../components/buddies/painter').then(p => Promise.all([p.loadModels(bin, true), ...([['domino-window', windowPic], ['domino-leaves', leavesPic], ['linen', linenPic], ['stone', stonePic], ['grain', grainPic]] as const).map(([k, u]) => p.loadPicture(k, u))]))])
  return m
}
interface StageProps { show: RefObject<DominoShow | null>; board: Deal['board']; line: number; full: boolean; onTell: (e: Tell) => void; kind: World; onReady: () => void; onDone: () => void }
function WorldStage({ show, board, line, full, onTell, kind, onReady, onDone }: StageProps) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', tell = useRef(onTell), finger = useRef<number | null>(null)
  useEffect(() => { tell.current = onTell })
  const [game] = useState(() => { const play = player(); return new DominoShow({ board, line, calm, dark, full: () => full, tell: e => { play(e, full); tell.current(e) } }) })
  const { canvas, show: solid, live, failed } = useBuddies((_, m) => new m.DominoWorld(kind, game), { now: true, dark, also: world })
  useEffect(() => { show.current = game; return () => { if (show.current === game) show.current = null } }, [show, game])
  useEffect(() => { if (solid && live) onReady() }, [solid, live, onReady])
  const spot = (e: PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const }
  return (
    <div className="relative mx-auto mt-2 w-full max-w-[min(440px,48svh)] overflow-hidden rounded-3xl bg-soft shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000, board)}` }}>
      {failed ? <p role="status" className="p-4 font-semibold">This browser can’t show the 3D table. Try Today.</p>
        : <canvas ref={canvas} role="img" aria-label={`A tray of ${board.h} rows and ${board.w} columns`} className={`absolute inset-0 size-full cursor-pointer touch-none transition-opacity duration-300 ${live ? '' : 'opacity-0'}`}
          onPointerDown={e => { if (finger.current !== null) return; if (game.state === 'done') { onDone(); return } finger.current = e.pointerId; e.currentTarget.setPointerCapture(e.pointerId); game.down(...spot(e)) }}
          onPointerMove={e => { if (e.pointerId === finger.current) game.move(...spot(e)) }}
          onPointerUp={e => { if (e.pointerId === finger.current) { finger.current = null; game.up(...spot(e)) } }}
          onPointerCancel={e => { if (e.pointerId === finger.current) { finger.current = null; game.drop() } }} />}
    </div>
  )
}
