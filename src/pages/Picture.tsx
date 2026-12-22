import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { Btn, PageTitle } from '../components/ui'
import { HintBtn, LevelBar } from '../components/PuzzleKit'
import Strategy from '../components/Strategy'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { HowToBtn, useHowTo } from '../components/HowTo'
import PictureHowTo from '../components/PictureHowTo'
import { Bench, HOP_S, OverlapCard, PictureArt, PictureGrid, ToolSwitch, WAVE_S } from '../components/PicturePieces'
import {
  BLANK, blankCells, CRITTER, CROSS, FILL, forced, generate, hasWrong, isSolved, levelKey, LEVELS, lineState, nextHint, paint, pictureKey, rubOut, SIZE, solvedIds, starsFor,
  strokeAt, strokeCells, tidy, TOTAL, xpForBoard, type Board, type Cell, type Hint, type Level, type Line, type Stroke, type Tool,
} from '../lib/picture'
import { loadPref, savePref } from '../lib/onboarding'
import { getData, markTried, setBest } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

/**
 * Picture logic, the "Jelly" design. Drag to fill cells or cross them off until
 * every row and column matches its numbers; then the picture colours in and
 * hops. Tapping an unfinished line's numbers puts it on the workbench, where the
 * runs are bars to push about; tapping a finished line's crosses off the rest.
 * The game never says a cell is wrong. It says so once a line can't fit its
 * numbers any more (a slip), which the player could see too. The rules, boards
 * and exact solver live in src/lib/picture.ts.
 */

const LEVEL_KEY = 'mathme:picture:level'
const solved = () => solvedIds(getData().best)

export default function Picture() {
  const [run, setRun] = useState(() => {
    const l = loadPref<Level>(LEVEL_KEY, 'Easy', LEVELS)
    return { level: l, board: generate(l, solved()), n: 1 }
  })
  const deal = (l: Level, fresh: boolean) => {
    savePref(LEVEL_KEY, l)
    setRun(e => ({ level: l, board: generate(l, solved(), Math.random, e.board.id), n: fresh ? 1 : e.n + 1 }))
    setRound(r => r + 1)
  }
  const [round, setRound] = useState(0)
  const { level, board, n } = run
  const help = useHowTo('picture')
  return <>
    <Game key={round} board={board} kicker={`${level.toUpperCase()} · PICTURE ${n}`} onHelp={help.show} onNext={() => deal(level, false)}
      picker={<LevelBar levels={LEVELS} level={level} onLevel={l => deal(l, true)} newLabel="New picture" tone="violet" onNew={() => { markTried('picture'); deal(level, false) }}
        info={<span className="whitespace-nowrap">{SIZE[level]} by {SIZE[level]}</span>} />} />
    <AnimatePresence>{help.open && <PictureHowTo onClose={help.close} />}</AnimatePresence>
  </>
}

function Game({ board: b, kicker, onHelp, onNext, picker }: { board: Board; kicker: string; onHelp: () => void; onNext: () => void; picker: ReactNode }) {
  const reduce = !!useReducedMotion()
  const [cells, setCells] = useState<Cell[]>(() => blankCells(b))
  const [past, setPast] = useState<Cell[][]>([])
  const [stroke, setStroke] = useState<Stroke | null>(null)
  const [tool, setTool] = useState<Tool>(FILL)
  const [focus, setFocus] = useState(0)
  const [bench, setBench] = useState<Line | null>(null)
  const [slips, setSlips] = useState(0)
  const [hint, setHint] = useState<{ step: number; at: Hint | null }>({ step: 0, at: null })
  const [helped, setHelped] = useState(false)
  const [msg, setMsg] = useState<{ text: string; bad?: boolean } | null>(null)
  const [won, setWon] = useState<null | { reward: Reward; stars: number; found: number; first: boolean }>(null)
  const [celebrate, setCelebrate] = useState(false)
  const [pi, react] = usePi('focus')
  const shake = useAnimationControls()
  const started = useRef<number | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)) }
  useImmersive(past.length > 0 && !celebrate)

  function finish(next: Cell[], slipped: number, help: boolean) {
    const stars = starsFor(slipped, help), ms = started.current === null ? 0 : performance.now() - started.current
    const first = b.id !== CRITTER && !solved().includes(b.id)
    if (b.id !== CRITTER) setBest(pictureKey(b.id), stars)
    const reward = completeOther('picture', { correct: 1, attempted: 1, durationMs: ms, score: stars, xp: xpForBoard(b.level, stars), tag: levelKey(b.level), stars, helped: help })
    setCells(next); setStroke(null); setBench(null); setMsg(null); setWon({ reward, stars, found: solved().length, first })
    buzz(40); react('starstruck'); sfx.pictureReveal()
    later(reduce ? 0 : (WAVE_S + HOP_S) * 1000, () => { sfx.win(); react('party') })
  }

  /** Put a new board down: one undo step, then say what changed. */
  function commit(next: Cell[], help = helped) {
    if (won || next.every((c, i) => c === cells[i])) return
    started.current ??= performance.now()
    if (isSolved(b, next)) return finish(next, slips, help)
    const was = b.lines.map(l => lineState(l, cells)), now = b.lines.map(l => lineState(l, next))
    const broke = now.findIndex((s, i) => s === 'broken' && was[i] !== 'broken'), done = now.filter((s, i) => s === 'done' && was[i] !== 'done').length
    setPast(p => [...p, cells]); setCells(next)
    // A hint is spent once the player has acted on it.
    const at = hint.at
    if (at && (at.kind === 'wrong' ? !hasWrong(b, next) : next[at.cell] !== BLANK || !forced(at.line, next).length)) setHint({ step: 0, at: null })
    if (broke >= 0) {
      setSlips(s => s + 1); sfx.wrong(); buzz(60); react('oops')
      setMsg({ bad: true, text: `${b.lines[broke].name} can’t fit its numbers any more. That’s a slip!` })
      if (!reduce) void shake.start({ x: [0, -7, 7, -4, 4, 0], transition: { duration: 0.3 } })
      return
    }
    setMsg(null)
    if (done) { sfx.pictureLine(now.filter(s => s === 'done').length); buzz(15); if (done > 1) react('correct') }
  }

  // Drag along a row or column. The first cell decides whether the stroke marks or rubs out.
  // The live stroke is in a ref too, so a fast drag never works from an old render.
  const live = useRef<Stroke | null>(null)
  const show = (s: Stroke | null) => { live.current = s; setStroke(s) }
  const feel = (s: Stroke) => { if (s.put === FILL) sfx.plink(strokeCells(b.w, s).length - 1); else if (s.put === CROSS) sfx.pictureCross(); else sfx.retract(); buzz(4) }
  const under = (e: PointerEvent) => { const i = (document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-i]') as HTMLElement | null)?.dataset.i; return i === undefined ? -1 : Number(i) }
  const onDown = (e: PointerEvent) => {
    const i = under(e)
    if (won || i < 0 || !e.isPrimary || (e.button !== 0 && e.button !== 2)) return
    e.currentTarget.setPointerCapture(e.pointerId); setFocus(i)
    const s = strokeAt(cells, i, e.button === 2 ? (tool === FILL ? CROSS : FILL) : tool)
    show(s); feel(s)
  }
  const onMove = (e: PointerEvent) => {
    const s = live.current, i = s && e.isPrimary ? under(e) : -1
    if (!s || i < 0 || i === s.to) return
    const next = { ...s, to: i }
    if (strokeCells(b.w, next).join() !== strokeCells(b.w, s).join()) feel(next)
    show(next)
  }
  const onUp = (e: PointerEvent) => { const s = live.current; if (s && e.isPrimary) { show(null); commit(paint(b.w, cells, s)) } }
  const mark = (i: number, t: Tool) => { if (won) return; const s = strokeAt(cells, i, t); setFocus(i); feel(s); commit(paint(b.w, cells, s)) }

  const undo = () => { if (won || !past.length) return; sfx.retract(); setCells(past[past.length - 1]); setPast(past.slice(0, -1)); setMsg(null); setHint({ step: 0, at: null }) }
  const box = useRef<HTMLDivElement>(null)
  const onKey = (e: KeyboardEvent) => {
    const at = (e.target as HTMLElement).dataset.i
    if (at === undefined) return
    const i = Number(at), x = i % b.w, y = Math.floor(i / b.w), k = e.key
    const to = k === 'ArrowLeft' && x ? i - 1 : k === 'ArrowRight' && x < b.w - 1 ? i + 1 : k === 'ArrowUp' && y ? i - b.w : k === 'ArrowDown' && y < b.h - 1 ? i + b.w : null
    if (k.startsWith('Arrow')) { e.preventDefault(); if (to !== null) { setFocus(to); box.current?.querySelector<HTMLElement>(`[data-i="${to}"]`)?.focus() } }
    else if (k === ' ' || k === 'Enter') { e.preventDefault(); mark(i, tool) }
    else if (k.toLowerCase() === 'x') mark(i, CROSS)
  }
  useEffect(() => {
    const go = (e: globalThis.KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo() } }
    window.addEventListener('keydown', go)
    return () => window.removeEventListener('keydown', go)
  })

  function tapLine(l: Line) {
    if (won) return
    if (lineState(l, cells) === 'done' && l.idx.some(i => cells[i] === BLANK)) { sfx.pictureCross(); commit(tidy(l, cells)); return }
    sfx.tap(); setBench(l === bench ? null : l)
  }

  function takeHint() {
    if (won) return
    markTried('picture')
    if (hint.step === 0) { setHint({ step: 1, at: null }); react('aha'); setMsg({ text: 'Look for a line with little room to spare. Which cells stay covered however its runs slide?' }); return }
    if (hint.step === 1) {
      const at = nextHint(b, cells)
      setHint({ step: 2, at }); react(at.kind === 'wrong' ? 'oops' : 'aha')
      if (at.kind === 'line') { setMsg({ text: `${at.line.name} settles at least one cell right now.` }); return }
      // A red line already told the player (and was counted). Otherwise this is news, so it counts as a slip.
      const known = b.lines.some(l => lineState(l, cells) === 'broken')
      if (!known) { setSlips(s => s + 1); sfx.wrong() }
      setMsg({ bad: true, text: known ? 'Fix the red line first. Undo a little?' : 'Some mark is already wrong, so that’s a slip. Undo a little?' })
      return
    }
    // The board may have changed since the second hint, so look again.
    const at = nextHint(b, cells)
    setHelped(true); setHint({ step: 0, at: null }); react('encourage'); sfx.pick()
    if (at.kind === 'wrong') { commit(rubOut(b, cells), true); setMsg({ text: 'I rubbed out what was wrong. Max 2 stars now.' }); return }
    commit(cells.map((c, i) => (i === at.cell ? at.put : c)), true); setFocus(at.cell)
    if (!isSolved(b, cells.map((c, i) => (i === at.cell ? at.put : c)))) setMsg({ text: `${at.put === FILL ? 'Filled' : 'Crossed off'} one in ${at.line.name}. Max 2 stars now.` })
  }

  function clear() {
    sfx.tap(); markTried('picture')
    setPast(p => [...p, cells]); setCells(blankCells(b)); setMsg(null); setHint({ step: 0, at: null })
  }

  if (won && celebrate) return (
    <Celebrate reward={won.reward} kicker={kicker} headline={`It’s ${b.name}!`}
      sub={won.first ? `New picture! ${won.found} of ${TOTAL} found` : slips === 0 ? 'Not a single slip' : 'Can you do one without a slip?'}
      onAgain={onNext} againLabel="Next picture"
      tiles={<>
        <PopTile label="SLIPS" tone="sun">{slips}</PopTile>
        <PopTile label="PICTURES" tone="sky">{won.found}/{TOTAL}</PopTile>
        <PopTile label="STARS" tone="mint">{won.stars}/3</PopTile>
      </>}>
      <div className="mt-5 rounded-3xl bg-card p-4 shadow-[0_6px_0_var(--color-side)]"><PictureArt board={b} /></div>
    </Celebrate>
  )

  const view = stroke ? paint(b.w, cells, stroke) : cells, long = stroke ? strokeCells(b.w, stroke).length : 0
  const done = b.lines.filter(l => lineState(l, cells) === 'done').length
  const lit = hint.at?.kind === 'line' ? hint.at.line : bench
  const says = won ? `It’s ${b.name}!` : msg?.text ?? (past.length ? `${done} of ${b.lines.length} lines match.` : 'The numbers are runs of filled cells, in order. Drag to fill.')

  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Picture logic" sub="Crack the numbers, find the picture." action={<HowToBtn onClick={onHelp} />} />
      {picker}
      <motion.div ref={box} animate={shake} role="group" aria-label={`Picture board, ${b.w} by ${b.h}`} className="relative mx-auto w-full max-w-[440px] touch-none"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => show(null)} onKeyDown={onKey} onContextMenu={e => e.preventDefault()}>
        <PictureGrid board={b} cells={view} won={!!won} lit={won ? null : lit} hot={long === 1 ? stroke!.from : undefined} focus={focus} onLine={tapLine} still={reduce} />
        {/* How long the stroke is, so nobody has to count cells under a thumb. */}
        <AnimatePresence>{long > 1 && <motion.span key="long" aria-hidden initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 700, damping: 26 }}
          className="num pointer-events-none absolute left-2 top-2 grid h-11 min-w-11 place-items-center rounded-2xl bg-sun px-2 text-2xl font-bold text-deep shadow-[0_4px_0_#d99a00]">{long}</motion.span>}</AnimatePresence>
      </motion.div>

      <AnimatePresence initial={false}>
        {bench && !won && <motion.div key="bench" initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 38 }} className="-mx-1 overflow-hidden px-1">
          <div className="pb-1.5 pt-4"><Bench key={bench.name} line={bench} cells={view} onCell={i => mark(i, tool)} onClose={() => { sfx.tap(); setBench(null) }} still={reduce} /></div>
        </motion.div>}
      </AnimatePresence>

      <div className="mt-4 flex items-center gap-3">
        <Mascot {...pi} size={68} />
        <p role="status" className={`grid min-h-14 flex-1 items-center rounded-2xl px-4 py-2 font-display font-bold leading-snug shadow-[0_4px_0_var(--color-side)] ${msg?.bad ? 'bg-coral-l' : 'bg-card'}`}>{says}</p>
      </div>

      {!won ? (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <ToolSwitch tool={tool} onTool={setTool} still={reduce} />
          <div className="flex gap-3">
            <Btn tone="white" depth={5} silent disabled={!past.length} onClick={undo} className="flex-1 px-3 text-base">Undo</Btn>
            <button type="button" aria-label="Clear the board" disabled={cells.every(c => c === BLANK)} onClick={clear} className="grid w-11 shrink-0 place-items-center rounded-xl text-muted hover:text-ink disabled:opacity-40"><Icon name="refresh" size={20} /></button>
          </div>
          <Btn tone="lilac" depth={5} aria-expanded={!!bench} onClick={() => setBench(bench ? null : b.lines[Math.floor(focus / b.w)])} className="px-3 text-base leading-tight">{bench ? 'Hide bars' : 'Try the bars'}</Btn>
          <HintBtn step={hint.step} ready={past.length > 0} unit="move" onHint={takeHint} />
        </div>
      ) : (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: reduce ? 0 : WAVE_S + HOP_S + 0.2, type: 'spring', stiffness: 400, damping: 26 }} className="mt-4 grid gap-4">
          <OverlapCard board={b} />
          <Btn tone="mint" onClick={() => setCelebrate(true)}>Collect stars</Btn>
        </motion.div>
      )}

      <Strategy mode="picture">
        <p className="mt-2 font-semibold leading-relaxed text-body">Add up a line’s numbers and the gaps between them. Whatever is left over is all its runs can slide. A run longer than that can’t get out of its own way: push it hard to one end, then hard to the other, and the cells covered both times are certain. So a 7 in a row of 10 can slide by 3, and its middle 7 − 3 = 4 are sure.</p>
        <p className="mt-2 font-semibold leading-relaxed text-body">Then every sure cell helps the line that crosses it. A filled cell near an edge pins the first run down, and a cross cuts a line into shorter pieces, which leaves less room to slide. Go back and forth between rows and columns, and you never need to guess.</p>
      </Strategy>
    </div>
  )
}
