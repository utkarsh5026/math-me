import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { Hearts, KeyTag, type KeyState } from '../components/KeysPieces'
import { mayPlay, useShow } from '../components/show/stage'
import { allShut, fresh, generate, HEARTS, LEVELS, makeSolver, pairsFor, spend, studyMs, tryPair, whyStuck, type Level, type Pair, type Vault } from '../lib/keys'
import { useImmersive } from '../lib/immersive'
import { buzz } from '../lib/sound'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'
import { BigVault, H, Muncher, PRIZES, Rooms, W, type Tell, type VaultShow } from './keysVault'

/** Lab: three looks for Keys, playable on its real rules. Nothing here is saved. Delete it once one is built. */

type LookId = 'vault' | 'muncher' | 'rooms'
const LOOKS: Record<LookId, { name: string; make: (tell: (e: Tell) => void) => VaultShow; says: string }> = {
  vault: { name: 'Big vault', make: t => new BigVault(t), says: 'The note as you wrote it: a heavy door with a wheel, bolts and a hinge.' },
  muncher: { name: 'Muncher', make: t => new Muncher(t), says: 'The door is somebody. The locks are his teeth, and his tongue rolls out at the end.' },
  rooms: { name: 'Rooms', make: t => new Rooms(t), says: 'You walk through the open door, past what was inside, up to the next one.' },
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
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) * Math.min(1, i / 150)
  const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain()
  s.buffer = b; f.type = 'lowpass'; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + dur); g.gain.value = vol
  s.connect(f).connect(g).connect(c.destination); s.start(t)
}
const clang = (f: number, at: number, dur: number, v: number) => { tone(f, at, dur, 'triangle', v); tone(f * 2.76, at, dur * 0.6, 'sine', v * 0.4); hiss(at, 0.03, v, 5000, 900) }
const thud = (at: number, v: number) => { tone(330, at, 0.09, 'triangle', v, 120); tone(130, at, 0.2, 'sine', v * 1.4, 48); hiss(at, 0.09, v, 1600, 200) }
const HOME = [523, 659, 784, 1047]
function play(look: LookId, e: Tell, climb: number) {
  const feel: Partial<Record<Tell, number>> = { pick: 8, bolt: 35, bar: 90, slam: 25, shut: 110, swing: 45, jam: 40, spit: 15, turn: 8 }
  if (feel[e]) buzz(feel[e])
  if (!getData().sound || !mayPlay()) return
  const up = 1.122 ** (climb * 2), soft = look === 'muncher', wood = look === 'rooms'
  switch (e) {
    case 'pick': tone(1500, 0, 0.05, 'triangle', 0.05); tone(2100, 0.04, 0.06, 'triangle', 0.04); break
    case 'in': hiss(0, 0.06, 0.09, 4200, 1200); if (soft) tone(300, 0, 0.08, 'sine', 0.1, 200); break
    case 'turn': for (let i = 0; i < 4; i++) tone(soft ? 420 + i * 40 : 900 + i * 90, i * 0.045, 0.03, wood ? 'triangle' : 'square', 0.03); break
    case 'bolt': if (soft) { tone(240 * up, 0, 0.13, 'sine', 0.2, 620 * up); tone(880 * up, 0.1, 0.16, 'triangle', 0.08) } else { thud(0, 0.16); if (wood) tone(440 * up, 0.02, 0.2, 'triangle', 0.1); else clang(392 * up, 0.01, 0.4, 0.09) } break
    case 'bend': tone(700, 0, 0.18, 'sawtooth', 0.025, 260); break
    case 'jam': [0, 0.07, 0.14, 0.21].forEach(t => { tone(soft ? 210 : 330, t, 0.05, 'triangle', 0.11, 190); hiss(t, 0.03, 0.07, 2600, 800) }); break
    case 'spit': if (soft) { hiss(0, 0.12, 0.12, 5000, 700); tone(260, 0.02, 0.12, 'sine', 0.12, 140) } else tone(620, 0, 0.12, 'triangle', 0.07, 300); break
    case 'bar': thud(0, 0.26); if (!wood) clang(262, 0, 0.7, 0.13); break
    case 'barUp': hiss(0, 0.2, 0.07, 600, 2400); break
    case 'spin': for (let i = 0; i < 9; i++) tone(500 + i * 45, 0.36 * Math.sqrt(i / 9), 0.03, 'triangle', 0.06); break
    case 'slam': thud(0, 0.14); break
    case 'shut': thud(0, 0.28); tone(294, 0.12, 0.3, 'triangle', 0.09, 277); tone(220, 0.36, 0.5, 'triangle', 0.09, 208); break
    case 'swing': if (soft) tone(180, 0, 0.55, 'triangle', 0.13, 520); else { tone(150, 0, 0.5, 'sawtooth', 0.035, 95); hiss(0, 0.6, 0.12, 300, 1800) } break
    case 'light': HOME.forEach((f, i) => tone(f, i * 0.06, i === 3 ? 0.7 : 0.25, 'triangle', 0.1)); break
    case 'step': thud(0, 0.07); break
    case 'bump': tone(190, 0, 0.08, 'triangle', 0.09, 140); break
  }
}

// ---------- the game ----------
/** A small board made to get stuck: 8 opened with 3 + 5, then 12 with 3 + 9, leaves 10 without its 3. */
const TRAP: Vault = { keys: [3, 5, 7, 9], locks: [8, 10, 12], dead: 0 }
type Phase = 'study' | 'play' | 'stuck' | 'won' | 'lost'
interface Game { v: Vault; uses: number[]; shut: number[]; sel: number; picks: number[]; hearts: number; phase: Phase; last: { uses: number[]; shut: number[]; lock: number } | null; reveal: Pair | null; okay: boolean; say: string }
const start = (v: Vault, phase: Phase = 'study'): Game => ({ v, uses: fresh(v.keys), shut: allShut(v.locks), sel: 0, picks: [], hearts: HEARTS, phase, last: null, reveal: null, okay: false, say: '' })

function Play({ look, level, onLevel }: { look: LookId; level: Level; onLevel: (l: Level) => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const show = useRef<VaultShow | null>(null), cv = useShow(show)
  const [g, setG] = useState(() => start(generate(level)))
  const now = useRef(g), climb = useRef(0), hide = useRef(0)
  const set = (p: Partial<Game>) => { now.current = { ...now.current, ...p }; setG(now.current) }
  const [opened, setOpened] = useState(false)
  const cols = g.v.keys.length > 4 ? 3 : 4
  const from = (i: number) => ({ x: ((i % cols) + 0.5) * (W / cols), y: H + 20 })

  const deal = (v: Vault, phase: Phase = 'study') => { clearTimeout(hide.current); climb.current = 0; setOpened(false); set(start(v, phase)); show.current?.deal([...v.locks]); show.current?.select(0) }
  useEffect(() => {
    const s = LOOKS[look].make(e => { play(look, e, climb.current); if (e === 'done') { if (look === 'rooms') setTimeout(() => { if (now.current.phase === 'won') deal(generate(level)) }, 350); else setOpened(true) } })
    s.calm = calm; show.current = s
    const v = now.current.v; s.deal([...v.locks]); s.select(0)
    return () => { show.current = null }
    // One show for each look; theme and motion are handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look])
  useEffect(() => { if (show.current) { show.current.dark = dark; show.current.calm = calm } }, [dark, calm, look])
  useEffect(() => () => clearTimeout(hide.current), [])
  useEffect(() => {
    if (g.phase !== 'study') return
    const t = setTimeout(() => set({ phase: 'play' }), studyMs(g.v.keys.length)); return () => clearTimeout(t)
  }, [g.phase, g.v])

  const flash = (pair: Pair, okay: boolean, ms: number) => { clearTimeout(hide.current); set({ reveal: pair, okay }); hide.current = window.setTimeout(() => set({ reveal: null }), ms) }
  const tapKey = (i: number) => {
    const s = now.current
    if (s.phase !== 'play') return
    if (s.uses[i] === 0) { show.current?.bump(); set({ say: 'That key is worn out.' }); return }
    if (s.reveal) { clearTimeout(hide.current); set({ reveal: null }) }
    play(look, 'pick', 0)
    if (s.picks.includes(i)) { set({ picks: [] }); show.current?.pick([], from); return }
    const picks = [...s.picks, i]
    show.current?.pick(picks, from)
    if (picks.length === 1) { set({ picks, say: '' }); return }
    const pair: Pair = [Math.min(...picks), Math.max(...picks)], lock = s.sel, sum = s.v.keys[pair[0]] + s.v.keys[pair[1]]
    if (tryPair(s.v.keys, s.v.locks[lock], pair) !== 'open') {
      const hearts = s.hearts - 1
      set({ picks: [], hearts, say: `${s.v.keys[pair[0]]} + ${s.v.keys[pair[1]]} = ${sum}. That cost a heart.` }); show.current?.bad(lock, sum); flash(pair, false, 1500)
      if (hearts <= 0) { set({ phase: 'lost', say: 'Out of hearts.' }); setTimeout(() => { if (now.current.phase === 'lost') show.current?.lose() }, 1100) }
      return
    }
    const uses = spend(s.uses, pair), shut = s.shut.filter(l => l !== lock)
    climb.current++
    show.current?.good(lock, pair.filter(k => uses[k] === 0), shut.length); flash(pair, true, 950)
    const base = { picks: [], uses, shut, last: { uses: s.uses, shut: s.shut, lock }, say: `${s.v.keys[pair[0]]} + ${s.v.keys[pair[1]]} = ${sum}. It opens!` }
    if (!shut.length) { set({ ...base, phase: 'won', say: `It opens! Inside: ${PRIZES[show.current?.prize ?? 0]}.` }); return }
    if (!makeSolver(s.v.keys, s.v.locks).solve(uses, shut)) {
      const why = whyStuck(s.v.keys, s.v.locks, uses, shut)
      set({ ...base, phase: 'stuck', say: 'Stuck! The keys left can’t open every lock.' }); show.current?.stuck(why.kind === 'none' ? [why.lock] : why.kind === 'clash' ? why.locks : []); return
    }
    set({ ...base, sel: shut[0] }); show.current?.select(shut[0])
  }
  const tapLock = (l: number) => {
    const s = now.current
    if (s.phase !== 'play') return
    if (!s.shut.includes(l)) { show.current?.bump(); return }
    if (l === s.sel) return
    set({ sel: l, picks: [] }); show.current?.pick([], from); show.current?.select(l); play(look, 'pick', 0)
  }
  const takeBack = () => { const b = now.current.last; if (!b) return; climb.current--; set({ ...b, sel: b.lock, phase: 'play', last: null, say: 'Try another pair.' }); show.current?.takeBack(b.lock); show.current?.select(b.lock) }

  // The jumps play real taps, so what you see is what the game does.
  const two = (a: number, b: number) => { tapKey(a); tapKey(b) }
  const live = () => { const s = now.current; if (s.phase !== 'play' || s.picks.length) deal(s.phase === 'won' ? generate(level) : s.v, 'play') }
  const right = () => { live(); const s = now.current, m = makeSolver(s.v.keys, s.v.locks).solve(s.uses, s.shut)!.find(x => x.lock === s.sel)!; two(...m.pair) }
  const wrong = () => {
    live(); const s = now.current, ok = pairsFor(s.v.keys, s.uses, s.v.locks[s.sel]), free = s.v.keys.map((_, i) => i).filter(i => s.uses[i])
    for (const a of free) for (const b of free) if (a < b && !ok.some(p => p[0] === a && p[1] === b)) { two(a, b); return }
  }
  const jumps: [string, () => void][] = [
    ['Right pair', right], ['Wrong pair', wrong],
    ['Last use', () => { deal(TRAP, 'play'); set({ uses: [1, 1, 2, 2], shut: [0, 2] }); show.current?.sync([0, 2]); two(0, 1) }],
    ['Can’t be opened', () => { deal(TRAP, 'play'); set({ uses: [1, 1, 2, 2], shut: [1, 2], sel: 2 }); show.current?.sync([1, 2]); show.current?.select(2); two(0, 3) }],
    ['Three wrong', () => { live(); set({ hearts: 1 }); wrong() }],
    ['Door opens', () => { live(); const s = now.current, m = makeSolver(s.v.keys, s.v.locks).solve(s.uses, s.shut)!.find(x => x.lock === s.sel)!; set({ shut: [s.sel] }); show.current?.sync([s.sel]); two(...m.pair) }],
  ]
  const spots = useMemo(() => { const s = LOOKS[look].make(() => {}); s.deal([...g.v.locks]); return g.v.locks.map((_, l) => s.spot(l)) }, [look, g.v])
  const up = (i: number) => g.phase === 'study' || g.phase === 'won' || g.phase === 'lost' || !!g.reveal?.includes(i)
  const state = (i: number): KeyState => g.reveal?.includes(i) ? (g.okay ? 'good' : 'bad') : g.uses[i] === 0 ? 'worn' : g.picks.includes(i) ? 'picked' : 'idle'

  return <>
    <div className="mb-2 flex items-center justify-between px-1">
      <p className="text-sm font-bold text-body" aria-live="polite">{g.phase === 'study' ? 'Remember which picture has which number.' : g.say || `Two keys that add up to ${g.v.locks[g.sel]}.`}</p>
      <Hearts n={g.hearts} />
    </div>
    <div className="relative mx-auto w-full max-w-[min(430px,44svh)]" data-stage={look}>
      <canvas ref={cv} onClick={() => show.current?.skip()} role="img" className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}` }}
        aria-label={g.phase === 'won' ? 'The door is open.' : `A vault door. Still shut: ${g.shut.map(l => g.v.locks[l]).join(', ')}.`} />
      {g.phase !== 'won' && spots.map((s, l) => <button key={l} type="button" onClick={() => tapLock(l)} aria-label={`Lock ${g.v.locks[l]}${g.shut.includes(l) ? '' : ', open'}`} aria-pressed={g.sel === l}
        className="absolute -translate-x-1/2 -translate-y-1/2 rounded-2xl" style={{ left: `${(s.x / W) * 100}%`, top: `${(s.y / H) * 100}%`, width: `${(s.w / W) * 100}%`, height: `${(s.h / H) * 100}%` }} />)}
    </div>
    <div className="mt-4 grid gap-3" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {g.v.keys.map((v, i) => <KeyTag key={i} i={i} value={v} up={up(i)} uses={g.uses[i]} state={state(i)} onClick={() => tapKey(i)} />)}
    </div>
    <div className="mt-3 min-h-14">
      {g.phase === 'study' && <Btn className="w-full" onClick={() => set({ phase: 'play' })}>I’ve got them</Btn>}
      {g.phase === 'stuck' && <Btn tone="sun" className="w-full" onClick={takeBack}>Take it back</Btn>}
      {g.phase === 'lost' && <Btn tone="mint" className="w-full" onClick={() => deal(generate(level))}>New vault</Btn>}
      {g.phase === 'won' && opened && <Btn tone="mint" className="w-full" onClick={() => deal(generate(level))}>Next vault</Btn>}
    </div>
    <div className="mt-3 rounded-3xl bg-soft p-3">
      <p className="mb-2 text-xs font-extrabold tracking-widest text-muted">JUMP TO A MOMENT</p>
      <div className="flex flex-wrap gap-2">{jumps.map(([n, go]) => <button key={n} type="button" onClick={go} className="min-h-11 rounded-xl border-2 border-line bg-card px-3 font-display font-bold text-ink">{n}</button>)}</div>
      <div className="mt-3"><Segmented value={level} onChange={onLevel} options={LEVELS.map(v => ({ v, label: v }))} /></div>
      <p className="mt-3 text-sm font-semibold text-body">{LOOKS[look].says}</p>
    </div>
  </>
}

export default function KeysVault() {
  useImmersive(true)
  const [look, setLook] = useState<LookId>('vault'), [level, setLevel] = useState<Level>('Normal')
  return <div className="mx-auto max-w-md select-none">
    <PageTitle title="Keys: pick a look" back="/lab" />
    <div className="mb-2"><Segmented value={look} onChange={setLook} options={(Object.keys(LOOKS) as LookId[]).map(v => ({ v, label: LOOKS[v].name }))} /></div>
    <Play key={`${look}${level}`} look={look} level={level} onLevel={setLevel} />
  </div>
}
