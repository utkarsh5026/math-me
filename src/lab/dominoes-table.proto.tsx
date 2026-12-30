import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import { Tally } from '../components/DominoesPieces'
import { mayPlay, useShow } from '../components/show/stage'
import { deal, judge, LEVELS, missWords, proofWords, squares, tiling, type Deal, type Level, type Verdict } from '../lib/dominoes'
import { fromRows } from '../lib/dominoesHowto'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'
import { DominoTable, type Look, type Tell } from './dominoTable'

/** Lab: three looks for Dominoes, playable on its real rules. Nothing here is saved. Delete it once one is built. */
const LOOKS: Record<Look, { name: string; says: string }> = {
  table: { name: 'Table', says: 'The plan as written. You stand a domino up and push it over. Cover the tray and they line up in it and fall, each knocked by the one before, onto a bell.' },
  flat: { name: 'Flat, then fall', says: 'The small version. You lay dominoes from straight above, as today. Only the end leaves the board: the camera dips and the chain runs.' },
  run: { name: 'Big run', says: 'Like Table, but your dominoes join a line that grows with every board you cover, and the camera rides along behind the fall.' },
}

// ---------- sounds, proposed ----------
let ac: AudioContext | null = null
function tone(f: number, at: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  const c = (ac ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
let lastTip = 0
function play(e: Tell) {
  const on = getData().sound && mayPlay()
  switch (e.k) {
    case 'stand': if (on) { tone(900, 0, 0.03, 'triangle', 0.09); tone(300, 0.01, 0.06, 'sine', 0.1) } buzz(6); break
    case 'swing': if (on) tone(420, 0, 0.07, 'sine', 0.05, 560); break
    case 'block': if (on) { tone(210, 0, 0.07, 'triangle', 0.13, 150); tone(180, 0.09, 0.06, 'triangle', 0.09, 130) } buzz(18); break
    case 'hole': if (on) tone(240, 0, 0.16, 'sine', 0.1, 110); break
    case 'lay': sfx.dominoPlace(e.n); buzz(12); break
    case 'lift': sfx.dominoLift(); break
    case 'stuck': case 'left': sfx.dominoStuck(); buzz(20); break
    case 'mark': sfx.dominoMark(e.n); break
    case 'wake': if (on) [523, 659, 784].forEach((f, i) => tone(f, i * 0.05, 0.12, 'triangle', 0.08)); break
    case 'up': if (on) tone(620 * 1.03 ** e.n, 0, 0.035, 'triangle', 0.07); break
    case 'tip': { const now = performance.now(); if (now - lastTip < 45) break; lastTip = now; sfx.dominoTip((e.n / e.of) * 14); buzz(5); break }
    case 'bell': if (on) [[1568, 0.16], [3136, 0.07], [4390, 0.035]].forEach(([f, v]) => tone(f, 0, 1.3, 'sine', v)); buzz(60); break
    case 'stopped': if (on) { tone(330, 0.2, 0.2, 'triangle', 0.09, 300); tone(247, 0.45, 0.35, 'triangle', 0.09, 220) } break
    case 'paint': sfx.dominoPaint(); break
    case 'count': sfx.dominoCount(e.n, e.over); break
    case 'pair': sfx.dominoPair(e.n); break
    case 'verdict': if (e.proves) { sfx.proved(); buzz(40) } else sfx.wrong(); break
  }
}

const TEE: Deal['board'] = fromRows(['#.#.', '....', '..#.', '...#'])
const deals = (l: Level, can: boolean) => { for (;;) { const d = deal(l); if (!!d.tiling === can) return d } }

function Play({ look, level }: { look: Look; level: Level }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const show = useRef<DominoTable | null>(null), cv = useShow(show)
  const [, tick] = useState(0), [say, setSay] = useState<string | null>(null), [verdict, setVerdict] = useState<Verdict | null>(null), [count, setCount] = useState(0)
  const line = useRef(0), calmNow = useRef(calm), darkNow = useRef(dark)
  const now = useRef<Deal | null>(null)

  const start = (d: Deal, before = line.current) => {
    now.current = d; line.current = before; setSay(null); setVerdict(null); setCount(0)
    const s = new DominoTable(d.board, look, look === 'run' ? before : 0, e => {
      play(e)
      if (e.k === 'count') setCount(e.n)
      if (e.k === 'done') line.current = Math.min(48, line.current + s.tiles.length)
      if (e.k === 'verdict' && !e.proves) { setVerdict(v => { if (v) setSay(missWords(v)); return null }) }
      tick(x => x + 1)
    })
    s.calm = calmNow.current; s.dark = darkNow.current; show.current = s; tick(x => x + 1)
  }
  useEffect(() => { line.current = 0; start(deals(level, true)); return () => { show.current = null } }, [look, level]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { calmNow.current = calm; darkNow.current = dark; if (show.current) { show.current.calm = calm; show.current.dark = dark } }, [calm, dark])

  const s = show.current, at = (e: { clientX: number; clientY: number }) => { const r = cv.current!.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const }
  const check = () => { const v = judge(now.current!.board, show.current!.marked); if (!v) return; setVerdict(v); setCount(0); show.current!.prove(v) }
  // The jumps lay real dominoes, so what you see is what the game does.
  const cover = (leave: number, before?: number, out = false) => {
    const d = deals(level, true); start(d, before); const g = show.current!, all = tiling(d.board)!
    g.takeOut = out; all.slice(0, all.length - leave).forEach(([a, b], i) => setTimeout(() => { if (show.current === g) g.lay(a, b) }, 60 * i))
  }
  const jumps: [string, () => void][] = [
    ['Nearly covered', () => cover(1)], ['Cover it', () => cover(0)], ['Take one out', () => cover(0, undefined, true)],
    ['A lonely square', () => { start({ board: fromRows(['.#..', '....', '..#.', '....']), proof: null, tiling: null }); const g = show.current!; setTimeout(() => g.lay(4, 5), 300); setTimeout(() => g.lay(8, 9), 700) }],
    ['Prove it', () => { start({ board: TEE, proof: null, tiling: null }); const g = show.current!; setTimeout(() => { g.claim(); g.markAll(); tick(x => x + 1) }, 300); setTimeout(() => { if (show.current === g && g.state === 'mark') check() }, 1300) }],
    ...(look === 'run' ? [['After 3 boards', () => cover(0, 21)], ['After 7 boards', () => cover(0, 48)]] as [string, () => void][] : []),
  ]
  const state = s?.state ?? 'play', total = now.current ? squares(now.current.board).length : 0
  const msg = state === 'mark' ? 'Drag over the squares that can’t all be covered, then Check.' : verdict && state === 'show' ? 'Now we count.' : state === 'show' ? 'Covered! Tap to skip ahead.' : verdict ? `Proved! ${proofWords(verdict)}`
    : state === 'done' ? 'Every domino sits on one dark and one light square.' : say ?? (s?.stuckNow ? 'That square has no partner left. Tap a domino to lift it.' : 'Press a square and drag to the next one.')

  return <>
    <div className="mb-2 flex min-h-11 items-center justify-between gap-3 px-1">
      <p className="text-sm font-bold text-body" aria-live="polite">{msg}</p>
      {look === 'run' && <span className="shrink-0 text-sm font-extrabold text-muted">Line <b className="num font-display text-lg text-ink">{line.current}</b></span>}
      <span className="shrink-0 text-sm font-extrabold text-muted">Left <b className="num font-display text-lg text-ink">{total - (s?.covered ?? 0)}</b></span>
    </div>
    <canvas ref={cv} role="img" aria-label={`A tray with ${total - (s?.covered ?? 0)} squares left to cover.`} data-stage={look}
      className="mx-auto block w-full max-w-[min(440px,54svh)] cursor-pointer rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: '1000 / 1030', touchAction: 'none' }}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); show.current?.down(...at(e)); tick(x => x + 1) }}
      onPointerMove={e => show.current?.move(...at(e))} onPointerUp={() => { show.current?.up(); tick(x => x + 1) }} onPointerCancel={() => show.current?.up()} />
    <div className="mt-4 min-h-14">
      {state === 'play' && <div className="grid grid-cols-2 gap-3"><CantBtn onClick={() => { show.current?.claim(); tick(x => x + 1) }} /><Btn tone="white" depth={5} className="px-2 text-base" disabled={!s?.tiles.length} onClick={() => { show.current?.clear(); tick(x => x + 1) }}>Clear</Btn></div>}
      {state === 'mark' && <div className="grid grid-cols-3 gap-2">
        <Btn tone="white" depth={5} className="px-2 text-base" onClick={() => { show.current?.back(); tick(x => x + 1) }}>Back</Btn>
        <Btn tone="sky" depth={5} className="px-2 text-base" onClick={() => { show.current?.markAll(); tick(x => x + 1) }}>Whole board</Btn>
        <Btn tone="coral" depth={5} className="px-2 text-base" disabled={!s?.marked.size} onClick={check}>Check</Btn>
      </div>}
      {verdict && count > 0 && <Tally many={Math.min(count, verdict.many.length)} few={Math.min(count, verdict.few.length)} dark={verdict.dark} whole={verdict.many.length + verdict.few.length === total} />}
      {state === 'done' && <Btn tone="mint" className="mt-3 w-full" onClick={() => start(deal(level))}>Next board</Btn>}
    </div>
    <div className="mt-3 rounded-3xl bg-soft p-3">
      <p className="mb-2 text-xs font-extrabold tracking-widest text-muted">JUMP TO A MOMENT</p>
      <div className="flex flex-wrap gap-2">{jumps.map(([n, go]) => <button key={n} type="button" onClick={() => { cv.current?.scrollIntoView({ block: 'nearest' }); go() }} className="min-h-11 rounded-xl border-2 border-line bg-card px-3 font-display font-bold text-ink">{n}</button>)}</div>
      <p className="mt-3 text-sm font-semibold text-body">{LOOKS[look].says}</p>
    </div>
  </>
}

export default function DominoesTable() {
  useImmersive(true)
  const [look, setLook] = useState<Look>('table'), [level, setLevel] = useState<Level>('Learn')
  return <div className="mx-auto max-w-md select-none">
    <PageTitle title="Dominoes: pick a look" back="/lab" />
    <div className="mb-2"><Segmented value={look} onChange={setLook} options={(Object.keys(LOOKS) as Look[]).map(v => ({ v, label: LOOKS[v].name }))} /></div>
    <div className="mb-2"><Segmented value={level} onChange={setLevel} options={LEVELS.map(v => ({ v, label: v }))} /></div>
    <Play look={look} level={level} />
  </div>
}
