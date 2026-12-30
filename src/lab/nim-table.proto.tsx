import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { makeCanvas, mayPlay, useShow } from '../components/show/stage'
import { deal, heapOf, isCold, isEmpty, LEVEL, LEVELS, piMove, type Level } from '../lib/nim'
import { useImmersive } from '../lib/immersive'
import { buzz } from '../lib/sound'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'
import { ClawMachine, H, SameTable, TwoTeams, W, type NimShow, type Tell } from './nimTable'

/** Lab: three looks for Nim, playable on its real rules. Nothing here is saved. Delete it once one is built. */

type LookId = 'table' | 'claw' | 'teams'
type Make = ConstructorParameters<typeof SameTable>
const LOOKS: Record<LookId, { name: string; make: (...a: Make) => NimShow; says: string }> = {
  table: { name: 'Same table', make: (...a) => new SameTable(...a), says: 'The note as you wrote it: Pi across from you, a paw that reaches over, and the winner eats the last sweet.' },
  claw: { name: 'Claw machine', make: (...a) => new ClawMachine(...a), says: 'A claw each. It can only lift off the top, so the picture explains the rule. A move takes longer.' },
  teams: { name: 'Two teams', make: (...a) => new TwoTeams(...a), says: 'Nobody is eaten. The sweets you take run over to your side, and the last one gets thrown in the air.' },
}

// ---------- sounds, proposed ----------
let ac: AudioContext | null = null
const ctx = () => (ac ??= new AudioContext())
function tone(f: number, at: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  const c = ctx(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
function hiss(at: number, dur: number, vol: number, from: number, to: number) {
  const c = ctx(), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + at
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.value = vol
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}
function play(look: LookId, e: Tell, won: boolean) {
  const feel: Partial<Record<Tell['k'], number>> = { land: 8, bite: 35, grab: 20, wait: 15, bump: 12, toss: 20, flop: 60 }
  if (feel[e.k]) buzz(feel[e.k])
  if (!getData().sound || !mayPlay()) return
  switch (e.k) {
    // The same squeak whichever sweet you point at: it must not say whether the move is good.
    case 'hug': tone(1250, 0, 0.07, 'sine', 0.03, 1700); break
    case 'land': { const up = 1 + (e.i % 5) * 0.05, f = e.who === 'you' ? 1500 : 1050; hiss(0, 0.02, 0.1, 6000, 2000); tone(f * up, 0, 0.05, 'triangle', 0.09); if (look === 'teams') tone(620 * up, 0, 0.09, 'sine', 0.06, 940 * up); break }
    case 'gulp': tone(520, 0, 0.13, 'sine', 0.12, 330); tone(360, 0.13, 0.12, 'sine', 0.1, 480); break
    case 'reach': if (look === 'claw') [0, 0.06, 0.12].forEach(t => tone(420, t, 0.03, 'square', 0.02)); else tone(420, 0, 0.16, 'sine', 0.05, 560); break
    case 'grab': tone(900, 0, 0.05, 'square', 0.03); tone(360, 0.01, 0.1, 'triangle', 0.14, 200); hiss(0, 0.05, 0.12, 4000, 700); break
    case 'quiet': tone(330, 0, 0.7, 'sine', 0.05, 247); break
    case 'last': tone(784, 0, 0.5, 'triangle', 0.08); break
    case 'pop': hiss(0, 0.09, 0.14, 7000, 2500); tone(700, 0.02, 0.07, 'sine', 0.1, 1300); break
    case 'bite': hiss(0, 0.08, 0.26, 3200, 500); tone(330, 0, 0.06, 'triangle', 0.12, 170); break
    case 'toss': tone(440, 0, 0.18, 'sine', 0.1, 880); break
    case 'flop': tone(320, 0, 0.16, 'triangle', 0.12, 130); hiss(0, 0.07, 0.08, 1400, 300); break
    case 'wait': tone(392, 0, 0.07, 'triangle', 0.08); tone(330, 0.1, 0.09, 'triangle', 0.08); break
    case 'bump': tone(240, 0, 0.07, 'triangle', 0.09, 170); break
    case 'done': (won ? [523, 659, 784, 1047] : [494, 392, 330]).forEach((f, i) => tone(f, i * (won ? 0.08 : 0.16), won && i === 3 ? 0.5 : 0.22, 'triangle', 0.11)); break
  }
}

// ---------- the duel ----------
type Phase = 'ask' | 'you' | 'pi' | 'won' | 'lost'
function Duel({ look, level, onLevel }: { look: LookId; level: Level; onLevel: (l: Level) => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const show = useRef<NimShow | null>(null), cv = useShow(show)
  // The rules' own state: always right already. `next` is a tap made while Pi's paw was on its way.
  const now = useRef<{ sizes: number[]; phase: Phase; next: [number, number] | null; slip: number }>({ sizes: [], phase: 'you', next: null, slip: 0 })
  const [view, setView] = useState<{ sizes: number[]; phase: Phase; over: boolean; said: string }>({ sizes: [], phase: 'you', over: false, said: '' })
  const sync = (said: string, over = false) => setView({ sizes: now.current.sizes, phase: now.current.phase, over, said })

  const lay = (sizes: number[], phase: Phase, slip = LEVEL[level].slip) => { now.current = { sizes, phase, next: null, slip }; show.current?.deal(sizes, phase === 'you' ? 'you' : null); sync(phase === 'ask' ? 'Who should start?' : 'Your move.') }
  const fresh = (tricky = false) => lay(deal(level, tricky), tricky ? 'ask' : 'you')
  const pi = () => {
    const from = now.current.sizes, to = piMove(from, now.current.slip)
    if (!to) return
    const h = heapOf(from, to), end = isEmpty(to)
    now.current = { ...now.current, sizes: to, phase: end ? 'lost' : 'pi' }
    show.current?.reply(h, to[h], isCold(from), !isCold(to))
    sync(`Pi takes ${from[h] - to[h]} from heap ${h + 1}.`)
  }
  const tap = (h: number, i: number) => {
    const s = now.current, v = show.current
    if (!v || s.phase === 'ask' || s.phase === 'won' || s.phase === 'lost') { if (v) v.clock.hurry = true; return }
    if (s.phase === 'pi') { if (v.stage === 'think') v.wait(); else { s.next = [h, i]; v.clock.hurry = true } return }
    if (i >= s.sizes[h]) { v.bump(h); return }
    const sizes = s.sizes.map((n, j) => (j === h ? i : n)), end = isEmpty(sizes)
    now.current = { ...s, sizes, phase: end ? 'won' : 'pi' }
    v.take(h, i); sync(end ? 'You took the last sweet!' : `You take ${s.sizes[h] - i} from heap ${h + 1}.`)
    if (!end) pi()
  }
  const heard = useRef<(e: Tell) => void>(() => {})
  useEffect(() => {
    heard.current = e => {
      play(look, e, now.current.phase === 'won')
      if (e.k === 'yours') { const n = now.current.next; now.current = { ...now.current, phase: 'you', next: null }; sync('Your move.'); if (n) tap(...n) }
      if (e.k === 'done') sync(now.current.phase === 'won' ? 'You beat Pi!' : 'Pi took the last sweet.', true)
    }
  })
  useEffect(() => {
    const s = LOOKS[look].make(e => heard.current(e), makeCanvas)
    s.calm = calm; s.dark = dark; show.current = s; fresh()
    return () => { show.current = null }
    // One show for each look; theme and motion are handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look])
  useEffect(() => { if (show.current) { show.current.dark = dark; show.current.calm = calm } }, [dark, calm, look])

  // The jumps play real taps, so what you see is what the game does.
  const later = useRef(0)
  useEffect(() => () => clearTimeout(later.current), [])
  const jump = (sizes: number[], ...taps: [number, number][]) => { clearTimeout(later.current); lay(sizes, 'you', 0); later.current = window.setTimeout(() => tap(...taps[0]), 700); if (taps[1]) later.current = window.setTimeout(() => { tap(...taps[0]); setTimeout(() => tap(...taps[1]), 500) }, 700) }
  const jumps: [string, () => void][] = [
    ['Hold on tight', () => { lay([3, 6, 5], 'you', 0); clearTimeout(later.current); later.current = window.setTimeout(() => show.current?.hover(1, 2), 700) }],
    ['Pi’s turn', () => jump([1, 5, 5], [1, 2])],
    ['Pi can’t win', () => jump([3, 5, 7], [0, 2])],
    ['Tap too early', () => jump([1, 5, 5], [1, 2], [2, 1])],
    ['One heap left', () => jump([1, 1, 4], [2, 0])],
    ['You get the last', () => jump([0, 3, 0], [1, 0])],
    ['Pi gets the last', () => jump([1, 0, 3], [0, 0])],
  ]
  // Buttons follow what is on the table, so a heap Pi has already chosen from still counts right while its paw is out.
  const s = show.current
  const { sizes, phase, over } = view
  return <>
    <div className="relative mx-auto w-full max-w-[min(430px,48svh)] select-none" data-stage={look}>
      <canvas ref={cv} role="img" aria-label={`Heaps of ${sizes.join(', ')} sweets. ${phase === 'you' ? 'Your turn' : phase === 'pi' ? 'Pi’s turn' : view.said}`} onClick={() => { if (show.current) show.current.clock.hurry = now.current.phase !== 'you' }}
        className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}`, touchAction: 'manipulation' }} />
      {s && !over && sizes.map((n, h) => Array.from({ length: Math.max(n, 1) }, (_, i) => (
        <button key={`${h}-${i}`} type="button" className="absolute rounded-full" style={{ ...s.button(h, i), touchAction: 'manipulation' }}
          aria-label={n ? `Heap ${h + 1}: take ${n - i}, leaving ${i}` : `Heap ${h + 1} is empty`}
          onPointerEnter={() => n && s.hover(h, i)} onPointerDown={() => n && s.hover(h, i)} onPointerLeave={() => s.hover(null)} onFocus={() => n && s.hover(h, i)} onBlur={() => s.hover(null)} onClick={() => tap(h, i)} />
      )))}
      <p className="sr-only" aria-live="polite">{view.said}</p>
    </div>
    <div className="mt-4 flex min-h-14 gap-3">
      {phase === 'ask' && <><Btn tone="white" className="flex-1" onClick={() => { now.current.phase = 'you'; if (show.current) show.current.stage = 'you'; sync('Your move.') }}>I’ll start</Btn><Btn tone="violet" className="flex-1" onClick={() => { now.current.phase = 'pi'; pi() }}>You start, Pi</Btn></>}
      {over && <Btn className="w-full" tone={phase === 'won' ? 'mint' : 'sun'} onClick={() => fresh()}>{phase === 'won' ? 'Next duel' : 'Rematch'}</Btn>}
    </div>
    <div className="mt-3 rounded-3xl bg-soft p-3">
      <p className="mb-2 text-xs font-extrabold tracking-widest text-muted">JUMP TO A MOMENT</p>
      <div className="flex flex-wrap gap-2">{[...jumps, ['New duel', () => fresh()] as const, ['Tricky start', () => fresh(true)] as const].map(([n, go]) => <button key={n} type="button" onClick={go} className="min-h-11 rounded-xl border-2 border-line bg-card px-3 font-display font-bold text-ink">{n}</button>)}</div>
      <div className="mt-3"><Segmented value={level} onChange={onLevel} options={LEVELS.map(v => ({ v, label: v }))} /></div>
      <p className="mt-3 text-sm font-semibold text-body">{LOOKS[look].says}</p>
    </div>
  </>
}

export default function NimTable() {
  useImmersive(true)
  const [look, setLook] = useState<LookId>('table'), [level, setLevel] = useState<Level>('Easy')
  return <div className="mx-auto max-w-md select-none">
    <PageTitle title="Nim: pick a look" back="/lab" />
    <div className="mb-2"><Segmented value={look} onChange={setLook} options={(Object.keys(LOOKS) as LookId[]).map(v => ({ v, label: LOOKS[v].name }))} /></div>
    <Duel key={`${look}${level}`} look={look} level={level} onLevel={setLevel} />
  </div>
}
