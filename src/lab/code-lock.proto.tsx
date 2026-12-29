import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as Key, type PointerEvent as Press, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { GRN, OWLS, RED } from '../components/CodePieces'
import { makeCanvas, useShow } from '../components/show/stage'
import { Btn, Chip, PageTitle, Segmented } from '../components/ui'
import { answer, DIALS, digits, FAMILIES, generate, LEVELS, whoSaysNo, type Asked, type Board, type Level } from '../lib/code'
import { useTheme } from '../lib/theme'
import { OwlShow, W, type Look, type Tell } from './code-show'
import { play } from './code-sound'

/**
 * Lab: Code's owls on a branch over a real lock, three ways (docs/feel, Code).
 * The boards, rules, answers and par are the real ones; nothing is saved.
 */
const LOOKS: { v: Look; label: string }[] = [{ v: 'padlock', label: 'Padlock' }, { v: 'door', label: 'Tree door' }, { v: 'swing', label: 'Swing' }]
const ABOUT: Record<Look, string> = {
  padlock: 'A big brass lock hangs on their branch by its bow, so every hop shakes it. Open it and it drops off.',
  door: 'The lock is on a door in the owls’ own tree. Open it to see who lives there.',
  swing: 'A long lock on two ropes. It sways when an owl lands, and they all ride it when it opens.',
}
const JUMPS = [['yes', 'A yes'], ['no', 'A no'], ['many', 'Ask everyone at once'], ['again', 'Same question twice'], ['wrong', 'Wrong try'], ['open', 'Open it'], ['wave', 'A hint waves'], ['doze', 'Leave them alone']] as const
type Jump = (typeof JUMPS)[number][0]

export default function CodeLock() {
  const [look, setLook] = useState<Look>('padlock')
  const [level, setLevel] = useState<Level>('Easy')
  const [run, setRun] = useState(() => ({ id: 0, board: generate('Easy') }))
  const deal = (l = level) => setRun(r => ({ id: r.id + 1, board: generate(l) }))
  const jump = useRef<((j: Jump) => void) | null>(null)
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Code's owls and a real lock" sub="Three ways. Real rules, nothing is saved." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={look} options={LOOKS} onChange={setLook} /></div>
      <p className="mb-2 min-h-11 text-center text-[15px] font-semibold text-muted">{ABOUT[look]}</p>
      <Game key={`${look}${run.id}`} look={look} board={run.board} jump={jump} onNext={() => deal()} />
      <h2 className="mb-2 mt-6 font-display text-lg font-bold">Jump to a moment</h2>
      <div className="flex flex-wrap gap-2">{JUMPS.map(([v, label]) => <Chip key={v} on={false} onClick={() => jump.current?.(v)}>{label}</Chip>)}</div>
      <h2 className="mb-2 mt-5 font-display text-lg font-bold">Level</h2>
      <div className="flex flex-wrap gap-2">{LEVELS.map(l => <Chip key={l} tone="sun" on={l === level} onClick={() => { setLevel(l); deal(l) }}>{l}</Chip>)}<Chip on={false} onClick={() => deal()}>New code</Chip></div>
    </div>
  )
}

function Game({ look, board: b, jump, onNext }: { look: Look; board: Board; jump: RefObject<((j: Jump) => void) | null>; onNext: () => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', n = b.fams.length
  const show = useRef<OwlShow | null>(null), cv = useShow(show)
  const [dial, setDial] = useState([1, 2, 3])
  const [asked, setAsked] = useState<Asked[]>([])
  const [struck, setStruck] = useState<ReadonlySet<string>>(() => new Set())
  const [msg, setMsg] = useState('')
  const [open, setOpen] = useState<'no' | 'opening' | 'yes'>('no')
  // Every question counts the moment it is asked. The page shows its answer when the owl has given it.
  const sent = useRef<Asked[]>([]), shown = useRef<Asked[]>([]), tell = useRef<(e: Tell) => void>(() => {})
  const spots = useMemo(() => OwlShow.spots(look, n), [look, n])
  const now = (d: readonly number[]) => d.reduce((a, v) => a * 5 + v - 1, 0)
  const said = (code: number, j: number) => shown.current.find(a => a.code === code && a.owl === j)
  const marks = () => { const s = show.current; if (s) s.marks = b.fams.map((_, j) => said(s.now(), j)?.yes ?? null) }

  useEffect(() => {
    tell.current = e => {
      play(e, look)
      if (e.k === 'value') { setDial([...show.current!.value]); marks() }
      else if (e.k === 'answer') {
        const a = { owl: e.j, code: e.code, yes: e.yes }, name = OWLS[e.j].name, code = digits(e.code).join(' ')
        shown.current = [...shown.current, a]; setAsked(shown.current); marks()
        setMsg(e.yes ? `${name} says yes: ${code} fits ${name}'s secret rule.` : `${name} says no: ${code} breaks ${name}'s secret rule.`)
      } else if (e.k === 'done') setOpen('yes')
    }
  })
  useEffect(() => {
    const s = new OwlShow({ look, fams: b.fams, dial: [1, 2, 3], calm, dark, make: makeCanvas, tell: e => tell.current(e) })
    show.current = s
    return () => { if (show.current === s) show.current = null }
    // One show per board. The theme and the motion setting are handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, b])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])

  const ask = (j: number) => {
    const s = show.current
    if (!s || s.state !== 'play') return
    const code = s.now(), prev = sent.current.find(a => a.code === code && a.owl === j)
    s.nudge = null
    if (prev) { if (said(code, j)) { s.again(j); setMsg(`${OWLS[j].name} already answered ${digits(code).join(' ')}: ${prev.yes ? 'yes' : 'no'}.`) } return }
    const yes = answer(b.fams[j], b.truth[j], code)
    sent.current.push({ owl: j, code, yes }); s.ask(j, yes)
  }
  const guess = () => {
    const s = show.current
    if (!s || s.state !== 'play') return
    const code = s.now()
    if (code === b.secret) { setOpen('opening'); setMsg(`${digits(code).join(' ')} is the code!`); s.guess(null); return }
    const j = whoSaysNo(b, code)
    setMsg(`Not ${digits(code).join(' ')}: ${OWLS[j].name}'s rule says no.`); s.guess(j)
  }
  useEffect(() => {
    jump.current = j => {
      const s = show.current
      if (!s || s.state !== 'play') { onNext(); return }
      if (j === 'yes' || j === 'no') {
        // An owl and a code it hasn't been asked about, with that answer.
        for (let k = 0; k < 400; k++) { const o = Math.floor(Math.random() * n), code = Math.floor(Math.random() * 125); if (answer(b.fams[o], b.truth[o], code) === (j === 'yes') && !sent.current.some(a => a.code === code && a.owl === o)) { s.dial(digits(code)); window.setTimeout(() => ask(o), 450); return } }
      } else if (j === 'many') b.fams.forEach((_, o) => ask(o))
      else if (j === 'again') { const a = shown.current.at(-1); if (a) { s.dial(digits(a.code)); window.setTimeout(() => ask(a.owl), 450) } else { ask(0); window.setTimeout(() => ask(0), 1700) } }
      else if (j === 'wrong') { if (s.now() === b.secret) s.turn(0, 1); guess() }
      else if (j === 'open') { s.dial(digits(b.secret)); window.setTimeout(guess, 650) }
      else if (j === 'wave') s.hello(Math.floor(Math.random() * n))
      else setMsg('Wait twelve seconds without touching anything, and one of them nods off.')
    }
  })

  const root = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const on = (e.target as Element).closest?.('button, input, textarea, [role=spinbutton]')
      if (/^Arrow/.test(e.key)) {
        // Left and right pick a dial, up and down turn it.
        const all = [...(root.current?.querySelectorAll<HTMLElement>('[role=spinbutton]') ?? [])], at = all.indexOf(on as HTMLElement)
        if (on && at < 0) return
        e.preventDefault()
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') all[at < 0 ? 0 : (at + (e.key === 'ArrowRight' ? 1 : 2)) % 3]?.focus()
        else if (at < 0) { all[0]?.focus(); show.current?.turn(0, e.key === 'ArrowUp' ? 1 : -1) }
      } else if (/^[1-6]$/.test(e.key) && +e.key <= n && on?.tagName !== 'INPUT') ask(+e.key - 1)
      else if (e.key === 'Enter' && on?.tagName !== 'BUTTON') { if (open === 'yes') onNext(); else guess() }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const live = open === 'no', code = now(dial)
  return (<div ref={root}>
    <div className="relative mx-auto w-full max-w-[430px] select-none">
      <canvas ref={cv} role="img" onClick={() => show.current?.hasten()} aria-label={`${n} owls on a branch over a lock that reads ${dial.join(' ')}${open === 'no' ? '' : ', open'}`}
        className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: '1' }} />
      {live && <>
        {spots.owls.map((at, j) => <button key={j} type="button" aria-label={`Ask ${OWLS[j].name} about ${dial.join(' ')}`} onClick={() => ask(j)} className="absolute rounded-2xl" style={at} />)}
        {spots.dials.map((at, i) => <Dial key={i} i={i} value={dial[i]} at={at} show={show} />)}
        <button type="button" aria-label={`Pull the handle to try ${dial.join(' ')}`} onClick={guess} className="absolute rounded-2xl" style={spots.handle} />
      </>}
    </div>
    <p className="mt-3 min-h-11 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold" aria-live="polite">{msg || 'Roll the dials, then tap an owl. It nods if your code fits its secret rule.'}</p>
    <div className="mt-2">{live ? <Btn tone="mint" silent className="w-full" onClick={guess}>Try {dial.join(' ')}</Btn> : <Btn className="w-full" onClick={onNext}>Next code</Btn>}</div>
    <ul className="mt-3 grid gap-1.5">
      {b.fams.map((f, j) => {
        const a = asked.find(x => x.code === code && x.owl === j)
        return (
          <li key={j} className="flex items-center gap-2 rounded-2xl bg-card py-1.5 pl-2.5 pr-1.5 shadow-[0_3px_0_var(--color-side)]">
            <span className="w-14 shrink-0 font-display text-sm font-bold leading-tight"><i className="mr-1 inline-block size-2.5 rounded-full" style={{ background: OWLS[j].col }} />{OWLS[j].name}</span>
            <span className="flex min-w-0 flex-1 flex-wrap gap-1">{FAMILIES[f].rules.map((rule, k) => {
              const key = `${j}:${k}`, x = struck.has(key)
              return <button key={k} type="button" aria-pressed={x} aria-label={`${rule}${x ? ', crossed out' : ''}`} onClick={() => setStruck(s => { const q = new Set(s); if (!q.delete(key)) q.add(key); return q })} className={`min-h-8 rounded-full bg-soft px-2 font-display text-[12.5px] font-semibold ${x ? 'line-through opacity-40' : ''}`}>{rule}</button>
            })}</span>
            <button type="button" disabled={!live} onClick={() => ask(j)} aria-label={a ? `${OWLS[j].name} said ${a.yes ? 'yes' : 'no'} to ${dial.join(' ')}` : `Ask ${OWLS[j].name} about ${dial.join(' ')}`} className="min-h-9 w-14 shrink-0 rounded-xl bg-soft font-display text-sm font-bold" style={a ? { color: a.yes ? GRN : RED } : undefined}>{a ? (a.yes ? 'Yes ✓' : 'No ✗') : 'Ask'}</button>
          </li>
        )
      })}
    </ul>
    <p className="mt-3 text-center text-sm font-bold text-muted">Asked {asked.length} · par {b.par}</p>
  </div>)
}

/** A dial's touch area: swipe it, tap it (its lower part and middle go one on, its upper part one back), or use the arrow keys. */
function Dial({ i, value, at, show }: { i: number; value: number; at: CSSProperties; show: RefObject<OwlShow | null> }) {
  const p = useRef<{ y: number; moved: boolean; last: number; t: number; v: number } | null>(null)
  const scale = (el: Element) => W / (el.parentElement?.clientWidth || W)
  const move = (e: Press<HTMLDivElement>) => {
    const q = p.current
    if (!q) return
    const k = scale(e.currentTarget), dy = (e.clientY - q.y) * k
    if (!q.moved) { if (Math.abs(dy) < 5) return; q.moved = true; show.current?.hold(i) }
    const dt = Math.max(1, e.timeStamp - q.t) / 1000
    q.v = q.v * 0.4 + (((e.clientY - q.last) * k) / dt) * 0.6; q.last = e.clientY; q.t = e.timeStamp
    show.current?.drag(i, dy, q.v)
  }
  const up = (e: Press<HTMLDivElement>, tap: boolean) => {
    const q = p.current
    p.current = null
    if (!q) return
    // A finger that stopped before it let go throws nothing.
    if (q.moved) { if (e.timeStamp - q.t > 90) show.current?.drag(i, (e.clientY - q.y) * scale(e.currentTarget), 0); show.current?.drop(i); return }
    if (tap) { const r = e.currentTarget.getBoundingClientRect(); show.current?.turn(i, (e.clientY - r.top) / r.height < 0.3 ? -1 : 1) }
  }
  const key = (e: Key) => { const step = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0; if (step) { e.preventDefault(); show.current?.turn(i, step) } }
  return <div role="spinbutton" tabIndex={0} aria-label={`Dial ${DIALS[i]}`} aria-valuemin={1} aria-valuemax={5} aria-valuenow={value} className="absolute cursor-grab rounded-xl active:cursor-grabbing" style={{ ...at, touchAction: 'none' }} onKeyDown={key}
    onPointerDown={e => { if (p.current) return; e.currentTarget.setPointerCapture(e.pointerId); p.current = { y: e.clientY, moved: false, last: e.clientY, t: e.timeStamp, v: 0 } }} onPointerMove={move} onPointerUp={e => up(e, true)} onPointerCancel={e => up(e, false)} />
}
