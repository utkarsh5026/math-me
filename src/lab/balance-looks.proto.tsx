import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { PathCard } from '../components/BalancePieces'
import { makeCanvas, mayPlay, useShow } from '../components/show/stage'
import { accuse, canWeigh, coinCount, LEVEL, LEVELS, OUT_TEXT, OUTS, piLine, piPick, splitOf, startHyps, statusOf, suspectsOf, type Hyp, type Level, type Out, type Place, type Side } from '../lib/balance'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'
import { buzz } from '../lib/sound'
import { BalanceShow, H, leanOf, targets, W, type Beat, type LookId } from './balance-show'

/** Three looks for Balance (docs/feel/games-1-rebuild.md), playable on the real rules. Nothing is saved and no XP is given. */

const LOOK: Record<LookId, { label: string; note: string }> = {
  park: { label: 'Playground', note: 'A plank on a log. Pi holds it still, then lets go.' },
  arms: { label: 'Pi is the scales', note: 'Pi holds a tray in each hand and decides which one drops.' },
  pond: { label: 'Splash', note: 'A plank over a pond with Pi on top. The low end goes under.' },
}

// ---------- proposed sounds: wood, grass, coins (they'd move into sfx) ----------
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new AudioContext())
function tone(f: number, at: number, dur: number, type: OscillatorType, vol: number, to = f) {
  const c = ac(), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.02)
}
function hiss(at: number, dur: number, vol: number, from: number, to: number) {
  const c = ac(), n = Math.floor(c.sampleRate * dur), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0), t = c.currentTime + at
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.setValueAtTime(vol, t)
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}
/** Every coin rings the same until the fake is caught. */
const ring = (at = 0, v = 1) => { tone(1900, at, 0.09, 'triangle', 0.055 * v); tone(2860, at, 0.16, 'sine', 0.03 * v) }
function play(b: Beat, look: LookId) {
  if (!getData().sound || !mayPlay()) return
  switch (b.k) {
    case 'pick': tone(620, 0, 0.05, 'triangle', 0.07, 820); break
    case 'hop': tone(420, 0, 0.12, 'sine', 0.06, 760); break
    case 'land': case 'back': case 'deal': ring(0, b.k === 'deal' ? 0.6 : 1); tone(300, 0, 0.06, 'triangle', 0.08, 170); buzz(8); break
    case 'hush': tone(330, 0, 0.35, 'sine', 0.05, 520); hiss(0, 0.3, 0.03, 600, 2400); break
    case 'shiver': for (let i = 0; i < 6; i++) tone(380 + i * 22, i * 0.032, 0.03, 'triangle', 0.05 + i * 0.008, 300); buzz(15); break
    case 'tip':
      if (look === 'pond') { hiss(0, 0.5, 0.3, 4200, 300); tone(420, 0, 0.18, 'sine', 0.16, 110); for (let i = 0; i < 5; i++) tone(500 + i * 130, 0.2 + i * 0.06, 0.06, 'sine', 0.05, 900 + i * 130) }
      else { tone(340, 0, 0.1, 'triangle', 0.18, 130); tone(130, 0, 0.26, 'sine', 0.26, 45); hiss(0, 0.16, 0.2, 1500, 200) }
      tone(300, 0.04, 0.3, 'sine', 0.06, 900); buzz(50); break
    case 'even': tone(300, 0, 0.35, 'triangle', 0.05, 240); tone(262, 0.32, 0.35, 'triangle', 0.05, 300); hiss(0.1, 0.5, 0.05, 1800, 300); break
    case 'heap': ring((b.i ?? 0) % 3 * 0.02, 0.8); break
    case 'phew': if ((b.i ?? 0) < 4) tone(720, 0, 0.16, 'sine', 0.035, 480); break
    case 'no': tone(210, 0, 0.09, 'triangle', 0.13, 150); tone(210, 0.13, 0.09, 'triangle', 0.13, 150); buzz(20); break
    case 'sneak': for (let i = 0; i < 6; i++) tone(i % 2 ? 392 : 330, i * 0.12, 0.05, 'triangle', 0.08); break
    case 'caught': tone(988, 0, 0.09, 'square', 0.05); tone(1319, 0.08, 0.2, 'square', 0.05); buzz(60); break
    case 'spin': ring(0); ring(0.14); ring(0.28); tone(210, 0.95, 0.35, 'triangle', 0.2, 180); tone(317, 0.95, 0.16, 'square', 0.04, 300); break
    case 'me': tone(523, 0, 0.1, 'square', 0.05, 700); tone(440, 0.35, 0.16, 'triangle', 0.09); tone(330, 0.52, 0.3, 'triangle', 0.09, 300); buzz(60); break
  }
}

type Phase = 'weigh' | 'hold' | 'accuse' | 'won' | 'lost'
interface Setup { level: Level; place: Place; hyps: Hyp[]; left: number; phase: Phase; deal: boolean; then?: (g: Game) => void }
interface Game { weigh(force?: Out): void; name(c: number, d: 1 | -1): void }
const on = (level: Level, L: number[], R: number[]): Place => Array.from({ length: coinCount(level) }, (_, c) => (L.includes(c) ? 'L' : R.includes(c) ? 'R' : null))
const fresh = (level: Level): Setup => ({ level, place: on(level, [], []), hyps: startHyps(level), left: LEVEL[level].weighs, phase: 'weigh', deal: true })
const three = (o: Out): Setup => ({ ...fresh('Easy'), place: on('Easy', [0, 1, 2], [3, 4, 5]), deal: false, then: g => g.weigh(o) })

/** Straight to each big moment. Every one is a position the real rules can reach. */
const JUMPS: { name: string; go: () => Setup }[] = [
  { name: 'Tips left', go: () => three(1) },
  { name: 'Tips right', go: () => three(-1) },
  { name: 'Stays even', go: () => three(0) },
  { name: 'Six against six', go: () => ({ ...fresh('Medium'), place: on('Medium', [0, 1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11]), deal: false, then: g => g.weigh() }) },
  { name: 'Caught: lead', go: () => ({ ...fresh('Easy'), hyps: [{ c: 4, d: 1 }], left: 0, phase: 'accuse', deal: false, then: g => g.name(4, 1) }) },
  { name: 'Caught: hollow', go: () => ({ ...fresh('Hard'), hyps: [{ c: 1, d: -1 }], left: 0, phase: 'accuse', deal: false, then: g => g.name(1, -1) }) },
  { name: 'Named too early', go: () => ({ ...fresh('Easy'), hyps: [{ c: 2, d: 1 }, { c: 6, d: 1 }, { c: 7, d: 1 }], left: 1, phase: 'accuse', deal: false, then: g => g.name(2, 1) }) },
  { name: 'Coins to place', go: () => ({ ...fresh('Medium'), place: on('Medium', [0, 1, 2], [4, 5]), deal: false }) },
]

export default function BalanceLooks() {
  const [look, setLook] = useState<LookId>('park')
  const [level, setLevel] = useState<Level>('Easy')
  const [slow, setSlow] = useState(false)
  const [run, setRun] = useState<{ n: number; setup: Setup }>(() => ({ n: 0, setup: fresh('Easy') }))
  const go = (setup: Setup) => { setLevel(setup.level); setRun(r => ({ n: r.n + 1, setup })) }
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Balance" sub={LOOK[look].note} back="/lab" />
      <div className="flex justify-center"><Segmented value={look} onChange={setLook} options={(Object.keys(LOOK) as LookId[]).map(v => ({ v, label: LOOK[v].label }))} /></div>
      <Round key={`${look}-${run.n}`} look={look} setup={run.setup} slow={slow} onNext={() => go(fresh(level))} />
      <h2 className="mt-6 font-display text-lg font-bold">Jump to a moment</h2>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {JUMPS.map(j => <Btn key={j.name} silent tone="white" depth={4} className="px-2 py-2 text-sm" onClick={() => go(j.go())}>{j.name}</Btn>)}
        <Btn silent tone={slow ? 'sun' : 'white'} depth={4} className="px-2 py-2 text-sm" aria-pressed={slow} onClick={() => setSlow(s => !s)}>Slow motion</Btn>
        {LEVELS.map(l => <Btn key={l} silent tone="lilac" depth={4} className="px-2 py-2 text-sm" onClick={() => go(fresh(l))}>New {l} round</Btn>)}
      </div>
    </div>
  )
}

function Round({ look, setup, slow, onNext }: { look: LookId; setup: Setup; slow: boolean; onNext: () => void }) {
  const { level } = setup, { suspects, spare, either } = LEVEL[level], total = coinCount(level)
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const [place, setPlace] = useState(setup.place)
  const [hyps, setHyps] = useState(setup.hyps)
  const [left, setLeft] = useState(setup.left)
  const [phase, setPhase] = useState<Phase>(setup.phase)
  const [tilt, setTilt] = useState<Out | null>(null)
  const [sel, setSel] = useState<number | null>(null)
  const [picked, setPicked] = useState<number | null>(null)
  const [said, setSaid] = useState(`I hid one fake coin. It's ${either ? 'heavier or lighter' : 'heavier'}. You have ${setup.left} weighings.`)
  const used = useRef<string[]>([])
  const show = useRef<BalanceShow | null>(null)
  const paced = useRef<{ update(dt: number): void; draw: BalanceShow['draw'] } | null>(null)
  const pace = useRef(1)
  useEffect(() => { pace.current = slow ? 0.2 : 1 }, [slow])
  const cv = useShow(paced as RefObject<{ update(dt: number): void; draw: BalanceShow['draw'] } | null>)

  const count = (hs: readonly Hyp[]) => (either ? hs.length : suspectsOf(hs).length)
  const unit = (n: number) => `${n} ${either ? (n === 1 ? 'possibility' : 'possibilities') : n === 1 ? 'suspect' : 'suspects'}`
  const clearedOf = (hs: readonly Hyp[]) => { const s = suspectsOf(hs); return Array.from({ length: suspects }, (_, c) => c).filter(c => !s.includes(c)) }
  const marksOf = (hs: readonly Hyp[]) => Array.from({ length: total }, (_, c) => { const s = statusOf(hs, c); return either && s.heavy !== s.light ? (s.heavy ? '↑' : '↓') : null })

  function weigh(force?: Out) {
    if (phase !== 'weigh') return
    if (!canWeigh(place)) {
      const d = place.filter(s => s === 'L').length - place.filter(s => s === 'R').length
      show.current?.refuse(); setSaid(d ? `Not yet: ${d > 0 ? 'left' : 'right'} has ${Math.abs(d)} more. Make both ends match.` : 'Nobody is on it yet. Put some coins on both ends.'); return
    }
    const out = force ?? piPick(hyps, place), next = splitOf(hyps, place)[out], was = clearedOf(hyps)
    setSel(null); setPhase('hold'); setSaid('Hmm… which way should it go?')
    show.current?.weigh(out, clearedOf(next).filter(c => !was.includes(c)), () => {
      const line = piLine(out, next.length <= 1, used.current).text, done = left <= 1 || next.length <= 1
      used.current.push(line)
      setHyps(next); setTilt(out); setLeft(left - 1); setPhase(done ? 'accuse' : 'weigh'); show.current?.setMarks(marksOf(next))
      setSaid(`${line} ${unit(count(next))} left.${done ? ' Which coin is the fake? Tap it.' : ''}`)
    })
  }
  function name(c: number, d: 1 | -1) {
    const r = accuse(hyps, c, d)
    if (r.ok) { setPhase('won'); setSaid(`Caught! Coin ${c + 1} is ${d === 1 ? 'heavy: solid lead' : 'light: hollow inside'}.`); show.current?.catchIt(c, d, () => {}) }
    else { setPhase('lost'); setSaid(r.other ? `Ha! It could be coin ${r.other.c + 1}${either ? `, ${r.other.d === 1 ? 'heavy' : 'light'}` : ''}. The weighings didn't rule it out, so that's my fake.` : 'Not this time.'); show.current?.tooEarly(r.other?.c ?? null) }
  }
  const game = useRef<Game>({ weigh, name })
  useEffect(() => { game.current = { weigh, name } })

  useEffect(() => {
    const s = new BalanceShow({ look, place: setup.place, spare, dark, calm, deal: setup.deal, make: makeCanvas, tell: b => play(b, look) })
    s.know(clearedOf(setup.hyps)); s.setMarks(marksOf(setup.hyps))
    show.current = s; paced.current = { update: dt => s.update(dt * pace.current), draw: (c, w, h) => s.draw(c, w, h) }
    const t = setup.then ? window.setTimeout(() => setup.then!(game.current), 700) : 0
    return () => { clearTimeout(t); show.current = null; paced.current = null }
    // One show per round; the theme is handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setup, look, calm])
  useEffect(() => { if (show.current) show.current.dark = dark }, [dark])

  const put = (c: number, s: Side | null) => {
    setSel(null); show.current?.select(null)
    if (phase !== 'weigh') return
    if (place[c] === s) { show.current?.drop(c); return }
    const next = place.map((x, i) => (i === c ? s : x))
    setPlace(next); setTilt(null); show.current?.put(next)
  }
  const tap = (c: number) => {
    if (phase === 'accuse') { if (c < suspects) { setPicked(c); show.current?.choose(c) } return }
    if (phase !== 'weigh') return
    const to = sel === c ? null : c
    setSel(to); show.current?.select(to)
  }
  const key = (c: number, e: KeyboardEvent) => {
    const to = e.key === 'ArrowLeft' ? 'L' : e.key === 'ArrowRight' ? 'R' : e.key === 'ArrowDown' ? null : undefined
    if (to === undefined || phase !== 'weigh') return
    e.preventDefault(); put(c, to)
  }

  // A press on a coin is a tap until it moves; then the coin comes along.
  const box = useRef<HTMLDivElement>(null)
  const press = useRef<{ c: number; x: number; y: number; moved: boolean } | null>(null)
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: ((e.clientX - r.left) / r.width) * W, y: ((e.clientY - r.top) / r.height) * H } }
  const zone = (p: { x: number; y: number }): Side | null => (p.y > 218 ? null : p.x < W / 2 ? 'L' : 'R')
  const move = (e: PointerEvent) => {
    const p = press.current
    if (!p || phase !== 'weigh') return
    if (!p.moved && Math.hypot(e.clientX - p.x, e.clientY - p.y) > 7) { p.moved = true; setSel(p.c); show.current?.select(p.c) }
    if (p.moved) { const q = at(e); show.current?.carry(p.c, q.x, q.y) }
  }
  const moved = useRef(false)
  const lift = (e: PointerEvent) => { const p = press.current; press.current = null; moved.current = !!p?.moved; if (p?.moved) put(p.c, zone(at(e))) }

  const split = splitOf(hyps, place), ready = canWeigh(place) && (phase === 'weigh' || phase === 'hold')
  const most = Math.max(...OUTS.map(o => count(split[o])))
  const spots = targets(look, place, phase === 'hold' ? 0 : tilt ?? leanOf(place))
  const tag = (c: number) => (c >= suspects ? 'R' : `${c + 1}`)
  const nL = place.filter(s => s === 'L').length, nR = place.filter(s => s === 'R').length

  return (
    <div className="mt-3">
      <div className="grid min-h-[58px] place-items-center rounded-2xl bg-card px-3 py-2 text-center font-bold leading-snug shadow-[0_4px_0_var(--color-side)]" aria-live="polite">{said}</div>
      <div ref={box} className="relative mt-3 touch-none select-none overflow-hidden rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}` }}
        onPointerDown={() => { if (phase === 'hold') show.current?.hurry() }}>
        <canvas ref={cv} className="absolute inset-0 size-full" role="img" aria-label={`Seesaw: ${nL} on the left, ${nR} on the right. ${tilt === null ? '' : OUT_TEXT[tilt]}`} />
        {sel !== null && phase === 'weigh' && (['L', 'R'] as const).map(s => (
          <button key={s} type="button" aria-label={`Put coin ${tag(sel)} on the ${s === 'L' ? 'left' : 'right'}`} onClick={() => put(sel, s)}
            className={`absolute top-0 h-[63%] w-1/2 border-4 border-dashed border-violet/60 bg-violet/10 ${s === 'L' ? 'left-0 rounded-tl-3xl' : 'right-0 rounded-tr-3xl'}`} />
        ))}
        {spots.map((q, c) => (
          <button key={c} type="button" aria-pressed={sel === c || picked === c} disabled={phase === 'hold' || phase === 'won' || phase === 'lost'}
            aria-label={`Coin ${tag(c)}${place[c] ? `, on the ${place[c] === 'L' ? 'left' : 'right'} end` : ''}`}
            className="absolute -translate-x-1/2 -translate-y-1/2 cursor-grab rounded-full outline-offset-0 focus-visible:outline-4 focus-visible:outline-violet disabled:pointer-events-none"
            style={{ left: `${(q.x / W) * 100}%`, top: `${((q.y - 21) / H) * 100}%`, width: `${((place[c] ? 34 : 47) / W) * 100}%`, height: `${((place[c] ? 34 : 50) / H) * 100}%` }}
            onPointerDown={e => { press.current = { c, x: e.clientX, y: e.clientY, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) }}
            onPointerMove={move} onPointerUp={lift} onPointerCancel={() => { if (press.current?.moved) show.current?.drop(c); press.current = null }}
            onClick={() => { if (moved.current) { moved.current = false; return } tap(c) }} onKeyDown={e => key(c, e)} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {OUTS.map(o => { const k = ready ? count(split[o]) : null; return <PathCard key={o} out={o} k={k} whole={Math.max(1, count(hyps))} isMost={k !== null && k === most} hit={tilt === o && phase !== 'hold'} /> })}
      </div>
      <div className="mt-3 flex min-h-[56px] gap-3">
        {(phase === 'weigh' || phase === 'hold') && <>
          <Btn tone="white" depth={5} className="flex-1 px-2 text-base" disabled={phase === 'hold'} onClick={() => { setSel(null); show.current?.select(null); setPhase('accuse'); setSaid('Which coin is the fake? Tap it.') }}>I know the fake</Btn>
          <Btn silent tone="violet" depth={5} className={`flex-1 px-2 text-base ${ready ? '' : 'opacity-60'}`} onClick={() => (phase === 'hold' ? show.current?.hurry() : weigh())}>Weigh ({left} left)</Btn>
        </>}
        {phase === 'accuse' && picked !== null && (either
          ? <><Btn tone="orange" depth={5} className="flex-1 px-2 text-base" onClick={() => name(picked, 1)}>Coin {picked + 1} is heavy</Btn><Btn tone="sky" depth={5} className="flex-1 px-2 text-base" onClick={() => name(picked, -1)}>Coin {picked + 1} is light</Btn></>
          : <Btn tone="orange" depth={5} className="flex-1 px-2 text-base" onClick={() => name(picked, 1)}>Coin {picked + 1} is the fake</Btn>)}
        {(phase === 'won' || phase === 'lost') && <Btn tone="mint" depth={5} className="flex-1 text-base" onClick={onNext}>{phase === 'won' ? 'Next coins' : 'Rematch'}</Btn>}
      </div>
    </div>
  )
}
