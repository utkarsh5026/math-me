import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { FilmStrips, SHAPE } from '../components/PastMePieces'
import { useBuddies } from '../components/buddies/useBuddies'
import { loadModels } from '../components/buddies/painter'
import { dest, flood, generate, LEVELS, play, record, shutDoor, solve, stuckGates, WAIT, type Board, type Level } from '../lib/pastme'
import { hiss, tone } from '../lib/audio'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { useData } from '../lib/storage'
import bin from './blender/pastme.bin?url'
import { Clockwork, Footprints, type Act, type PastScene } from './blender/pastmeShow'

/** Past Me's Blender looks, playable on the real rules. Nothing is saved. */
const LOOKS = [{ v: 'snow', label: 'Footprints' }, { v: 'clock', label: 'Clockwork' }] as const
type Look = (typeof LOOKS)[number]['v']
const ABOUT: Record<Look, string> = {
  snow: 'A snowy garden at dusk. Your earlier selves are made of snow, everyone carries a lantern, and footprints show every walk. Rewind, and the snow falls upwards.',
  clock: 'The top of a giant clock in low golden sun. Your earlier selves are wind-up toys with a turning key. The red hand counts the turns, and a rewind sweeps it back with every gear.',
}
const also = () => loadModels(bin)
type Plan = { walks: number[][]; cur: number; t: number }
const EMPTY: Plan = { walks: [[]], cur: 0, t: 0 }
const deal = (level: Level, cant = false, avoid?: Board): Board => { for (;;) { const b = generate(level, Math.random, avoid); if ((b.par === null) === cant) return b } }

export default function PastMeLab() {
  const [look, setLook] = useState<Look>(() => (location.hash === '#clock' ? 'clock' : 'snow')), [level, setLevel] = useState<Level>('Easy'), [board, setBoard] = useState(() => deal('Easy'))
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Past Me" sub="Two worlds. Play them, or jump to a moment." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center gap-2"><Segmented value={look} onChange={setLook} options={[...LOOKS]} /><Segmented value={level} onChange={l => { setLevel(l); setBoard(deal(l)) }} options={LEVELS.map(v => ({ v, label: v }))} /></div>
      <Play key={look} look={look} board={board} onBoard={cant => setBoard(b => (cant ? deal('Medium', true, b) : deal(level, false, b)))} />
      <p className="mt-4 font-semibold text-muted">{ABOUT[look]}</p>
    </div>
  )
}

function Play({ look, board: b, onBoard }: { look: Look; board: Board; onBoard: (cant: boolean) => void }) {
  const dark = useTheme() === 'dark', on = useData().sound, reduce = !!useReducedMotion()
  const [plan, setPlan] = useState<Plan>(EMPTY), [hist, setHist] = useState<Plan[]>([]), [act, setAct] = useState<Act>('play'), [bump, setBump] = useState<PastScene['bump']>(), [msg, setMsg] = useState(''), [spread, setSpread] = useState(0)
  const [of, setOf] = useState(b), { walks, cur, t } = plan
  if (of !== b) { setOf(b); setPlan(EMPTY); setHist([]); setAct(b.par === null ? 'cant' : 'play'); setMsg(''); setSpread(0) }
  const span = Math.max(t, ...walks.map(w => w.length)), rep = useMemo(() => play(b, walks, span), [b, walks, span]), rounds = useMemo(() => flood(b), [b])
  const now = rep.at.slice(0, cur + 1).map(a => a[t]), me = now[cur], live = act === 'play', held = b.gates.map(g => now.includes(g.pad)), heldKey = held.join()
  const scene = useMemo<PastScene>(() => {
    const seen = rounds.slice(0, spread), lit = seen.flat(), over = act === 'cant' && spread >= rounds.length
    return { room: b, act, turn: t, trails: rep.at.slice(0, cur + 1).map(a => a.slice(0, t + 1)), open: act === 'cant' ? b.gates.map(g => lit.includes(g.pad)) : b.gates.map(g => rep.at.slice(0, cur + 1).some(a => a[t] === g.pad)), rounds: seen, stuck: over ? stuckGates(b) : [], bump }
  }, [b, act, t, rep, cur, rounds, spread, bump])
  const first = useRef(scene), { canvas, show, live: up, failed } = useBuddies(() => (look === 'snow' ? new Footprints(first.current) : new Clockwork(first.current)), { now: true, dark, also })
  useEffect(() => { first.current = scene; show?.play(scene) }, [show, scene])

  // Each world has its own sounds for a step, a door and time running back.
  const step = (i: number) => { if (look === 'snow') { if (on) { hiss(0, 0.06, 0.13, 2400, 700); hiss(0.07, 0.05, 0.07, 1800, 600) } sfx.pastStep(i) } else { if (on) tone(1900, 0, 0.018, 'square', 0.05); sfx.pastStep(i) } }
  const was = useRef(heldKey)
  useEffect(() => {
    if (was.current === heldKey) return
    const old = was.current.split(','); was.current = heldKey; if (act === 'rewind') return
    const opened = heldKey.split(',').some((h, i) => h === 'true' && old[i] !== 'true')
    if (opened) sfx.pastOpen(); else sfx.pastShut()
    if (on) { if (look === 'clock') for (let i = 0; i < 5; i++) tone(opened ? 700 + i * 70 : 900 - i * 90, i * 0.03, 0.02, 'square', 0.03); else if (opened) [1568, 2093, 2637].forEach((f, i) => { tone(f, i * 0.05, 0.18, 'sine', 0.035) }) }
  }, [heldKey, act, look, on])

  useEffect(() => {
    let id = 0
    const go = (ms: number, f: () => void) => { id = window.setTimeout(f, ms) }
    if (act === 'rewind') { if (t > 0 && !reduce) go(Math.max(45, Math.min(90, 900 / span)), () => setPlan(p => ({ ...p, t: p.t - 1 }))); else go(0, () => { setPlan(p => ({ walks: [...p.walks, []], cur: p.cur + 1, t: 0 })); setAct('play') }) }
    else if (act === 'final') { if (t < walks[cur].length) go(t ? 260 : 600, () => { step(cur + 1); setPlan(p => ({ ...p, t: p.t + 1 })) }); else go(120, () => { setAct('out'); sfx.pastOut(cur + 1); if (look === 'clock') sfx.tada(); buzz(60) }) }
    else if (act === 'cant' && spread < rounds.length) go(spread ? 900 : 700, () => { sfx.pastSpread(spread); setSpread(k => k + 1) })
    return () => clearTimeout(id)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [act, t, span, spread, rounds.length, walks, cur, reduce])

  const move = (m: number) => {
    if (!live) return
    const to = dest(b, me, m), g = to === null ? -1 : shutDoor(b, me, to, now.slice(0, cur))
    if (to === null || g >= 0) { if (g >= 0) { sfx.pastLocked(); setMsg(`Shut. An earlier you has to be on the ${SHAPE[g]} pad.`) } else sfx.bump(); buzz(10); setBump(q => ({ id: (q?.id ?? 0) + 1, dir: m, gate: g })); return }
    setHist(h => [...h, plan]); setMsg(''); step(cur + 1)
    const next = walks.map((w, i) => (i === cur ? record(w, rep.jam[cur], t, m) : w))
    setPlan({ walks: next, cur, t: t + 1 }); if (to === b.exit) window.setTimeout(() => { setPlan(p => ({ ...p, t: 0 })); setAct('final') }, 700)
  }
  const canRewind = live && cur + 1 < b.selves && walks[cur].length > 0
  const back = () => { if (!on) return; const n = Math.min(18, t * 2); for (let i = 0; i < n; i++) { if (look === 'clock') tone(1200 + i * 60, i * 0.045, 0.02, 'square', 0.05); else hiss(i * 0.045, 0.05, 0.05, 900 + i * 160, 2600) } }
  const rewind = () => { if (!canRewind) return; setHist(h => [...h, plan]); sfx.pastRewind(); back(); buzz(20); setMsg(''); setAct('rewind') }
  const undo = () => { if (!live || !hist.length) return; sfx.tap(); setPlan(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setMsg('') }
  const restart = () => { sfx.tap(); setPlan(EMPTY); setHist([]); setAct(b.par === null ? 'cant' : 'play'); setSpread(0); setMsg('') }
  /** Straight to a moment, along a best plan for this room. */
  const jump = (to: 'park' | 'rewind' | 'win') => {
    const way = solve(b); if (!way) return
    setHist([]); setMsg('')
    if (to === 'win') { setPlan({ walks: way.walks, cur: way.walks.length - 1, t: 0 }); setAct('final'); return }
    const w = way.walks[0], upTo = Math.max(...w.map((m, i) => (m === WAIT ? 0 : i + 1)))
    setPlan({ walks: [w], cur: 0, t: to === 'rewind' ? w.length : upTo }); setAct('play')
    if (to === 'rewind') window.setTimeout(() => { sfx.pastRewind(); setAct('rewind') }, 500)
  }

  useEffect(() => {
    const key = (e: KeyboardEvent) => { const d = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft', ' '].indexOf(e.key); if (d >= 0 && !(d === 4 && (e.target as Element).closest('button'))) { e.preventDefault(); move(d) } else if (e.key === 'z') undo(); else if (e.key === 'r') rewind() }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  })
  const down = useRef<{ x: number; y: number } | null>(null)
  const lift = (e: PointerEvent<HTMLDivElement>) => {
    const d = down.current, r = e.currentTarget.getBoundingClientRect(); down.current = null; if (!d || !show) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y, aspect = r.width / r.height; if (Math.hypot(dx, dy) > 24) { move(show.wayOf(dx, dy, aspect)); return }
    const c = show.cellAt((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, aspect), m = c === null ? -1 : [0, 1, 2, 3, WAIT].findIndex(q => (q === WAIT ? me === c : dest(b, me, q) === c)); if (m >= 0) move(m)
  }
  // Once you play, the tab bar goes and the stage, the film and the buttons share the screen.
  const top = useRef<HTMLDivElement>(null), busy = hist.length > 0 || cur > 0 || act !== 'play' || t > 0
  useImmersive(busy)
  useEffect(() => { if (busy) top.current?.scrollIntoView({ block: 'start', behavior: reduce ? 'auto' : 'smooth' }) }, [busy, act, reduce])
  const line = msg || (act === 'cant' ? (spread < rounds.length ? 'Colouring everywhere anyone could ever stand…' : 'Ringed in red: a pad stuck behind its own door.') : act === 'out' ? 'Out, all of you together!' : act === 'final' ? 'And now, all of you together!' : act === 'rewind' ? 'Back to the start…' : cur === 0 && t === 0 ? `Reach the light. There can be ${b.selves} of you.` : t === 0 ? `Take ${cur + 1}. Your earlier self walks again as you move.` : cur + 1 === b.selves ? 'Your last take. Make for the light.' : 'Stop on a pad, then tap Next take.')
  return (
    <div ref={top} className="scroll-mt-2">
      <p className="mb-1.5 flex justify-between px-2 text-sm font-extrabold text-muted"><span>Take <b className="text-ink">{cur + 1}/{b.selves}</b></span><span>Turn <b className="num text-ink">{t}</b></span><span>Par <b className="text-ink">{b.par ?? '?'}</b></span></p>
      <div className="relative aspect-[1.14] touch-none overflow-hidden rounded-[28px] select-none" style={{ background: look === 'snow' ? '#a48fd0' : '#1b5058' }} role="img" aria-label={`${b.n} by ${b.n} room. Take ${cur + 1} of ${b.selves}, turn ${t}. You are in row ${Math.floor(me / b.n) + 1}, column ${(me % b.n) + 1}.`}
        onPointerDown={e => { down.current = { x: e.clientX, y: e.clientY } }} onPointerUp={lift} onPointerCancel={() => { down.current = null }}>
        <canvas ref={canvas} className={`absolute inset-0 size-full ${up ? '' : 'opacity-0'}`} />
        {failed && <p className="p-6 font-bold text-white">This browser can’t show 3D.</p>}
      </div>
      <p className="mx-auto mt-2 grid min-h-10 place-items-center text-center text-[15px] font-bold leading-snug" role="status">{line}</p>
      {act !== 'cant' && <FilmStrips room={b} walks={walks} rep={rep} cur={cur} t={t} span={span} reduce={reduce} onScrub={x => { const v = Math.max(0, Math.min(span, x)); if (live && v !== t) { sfx.tap(); setPlan(p => ({ ...p, t: v })) } }} onPick={i => { if (live && i !== cur && i < walks.length) { setHist(h => [...h, plan]); setPlan(p => ({ ...p, cur: i, t: 0 })) } }} />}
      <div className="mt-3 flex items-center gap-4">
        <div className="grid shrink-0 grid-cols-3 gap-1.5"><span />{[0, -1, 3, WAIT, 1, -1, 2].map((d, k) => (d < 0 ? <span key={k} /> : <Btn key={k} tone={d === WAIT ? 'white' : 'orange'} depth={4} silent disabled={!live} onClick={() => move(d)} aria-label={['Step up', 'Step right', 'Step down', 'Step left', 'Wait'][d]} className="grid size-12 place-items-center !p-0 text-sm">{d === WAIT ? 'Wait' : '↑→↓←'[d]}</Btn>))}</div>
        <div className="grid flex-1 gap-2"><Btn tone="sun" silent disabled={!canRewind} onClick={rewind} className="!px-2 py-3 text-base">◀◀ Next take</Btn><div className="grid grid-cols-2 gap-2"><Btn tone="white" depth={4} silent disabled={!live || !hist.length} onClick={undo} className="!px-1 py-2 text-sm">Undo</Btn><Btn tone="white" depth={4} silent onClick={restart} className="!px-1 py-2 text-sm">Restart</Btn></div></div>
      </div>
      <Card className="mt-5">
        <h2 className="font-display font-bold">Jump to a moment</h2>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Btn tone="white" depth={4} className="px-2 text-base" silent disabled={b.par === null} onClick={() => jump('park')}>On the pad</Btn><Btn tone="white" depth={4} className="px-2 text-base" silent disabled={b.par === null} onClick={() => jump('rewind')}>Rewind</Btn>
          <Btn tone="white" depth={4} className="px-2 text-base" silent disabled={b.par === null} onClick={() => jump('win')}>All together, out!</Btn><Btn tone="white" depth={4} className="px-2 text-base" silent onClick={() => onBoard(true)}>Can’t be done</Btn>
        </div>
        <Btn tone="violet" className="mt-3 w-full" silent onClick={() => onBoard(false)}>New room</Btn>
      </Card>
    </div>
  )
}
