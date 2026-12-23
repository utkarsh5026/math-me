import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, Tile, type Tone } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import { blast, Burst } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot from '../components/Mascot'
import { useImmersive } from '../lib/immersive'
import { starsFor } from '../lib/puzzle'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { dest, flood, replay, shutDoor, solve, WAIT, type Room } from './pastme.logic'

/**
 * Prototype: Past Me. Walk, rewind, then walk again while your earlier selves
 * repeat their walks and hold the doors. Three looks share one game:
 *
 * A. Film: you are Pi on a film set. Each self is a strip of film, stacked on a
 *    timeline with one playhead you drag.
 * B. Echo: past selves are see-through jelly ghosts, and their plans are drawn
 *    on the board itself as trails.
 * C. Clockwork: wind-up toys on a toy board. Time is a dial with one ring per
 *    toy, and you turn its hand.
 */
type Look = 'Film' | 'Echo' | 'Clockwork'
const LOOKS: readonly Look[] = ['Film', 'Echo', 'Clockwork']

/** Real rooms found by a search with the solver in pastme.logic.ts. */
const ROOMS: readonly Room[] = [
  { name: 'Easy', n: 5, start: 10, exit: 21, gates: [{ pad: 7, door: 8 }], walls: [1, 4, 11, 12, 16, 17, 19, 20], selves: 2, par: 9, cant: false },
  { name: 'Medium', n: 5, start: 20, exit: 2, gates: [{ pad: 5, door: 9 }, { pad: 14, door: 4 }], walls: [0, 6, 7, 8, 11, 21, 22, 23], selves: 2, par: 16, cant: true },
  { name: 'Hard', n: 6, start: 25, exit: 4, gates: [{ pad: 0, door: 27 }, { pad: 35, door: 9 }, { pad: 15, door: 28 }], walls: [1, 5, 7, 10, 11, 13, 14, 22, 23, 24, 26, 29, 30, 33], selves: 3, par: 18, cant: true },
  { name: 'Trap', n: 5, start: 18, exit: 3, gates: [{ pad: 4, door: 2 }, { pad: 12, door: 5 }, { pad: 0, door: 24 }], walls: [1, 8, 9, 11, 13, 14, 19, 21], selves: 3, par: null, cant: true },
]

/** Selves and doors never share a colour, and each door also has its own shape. */
const SELF: readonly Tone[] = ['mint', 'sun', 'orange']
const GATE: readonly Tone[] = ['pink', 'sky', 'violet']
const SHAPE = ['circle', 'triangle', 'square']
const face = (t: Tone) => PALETTE[t][0], side = (t: Tone) => PALETTE[t][1]

// ---------- proposed sounds (they move into sfx when the game is built) ----------
let ctx: AudioContext | null = null
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: number) {
  if (!getData().sound) return
  ctx ??= new AudioContext()
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + start
  o.type = type; o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02)
}
const NOTE = [392, 494, 587]
const snd = {
  /** One turn: each self on the board has its own note of a G chord, so more of you makes a fuller step. */
  step(selves: number) { NOTE.slice(0, selves).forEach((f, i) => tone(f, i * 0.012, 0.07, 'triangle', i === selves - 1 ? 0.09 : 0.035)) },
  /** A pad goes down and its door slides open: a low click, then a rising two-note chime. */
  open() { tone(190, 0, 0.05, 'sine', 0.14, 120); tone(659, 0.05, 0.09, 'triangle', 0.09); tone(988, 0.12, 0.14, 'triangle', 0.09) },
  /** The pad is let go and the door shuts: the chime falling, then a soft thud. */
  shut() { tone(659, 0, 0.08, 'triangle', 0.07, 440); tone(150, 0.08, 0.09, 'sine', 0.15, 80) },
  /** A shut door rattles. */
  locked() { [0, 0.06, 0.12].forEach(t => tone(210, t, 0.04, 'square', 0.04, 160)) },
  /** Rewind: a tape whirr sliding down, then a click as the new self appears. */
  rewind() { tone(1200, 0, 0.34, 'sawtooth', 0.025, 220); tone(900, 0, 0.34, 'triangle', 0.07, 180); tone(1320, 0.36, 0.05, 'triangle', 0.09) },
  /** Out: every self's note in turn, then all together. */
  together(selves: number) { const ns = [...NOTE.slice(0, selves), 784]; ns.forEach((f, i) => { tone(f, i * 0.09, 0.14, 'triangle', 0.12); tone(f, ns.length * 0.09 + 0.05, 0.5, 'triangle', 0.08) }) },
  /** "Can't be done", one round of colour spreading. */
  spread(k = 0) { tone(330 * Math.pow(2, (k * 4) / 12), 0, 0.16, 'sine', 0.12, 440 * Math.pow(2, (k * 4) / 12)) },
}
const SOUNDS: readonly [string, () => void][] = [['Step, alone', () => snd.step(1)], ['Step, three selves', () => snd.step(3)], ['Door opens', snd.open], ['Door shuts', snd.shut],
  ['Locked', snd.locked], ['Rewind', snd.rewind], ['Out, all together', () => snd.together(3)], ['Colour spreads', () => snd.spread(1)]]

// ---------- the game ----------
type Plan = { walks: number[][]; cur: number; t: number }
type Phase = 'play' | 'watch' | 'rewind' | 'won' | 'final' | 'done' | 'cant'
const START: Plan = { walks: [[]], cur: 0, t: 0 }

function useGame(room: Room) {
  const reduce = !!useReducedMotion()
  const [plan, setPlan] = useState<Plan>(START)
  const [hist, setHist] = useState<Plan[]>([])
  const [phase, setPhase] = useState<Phase>('play')
  const [msg, setMsg] = useState('')
  const [bump, setBump] = useState<{ cell: number; id: number } | null>(null)
  const [turns, setTurns] = useState(0)
  const [wrongCant, setWrongCant] = useState(false)
  const [round, setRound] = useState(0)
  const { walks, cur, t } = plan
  const span = Math.max(t, ...walks.map(w => w.length))
  const rep = useMemo(() => replay(room, walks, span), [room, walks, span])
  const now = rep.at.slice(0, cur + 1).map(a => a[t])
  const held = room.gates.map(g => now.includes(g.pad))
  const me = now[cur]
  const rounds = useMemo(() => flood(room), [room])

  // Doors speak when they change.
  const was = useRef(held.join())
  useEffect(() => {
    const key = held.join(), old = was.current.split(',')
    if (key === was.current) return
    if (phase !== 'rewind' && was.current) { if (held.some((h, i) => h && old[i] !== 'true')) snd.open(); else snd.shut() }
    was.current = key
  })

  // Out!
  useEffect(() => {
    if (me !== room.exit || (phase !== 'play' && phase !== 'watch')) return
    setTurns(t); setPhase('won'); setMsg(''); snd.together(cur + 1); buzz(60)
    if (!reduce) blast(0.7)
  }, [me, phase, room.exit, t, cur, reduce])

  // Everything that moves by itself: rewinding, playing a walk back, and the final show with all of you.
  useEffect(() => {
    const step = (d: number, ms: number) => { const id = setTimeout(() => setPlan(p => ({ ...p, t: p.t + d })), ms); return () => clearTimeout(id) }
    const go = (f: () => void, ms: number) => { const id = setTimeout(f, ms); return () => clearTimeout(id) }
    if (phase === 'rewind') {
      if (t > 0 && !reduce) return step(-1, Math.min(40, 380 / span))
      return go(() => { setPlan(p => ({ walks: p.walks[p.cur + 1] ? p.walks : [...p.walks, []], cur: p.cur + 1, t: 0 })); setPhase('play') }, 0)
    }
    if (phase === 'watch') return t < walks[cur].length ? step(1, 170) : go(() => setPhase('play'), 0)
    if (phase === 'won') return go(() => { setPlan(p => ({ ...p, t: 0 })); setPhase('final') }, 900)
    if (phase === 'final') return t < turns ? step(1, t === 0 ? 450 : 170) : go(() => setPhase('done'), 700)
    if (phase === 'cant' && round < rounds.length) return go(() => { snd.spread(round); setRound(r => r + 1) }, round ? 800 : 150)
  }, [phase, t, span, walks, cur, turns, reduce, round, rounds.length])

  const live = phase === 'play' || phase === 'watch'
  const save = () => setHist(h => [...h, plan])

  const move = (m: number) => {
    if (!live) return
    setPhase('play')
    const to = dest(room, me, m)
    if (to === null) { sfx.bump(); buzz(8); return }
    const g = shutDoor(room, me, to, now.slice(0, cur))
    if (g >= 0) {
      snd.locked(); buzz(12); setBump(b => ({ cell: to, id: (b?.id ?? 0) + 1 }))
      setMsg(cur + 1 < room.selves ? `Shut. Someone has to stand on the ${SHAPE[g]} pad. An earlier you, maybe?` : `Shut. None of your earlier selves is on the ${SHAPE[g]} pad right now.`)
      return
    }
    save(); setMsg(''); snd.step(cur + 1)
    setPlan(p => {
      const w = p.walks[p.cur]
      // Doing again what was already recorded just plays on; anything else records over the rest.
      if (w[t] === m && (rep.jam[cur] === null || t < rep.jam[cur]!)) return { ...p, t: t + 1 }
      const kept = w.slice(0, Math.min(t, rep.jam[cur] ?? t))
      while (kept.length < t) kept.push(WAIT)
      return { walks: p.walks.map((x, i) => (i === p.cur ? [...kept, m] : x)), cur: p.cur, t: t + 1 }
    })
  }
  const undo = () => { if (!live || !hist.length) return; sfx.tap(); setPhase('play'); setPlan(hist[hist.length - 1]); setHist(h => h.slice(0, -1)); setMsg('') }
  const canRewind = live && cur + 1 < room.selves && walks[cur].length > 0
  const rewind = () => { if (!canRewind) return; save(); snd.rewind(); buzz(20); setMsg(''); setPhase('rewind') }
  const scrub = (x: number) => { if (!live) return; const v = Math.max(0, Math.min(span, x)); if (v !== t) { setPhase('play'); sfx.tap(); setPlan(p => ({ ...p, t: v })) } }
  const pick = (i: number) => {
    if (!live || i >= walks.length || i === cur) return
    save(); sfx.tap(); setPhase('play'); setPlan(p => ({ ...p, cur: i, t: 0 }))
    setMsg(i < walks.length - 1 ? 'Drag through time, then step to record over the rest of this walk. Later selves wait until you rewind.' : '')
  }
  const watch = () => { if (!live) return; setPlan(p => ({ ...p, t: 0 })); setPhase('watch') }
  const reset = useCallback(() => { setPlan(START); setHist([]); setPhase('play'); setMsg(''); setWrongCant(false); setRound(0); was.current = '' }, [])
  const claim = () => {
    if (room.par === null) { setPhase('cant'); setMsg(''); sfx.correct(3) }
    else { setWrongCant(true); sfx.wrong(); buzz(80); setMsg('It can be done! Keep going, for 2 stars at most.') }
  }
  /** Prototype only: load the solver's best plan and play it. */
  const showPar = () => {
    const s = solve(room, room.selves)
    if (!s) return
    const end = replay(room, s.walks, s.par).at.findIndex(a => a[s.par] === room.exit)
    setPlan({ walks: s.walks, cur: end, t: 0 }); setHist([]); setMsg(''); setPhase('watch')
  }
  return { room, reduce, plan, walks, cur, t, span, rep, now, held, phase, live, msg, bump, turns, wrongCant, rounds, round, move, undo, canUndo: hist.length > 0, canRewind, rewind, scrub, pick, watch, reset, claim, showPar }
}
type Game = ReturnType<typeof useGame>

// ---------- pieces ----------
/** Each gate's own shape, centred on 0,0 at about 20 units across. */
function Mark({ i, fill, s = 1 }: { i: number; fill: string; s?: number }) {
  return <g transform={`scale(${s})`}>{i === 0 ? <circle r="10" fill={fill} /> : i === 1 ? <path d="M0-12L12 9H-12z" fill={fill} strokeLinejoin="round" stroke={fill} strokeWidth="2" /> : <rect x="-9.5" y="-9.5" width="19" height="19" rx="3" fill={fill} />}</g>
}

/** Film: Pi, with a number on a little clapperboard. Earlier takes are in sepia. */
function Actor({ i, live, happy }: { i: number; live: boolean; happy: boolean }) {
  return (
    <div className="relative h-full w-full" style={{ filter: live ? undefined : 'sepia(.55) saturate(.75)' }}>
      <Mascot mood={happy ? 'party' : live ? 'idle' : 'focus'} size={200} className="h-full w-full" />
      <svg viewBox="0 0 44 36" className="absolute -bottom-[4%] left-[27%] w-[46%]" aria-hidden>
        <rect x="2" y="11" width="40" height="23" rx="4" fill={face(SELF[i])} stroke="#2a1f5c" strokeWidth="3" />
        <path d="M2 11L41 3v8z" fill="#fff" stroke="#2a1f5c" strokeWidth="3" strokeLinejoin="round" /><path d="M13 10l5-5M26 8l5-5" stroke="#2a1f5c" strokeWidth="3" />
        <text x="22" y="29" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="18" fill="#2a1f5c">{i + 1}</text>
      </svg>
    </div>
  )
}

/** Echo: a jelly ghost. You are solid; earlier selves are see-through. */
function Ghost({ i, live, happy, still }: { i: number; live: boolean; happy: boolean; still: boolean }) {
  const c = SELF[i], ink = PALETTE[c][2]
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden>
      <ellipse cx="50" cy="92" rx="26" ry="4" fill="#000" opacity=".2" />
      <motion.g animate={still ? undefined : { y: [0, -4, 0] }} transition={{ duration: 1.8 + i * 0.3, repeat: Infinity, ease: 'easeInOut' }} opacity={live ? 1 : 0.62}>
        <path d="M18 84V46a32 32 0 0 1 64 0v38q-5 8-11 0t-10 0-11 0-11 0-10 0-11 0z" fill={face(c)} stroke={live ? '#ffffff' : side(c)} strokeWidth={live ? 5 : 3} strokeDasharray={live ? undefined : '7 5'} />
        <ellipse cx="37" cy="28" rx="10" ry="5" fill="#fff" opacity=".55" transform="rotate(-28 37 28)" />
        {happy ? <path d="M32 48q6-8 12 0M56 48q6-8 12 0" stroke={ink} strokeWidth="5" fill="none" strokeLinecap="round" /> : <><circle cx="39" cy="47" r="5.5" fill={ink} /><circle cx="61" cy="47" r="5.5" fill={ink} /></>}
        <path d={live || happy ? 'M42 59q8 8 16 0' : 'M45 61h10'} stroke={ink} strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <circle cx="29" cy="57" r="4" fill="#ff6b8b" opacity=".5" /><circle cx="71" cy="57" r="4" fill="#ff6b8b" opacity=".5" />
      </motion.g>
    </svg>
  )
}

/** Clockwork: a tin robot, a duck and a bear, each with a key that turns one click a turn. */
function Toy({ i, live, happy, t = 0 }: { i: number; live: boolean; happy: boolean; t?: number }) {
  const c = SELF[i], f = face(c), s = side(c), ink = '#2a1f5c'
  return (
    <svg viewBox="0 0 100 100" className="h-full w-full overflow-visible" aria-hidden>
      <ellipse cx="50" cy="92" rx="30" ry="4" fill="#000" opacity=".18" />
      <g opacity={live ? 1 : 0.88}>
        <motion.g initial={false} animate={{ rotate: t * 90 }} transition={{ type: 'spring', stiffness: 420, damping: 22 }} style={{ transformOrigin: '87px 60px' }}>
          <path d="M87 60m-3-12a7 7 0 1 1 6 0v24a7 7 0 1 1-6 0z" fill="#ffc83d" stroke="#d99a00" strokeWidth="2.5" />
        </motion.g>
        <path d="M76 60h9" stroke="#d99a00" strokeWidth="6" />
        {i === 0 && <><path d="M50 20V10" stroke={s} strokeWidth="4" /><circle cx="50" cy="8" r="5" fill="#ff6b6b" /></>}
        {i === 2 && <>{[27, 71].map(x => <g key={x}><circle cx={x} cy="25" r="11" fill={s} /><circle cx={x} cy="25" r="5.5" fill="#ff8fb8" /></g>)}</>}
        {i === 1 && <path d="M46 20q0-12 10-12-3 6 2 11z" fill={s} />}
        <rect x="24" y="80" width="18" height="11" rx="5" fill={ink} /><rect x="57" y="80" width="18" height="11" rx="5" fill={ink} />
        <rect x="18" y="20" width="63" height="65" rx={i === 0 ? 14 : 28} fill={f} stroke={s} strokeWidth="4" />
        <path d="M19 66h61" stroke={s} strokeWidth="4" /><circle cx="50" cy="75" r="3.5" fill={s} />
        {happy ? <path d="M32 42q6-8 12 0M55 42q6-8 12 0" stroke={ink} strokeWidth="5" fill="none" strokeLinecap="round" /> : <>{[38, 61].map(x => <g key={x}><circle cx={x} cy="41" r="8" fill="#fff" /><circle cx={x + 1} cy="42" r="4" fill={ink} /></g>)}</>}
        {i === 1 ? <path d="M39 53q11-6 22 0-11 11-22 0z" fill="#ffa76b" stroke="#d6702e" strokeWidth="3" /> : <path d="M42 55q8 6 16 0" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round" />}
      </g>
    </svg>
  )
}
function Self({ look, i, live, happy, t, still }: { look: Look; i: number; live: boolean; happy: boolean; t: number; still: boolean }) {
  return look === 'Film' ? <Actor i={i} live={live} happy={happy} /> : look === 'Echo' ? <Ghost i={i} live={live} happy={happy} still={still} /> : <Toy i={i} live={live} happy={happy} t={t} />
}

const SKIN: Record<Look, { floor: [string, string]; frame: string; frameSide: string }> = {
  Film: { floor: ['#fff3d6', '#fce9bd'], frame: '#4a3a7a', frameSide: '#2a1f5c' },
  Echo: { floor: ['#4a3d8f', '#433682'], frame: '#352a6e', frameSide: '#1d1547' },
  Clockwork: { floor: ['#dff5d0', '#cfecbd'], frame: '#e8ac6f', frameSide: '#a86a30' },
}

/** One wall block: a prop crate, a sleepy cloud or a wooden toy brick. */
function Wall({ look, x, y, k }: { look: Look; x: number; y: number; k: number }) {
  if (look === 'Film') return <g transform={`translate(${x} ${y})`}><rect x="5" y="12" width="90" height="84" rx="10" fill="#9b5a2a" /><rect x="5" y="4" width="90" height="82" rx="10" fill="#d98f4e" /><path d="M20 18L80 72M80 18L20 72" stroke="#b86f33" strokeWidth="9" strokeLinecap="round" /><rect x="11" y="10" width="78" height="70" rx="6" fill="none" stroke="#b86f33" strokeWidth="6" /></g>
  if (look === 'Echo') return <g transform={`translate(${x} ${y})`}><path d="M22 90a20 20 0 0 1-6-38 21 21 0 0 1 24-30 24 24 0 0 1 39 13 21 21 0 0 1 4 41 14 14 0 0 1-9 14z" fill="#8f80cf" /><path d="M22 82a20 20 0 0 1-6-38 21 21 0 0 1 24-30 24 24 0 0 1 39 13 21 21 0 0 1 4 41 14 14 0 0 1-9 14z" fill="#c9b8ff" /><path d="M36 50q5 4 10 0M56 50q5 4 10 0" stroke="#8f80cf" strokeWidth="4" fill="none" strokeLinecap="round" /></g>
  const [f, s] = [['#ff9d9d', '#d66a6a'], ['#f5d58a', '#cfa548'], ['#b5a5f5', '#8575cc']][k % 3]
  return <g transform={`translate(${x} ${y})`}><rect x="5" y="12" width="90" height="84" rx="14" fill={s} /><rect x="5" y="4" width="90" height="82" rx="14" fill={f} /><rect x="17" y="15" width="66" height="60" rx="9" fill="#fff" opacity=".4" /><text x="50" y="62" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="46" fill={s}>{'π37+8÷'[k % 6]}</text></g>
}

function Board({ g, look }: { g: Game; look: Look }) {
  const { room: r, reduce, now, held, phase, cur, t } = g, n = r.n, skin = SKIN[look]
  const xy = (c: number) => [(c % n) * 100, Math.floor(c / n) * 100] as const
  const box: CSSProperties = { width: `${100 / n}%`, height: `${100 / n}%` }
  const coloured = new Map<number, number>()
  if (phase === 'cant') g.rounds.slice(0, g.round).forEach((cells, k) => cells.forEach(c => coloured.set(c, k)))
  const opened = (i: number) => (phase === 'cant' ? coloured.has(r.gates[i].door) : held[i])
  const out = phase === 'won' || (phase === 'final' && t === g.turns) || phase === 'done'
  const stuck = phase === 'cant' && g.round >= g.rounds.length ? r.gates.flatMap((x, i) => (coloured.has(x.pad) ? [] : [i])) : []

  // Swipe on the board to step; a tap on a neighbour steps too, and a tap on yourself waits.
  const down = useRef<{ x: number; y: number } | null>(null)
  const onUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = down.current; down.current = null
    if (!d) return
    const dx = e.clientX - d.x, dy = e.clientY - d.y
    if (Math.hypot(dx, dy) > 24) { g.move(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 1 : 3) : dy > 0 ? 2 : 0); return }
    const b = e.currentTarget.getBoundingClientRect(), c = Math.floor(((e.clientX - b.left) / b.width) * n), y = Math.floor(((e.clientY - b.top) / b.height) * n)
    const at = y * n + c, me = now[cur]
    if (at === me) { g.move(WAIT); return }
    const ry = Math.floor(me / n), rx = me % n
    const m = [[-1, 0], [0, 1], [1, 0], [0, -1]].findIndex(([a, z]) => ry + a === y && rx + z === c)
    if (m >= 0) g.move(m)
  }

  return (
    <div className="relative mx-auto w-full max-w-[370px] rounded-3xl p-2.5" style={{ background: skin.frame, boxShadow: `0 6px 0 ${skin.frameSide}` }}>
      <div className="relative aspect-square w-full touch-none select-none" role="img" aria-label={`${r.name} room, turn ${t}, self ${cur + 1} of ${r.selves}`}
        onPointerDown={e => { down.current = { x: e.clientX, y: e.clientY } }} onPointerUp={onUp} onPointerCancel={() => { down.current = null }}>
        <svg viewBox={`0 0 ${n * 100} ${n * 100}`} className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
          <rect width={n * 100} height={n * 100} rx="22" fill={skin.floor[0]} />
          {Array.from({ length: n * n }, (_, i) => ((i % n) + Math.floor(i / n)) % 2 ? <rect key={i} x={xy(i)[0] + 3} y={xy(i)[1] + 3} width="94" height="94" rx="16" fill={skin.floor[1]} /> : null)}
          {[...coloured].map(([c, k]) => <motion.rect key={c} x={xy(c)[0] + 4} y={xy(c)[1] + 4} width="92" height="92" rx="16" fill={['#22c493', '#6fd3ff', '#ffc83d'][k % 3]} initial={{ opacity: 0 }} animate={{ opacity: 0.6 }} transition={{ duration: 0.3 }} />)}

          {/* The way out */}
          <g transform={`translate(${xy(r.exit).join(' ')})`}>
            <rect x="12" y="8" width="76" height="86" rx="34" fill="#138a66" /><rect x="20" y="16" width="60" height="78" rx="28" fill={out ? '#fff6c9' : '#0b3d2e'} />
            <text x="50" y="64" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="24" fill={out ? '#138a66' : '#8ff0cd'}>OUT</text>
          </g>

          {/* Pads, and a wire that lights up while one is held */}
          {r.gates.map((x, i) => {
            const [px, py] = xy(x.pad), c = GATE[i], on = opened(i)
            return (
              <g key={i}>
                <g transform={`translate(${px + 50} ${py + 54})`}>
                  <ellipse cy="6" rx="38" ry="30" fill={side(c)} />
                  <motion.g initial={false} animate={{ y: on ? 5 : -4 }} transition={{ type: 'spring', stiffness: 600, damping: 24 }}><ellipse rx="38" ry="30" fill={face(c)} /><Mark i={i} fill={PALETTE[c][2]} s={1.25} /></motion.g>
                </g>
                {stuck.includes(i) && <motion.circle cx={px + 50} cy={py + 50} r="46" fill="none" stroke="#ff6b6b" strokeWidth="8" animate={reduce ? undefined : { opacity: [1, 0.3, 1] }} transition={{ repeat: Infinity, duration: 1.1 }} />}
              </g>
            )
          })}
          {r.walls.map((c, k) => <Wall key={c} look={look} x={xy(c)[0]} y={xy(c)[1]} k={k} />)}

          {/* Doors slide down into the floor */}
          {r.gates.map((x, i) => {
            const [dx, dy] = xy(x.door), c = GATE[i], on = opened(i), hit = g.bump?.cell === x.door
            return (
              <motion.g key={`${i}-${hit ? g.bump!.id : 0}`} initial={false} animate={hit && !reduce ? { x: [0, -7, 6, -4, 0] } : { x: 0 }} transition={{ duration: 0.25 }}>
                <rect x={dx + 5} y={dy + 5} width="90" height="90" rx="14" fill={face(c)} opacity=".28" stroke={side(c)} strokeWidth="5" strokeDasharray="10 9" />
                <motion.g initial={false} animate={{ scaleY: on ? 0.1 : 1 }} style={{ transformOrigin: `${dx + 50}px ${dy + 95}px` }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}>
                  <rect x={dx + 5} y={dy + 10} width="90" height="86" rx="14" fill={side(c)} /><rect x={dx + 5} y={dy + 3} width="90" height="84" rx="14" fill={face(c)} />
                  <path d={`M${dx + 24} ${dy + 14}v62M${dx + 76} ${dy + 14}v62`} stroke={side(c)} strokeWidth="6" strokeLinecap="round" />
                </motion.g>
                <g transform={`translate(${dx + 50} ${dy + (on ? 50 : 45)})`} opacity={on ? 0.45 : 1}><Mark i={i} fill={PALETTE[c][2]} s={1.25} /></g>
                {stuck.includes(i) && <rect x={dx + 2} y={dy + 2} width="96" height="96" rx="16" fill="none" stroke="#ff6b6b" strokeWidth="8" />}
              </motion.g>
            )
          })}
          {r.gates.map((x, i) => {
            if (!held[i] || phase === 'cant') return null
            const [ax, ay] = xy(x.pad), [bx, by] = xy(x.door)
            return <motion.path key={i} d={`M${ax + 50} ${ay + 50}L${bx + 50} ${by + 50}`} fill="none" stroke={(look === 'Echo' ? face : side)(GATE[i])} strokeWidth="6" strokeDasharray="3 15" strokeLinecap="round" initial={{ opacity: 0 }} animate={{ opacity: 0.8, strokeDashoffset: reduce ? 0 : [0, -36] }} transition={{ strokeDashoffset: { repeat: Infinity, duration: 0.8, ease: 'linear' }, opacity: { duration: 0.15 } }} />
          })}
          {look === 'Echo' && phase !== 'cant' && <Trails g={g} />}
        </svg>

        {phase !== 'cant' && now.map((c, i) => {
          // Selves sharing a square stand a little apart.
          const mates = now.flatMap((x, j) => (x === c ? [j] : [])), off = (mates.indexOf(i) - (mates.length - 1) / 2) * 22
          const live = i === cur, x = `${(c % n) * 100 + off}%`, y = `${Math.floor(c / n) * 100}%`
          return (
            <motion.div key={i} className="pointer-events-none absolute left-0 top-0 p-[1.2%]" style={{ ...box, zIndex: live ? 5 : i + 1 }}
              initial={reduce ? { x, y } : { x, y, scale: 0 }} animate={{ x, y, scale: out && i === cur ? 1.18 : mates.length > 1 ? 0.86 : 1 }} transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 620, damping: 32 }}>
              <Self look={look} i={i} live={live || out} happy={out} t={t} still={reduce} />
              {phase === 'won' && i === cur && !reduce && <div className="absolute left-1/2 top-1/2"><Burst color="#ffc83d" /></div>}
            </motion.div>
          )
        })}
        {look === 'Film' && phase === 'rewind' && (
          <motion.div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-2xl" initial={{ opacity: 0 }} animate={{ opacity: 1 }} style={{ background: 'repeating-linear-gradient(0deg, rgba(42,31,92,.28) 0 3px, transparent 3px 8px)' }}>
            <span className="absolute left-3 top-2 font-display text-2xl font-bold text-white [text-shadow:0_2px_0_#2a1f5c]">◀◀</span>
          </motion.div>
        )}
      </div>
    </div>
  )
}

/** Echo: where every self is going, drawn on the board. The part still to come is dotted, and a long wait is a count. */
function Trails({ g }: { g: Game }) {
  const n = g.room.n
  return <>{g.rep.at.slice(0, g.cur + 1).map((a, i) => {
    if (i === g.cur && g.walks[i].length <= g.t) return null
    const off = (i - 1) * 9, p = (c: number) => `${(c % n) * 100 + 50 + off} ${Math.floor(c / n) * 100 + 50 + off}`
    const rest = a.slice(g.t, g.walks[i].length + 1)
    let wait = 0
    while (wait + 1 < rest.length && rest[wait + 1] === rest[0]) wait++
    const [ex, ey] = p(rest[rest.length - 1] ?? a[g.t]).split(' ').map(Number)
    const [wx, wy] = p(a[g.t]).split(' ').map(Number)
    return (
      <g key={i}>
        {rest.length > 1 && <><path d={`M${rest.map(p).join('L')}`} fill="none" stroke={face(SELF[i])} strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 17" /><circle cx={ex} cy={ey} r="12" fill="none" stroke={face(SELF[i])} strokeWidth="6" /></>}
        {wait > 0 && <g transform={`translate(${wx + 26} ${wy - 42})`}><rect x="-24" y="-17" width="48" height="32" rx="16" fill="#fff" stroke={side(SELF[i])} strokeWidth="4" /><text y="8" textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="24" fill="#2a1f5c">{wait}</text></g>}
      </g>
    )
  })}</>
}

// ---------- the three ways to hold time ----------
const ARROW = ['↑', '→', '↓', '←', '·']
/** Which door self i is holding at turn t, or -1. */
const holding = (g: Game, i: number, t: number) => g.room.gates.findIndex(x => x.pad === g.rep.at[i][t])

function useDragTurns(g: Game, cols: number) {
  const on = useRef(false)
  const at = (e: PointerEvent<HTMLElement>) => { const b = e.currentTarget.getBoundingClientRect(); g.scrub(Math.round(((e.clientX - b.left) / b.width) * cols)) }
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => { on.current = true; e.currentTarget.setPointerCapture(e.pointerId); at(e) },
    onPointerMove: (e: PointerEvent<HTMLElement>) => { if (on.current) at(e) },
    onPointerUp: () => { on.current = false }, onPointerCancel: () => { on.current = false },
  }
}

/** A row's button: which self, tap to record that walk again. */
function Who({ g, i, look, size = 40 }: { g: Game; i: number; look: Look; size?: number }) {
  const has = i < g.walks.length, on = i === g.cur
  return (
    <button type="button" disabled={!has} aria-pressed={on} aria-label={has ? `Self ${i + 1}: record again` : `Self ${i + 1}: not used yet`} onClick={() => g.pick(i)}
      className="grid shrink-0 place-items-center rounded-2xl p-0.5" style={{ width: size, height: size, background: on ? face(SELF[i]) : 'var(--color-soft)', boxShadow: on ? `0 3px 0 ${side(SELF[i])}` : '0 3px 0 var(--color-side)', opacity: has ? 1 : 0.4 }}>
      {has ? <Self look={look} i={i} live happy={false} t={0} still /> : <span className="font-display font-bold text-muted">{i + 1}</span>}
    </button>
  )
}

function FilmStrip({ g }: { g: Game }) {
  const cols = Math.max(12, g.span + 1), drag = useDragTurns(g, cols), rows = g.room.selves
  return (
    <div className="flex gap-2 rounded-3xl bg-card p-2.5 shadow-[0_5px_0_var(--color-side)]">
      <div className="grid gap-1.5">{Array.from({ length: rows }, (_, i) => <Who key={i} g={g} i={i} look="Film" />)}</div>
      <div className="relative grid min-w-0 flex-1 cursor-ew-resize touch-none gap-1.5" {...drag} role="slider" tabIndex={0} aria-label="Turn" aria-valuemin={0} aria-valuemax={g.span} aria-valuenow={g.t}>
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="relative flex h-10 items-center overflow-hidden rounded-lg bg-[#2a1f5c] dark:bg-[#0c0920]" style={{ opacity: i > g.cur ? 0.45 : 1 }}>
            {[2, 34].map(y => <span key={y} aria-hidden className="absolute inset-x-0 h-1" style={{ top: y, background: 'repeating-linear-gradient(90deg, #fff 0 5px, transparent 5px 11px)', opacity: 0.45 }} />)}
            {(g.walks[i] ?? []).map((m, k) => {
              const h = holding(g, i, k + 1), jam = g.rep.jam[i], dead = jam !== null && k >= jam
              return <motion.span key={k} initial={g.reduce ? false : { scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 25 }}
                className="absolute grid h-6 place-items-center rounded-[4px] font-display text-sm font-bold leading-none text-deep"
                style={{ left: `calc(${(k / cols) * 100}% + 1px)`, width: `calc(${100 / cols}% - 2px)`, background: dead ? '#d64545' : h >= 0 ? face(GATE[h]) : face(SELF[i]) }}>{dead ? (k === jam ? '×' : '') : ARROW[m]}</motion.span>
            })}
          </div>
        ))}
        <motion.span aria-hidden className="pointer-events-none absolute -bottom-1 -top-1 w-1.5 -translate-x-1/2 rounded-full bg-coral" initial={false} animate={{ left: `${(g.t / cols) * 100}%` }} transition={g.reduce ? { duration: 0 } : { type: 'spring', stiffness: 700, damping: 40 }}>
          <span className="absolute -left-[5px] -top-1.5 size-4 rounded-full border-[3px] border-white bg-coral" />
        </motion.span>
      </div>
    </div>
  )
}

function EchoBar({ g }: { g: Game }) {
  const cols = Math.max(12, g.span), drag = useDragTurns(g, cols)
  return (
    <div className="flex items-center gap-3 rounded-3xl bg-card p-2.5 shadow-[0_5px_0_var(--color-side)]">
      <div className="flex gap-1.5">{Array.from({ length: g.room.selves }, (_, i) => <Who key={i} g={g} i={i} look="Echo" size={42} />)}</div>
      <div className="relative h-11 min-w-0 flex-1 cursor-ew-resize touch-none" {...drag} role="slider" tabIndex={0} aria-label="Turn" aria-valuemin={0} aria-valuemax={g.span} aria-valuenow={g.t}>
        <div className="absolute inset-x-0 top-[17px] h-2.5 rounded-full bg-soft shadow-[inset_0_2px_0_var(--color-line)]" />
        <motion.div className="absolute left-0 top-[17px] h-2.5 rounded-full" initial={false} animate={{ width: `${(g.t / cols) * 100}%`, background: face(SELF[g.cur]) }} transition={{ duration: 0.12 }} />
        <motion.div className="num absolute top-1 grid size-9 -translate-x-1/2 place-items-center rounded-full bg-card font-bold shadow-[0_3px_0_var(--color-side)]" style={{ border: `4px solid ${face(SELF[g.cur])}` }} initial={false} animate={{ left: `${(g.t / cols) * 100}%` }} transition={{ duration: 0.12 }}>{g.t}</motion.div>
      </div>
    </div>
  )
}

function Dial({ g }: { g: Game }) {
  const N = Math.max(12, g.span + 1), S = 168, C = S / 2
  const pt = (t: number, r: number) => { const a = (t / N) * 2 * Math.PI - Math.PI / 2; return [C + r * Math.cos(a), C + r * Math.sin(a)] as const }
  const arc = (a: number, b: number, r: number) => { const [x, y] = pt(a, r), [u, v] = pt(b, r); return `M${x} ${y}A${r} ${r} 0 ${(b - a) / N > 0.5 ? 1 : 0} 1 ${u} ${v}` }
  const on = useRef(false)
  const at = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect(), a = Math.atan2(e.clientY - b.top - b.height / 2, e.clientX - b.left - b.width / 2) + Math.PI / 2
    let v = Math.round((((a / (2 * Math.PI)) % 1 + 1) % 1) * N)
    // The hand doesn't jump across twelve o'clock.
    if (v - g.t > N / 2) v = 0
    else if (g.t - v > N / 2) v = g.span
    g.scrub(v)
  }
  const [hx, hy] = pt(g.t, 72)
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="w-[168px] shrink-0 cursor-grab touch-none" role="slider" tabIndex={0} aria-label="Turn" aria-valuemin={0} aria-valuemax={g.span} aria-valuenow={g.t}
      onPointerDown={e => { on.current = true; e.currentTarget.setPointerCapture(e.pointerId); at(e) }} onPointerMove={e => { if (on.current) at(e) }} onPointerUp={() => { on.current = false }} onPointerCancel={() => { on.current = false }}>
      <circle cx={C} cy={C + 3} r={C - 4} fill="#a86a30" /><circle cx={C} cy={C} r={C - 4} fill="#e8ac6f" /><circle cx={C} cy={C} r={C - 11} fill="var(--color-card)" />
      {Array.from({ length: N }, (_, k) => { const [a, b] = pt(k, C - 5), [c, d] = pt(k, C - 10); return <path key={k} d={`M${a} ${b}L${c} ${d}`} stroke="#7a4a1c" strokeWidth="2" strokeLinecap="round" /> })}
      {Array.from({ length: g.room.selves }, (_, i) => {
        const r = 62 - i * 15
        return <g key={i} fill="none" strokeWidth="11" opacity={i > g.cur ? 0.4 : 1}>
          <circle cx={C} cy={C} r={r} stroke="var(--color-soft)" />
          {(g.walks[i] ?? []).map((_, k) => { const h = holding(g, i, k + 1), jam = g.rep.jam[i]; return <path key={k} d={arc(k + 0.08, k + 0.92, r)} stroke={jam !== null && k >= jam ? '#d64545' : h >= 0 ? face(GATE[h]) : face(SELF[i])} /> })}
        </g>
      })}
      <path d={`M${C} ${C}L${hx} ${hy}`} stroke="#ff6b6b" strokeWidth="5" strokeLinecap="round" /><circle cx={hx} cy={hy} r="9" fill="#ff6b6b" stroke="#fff" strokeWidth="3" />
      <circle cx={C} cy={C} r="17" fill="#ffc83d" stroke="#d99a00" strokeWidth="3" /><text x={C} y={C + 6} textAnchor="middle" fontFamily="Fredoka" fontWeight="700" fontSize="17" fill="#2a1f5c">{g.t}</text>
    </svg>
  )
}

// ---------- the page ----------
function Pad({ g, tone }: { g: Game; tone: Tone }) {
  const key = (d: number) => (
    <Btn tone={tone} depth={4} silent disabled={!g.live} onClick={() => g.move(d)} aria-label={['Step up', 'Step right', 'Step down', 'Step left'][d]} className="grid size-12 place-items-center !p-0">
      <svg viewBox="0 0 24 24" width="22" height="22" style={{ transform: `rotate(${d * 90}deg)` }} aria-hidden><path d="M12 4l7 8h-4v7H9v-7H5z" fill="currentColor" /></svg>
    </Btn>
  )
  return (
    <div className="grid grid-cols-3 gap-1.5">
      <span />{key(0)}<span />{key(3)}
      <Btn tone="white" depth={4} silent disabled={!g.live} onClick={() => g.move(WAIT)} className="grid size-12 place-items-center !p-0 text-sm">Wait</Btn>
      {key(1)}<span />{key(2)}<span />
    </div>
  )
}

const STYLE: Record<Look, { tone: Tone; sub: string; again: string }> = {
  Film: { tone: 'orange', sub: 'Get out with help from your earlier takes.', again: 'Next take' },
  Echo: { tone: 'violet', sub: 'Get out with help from your own echoes.', again: 'Rewind' },
  Clockwork: { tone: 'lime', sub: 'Get out with help from the toys you wound up before.', again: 'Wind back' },
}

function Play({ room, look, onNext }: { room: Room; look: Look; onNext: () => void }) {
  const g = useGame(room), { tone: tn, sub, again } = STYLE[look]
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const d = ({ ArrowUp: 0, ArrowRight: 1, ArrowDown: 2, ArrowLeft: 3 } as Record<string, number>)[e.key]
      if (d != null) { e.preventDefault(); g.move(d) }
      else if (e.key === ' ' && !(e.target as Element).closest?.('button')) { e.preventDefault(); g.move(WAIT) }
      else if (e.key.toLowerCase() === 'z') g.undo()
      else if (e.key.toLowerCase() === 'r') g.rewind()
      else if (e.key === ',') g.scrub(g.t - 1)
      else if (e.key === '.') g.scrub(g.t + 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  // Once you move, the tab bar goes and the board scrolls up under your thumb, so board, time and keys share one screen.
  const top = useRef<HTMLDivElement>(null), moving = g.canUndo && g.live
  useImmersive(moving)
  useEffect(() => { if (moving) top.current?.scrollIntoView({ block: 'start', behavior: g.reduce ? 'auto' : 'smooth' }) }, [moving, g.reduce])
  const over = g.phase === 'done' || g.phase === 'cant', stars = g.phase === 'done' ? starsFor(g.turns, room.par, g.wrongCant) : 3
  const last = g.cur + 1 === room.selves
  const line = g.msg || (g.phase === 'won' || g.phase === 'final' ? 'And now, all of you together!'
    : g.phase === 'rewind' ? 'Back to the start…'
      : g.t === 0 && g.cur === 0 ? `Reach OUT. You get ${room.selves} selves.`
        : g.t === 0 ? 'Your earlier self walks again as you move.'
          : last ? 'This is your last self. Make for OUT.' : `Park somewhere useful, then tap ${again}.`)
  const side_ = (
    <div className="grid flex-1 content-center gap-2">
      <Btn tone="sun" depth={5} silent disabled={!g.canRewind} onClick={g.rewind} className="!px-2 py-3 text-base leading-tight">◀◀ {again}</Btn>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="white" depth={4} silent disabled={!g.live || !g.canUndo} onClick={g.undo} className="!px-1 py-2 text-sm">Undo</Btn>
        <Btn tone="white" depth={4} disabled={!g.live || !g.walks[g.cur].length} onClick={g.watch} className="!px-1 py-2 text-sm">Play</Btn>
      </div>
      {room.cant && <CantBtn onClick={g.claim} disabled={!g.live || g.wrongCant} className="!py-2 !text-sm" />}
    </div>
  )
  return (
    <div>
      <PageTitle title="Past Me" sub={sub} back="/lab" />
      <div ref={top} className="mb-3 flex scroll-mt-2 items-center justify-between rounded-3xl bg-card px-4 py-1.5 shadow-[0_5px_0_var(--color-side)]">
        <span className="text-sm font-extrabold text-muted">Self <b className="num text-lg text-ink">{g.cur + 1}/{room.selves}</b></span>
        <span className="text-sm font-extrabold text-muted">Turn <b className={`num text-lg ${!room.cant && room.par && g.t > room.par ? 'text-bad' : 'text-ink'}`}>{g.t}</b></span>
        {/* Hidden wherever "Can't be done" is an answer: a missing par would give an impossible room away. */}
        <span className="text-sm font-extrabold text-muted">Par <b className="num text-lg text-ink">{room.cant && !over ? '?' : room.par ?? 'none'}</b></span>
        <button type="button" aria-label="Start this room again" onClick={() => { sfx.tap(); g.reset() }} className="grid size-10 place-items-center text-muted hover:text-ink"><Icon name="refresh" size={20} /></button>
      </div>
      <Board g={g} look={look} />
      <p className="mx-auto mt-2.5 grid min-h-11 max-w-[370px] place-items-center px-2 text-center text-[15px] font-bold leading-snug" aria-live="polite">{over ? '' : line}</p>

      {!over && look !== 'Clockwork' && <>
        {look === 'Film' ? <FilmStrip g={g} /> : <EchoBar g={g} />}
        <div className="mt-4 flex items-center gap-4"><Pad g={g} tone={tn} />{side_}</div>
      </>}
      {!over && look === 'Clockwork' && <>
        <div className="flex items-center justify-between gap-2"><Dial g={g} /><Pad g={g} tone={tn} /></div>
        <div className="mt-3 flex items-center gap-4">
          <div className="flex gap-1.5 rounded-t-2xl border-b-8 border-[#a86a30] pb-1.5">{Array.from({ length: room.selves }, (_, i) => <Who key={i} g={g} i={i} look="Clockwork" size={48} />)}</div>
          {side_}
        </div>
      </>}

      <AnimatePresence>
        {g.phase === 'done' && (
          <motion.div initial={g.reduce ? false : { y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 400, damping: 28 }}>
            <Card className="text-center">
              <div className="flex items-center justify-center gap-3"><Mascot mood={stars === 3 ? 'party' : 'proud'} size={80} /><div className="text-left"><h2 className="font-display text-2xl font-bold">You got you out!</h2><p className="font-semibold text-muted">{g.turns <= (room.par ?? 0) ? 'Right on par.' : `Par is ${room.par}. Who was waiting too long?`}</p></div></div>
              <div className="mt-4 grid grid-cols-3 gap-3"><Tile label="TURNS" tone="orange">{g.turns}</Tile><Tile label="PAR" tone="lilac">{room.par}</Tile><Tile label="STARS" tone="sun">{stars}/3</Tile></div>
              <div className="mt-5 grid grid-cols-2 gap-3"><Btn tone="white" onClick={g.reset}>Again</Btn><Btn tone={tn} onClick={onNext}>Next room</Btn></div>
            </Card>
          </motion.div>
        )}
        {g.phase === 'cant' && g.round >= g.rounds.length && (
          <motion.div initial={g.reduce ? false : { y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: 0.4 }}>
            <Card>
              <h2 className="font-display text-xl font-bold">Right: not even with a hundred of you</h2>
              <p className="mt-1 font-semibold leading-relaxed text-body">The colour is everywhere you could ever stand. Whenever it reaches a pad, a self can wait there, so that door opens and the colour spreads on. It stops here: the ringed pad is behind its own ringed door. You need the door open to reach the pad, and the pad held to open the door.</p>
              <div className="mt-4 grid grid-cols-2 gap-3"><Btn tone="white" onClick={g.reset}>Again</Btn><Btn tone={tn} onClick={onNext}>Next room</Btn></div>
            </Card>
          </motion.div>
        )}
      </AnimatePresence>

      <Lab title="Try the moments">
        {room.par !== null && <Chip on={false} onClick={g.showPar}>Play the par solution</Chip>}
        {SOUNDS.map(([label, play]) => <Chip key={label} on={false} onClick={play}>♪ {label}</Chip>)}
      </Lab>
      <Lab title="Home card"><HomeCard look={look} /></Lab>
    </div>
  )
}

const Lab = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="mt-8 rounded-3xl border-2 border-dashed border-line p-4"><h2 className="mb-3 text-xs font-extrabold uppercase tracking-wider text-muted">Prototype only: {title}</h2><div className="flex flex-wrap gap-2">{children}</div></section>
)

function HomeCard({ look }: { look: Look }) {
  const { tone: tn } = STYLE[look]
  return (
    <div className="flex w-full items-center gap-3 rounded-3xl p-4" style={{ background: face(tn), color: PALETTE[tn][2], boxShadow: `0 5px 0 ${side(tn)}` }}>
      <div className="flex shrink-0 -space-x-4">{[0, 1].map(i => <div key={i} className="size-14"><Self look={look} i={i} live={i === 1} happy={false} t={0} still /></div>)}</div>
      <div><div className="font-display text-xl font-bold">Past Me</div><div className="font-bold opacity-90">Hold the door for yourself</div></div>
    </div>
  )
}

export default function PastMe() {
  const [look, setLook] = useState<Look>('Film')
  const [k, setK] = useState(0)
  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-2 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS.map(v => ({ v, label: v }))} /></div>
      <div className="mb-4 flex justify-center"><Segmented value={k} onChange={setK} options={ROOMS.map((r, i) => ({ v: i, label: r.name }))} /></div>
      <Play key={`${look}-${k}`} look={look} room={ROOMS[k]} onNext={() => setK((k + 1) % ROOMS.length)} />
    </div>
  )
}
