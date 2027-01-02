import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Chip, PageTitle, Segmented } from '../components/ui'
import { HallSays, Hearts, K, KeyTag } from '../components/KeysPieces'
import KeysStage, { play } from '../components/KeysStage'
import { H, W, type KeysShow, type Tell } from '../components/keysShow'
import { makeCanvas } from '../components/show/stage'
import { useBuddies } from '../components/buddies/useBuddies'
import { allShut, fresh, generate, HEARTS, LEVELS, makeSolver, pairsFor, spend, starsFor, studyMs, tryPair, type Level, type Pair, type Vault } from '../lib/keys'
import { sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { cells, DeepShow, loadDeep, loadWall, lockSpots, TALL, WallShow, type Hung, type KeysSolid } from './blender/keysSolid'

/**
 * Keys' Blender redesign, to choose from: two worlds and today's look, all on
 * the real rules (src/lib/keys.ts) and the real staging (keysShow.ts). It
 * saves nothing. The buttons under the game play each big moment.
 */
type Look = 'deep' | 'wall' | 'today'
const LOOKS: { v: Look; label: string }[] = [{ v: 'deep', label: 'Deep sea' }, { v: 'wall', label: 'In the wall' }, { v: 'today', label: 'Today' }]
const ABOUT: Record<Look, string> = {
  deep: 'A station on the sea bed. Your two keys push the needle round the dial: it has to stop at the notch. Every door leads a room deeper.',
  wall: 'Mouse-sized rooms behind the skirting board. Every door is another biscuit tin, and each lock you open lights some of the fairy lights.',
  today: 'The game as it is now.',
}
type Phase = 'study' | 'play' | 'stuck' | 'won' | 'lost'
interface Props { show: React.RefObject<KeysShow | null>; look: Look; vault: Vault; room: number; sel: number; shut: number[]; hung: Hung[]; won: boolean; onLock: (l: number) => void; onKey: (i: number) => void; onDone: () => void }

/** One of the two worlds, with a real button over every lock and key. */
function World({ show, look, vault, room, sel, shut, hung, won, onLock, onKey, onDone }: Props) {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), done = useRef(onDone)
  useEffect(() => { done.current = onDone })
  const now = useRef({ dark, calm }); useEffect(() => { now.current = { dark, calm } })
  const { canvas, show: s, live, failed } = useBuddies<KeysSolid>(() => {
    const World = look === 'deep' ? DeepShow : WallShow
    return new World({ locks: vault.locks, room, prize: (room - 1) % 3, ...now.current, make: makeCanvas, tell: (e: Tell) => { play(e); if (e.k === 'done') done.current() } })
  }, { dark, now: true, also: look === 'deep' ? loadDeep : loadWall })
  useEffect(() => { if (!s) return; show.current = s; return () => { if (show.current === s) show.current = null } }, [s, show])
  useEffect(() => { s?.setLook(dark, calm) }, [s, dark, calm])
  useEffect(() => { if (s) s.hung = hung }, [s, hung])
  const first = useRef(sel); useEffect(() => { first.current = sel })
  useEffect(() => { s?.select(first.current) }, [s])
  return (
    <div className="relative mx-auto w-full max-w-[min(430px,54svh)] select-none"
      onPointerMove={e => { if (e.pointerType !== 'mouse' || calm || !show.current) return; const b = e.currentTarget.getBoundingClientRect(); show.current.tilt = { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: ((e.clientY - b.top) / b.height) * 2 - 1 } }}
      onPointerLeave={() => { if (show.current) show.current.tilt = null }}>
      <canvas ref={canvas} onClick={() => show.current?.skip()} role="img" aria-label={won ? 'The door is open.' : `A round door, room ${room}. Still locked: ${shut.map(l => vault.locks[l]).join(', ')}.`}
        className="block w-full rounded-3xl bg-soft shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${TALL}` }} />
      {!live && <p className="absolute inset-0 grid place-items-center font-bold text-muted">{failed ? 'This browser can’t show the 3D picture.' : 'Opening…'}</p>}
      {live && !won && lockSpots(vault.locks.length).map((at, l) => <button key={l} type="button" aria-label={`Lock ${vault.locks[l]}${shut.includes(l) ? '' : ', open'}`} aria-pressed={l === sel} onClick={() => onLock(l)} className="absolute rounded-full" style={at} />)}
      {live && !won && cells(hung.length).map((c, i) => <button key={`k${i}`} type="button" data-key={i} aria-label={`Key ${i + 1}${hung[i].value === null ? '' : `, ${hung[i].value}`}, ${hung[i].uses} uses left`} aria-pressed={hung[i].state === 'picked'} onClick={() => onKey(i)} className="absolute rounded-2xl" style={{ left: c.left, top: c.top, width: c.width, height: c.height }} />)}
    </div>
  )
}

/** The flat stage and tags the app has today. */
function Flat({ show, vault, room, sel, shut, hung, won, onLock, onKey, onDone }: Props) {
  const cols = hung.length > 4 ? 3 : 4
  return <>
    <KeysStage show={show} locks={vault.locks} shut={shut} sel={sel} room={room} prize={room % 6} won={won} held={false} onLock={onLock} onDone={onDone} />
    <div className="mt-3 grid gap-x-3 gap-y-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {hung.map((h, i) => <KeyTag key={i} i={i} value={vault.keys[i]} up={h.value !== null} uses={h.uses} state={h.uses === 0 && h.state === 'idle' ? 'worn' : h.state} onClick={() => onKey(i)} />)}
    </div>
  </>
}

function Game({ vault, look, room, onNext, onAgain, auto }: { vault: Vault; look: Look; room: number; onNext: () => void; onAgain: () => void; auto: { name: string; n: number } | null }) {
  const { keys, locks } = vault, solver = useMemo(() => makeSolver(keys, locks), [keys, locks]), show = useRef<KeysShow | null>(null)
  const [phase, setPhase] = useState<Phase>('study'), [uses, setUses] = useState(() => fresh(keys)), [shut, setShut] = useState(() => allShut(locks)), [sel, setSel] = useState(0), [picks, setPicks] = useState<number[]>([])
  const [flash, setFlash] = useState<{ pair: Pair; lock: number; ok: boolean } | null>(null), [hearts, setHearts] = useState(HEARTS), [slips, setSlips] = useState(0), [last, setLast] = useState<{ uses: number[]; shut: number[]; lock: number } | null>(null), [there, setThere] = useState(false)
  const timer = useRef(0); useEffect(() => () => clearTimeout(timer.current), [])
  const cols = keys.length > 4 ? 3 : 4, from = (i: number) => ({ x: ((i % cols) + 0.5) * (W / cols), y: H + 30 })
  const hide = () => { if (phase !== 'study') return; sfx.keysFlip(keys.length); show.current?.select(0); setPhase('play') }
  useEffect(() => { if (phase !== 'study') return; const t = setTimeout(hide, studyMs(keys.length)); return () => clearTimeout(t) /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [phase])

  const onLock = (l: number) => { if (phase !== 'play' || l === sel) return; if (!shut.includes(l)) { show.current?.bump(); return } sfx.tap(); setSel(l); setPicks([]); show.current?.pick([], from); show.current?.select(l) }
  const onKey = (i: number) => {
    if (phase !== 'play' || hearts <= 0) return
    if (uses[i] === 0) { show.current?.bump(); return }
    if (flash) { clearTimeout(timer.current); setFlash(null) }
    sfx.keysPick()
    if (picks.includes(i)) { setPicks([]); show.current?.pick([], from); return }
    show.current?.pick([...picks, i], from)
    if (!picks.length) { setPicks([i]); return }
    const pair: Pair = [Math.min(picks[0], i), Math.max(picks[0], i)], ok = tryPair(keys, locks[sel], pair) === 'open'
    setPicks([]); setFlash({ pair, lock: sel, ok }); clearTimeout(timer.current); timer.current = window.setTimeout(() => setFlash(null), ok ? 950 : 1500)
    if (!ok) { const h = hearts - 1; setHearts(h); setSlips(s => s + 1); show.current?.bad(sel, keys[pair[0]] + keys[pair[1]], h <= 0); if (h <= 0) setTimeout(() => setPhase('lost'), 1500); return }
    const nu = spend(uses, pair), ns = shut.filter(x => x !== sel), worn = pair.filter(k => nu[k] === 0)
    setLast({ uses, shut, lock: sel }); setUses(nu); setShut(ns)
    if (!ns.length) { show.current?.good(sel, worn, 0, starsFor(slips)); setPhase('won'); return }
    show.current?.good(sel, worn, ns.length)
    if (!solver.solve(nu, ns)) { show.current?.stuck(ns.filter(l => !pairsFor(keys, nu, locks[l]).length)); setPhase('stuck'); return }
    setSel(ns[0]); show.current?.select(ns[0])
  }
  const takeBack = () => { if (!last) return; setFlash(null); setUses(last.uses); setShut(last.shut); setSel(last.lock); setSlips(s => s + 1); setPhase('play'); show.current?.takeBack(last.lock); show.current?.select(last.lock); setLast(null) }

  // The buttons below play through the same taps a finger makes.
  const tap = useRef({ onKey, onLock, hide }); useEffect(() => { tap.current = { onKey, onLock, hide } })
  useEffect(() => {
    if (!auto) return
    const wait: number[] = [], later = (ms: number, f: () => void) => { wait.push(window.setTimeout(f, ms)) }, pair = (ms: number, lock: number, p: Pair) => { later(ms, () => tap.current.onLock(lock)); later(ms + 250, () => tap.current.onKey(p[0])); later(ms + 700, () => tap.current.onKey(p[1])) }
    later(300, () => tap.current.hide())
    const plan = solver.solve(fresh(keys), allShut(locks))!, wrong = (want: 'high' | 'low'): Pair => { let best: Pair = [0, 1]; for (let i = 0; i < keys.length; i++) for (let j = i + 1; j < keys.length; j++) if (tryPair(keys, locks[0], [i, j]) === want) best = [i, j]; return best }
    if (auto.name === 'high' || auto.name === 'low') pair(900, 0, wrong(auto.name))
    else if (auto.name === 'right') pair(900, plan[0].lock, plan[0].pair)
    else if (auto.name === 'lost') [0, 1, 2].forEach(k => pair(900 + k * 1900, 0, wrong(k % 2 ? 'high' : 'low')))
    else if (auto.name === 'open') plan.forEach((m, k) => pair(900 + k * 1500, m.lock, m.pair))
    else if (auto.name === 'stuck') { const m = trap(vault); if (m) pair(900, m.lock, m.pair) }
    return () => wait.forEach(clearTimeout)
  }, [auto, keys, locks, solver, vault])

  const up = (i: number) => phase === 'study' || phase === 'won' || phase === 'lost' || !!flash?.pair.includes(i)
  const hung = useMemo<Hung[]>(() => keys.map((v, i) => ({ value: up(i) ? v : null, uses: uses[i], state: flash?.pair.includes(i) ? (flash.ok ? 'good' : 'bad') : picks.includes(i) ? 'picked' : 'idle' })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [keys, uses, flash, picks, phase])
  const props: Props = { show, look, vault, room, sel: phase === 'play' ? sel : -1, shut, hung, won: phase === 'won', onLock, onKey, onDone: () => setThere(true) }
  const sum = flash ? keys[flash.pair[0]] + keys[flash.pair[1]] : 0
  return (
    <div>
      <div className="mb-2 flex items-center justify-between px-1"><span className="font-display font-bold text-muted">{starsFor(slips)} of 3 stars so far</span><Hearts n={Math.max(0, hearts)} /></div>
      {look === 'today' ? <Flat {...props} /> : <World {...props} />}
      <div className="mt-4"><HallSays>
        {phase === 'study' ? 'Remember which picture has which number. They turn over soon.' : phase === 'won' ? (there ? 'And here’s another door.' : 'All open! In we go.') : phase === 'lost' ? 'Out of hearts.' : phase === 'stuck' ? 'Stuck! The keys left can’t open every lock.'
          : flash ? <><K i={flash.pair[0]} keys={keys} show /> + <K i={flash.pair[1]} keys={keys} show /> = {sum}. {flash.ok ? 'It opens!' : `Too ${sum > locks[flash.lock] ? 'high' : 'low'} for ${locks[flash.lock]}.`}</> : <>Pick two keys that add up to <b className="font-display text-lg text-ink">{locks[sel]}</b>.</>}
      </HallSays></div>
      <div className="mt-3">
        {phase === 'study' && <Btn tone="violet" silent onClick={hide} className="w-full text-xl">I’ve got them</Btn>}
        {phase === 'stuck' && <Btn tone="sun" onClick={takeBack} className="w-full text-xl">Take it back</Btn>}
        {phase === 'lost' && <Btn tone="mint" onClick={onAgain} className="w-full text-xl">Try again</Btn>}
        {phase === 'won' && there && <Btn tone="mint" onClick={onNext} className="w-full text-xl">On to room {room + 1}</Btn>}
      </div>
    </div>
  )
}

/** A right pair that leaves the rest of the vault shut for good, if there is one to make first. */
function trap(v: Vault) {
  const s = makeSolver(v.keys, v.locks), all = allShut(v.locks)
  for (const lock of all) for (const pair of pairsFor(v.keys, fresh(v.keys), v.locks[lock])) if (!s.solve(spend(fresh(v.keys), pair), all.filter(l => l !== lock))) return { lock, pair }
  return null
}
const MOMENTS = [['low', 'Too low'], ['high', 'Too high'], ['right', 'A right pair'], ['stuck', 'Stuck'], ['lost', 'Out of hearts'], ['open', 'Open the door']] as const

export default function KeysBlender() {
  const q = useMemo(() => new URLSearchParams(window.location.search), []), [look, setLook] = useState<Look>((q.get('look') as Look) || 'deep'), [level, setLevel] = useState<Level>((q.get('level') as Level) || 'Normal')
  const [run, setRun] = useState(() => ({ vault: generate((q.get('level') as Level) || 'Normal'), room: Number(q.get('room')) || 1, n: 0 })), [auto, setAuto] = useState<{ name: string; n: number } | null>(null)
  const deal = useCallback((l: Level, room: number, vault = generate(l)) => { setAuto(null); setRun(r => ({ vault, room, n: r.n + 1 })) }, [])
  const moment = (name: string) => {
    let vault = generate(level), lv = level
    if (name === 'stuck') { if (lv === 'Easy') { lv = 'Normal'; setLevel(lv) } for (let k = 0; k < 200 && !trap(vault); k++) vault = generate(lv) }
    setRun(r => ({ ...r, vault, n: r.n + 1 })); setAuto(a => ({ name, n: (a?.n ?? 0) + 1 }))
  }
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Keys in Blender" sub={ABOUT[look]} back="/lab" />
      <div className="mb-3 flex flex-wrap items-center justify-center gap-2">
        <Segmented tight value={look} onChange={l => { setLook(l); deal(level, run.room) }} options={LOOKS} />
        <Segmented tight value={level} onChange={l => { setLevel(l); deal(l, run.room) }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </div>
      <Game key={`${look}${run.n}`} vault={run.vault} look={look} room={run.room} auto={auto} onNext={() => deal(level, run.room + 1)} onAgain={() => deal(level, run.room)} />
      <h2 className="mb-2 mt-6 font-display text-lg font-bold">Play a moment</h2>
      <div className="flex flex-wrap gap-2">
        {MOMENTS.map(([k, label]) => <Chip key={k} on={false} tone="sky" onClick={() => moment(k)}>{label}</Chip>)}
      </div>
      {look !== 'today' && <><h2 className="mb-2 mt-5 font-display text-lg font-bold">{look === 'deep' ? 'How deep' : 'Which tin'}</h2>
        <div className="flex flex-wrap gap-2">{[1, 2, 3, 4, 5, 6].map(r => <Chip key={r} on={r === run.room} tone="sun" onClick={() => deal(level, r)}>Room {r}</Chip>)}</div></>}
    </div>
  )
}
