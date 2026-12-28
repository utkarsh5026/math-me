import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Chip, PageTitle, Segmented } from '../components/ui'
import { makeCanvas, useShow } from '../components/show/stage'
import { flip, generate, LEVELS, RULES, solve, type Level } from '../lib/pancakes'
import { parRange } from '../lib/puzzle'
import { useTheme } from '../lib/theme'
import { play } from './pancakes-sound'
import { PancakeShow, showHeight, type Look, type Tell } from './pancakes-show'

/**
 * Lab: Pancakes as soft, heavy things, three ways (docs/feel, Pancakes). The
 * rules, stacks and par are the real ones; nothing is saved.
 */
const LOOKS: { v: Look; label: string }[] = [{ v: 'cook', label: 'Cook' }, { v: 'toss', label: 'Big toss' }, { v: 'carry', label: 'Waiter' }]
const ABOUT: Record<Look, string> = {
  cook: 'Pi cooks behind the plate. Pancakes turn over one after another, and Pi ducks when a big lot goes up.',
  toss: 'Pi rides on top. The whole lot goes over in one big throw, Pi with it.',
  carry: 'Pi holds the plate up, and its knees feel every landing.',
}
interface Demo { id: number; stack: readonly number[]; par: number; quick: boolean; over?: boolean; run?: (s: PancakeShow) => void }
type Jump = 'big' | 'small' | 'press' | 'top' | 'home' | 'par' | 'over' | 'mash'
const JUMPS: { v: Jump; label: string }[] = [
  { v: 'press', label: 'Heavy press' }, { v: 'big', label: 'Biggest flip' }, { v: 'small', label: 'Smallest flip' }, { v: 'top', label: 'Only the top one' },
  { v: 'home', label: 'Biggest one home' }, { v: 'mash', label: 'Five fast flips' }, { v: 'par', label: 'Sorted at par' }, { v: 'over', label: 'Sorted, over par' },
]
/** A stack one flip before the end. */
const nearly = (l: Level) => { const b = generate(l); return solve(b.stack).slice(0, -1).reduce<readonly number[]>((s, k) => flip(s, k), b.stack) }

export default function PancakesSoft() {
  const [look, setLook] = useState<Look>('cook')
  const [faces, setFaces] = useState(false)
  const [level, setLevel] = useState<Level>('Easy')
  const [demo, setDemo] = useState<Demo>(() => ({ id: 0, ...generate('Easy'), quick: false }))
  const next = (d: Partial<Demo>, l = level) => setDemo(e => { const b = d.stack ? null : generate(l, Math.random, e.stack); return { id: e.id + 1, stack: b?.stack ?? e.stack, par: b?.par ?? e.par, quick: false, ...d } })
  const jump = (j: Jump) => {
    const n = RULES[level].n
    if (j === 'big') next({ quick: true, run: s => { s.go(n - 1) } })
    else if (j === 'press') next({ quick: true, run: s => { s.lift(n - 2); window.setTimeout(() => s.lift(null), 1600) } })
    else if (j === 'top') next({ quick: true, run: s => { s.go(0) } })
    else if (j === 'mash') next({ quick: true, run: s => { [n - 1, 2, n - 2, 1, 3].forEach((k, i) => window.setTimeout(() => s.go(k), i * 170)) } })
    else if (j === 'small') { let b = generate(level); while (b.stack[0] + b.stack[1] > n * 0.6) b = generate(level); next({ stack: b.stack, par: b.par, quick: true, run: s => { s.go(1) } }) }
    else if (j === 'home') { let b = generate(level); while (b.stack[0] !== n) b = generate(level); next({ stack: b.stack, par: b.par, quick: true, run: s => { s.go(n - 1) } }) }
    else { const stack = nearly(level), k = solve(stack)[0]; next({ stack, par: 1, quick: true, over: j === 'over', run: s => { s.go(k) } }) }
  }
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Pancakes, soft and heavy" sub="Three ways. Real rules, nothing is saved." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={look} options={LOOKS} onChange={v => { setLook(v); setDemo(e => ({ ...e, id: e.id + 1, quick: false, over: false, run: undefined })) }} /></div>
      <p className="mb-3 min-h-11 text-center text-[15px] font-semibold text-muted">{ABOUT[look]}</p>
      <Game key={`${look}${demo.id}`} look={look} faces={faces} demo={demo} onNext={() => next({})} />
      <h2 className="mb-2 mt-6 font-display text-lg font-bold">Jump to a moment</h2>
      <div className="flex flex-wrap gap-2">{JUMPS.map(j => <Chip key={j.v} on={false} onClick={() => jump(j.v)}>{j.label}</Chip>)}</div>
      <h2 className="mb-2 mt-5 font-display text-lg font-bold">Stack</h2>
      <div className="flex flex-wrap items-center gap-3">
        <Segmented value={level} options={LEVELS.map(l => ({ v: l, label: l }))} onChange={l => { setLevel(l); next({}, l) }} />
        <Chip on={false} tone="sky" onClick={() => next({})}>New stack</Chip>
        <Chip on={faces} tone="sun" onClick={() => setFaces(f => !f)}>Little faces</Chip>
      </div>
      <p className="mt-2 text-sm font-semibold text-muted">{RULES[level].n} pancakes · par {parRange(RULES[level].par)}</p>
    </div>
  )
}

function Game({ look, faces, demo, onNext }: { look: Look; faces: boolean; demo: Demo; onNext: () => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const show = useRef<PancakeShow | null>(null), cv = useShow(show)
  const [stack, setStack] = useState<readonly number[]>(demo.stack)
  const [flips, setFlips] = useState(0)
  const [msg, setMsg] = useState('')
  const [end, setEnd] = useState<null | boolean>(null)
  const n = demo.stack.length

  useEffect(() => {
    const sync = () => { const s = show.current; if (s) { setStack([...s.stack]); setFlips(s.hist.length) } }
    const tell = (e: Tell) => {
      play(e)
      if (e.k === 'throw') { setMsg(''); sync() }
      else if (e.k === 'silly') setMsg('Flipping only the top pancake changes nothing. Slide lower.')
      else if (e.k === 'spent') setMsg("That's par used up, and it isn't sorted yet. Undo, or finish it for fewer stars.")
      else if (e.k === 'sorted') setEnd(e.par)
    }
    const s = new PancakeShow({ stack: demo.stack, par: demo.par, look, quick: demo.quick, over: demo.over, calm, dark, faces, tell, make: makeCanvas })
    show.current = s
    const run = demo.run, t = run ? window.setTimeout(() => run(s), 700) : 0
    return () => { clearTimeout(t); show.current = null }
    // One show per stack. The theme, the faces and the motion setting are handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, look])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])
  useEffect(() => { if (show.current) show.current.o.faces = faces }, [faces])

  // As in the game: a press lifts a pancake and all above it, sliding changes which, letting go flips, off the stack cancels.
  const held = useRef(false), sel = useRef(1)
  const row = (e: { clientX: number; clientY: number }) => { const r = cv.current!.getBoundingClientRect(); return show.current?.rowAt(e.clientX - r.left, e.clientY - r.top) ?? null }
  const lift = (k: number | null) => show.current?.lift(k)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target as Element).closest?.('input, textarea, button')) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); sel.current = Math.min(n - 1, Math.max(1, sel.current + (e.key === 'ArrowDown' ? 1 : -1))); lift(sel.current) }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show.current?.go(sel.current) }
      else if (e.key.toLowerCase() === 'z') show.current?.undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  return (<>
    <div className="flex items-center justify-between rounded-3xl bg-card px-4 py-2 shadow-[0_5px_0_var(--color-side)]">
      <span className="text-sm font-extrabold text-muted">Flips <b className="num font-display text-lg text-ink">{flips}</b></span>
      <span className="text-sm font-extrabold text-muted">Par <b className="num font-display text-lg text-ink">{demo.par}</b></span>
    </div>
    <canvas ref={cv} role="img" aria-label={`Stack of ${n} pancakes, from the top: ${stack.join(', ')}`}
      className="mx-auto mt-3 block w-full max-w-[430px] select-none rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000)}`, touchAction: 'none', cursor: 'pointer' }}
      onPointerDown={e => { const k = row(e); if (k == null) return; held.current = true; e.currentTarget.setPointerCapture(e.pointerId); lift(k) }}
      onPointerMove={e => { if (held.current || e.pointerType === 'mouse') lift(row(e)) }}
      onPointerUp={e => { if (!held.current) return; held.current = false; const k = row(e); if (k == null) lift(null); else show.current?.go(k) }}
      onPointerCancel={() => { held.current = false; lift(null) }}
      onPointerLeave={e => { if (!held.current && e.pointerType === 'mouse') lift(null) }} />
    <p className="mt-4 min-h-12 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">
      {msg || (end !== null ? (end ? 'Sorted at par! Breakfast is served.' : 'Sorted! Breakfast is served.') : flips ? 'Smallest on top, biggest at the bottom.' : 'Press a pancake to lift it and everything above it, slide to change, let go to flip.')}
    </p>
    <div className="mt-3">{end !== null ? <Btn className="w-full" onClick={onNext}>Next stack</Btn> : <Btn tone="white" depth={5} className="w-full text-base" disabled={!flips} silent onClick={() => show.current?.undo()}>Undo</Btn>}</div>
  </>)
}
