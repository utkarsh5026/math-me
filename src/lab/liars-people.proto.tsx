import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Choice } from '../components/LiarsPieces'
import Mascot, { usePi } from '../components/Mascot'
import { makeCanvas, mayPlay, useShow } from '../components/show/stage'
import { useTilt } from '../components/show/tilt'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { hiss, tone } from '../lib/audio'
import {
  begin, clueText, colName, generate, judge, learn, LEVELS, lineFor, NAMES, PROVE_LINE, proven, refs, rowName, starsFor, truthText, unmarked, WRONG_LINE,
  type Board, type Clue, type Know, type Level,
} from '../lib/liars'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'
import { drawPerson, PEOPLE, REST } from './liars-cast'
import { LiarsShow, type Tell } from './liars-show'
import type { Look } from './liars-stage'

/** Lab: Liars with twenty different people who fidget while you think, in three places. Real boards and rules; nothing here is saved. Delete it once one is built. */

const LOOKS: Record<Look, { name: string; says: string }> = {
  gallery: { name: 'Gallery', says: 'Your note as written: portraits that are alive. They lean out past their frames, and caught liars slide down out of theirs.' },
  house: { name: 'House', says: 'Everyone is somebody’s neighbour. They whisper from window to window, and a caught liar pulls the blind down.' },
  photo: { name: 'Class photo', says: 'Everyone waits for the photo to be taken. No frames, so they stand close. The last mark takes the picture.' },
}

/** New sounds, proposed. The chime, the sly note, the hum and the babble are Liars' own. */
function play(e: Tell, n = 0) {
  if (e === 'halo' || e === 'horns') buzz(12)
  if (!getData().sound || !mayPlay()) return
  const psst = (at: number, v: number) => hiss(at, 0.07, v, 5200, 2600)
  if (e === 'halo') { sfx.liarsHalo(n); tone(2093, 0.24, 0.7, 'sine', 0.035); tone(2637, 0.24, 0.5, 'sine', 0.018) }
  else if (e === 'horns') { sfx.liarsSly(n); hiss(0.24, 0.16, 0.03, 1800, 500) }
  else if (e === 'whisper') [0, 0.13, 0.21, 0.38, 0.5].forEach((at, k) => psst(at, k % 2 ? 0.01 : 0.016))
  else if (e === 'yawn') tone(330 + (n % 5) * 25, 0, 0.7, 'sine', 0.018, 190 + (n % 5) * 12)
  else if (e === 'sneeze') { tone(520, 0, 0.09, 'triangle', 0.04, 760); hiss(0.08, 0.14, 0.05, 4200, 1200) }
  else if (e === 'look') tone(740, 0, 0.09, 'sine', 0.05, 990)
  else if (e === 'lean') tone(300, 0.3, 0.16, 'triangle', 0.03, 380)
  else if (e === 'prove') sfx.liarsHmm()
  else if (e === 'nope') { sfx.wrong(); buzz() }
  else if (e === 'slide') tone(620 - n * 24, 0, 0.24, 'triangle', 0.06, 190)
  else if (e === 'card') sfx.liarsFlick()
  else if (e === 'flash') { hiss(0, 0.03, 0.09, 6000, 2500); hiss(0.05, 0.3, 0.02, 5000, 1500) }
  // The room says "ahh": a chord of soft voices, wider the better it went.
  else if (e === 'ahh') [262, 330, 392, ...(n > 1 ? [523] : []), ...(n > 2 ? [659, 784] : [])].forEach((f, k) => { tone(f, k * 0.03, n > 2 ? 1.5 : 0.9, 'triangle', 0.05, f * 0.985); tone(f * 2, k * 0.03, 0.5, 'sine', 0.012) })
}

/** A clue in a few letters, for the card its speaker holds up at the end. */
function short(cl: Clue, s: number): string {
  const n = (t: number) => (t === s ? 'me' : NAMES[t])
  switch (cl.k) {
    case 'is': return `${n(cl.t)}: ${cl.liar ? 'liar' : 'honest'}`
    case 'same': return `${n(cl.a)} ${cl.same ? '=' : '≠'} ${n(cl.b)}`
    case 'nb': return `by ${n(cl.t)}: ${cl.n}`
    case 'odd': return `by ${n(cl.t)}: odd`
    case 'row': return `${rowName(cl.r)}: ${cl.n}`
    case 'col': return `${colName(cl.c).replace('column', 'col')}: ${cl.n}`
  }
}

/** Somebody's face beside their clue. */
function Mini({ i, mark, night }: { i: number; mark: number; night: boolean }) {
  const cv = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = cv.current?.getContext('2d')
    if (!c) return
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 96, 96); c.scale(1.45, 1.45); c.translate(33, 38)
    c.beginPath(); c.roundRect(-33, -38, 66, 66, 16); c.clip()
    drawPerson(c, i, { ...REST, smile: mark === 0 ? 0.8 : 0.5 }, { mark, k: 1 })
  }, [i, mark, night])
  return <canvas ref={cv} width={96} height={96} aria-hidden="true" className="size-12 shrink-0" />
}

type Say = { cell: number; kind: 'honest' | 'liar' | 'unproven' | 'wrong' | 'clue'; text: string; n: number }
interface Game { b: Board; know: Know; order: number[]; wrong: number; run: number; key: number }
let deals = 0
const game = (b: Board): Game => ({ b, know: begin(b), order: [b.start], wrong: 0, run: 0, key: ++deals })

export default function LiarsPeople() {
  const calm = !!useReducedMotion(), night = useTheme() === 'dark'
  const [look, setLook] = useState<Look>('gallery'), [level, setLevel] = useState<Level>('Easy'), [lots, setLots] = useState(true)
  const [g, setG] = useState(() => game(generate('Easy'))), [sel, setSel] = useState<number | null>(null), [say, setSay] = useState<Say | null>(null)
  const [msg, setMsg] = useState(''), [phase, setPhase] = useState<'play' | 'ending' | 'done'>('play'), [shown, setShown] = useState<number | null>(null)
  const [pi, react] = usePi('focus')
  const now = useRef({ g, phase }); now.current = { g, phase }
  const show = useRef<LiarsShow | null>(null), cv = useShow(show), timers = useRef<number[]>([]), quick = useRef(false), said = useRef(0), pointing = useRef(0)
  const { b, know } = g, spots = useMemo(() => LiarsShow.spots(look, b.rows, b.cols), [look, b.rows, b.cols])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const hold = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => hold, [])
  const tilt = useTilt(at => { if (show.current) show.current.tilt = at }, calm)

  // A new board or place is a new show. It gets the marks the player has made, and never the answer.
  useEffect(() => {
    const { g: x } = now.current
    const s = new LiarsShow({ look, rows: x.b.rows, cols: x.b.cols, marks: x.know.marks, night, calm, quick: quick.current, busy: lots ? 1 : 0.35, make: makeCanvas, tell: play })
    quick.current = false; show.current = s; setSel(null); setSay(null); setShown(null)
    if (unmarked(x.know) === 0) setPhase('done')
    return () => { if (show.current === s) show.current = null }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, g.key, calm])
  // The names are painted, so they wait for their letters.
  useEffect(() => { void document.fonts?.ready.then(() => show.current?.relabel()) }, [])
  useEffect(() => { if (show.current) { show.current.night = night; show.current.busy = lots ? 1 : 0.35 } }, [night, lots])
  useEffect(() => { if (!say) return; const t = setTimeout(() => setSay(s => (s === say ? null : s)), say.kind === 'clue' ? 3200 : 1700); return () => clearTimeout(t) }, [say])

  const start = (x: Game, fast = false) => { hold(); quick.current = fast; now.current = { g: x, phase: 'play' }; setPhase('play'); setG(x); setMsg('') }
  const fresh = (l: Level) => { setLevel(l); start(game(generate(l))) }
  const speak = (cell: number, kind: Say['kind'], text: string) => {
    setSay({ cell, kind, text, n: ++said.current })
    if (mayPlay()) later(() => sfx.liarsBabble(cell, kind === 'liar', text.split(' ').length + 1), kind === 'honest' || kind === 'liar' ? 420 : 160)
  }
  const pick = (i: number | null) => { setSel(i); show.current?.choose(i) }
  /** Points at a clue that is showing: everyone it speaks of looks up. With `ms`, only for that long. */
  const point = (i: number | null, ms = 0) => {
    clearTimeout(pointing.current); setShown(i)
    const { g: x } = now.current
    show.current?.point(i === null ? null : refs(x.b, x.b.clues[i]), i ?? -1)
    if (ms) pointing.current = window.setTimeout(() => point(null), ms)
  }
  const mark = (cell: number, liar: boolean) => {
    const { g: x, phase: p } = now.current
    pick(null); point(null)
    if (p !== 'play' || x.know.marks[cell] !== -1) return
    const v = judge(x.know, cell, liar), name = NAMES[cell]
    if (v === 'unproven') { show.current?.unproven(cell); react('shrug'); speak(cell, 'unproven', PROVE_LINE); setMsg(`Not proven yet. No clue showing settles ${name} so far.`); return }
    if (v === 'wrong') { show.current?.wrong(cell); react('oops'); speak(cell, 'wrong', WRONG_LINE); const n = { ...x, wrong: x.wrong + 1, run: 0 }; now.current.g = n; setG(n); setMsg(`That clashes with the clues. Read what they say about ${name} again.`); return }
    const n = { ...x, know: learn(x.b, x.know, cell, liar), order: [...x.order, cell], run: x.run + 1 }
    now.current = { g: n, phase: p }; setG(n)
    show.current?.right(cell, liar ? 1 : 0, n.run); react(n.run >= 3 ? 'cheer' : 'correct')
    speak(cell, liar ? 'liar' : 'honest', lineFor(liar, x.order.length - 1))
    setMsg(liar ? `${name} is a liar, so ${name}'s clue is false. Flip it.` : `${name} is honest, so ${name}'s clue is true.`)
    if (unmarked(n.know)) return
    const stars = starsFor(n.wrong)
    now.current.phase = 'ending'; setPhase('ending')
    later(() => { setSay(null); const end = show.current?.solve(n.order, x.b.clues.map((c, i) => short(c, i)), stars) ?? 0; later(() => { react('party'); setPhase('done') }, (end + 0.9) * 1000) }, 900)
  }
  const tap = (i: number) => {
    const { g: x, phase: p } = now.current
    if (p !== 'play') { show.current?.rush(); return }
    if (x.know.marks[i] === -1) { sfx.tap(); point(null); setSay(null); pick(sel === i ? null : i); return }
    // Somebody already found says their clue again, and whoever it speaks of looks up.
    pick(null); point(i, 3200); speak(i, 'clue', clueText(x.b, x.b.clues[i], i))
  }
  const sure = () => { const { g: x } = now.current, p = proven(x.know); return [...p.keys()].filter(i => x.know.marks[i] === -1 && p[i] !== -1).map(i => [i, p[i] === 1] as const) }
  const next = () => { const s = sure()[0]; if (s) mark(...s) }
  const almost = () => {
    let x = game(generate(level))
    while (unmarked(x.know) > 1) { const p = proven(x.know), i = p.findIndex((v, k) => v !== -1 && x.know.marks[k] === -1); x = { ...x, know: learn(x.b, x.know, i, p[i] === 1), order: [...x.order, i], run: x.run + 1 } }
    start({ ...x, key: ++deals }, true)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (sel === null || e.metaKey || e.ctrlKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'h') mark(sel, false); else if (k === 'l') mark(sel, true); else if (k === 'escape') pick(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const playing = phase === 'play', bubble = say && spots.at[say.cell]
  const word = (i: number) => (know.marks[i] === 0 ? 'honest' : know.marks[i] === 1 ? 'liar' : 'not marked')
  const jumps: [string, () => void, boolean?][] = [
    ['Next right mark', next, !playing], ['Five in a row', () => [0, 1, 2, 3, 4].forEach(k => later(next, k * 1000)), !playing],
    ['Prove it!', () => { const s = new Set(sure().map(([i]) => i)), i = [...know.marks.keys()].find(k => know.marks[k] === -1 && !s.has(k)); if (i === undefined) setMsg('Everyone left is proven already. Try a new board.'); else mark(i, true) }, !playing],
    ['A wrong mark', () => { const s = sure()[0]; if (s) mark(s[0], !s[1]) }, !playing], ['One left to find', almost], ['Solve it', () => { for (let k = sure()[0]; k && now.current.phase === 'play'; k = sure()[0]) mark(...k) }, !playing],
  ]
  const bg = say?.kind === 'wrong' ? 'bg-coral text-white' : say?.kind === 'liar' ? 'bg-coral-l text-ink' : say?.kind === 'honest' ? 'bg-mint-l text-ink' : 'bg-card text-ink'
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Liars, with people" sub="Twenty different people, bored of waiting. Three places to try." back="/lab" />
      <div className="grid gap-3">
        <Segmented value={look} onChange={v => { hold(); setPhase('play'); setLook(v) }} options={(Object.keys(LOOKS) as Look[]).map(v => ({ v, label: LOOKS[v].name }))} />
        <p className="text-center text-sm font-bold text-muted">{LOOKS[look].says}</p>
        <Segmented value={level} onChange={fresh} options={LEVELS.map(v => ({ v, label: v }))} />
        <div className="relative mx-auto w-full max-w-[min(430px,64svh)] select-none">
          <canvas ref={cv} role="img" aria-label={`${b.rows} rows of ${b.cols} people, ${unmarked(know)} still to find`} className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: spots.ratio }} />
          <div className="absolute inset-0" onPointerMove={e => { if (e.pointerType === 'mouse' && show.current && !calm) { const r = e.currentTarget.getBoundingClientRect(); show.current.tilt = { x: ((e.clientX - r.left) / r.width) * 2 - 1, y: ((e.clientY - r.top) / r.height) * 2 - 1 } } }} onPointerLeave={() => { if (show.current && !tilt.on) show.current.tilt = null }}>
            {spots.at.map((at, i) => (
              <button key={`${g.key}-${i}`} type="button" className="absolute rounded-2xl" style={at.box} onClick={() => tap(i)} aria-pressed={sel === i}
                aria-label={`${NAMES[i]}, ${PEOPLE[i].says}, row ${Math.floor(i / b.cols) + 1}, column ${'ABCDE'[i % b.cols]}, ${word(i)}`}
                onPointerEnter={e => { if (e.pointerType === 'mouse') show.current?.aim(i) }} onPointerLeave={() => show.current?.aim(null)}
                onFocus={e => { if (e.currentTarget.matches(':focus-visible')) show.current?.aim(i) }} onBlur={() => show.current?.aim(null)} />
            ))}
          </div>
          {sel !== null && <div className="absolute z-20 h-0 w-0" style={{ left: `${Math.min(83, Math.max(17, spots.at[sel].head.x))}%`, top: spots.at[sel].head.foot }}><Choice open onPick={liar => mark(sel, liar)} still={calm} /></div>}
          {say && bubble && (
            <div key={say.n} role="status" className="pointer-events-none absolute z-30 flex w-44 -translate-y-full justify-center" style={{ left: `calc(${Math.min(76, Math.max(24, bubble.head.x))}% - 88px)`, top: bubble.head.top }}>
              <span className={`rounded-2xl px-3 py-1.5 text-center font-display text-sm font-bold leading-tight shadow-[0_3px_0_var(--color-side)] ${bg}`}>{say.text}</span>
            </div>
          )}
          {tilt.can && <button type="button" onClick={() => void tilt.toggle()} className="absolute -bottom-2.5 right-2 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</button>}
        </div>
        <div className="mt-2 flex items-center gap-3">
          <Mascot {...pi} size={52} />
          <p aria-live="polite" className="min-h-12 flex-1 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold">{phase === 'done' ? 'Everyone found!' : msg || `${NAMES[b.start]} is honest, so ${NAMES[b.start]}'s clue is true. Who does it prove?`}</p>
        </div>
        <Btn className="text-base" onClick={() => fresh(level)}>{phase === 'done' ? 'Next board' : 'New board'}</Btn>
        <h2 className="mt-1 font-display text-lg font-bold">What they say</h2>
        <p className="-mt-2 text-sm font-semibold text-muted">Tap a clue, or someone already found, to see who it’s about.</p>
        <div className="grid gap-2">
          {[...g.order].reverse().map(i => { const liar = know.marks[i] === 1; return (
            <button key={i} type="button" aria-pressed={shown === i} onClick={() => { if (playing) point(shown === i ? null : i, 3200) }}
              onPointerEnter={e => { if (e.pointerType === 'mouse' && playing) point(i) }} onPointerLeave={e => { if (e.pointerType === 'mouse') point(null) }}
              onFocus={e => { if (playing && e.currentTarget.matches(':focus-visible')) point(i) }} onBlur={() => point(null)}
              className={`flex items-center gap-2 rounded-2xl py-1.5 pl-1.5 pr-3 text-left text-sm font-bold ${liar ? 'bg-coral-l' : 'bg-card'}`} style={{ boxShadow: `0 3px 0 ${liar ? '#ff6b6b' : 'var(--color-side)'}`, outline: shown === i ? '3px solid #7b61ff' : undefined }}>
              <Mini i={i} mark={know.marks[i]} night={night} />
              <span><span className="font-display">{NAMES[i]}:</span> “{clueText(b, b.clues[i], i)}”{liar && <span className="ml-1.5 rounded-full bg-coral px-1.5 py-0.5 text-[10px] font-extrabold text-white">FALSE</span>}
                {liar && level === 'Learn' && <span className="mt-0.5 block text-xs text-muted">So really: {truthText(b, b.clues[i])}</span>}</span>
            </button>) })}
        </div>
        <Card className="grid gap-3">
          <p className="font-display font-bold">Jump to a moment</p>
          <div className="grid grid-cols-2 gap-2">{jumps.map(([name, go, off]) => <Btn key={name} tone="lilac" depth={4} className="px-2 py-2.5 text-sm" disabled={off} onClick={go}>{name}</Btn>)}</div>
          <Btn tone="white" depth={4} className="px-2 py-2.5 text-sm" aria-pressed={lots} onClick={() => setLots(v => !v)}>{lots ? 'They fidget: a lot' : 'They fidget: a little'}</Btn>
          <p className="text-sm font-semibold text-muted">What they do while they wait is dealt by dice that are never told who lies, or who has been marked. A test plays the same board with everyone’s kind swapped and checks that nobody behaves differently.</p>
        </Card>
      </div>
    </div>
  )
}
