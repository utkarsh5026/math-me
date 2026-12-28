import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Chip, PageTitle, Segmented } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import Mascot from '../components/Mascot'
import { Arrows, Counts, GoalStrip } from '../components/RollPieces'
import { wrongClaimMsg } from '../lib/puzzle'
import { atGoal, checks, DIRS, faceAt, far, generate, isFree, LEVELS, ORIENTATIONS, roll, SIDE, solve, starsFor, STEP, top, transpose, TURN, mul, type Board, type Dir, type Level, type Pos } from '../lib/roll'
import { useTheme } from '../lib/theme'
import { SKINS, type Kind } from './roll-art'
import { play } from './roll-sound'
import { RollShow, showHeight, type Look, type Tell } from './roll-show'

/**
 * Lab: Roll with three new dice, on three trays (docs/feel, Roll). The
 * rules, boards and par are the real ones; nothing is saved.
 */
const LOOKS: { v: Look; label: string }[] = [{ v: 'mirror', label: 'Mirror' }, { v: 'tilt', label: 'Tilt' }, { v: 'toy', label: 'Toy tray' }]
const DICE: { v: Kind; label: string }[] = [{ v: 'pet', label: 'Pet' }, { v: 'friend', label: 'Friend' }, { v: 'plain', label: 'Plain' }]
const WHO: Record<Kind, string> = {
  pet: 'A little animal: ears, feet and a small face under the pips. A different one on each board.',
  friend: 'A plain, shiny die, and a small sweet who pushes it and rides on top when it gets home.',
  plain: 'Nobody, only a lovely thing to roll: wood, jelly or ivory.',
}
const ABOUT: Record<Look, string> = {
  mirror: 'A heavy die in a deep box. The mirror shows the side you can\'t see, and the gold tag beside it is what it has to show.',
  tilt: 'You hold the tray. Drag slowly: the die teeters on its edge under your finger. Let go past the middle and it falls.',
  toy: 'A low open tray, the clearest view of the board.',
}

interface Demo { id: number; board: Board; skin: number; quick: boolean; stars?: number; run?: (s: RollShow) => void }
type Jump = 'home3' | 'home1' | 'misfit' | 'blocked' | 'cant' | 'nope' | 'yawn'
const JUMPS: { v: Jump; label: string }[] = [
  { v: 'home3', label: 'Home at par' }, { v: 'home1', label: 'Home, over par' }, { v: 'misfit', label: 'Wrong way up' }, { v: 'blocked', label: 'Blocked' },
  { v: 'cant', label: "Can't be done" }, { v: 'nope', label: 'Wrong claim' }, { v: 'yawn', label: 'Bored' },
]

const solvable = (l: Level) => { for (;;) { const b = generate(l); if (b.par !== null) return b } }
/** The board one roll before the end, or before a landing that is only half right. */
function lastStep(l: Level, right: boolean): { board: Board; d: Dir } {
  for (;;) {
    const b = solvable(l), path = solve(b, b.start)!, d = path[path.length - 1]
    let s: Pos = b.start
    for (const q of path.slice(0, -1)) s = roll(b, s, q)!
    if (right) return { board: { ...b, start: s, par: 1 }, d }
    const R = ORIENTATIONS.find(R => { const k = checks({ ...b.goal, R }, b.goal); return k.top && !k.far })!
    return { board: { ...b, start: { ...s, R: mul(transpose(TURN[d]), R) } }, d }
  }
}

export default function RollAlive() {
  const [look, setLook] = useState<Look>('mirror')
  const [kind, setKind] = useState<Kind>('pet')
  const [level, setLevel] = useState<Level>('Easy')
  const [demo, setDemo] = useState<Demo>(() => ({ id: 0, board: generate('Easy'), skin: 0, quick: false }))
  const next = (d: Partial<Demo>, l = level) => setDemo(e => ({ id: e.id + 1, board: d.board ?? generate(l, Math.random, e.board), skin: e.skin + 1, quick: false, ...d }))
  const jump = (j: Jump) => {
    if (j === 'home3' || j === 'home1') { const { board, d } = lastStep(level, true); next({ board, quick: true, stars: j === 'home3' ? 3 : 1, run: s => s.go(d) }) }
    else if (j === 'misfit') { const { board, d } = lastStep(level, false); next({ board, quick: true, run: s => s.go(d) }) }
    else if (j === 'cant') { let b = generate(level === 'Learn' ? 'Easy' : level); while (b.par !== null) b = generate(b.level); next({ board: b, quick: true, run: s => s.prove() }) }
    else if (j === 'nope') next({ board: solvable(level), quick: true, run: s => s.nope() })
    else if (j === 'yawn') next({ quick: true, run: s => s.act('yawn') })
    else { for (;;) { const b = solvable(level), d = DIRS.find(q => !isFree(b, b.start.x + STEP[q][0], b.start.y + STEP[q][1])); if (d) { next({ board: b, quick: true, run: s => s.go(d) }); break } } }
  }
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Roll, three dice" sub="No more eyes for pips. Real rules, nothing is saved." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={kind} options={DICE} onChange={v => { setKind(v); setDemo(e => ({ ...e, id: e.id + 1, quick: false, run: undefined, stars: undefined })) }} /></div>
      <p className="mb-3 text-center text-[15px] font-semibold text-muted">{WHO[kind]}</p>
      <div className="mb-2 flex items-center justify-center gap-2"><span className="text-sm font-extrabold text-muted">Tray</span><Segmented value={look} options={LOOKS} onChange={v => { setLook(v); setDemo(e => ({ ...e, id: e.id + 1, quick: false, run: undefined, stars: undefined })) }} /></div>
      <p className="mb-3 text-center text-[15px] font-semibold text-muted">{ABOUT[look]}</p>
      <Game key={`${look}${kind}${demo.id}`} look={look} kind={kind} demo={demo} onNext={() => next({})} />
      <h2 className="mb-2 mt-6 font-display text-lg font-bold">Jump to a moment</h2>
      <div className="flex flex-wrap gap-2">{JUMPS.map(j => <Chip key={j.v} on={false} onClick={() => jump(j.v)}>{j.label}</Chip>)}</div>
      <h2 className="mb-2 mt-5 font-display text-lg font-bold">Board</h2>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={level} options={LEVELS.map(l => ({ v: l, label: l }))} onChange={l => { setLevel(l); next({}, l) }} />
        <Chip on={false} tone="sky" onClick={() => next({})}>New board</Chip>
      </div>
    </div>
  )
}

function Game({ look, kind, demo, onNext }: { look: Look; kind: Kind; demo: Demo; onNext: () => void }) {
  const { board } = demo, calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const cv = useRef<HTMLCanvasElement>(null), show = useRef<RollShow | null>(null)
  const [, bump] = useState(0)
  const [cur, setCur] = useState<Pos>(board.start)
  const [preview, setPreview] = useState<Dir | null>(null)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState<null | 'home' | 'cant'>(null)
  const [claimed, setClaimed] = useState(false)
  const moves = show.current?.hist.length ?? 0
  const skin = SKINS[kind][demo.skin % SKINS[kind].length]

  useEffect(() => {
    const wants = [top(board.goal.R), far(board.goal.R)]
    const tell = (e: Tell) => {
      play(e)
      const s = show.current
      if (!s) return
      if (e.k === 'roll' || e.k === 'undo') { setCur(s.pos); setMsg(''); bump(x => x + 1) }
      else if (e.k === 'blocked') setMsg('That way is blocked.')
      else if (e.k === 'misfit') {
        const k = checks(s.pos, board.goal), need = [!k.top && `${wants[0]} on top`, !k.far && (look === 'mirror' ? `${wants[1]} in the mirror` : `${wants[1]} facing away`)].filter(Boolean)
        setMsg(`Right square, but it doesn't fit yet. It needs ${need.join(' and ')}.`)
      } else if (e.k === 'home') setEnd('home')
      else if (e.k === 'chess') setEnd('cant')
    }
    const s = new RollShow({ board, look, kind, skin: demo.skin, quick: demo.quick, calm, dark, tell, stars: n => demo.stars ?? starsFor(n, board.par, false), make: (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c } })
    show.current = s
    const run = demo.run, t = run ? window.setTimeout(() => run(s), 900) : 0
    let raf = 0, last = performance.now()
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const el = cv.current, c = el?.getContext('2d'), dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now
      s.update(dt)
      if (!el || !c || !el.clientWidth) return
      const w = el.clientWidth, h = el.clientHeight, d = Math.min(2, window.devicePixelRatio || 1)
      if (el.width !== Math.round(w * d) || el.height !== Math.round(h * d)) { el.width = Math.round(w * d); el.height = Math.round(h * d) }
      c.setTransform(d, 0, 0, d, 0, 0); s.draw(c, w, h)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); clearTimeout(t); show.current = null }
    // One show per board. The theme and the motion setting are handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, look, kind, demo])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])

  const lean = (d: Dir | null) => { if (end) return; setPreview(d); show.current?.lean(d) }
  const go = (d: Dir) => { if (end) return; setPreview(null); show.current?.go(d) }
  const undo = () => { setPreview(null); show.current?.undo() }

  useEffect(() => {
    const K: Record<string, Dir> = { ArrowUp: 'N', ArrowDown: 'S', ArrowLeft: 'W', ArrowRight: 'E', w: 'N', s: 'S', a: 'W', d: 'E' }
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const k = K[e.key]
      if (k) { e.preventDefault(); go(k) } else if (e.key === 'z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // A press beside the die leans it, letting go rolls it, a swipe anywhere rolls too. In Tilt a drag tips the tray as far as the finger goes.
  const press = useRef<{ x: number; y: number; d: Dir | null; drag: { d: Dir; k: number } | null } | null>(null)
  const dirAt = (e: { clientX: number; clientY: number }) => { const r = cv.current!.getBoundingClientRect(); return show.current?.dirAt(e.clientX - r.left, e.clientY - r.top) ?? null }
  const over = useMemo(() => (look === 'tilt' ? 74 : 24), [look])

  const shown = preview ? roll(board, cur, preview) ?? cur : cur
  const say = msg || (end === 'home' ? 'Rolled home!' : end === 'cant' ? 'Every roll changes the colour and gives one quarter turn, so the two counts always go together.' : moves ? 'Keep an eye on the three ticks.' : look === 'tilt' ? 'Drag the board to tip the die, or tap a square beside it.' : 'Press a square beside the die, or swipe the board.')

  return (<>
    <GoalStrip board={board} shown={shown} previewing={!!preview} moves={moves} onRestart={() => { while (show.current?.undo()); }} />
    <canvas ref={cv} role="img" aria-label={`Roll board, ${board.n} by ${board.n}. The ${skin.name} die is at column ${cur.x + 1}, row ${cur.y + 1}, with ${top(cur.R)} on top.`}
      className="mx-auto mt-3 block w-full max-w-[460px] select-none rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(look, 1000)}`, touchAction: 'none', cursor: 'pointer' }}
      onPointerDown={e => { if (end) return; e.currentTarget.setPointerCapture(e.pointerId); const d = dirAt(e); press.current = { x: e.clientX, y: e.clientY, d, drag: null }; if (d) lean(d) }}
      onPointerMove={e => {
        const p = press.current
        if (!p) { if (e.pointerType === 'mouse' && !end) { const d = dirAt(e); if (d !== preview) lean(d) } return }
        const dx = e.clientX - p.x, dy = e.clientY - p.y, far = Math.hypot(dx, dy)
        if (far < 10 && !p.drag) return
        const d: Dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : dy > 0 ? 'S' : 'N', k = Math.min(1, far / over)
        p.drag = { d, k }
        if (look === 'tilt') { show.current?.pull(d, k); setPreview(k > 0.5 ? d : null) } else if (preview !== d) lean(d)
      }}
      onPointerUp={() => {
        const p = press.current; press.current = null
        if (!p) return
        if (p.drag) { if (p.drag.k >= (look === 'tilt' ? 0.5 : 1)) go(p.drag.d); else lean(null) } else if (p.d) go(p.d); else lean(null)
      }}
      onPointerCancel={() => { press.current = null; lean(null) }} onPointerLeave={e => { if (e.pointerType === 'mouse' && !press.current) lean(null) }} />
    <p className="sr-only" aria-live="polite">{`Top ${top(cur.R)}, far edge ${far(cur.R)}, right side ${faceAt(cur.R, SIDE.E)}`}</p>
    <div className="mt-4 flex items-center gap-3">
      <Mascot mood={end ? (end === 'home' ? 'cheer' : 'aha') : 'focus'} size={54} />
      <p className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{say}</p>
    </div>
    {end ? <>
      {end === 'cant' && <Counts board={board} />}
      <Btn className="mt-4 w-full" onClick={onNext}>Next board</Btn>
    </> : <>
      <Arrows disabled={false} onPreview={lean} onMove={go} />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Btn tone="white" depth={5} className="px-3 text-base" disabled={!moves} silent onClick={undo}>Undo</Btn>
        <CantBtn disabled={claimed} onClick={() => {
          const s = show.current
          if (!s) return
          if (board.par === null) { s.prove(); return }
          setClaimed(true); s.nope(); setMsg(wrongClaimMsg(atGoal(s.pos, board.goal) ? 0 : solve(board, s.pos)?.length ?? null, 'roll'))
        }} />
      </div>
    </>}
  </>)
}
