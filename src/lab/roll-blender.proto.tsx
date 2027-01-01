import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import Mascot from '../components/Mascot'
import { Arrows, Counts, GoalStrip } from '../components/RollPieces'
import RollStage from '../components/RollStage'
import type { Aids, RollShow, Tell } from '../components/rollShow'
import { mayPlay } from '../components/show/stage'
import { useBuddies } from '../components/buddies/useBuddies'
import { approaches, atGoal, checks, DIR_WORD, DIRS, far, generate, LEVELS, roll, solve, starsFor, STEP, top, type Board, type Dir, type Level, type Pos } from '../lib/roll'
import { buzz } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { rollSound, type Place } from './blender/rollSound'
import type { Options } from '../components/rollShow'
import type { RollSolid } from './blender/rollSolid'

/**
 * Roll in two places made in Blender, beside today's. The boards, the rules
 * and par are the game's own (src/lib/roll.ts), and so is every moment
 * (rollShow.ts). Nothing is saved, and there's no XP.
 */
type Look = Place | 'today'
const LOOKS: { v: Look; label: string; line: string; far: string }[] = [
  { v: 'basket', label: 'Workbasket', line: 'A stuffed felt die in a sewing basket, in the sun from a window. The mirror in the lid shows its back.', far: 'In the mirror' },
  { v: 'lamp', label: 'Lamp house', line: 'A brass lantern in a bathhouse at night. Its back shines its number on the wall.', far: 'On the wall' },
  { v: 'today', label: 'Today', line: 'The game as it is now.', far: 'In the mirror' },
]
const basket = () => import('./blender/rollSolid').then(m => m.loadBasket()), lamp = () => import('./blender/rollSolid').then(m => m.loadLamp())

interface Setup { id: number; board: Board; skin: number; quick?: boolean; auto?: { go?: Dir[]; prove?: boolean; nope?: boolean; hint?: number; lean?: Dir }; stars?: number }
let ids = 0
const fresh = (level: Level): Setup => ({ id: ++ids, board: generate(level), skin: ids })
const until = (level: Level, ok: (b: Board) => boolean): Board => { for (let i = 0; i < 400; i++) { const b = generate(level); if (ok(b)) return b } return generate(level) }
/** A real board, met one roll before its end. */
function lastRoll(stars: number): Setup {
  const b = until('Hard', q => q.par !== null), path = solve(b, b.start)!; let p: Pos = b.start
  for (const d of path.slice(0, -1)) p = roll(b, p, d)!
  return { id: ++ids, board: { ...b, start: p }, skin: ids, quick: true, auto: { go: [path[path.length - 1]] }, stars }
}
function wrongWayUp(): Setup {
  for (;;) { const b = until('Easy', q => q.par !== null), g = b.goal; for (const d of DIRS) { const p = { x: g.x - STEP[d][0], y: g.y - STEP[d][1], R: b.start.R }, to = p.x >= 0 && p.y >= 0 && p.x < b.n && p.y < b.n ? roll(b, p, d) : null; if (to && !atGoal(to, g)) return { id: ++ids, board: { ...b, start: p }, skin: ids, quick: true, auto: { go: [d] } } } }
}
function blocked(): Setup {
  for (;;) { const b = generate('Hard'), s = b.start, d = DIRS.find(k => b.walls.includes((s.y + STEP[k][1]) * b.n + s.x + STEP[k][0]) && s.x + STEP[k][0] >= 0 && s.x + STEP[k][0] < b.n); if (d && b.par !== null) return { id: ++ids, board: b, skin: ids, quick: true, auto: { go: [d] } } }
}
const MOMENTS: { label: string; of: () => Setup }[] = [
  { label: 'New board', of: () => fresh('Hard') },
  { label: 'Press and see', of: () => { const b = until('Easy', q => q.par !== null); return { id: ++ids, board: b, skin: ids, quick: true, auto: { lean: solve(b, b.start)![0] } } } },
  { label: 'Blocked', of: blocked },
  { label: 'Wrong way up', of: wrongWayUp },
  { label: 'Home, 1 star', of: () => lastRoll(1) },
  { label: 'Home, 3 stars', of: () => lastRoll(3) },
  { label: 'Hints', of: () => ({ id: ++ids, board: until('Easy', q => q.par !== null), skin: ids, quick: true, auto: { hint: 3 } }) },
  { label: '“Can’t be done”, wrongly', of: () => ({ id: ++ids, board: until('Easy', q => q.par !== null), skin: ids, quick: true, auto: { nope: true } }) },
  { label: 'Can’t be done', of: () => ({ id: ++ids, board: until('Easy', q => q.par === null), skin: ids, quick: true, auto: { prove: true } }) },
]

export default function RollBlender() {
  const [look, setLook] = useState<Look>('basket'), [level, setLevel] = useState<Level>('Easy'), [set, setSet] = useState<Setup>(() => fresh('Easy')), { line } = LOOKS.find(l => l.v === look)!
  const open = (s: Setup) => { setSet(s); window.scrollTo({ top: 0 }) }
  useEffect(() => { if (import.meta.env.DEV) Object.assign(window, { rollLab: { setLook, open, moments: MOMENTS } }) })
  return (
    <div className="mx-auto max-w-xl select-none">
      <PageTitle title="Roll" back="/lab" sub="Roll it home, the right way up." />
      <div className="mb-1 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS.map(l => ({ v: l.v, label: l.label }))} /></div>
      <p className="mb-2 text-center text-sm font-bold text-muted">{line}</p>
      <Game key={`${look}${set.id}`} look={look} set={set} onNext={() => { open(fresh(level)) }} onAgain={() => { open({ ...set, id: ++ids, quick: true }) }} />
      <Card className="mt-5">
        <p className="mb-2 font-bold text-muted">Watch a moment</p>
        <div className="flex flex-wrap gap-2">{MOMENTS.map(m => <Btn key={m.label} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => { open(m.of()) }}>{m.label}</Btn>)}</div>
        <p className="mb-2 mt-4 font-bold text-muted">New board</p>
        <Segmented value={level} onChange={l => { setLevel(l); open(fresh(l)) }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </Card>
    </div>
  )
}

function Game({ look, set, onNext, onAgain }: { look: Look; set: Setup; onNext: () => void; onAgain: () => void }) {
  const { board } = set, show = useRef<RollShow | null>(null), [now, setNow] = useState({ cur: board.start, moves: 0 }), [preview, setPreview] = useState<Dir | null>(null), [hint, setHint] = useState(0), [wrong, setWrong] = useState(false), [msg, setMsg] = useState(''), [end, setEnd] = useState<null | 'won' | 'cant'>(null), [sheet, setSheet] = useState(false)
  const { cur, moves } = now, timers = useRef<number[]>([]), over = useRef(false), farLabel = LOOKS.find(l => l.v === look)!.far
  const later = useCallback((f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }, [])
  useEffect(() => () => { timers.current.forEach(clearTimeout) }, [])
  const stars = (n: number) => set.stars ?? starsFor(n, board.par, wrong || hint > 2)
  const tell = (e: Tell) => {
    const s = show.current; if (!s) return
    if (e.k === 'roll' || e.k === 'undo') { setNow({ cur: s.pos, moves: s.hist.length }); setMsg(''); if (s.state === 'home') setEnd('won') }
    else if (e.k === 'blocked') setMsg('That way is blocked.')
    else if (e.k === 'misfit') { const ck = checks(s.pos, board.goal), needs = [!ck.top && `${top(board.goal.R)} on top`, !ck.far && `${far(board.goal.R)} ${farLabel.toLowerCase()}`].filter(Boolean); setMsg(`Right square, but it doesn't fit yet. It needs ${needs.join(' and ')}.`) }
    else if (e.k === 'home') { over.current = true; later(() => { setSheet(true) }, 1900) }
  }
  const lean = (d: Dir | null) => { if (!end) { setPreview(d); show.current?.lean(d) } }
  const move = (d: Dir) => { if (!end) { setPreview(null); show.current?.go(d) } }
  const undo = () => { if (!end) { setPreview(null); show.current?.undo() } }
  const cant = () => {
    if (end) return
    lean(null)
    if (board.par === null) { setEnd('cant'); setMsg(''); show.current?.prove(); later(() => { setSheet(true) }, 1900) } else { show.current?.nope(); setWrong(true); setMsg('It can be done. Keep looking.') }
  }
  const aids = useMemo<Aids | null>(() => (end || !hint ? null : { chess: true, from: hint >= 2 ? approaches(board) : undefined, dir: hint >= 3 ? solve(board, cur)?.[0] ?? null : null }), [board, cur, end, hint])
  const auto = useRef(set.auto)
  const ready = useCallback(() => {
    const a = auto.current; auto.current = undefined; if (!a) return
    later(() => { if (a.prove) act.current.cant(); else if (a.nope) act.current.cant(); else if (a.hint) setHint(a.hint); else if (a.lean) act.current.lean(a.lean); else a.go?.forEach(d => { act.current.move(d) }) }, 900)
  }, [later])
  const act = useRef({ cant, lean, move }); useEffect(() => { act.current = { cant, lean, move } })
  useEffect(() => {
    const K: Record<string, Dir> = { ArrowUp: 'N', ArrowDown: 'S', ArrowLeft: 'W', ArrowRight: 'E', w: 'N', s: 'S', a: 'W', d: 'E' }
    const key = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey) return; const k = K[e.key]; if (k) { e.preventDefault(); move(k) } else if (e.key === 'z') undo() }
    window.addEventListener('keydown', key); return () => { window.removeEventListener('keydown', key) }
  })
  const shown = preview ? roll(board, cur, preview) ?? cur : cur, stage = { show, set, aids, stars, onTell: tell, onLean: lean, onGo: move, onDone: () => { if (over.current) setSheet(true) }, cur, ready }
  return (
    <div>
      <GoalStrip board={board} shown={shown} previewing={!!preview} moves={moves} onRestart={onAgain} farLabel={farLabel} />
      <div className="mt-3">{look === 'today' ? <Flat {...stage} /> : look === 'basket' ? <Solid {...stage} place="basket" also={basket} back="#e9dcc6" /> : <Solid {...stage} place="lamp" also={lamp} back="#6b3d3c" />}</div>
      {msg && <p role="status" className="mt-3 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold">{msg}</p>}
      <AnimatePresence mode="wait">
        {sheet && end ? <motion.div key="end" initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-3"><Card className="text-center">
          <div className="flex items-center justify-center gap-2"><Mascot mood={end === 'cant' ? 'aha' : 'party'} size={52} /><h2 className="font-display text-2xl font-bold">{end === 'cant' ? 'Right, it can’t be done' : 'Rolled home!'}</h2></div>
          {end === 'cant' ? <Counts board={board} /> : <p className="mt-1 font-semibold text-body">{'★'.repeat(stars(moves))}{'☆'.repeat(3 - stars(moves))}</p>}
          <div className="mt-3 flex justify-center gap-3"><Btn tone="white" depth={5} onClick={onAgain}>Again</Btn><Btn onClick={onNext}>Next board</Btn></div>
        </Card></motion.div>
          : <motion.div key="play" exit={{ opacity: 0 }}>
            <Arrows disabled={!!end} onPreview={lean} onMove={move} />
            <div className="mt-3 grid grid-cols-3 gap-2"><Btn tone="white" depth={5} silent className="!px-2 text-base" disabled={!moves || !!end} onClick={undo}>Undo</Btn><Btn tone="white" depth={5} className="!px-2 text-base" disabled={!!end || hint > 2} onClick={() => { setHint(h => h + 1) }}>{hint ? `Hint ${hint}/3` : 'Hint'}</Btn><CantBtn className="!px-2" disabled={!!end || wrong} onClick={cant} /></div>
            <p className="sr-only" aria-live="polite">{preview ? `Rolling ${DIR_WORD[preview]}` : ''}</p>
          </motion.div>}
      </AnimatePresence>
    </div>
  )
}

interface StageProps { show: React.RefObject<RollShow | null>; set: Setup; aids: Aids | null; stars: (n: number) => number; cur: Pos; onTell: (e: Tell) => void; onLean: (d: Dir | null) => void; onGo: (d: Dir) => void; onDone: () => void; ready: () => void }
function Flat({ ready, set, ...p }: StageProps) { useEffect(ready, [ready]); return <RollStage {...p} board={set.board} skin={set.skin} quick={!!set.quick} held={false} /> }

const along = (dx: number, dy: number): Dir => (Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N')
/** The same hands as RollStage: press a square beside the die and let go, or swipe anywhere. */
function Solid({ show: ref, set, aids, stars, cur, onTell, onLean, onGo, onDone, ready, place, also, back }: StageProps & { place: Place; also: () => Promise<(o: Options) => RollSolid>; back: string }) {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), heard = useRef(onTell), worth = useRef(stars)
  useEffect(() => { heard.current = onTell; worth.current = stars })
  const { canvas, show, live, failed } = useBuddies((_, make: (o: Options) => RollSolid) => make({ board: set.board, skin: set.skin, quick: set.quick, calm, dark, stars: n => worth.current(n), tell: e => { if (mayPlay()) { rollSound(place, e); if (e.k === 'land' || e.k === 'thud') buzz(22); else if (e.k === 'home') buzz(60) } heard.current(e) } }), { now: true, dark, also })
  useEffect(() => { if (!show) return; ref.current = show; if (import.meta.env.DEV) Object.assign(window, { rollShow: show }) }, [show, ref])
  useEffect(() => { if (live) ready() }, [live, ready])
  useEffect(() => { show?.setLook(dark, calm) }, [show, dark, calm]); useEffect(() => { show?.setAids(aids) }, [show, aids])
  const press = useRef<{ x: number; y: number; d: Dir | null; swiped: boolean; to: Dir | null } | null>(null), was = useRef<Dir | null>(null)
  const lean = (d: Dir | null) => { if (d !== was.current) { was.current = d; onLean(d) } }, dirAt = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return show?.dirAt(e.clientX - r.left, e.clientY - r.top) ?? null }, playing = () => show?.state === 'play'
  return (
    <div className="relative mx-auto w-full max-w-[460px] overflow-hidden rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: 1, background: back }}>
      {failed ? <p role="status" className="p-4 font-semibold">This browser can’t show the 3D. Try Today.</p> : <canvas ref={canvas} role="img" aria-label={`Roll board, ${set.board.n} by ${set.board.n}. The die is at column ${cur.x + 1}, row ${cur.y + 1}, with ${top(cur.R)} on top and ${far(cur.R)} facing away.`}
        className={`absolute inset-0 size-full cursor-pointer transition-opacity duration-300 ${live ? '' : 'opacity-0'}`} style={{ touchAction: 'none' }}
        onPointerDown={e => { if (!playing()) { onDone(); return } if (press.current) return; e.currentTarget.setPointerCapture(e.pointerId); const d = dirAt(e); press.current = { x: e.clientX, y: e.clientY, d, swiped: false, to: null }; lean(d) }}
        onPointerMove={e => { const p = press.current; if (!p) { if (e.pointerType === 'mouse' && playing()) lean(dirAt(e)); return } const dx = e.clientX - p.x, dy = e.clientY - p.y, gone = Math.hypot(dx, dy); if (!p.swiped && gone < 24) return; p.swiped = true; p.to = gone < 14 ? null : along(dx, dy); lean(p.to) }}
        onPointerUp={e => { const p = press.current; press.current = null; if (!p) return; const d = p.swiped ? p.to : p.d && (e.pointerType !== 'mouse' || dirAt(e) === p.d) ? p.d : null; if (d) { was.current = null; onGo(d) } else lean(null) }}
        onPointerCancel={() => { press.current = null; lean(null) }} onPointerLeave={e => { if (e.pointerType === 'mouse' && !press.current) lean(null) }} />}
    </div>
  )
}
