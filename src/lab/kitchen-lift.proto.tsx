import { useEffect, useRef, useState, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { CantBtn, LevelBar } from '../components/PuzzleKit'
import { Clocks, Count, Ticket, Why } from '../components/KitchenPieces'
import Mascot from '../components/Mascot'
import { mayPlay } from '../components/show/stage'
import { busiest, canSend, clock, FOOD, generate, LEVELS, RULES, solve, START, starsFor, STATION_NAME, wait, type Board, type Level, type State } from '../lib/kitchen'
import { boom, hiss, tone } from '../lib/audio'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { useTheme } from '../lib/theme'
import { Scene3, type Look, type Say } from './kitchenScene3d'
import { Painter } from './solid3d'

/** Kitchen's second lift: two looks in real 3D, on the real rules. Nothing is saved here. */

const HI = [523, 587, 659, 784, 880, 1047, 880, 784]
const snd = {
  /** The cooks are the band: the knife ticks, the pan shakes, the oven is the bass, and all three together get a tune. */
  beat(n: number, [cut, fry, bake]: readonly boolean[]) {
    const s = n % 8
    if (cut && [0, 2, 3, 5, 6].includes(s)) { tone(1900, 0, 0.03, 'triangle', 0.04); boom(330, 0, 0.05, 0.06, 210) }
    if (fry) hiss(0, 0.06, s % 2 ? 0.05 : 0.022, 6500, 3800)
    if (bake && (s === 0 || s === 3 || s === 6)) boom(s ? 98 : 131, 0, 0.13, 0.15, s ? 82 : 110)
    if (cut && fry && bake) tone(HI[(n * 3) % 8], 0, 0.12, 'triangle', 0.06)
  },
  fly() { tone(330, 0, 0.2, 'sine', 0.07, 880); hiss(0, 0.18, 0.03, 900, 3200) },
  grab() { tone(440, 0, 0.07, 'sine', 0.08, 620) }, drop() { boom(200, 0, 0.09, 0.1, 120) }, boing() { tone(260, 0, 0.12, 'triangle', 0.08, 420) },
  spit() { boom(420, 0, 0.07, 0.12, 140); hiss(0, 0.07, 0.06, 2600, 700) }, pop() { tone(700, 0, 0.05, 'sine', 0.09, 1500) },
  poke() { tone(300, 0, 0.09, 'sine', 0.1, 560); tone(560, 0.09, 0.12, 'sine', 0.08, 320) }, bang() { boom(120, 0, 0.13, 0.2, 55); hiss(0, 0.05, 0.06, 1400, 400) },
  stack(n: number) { boom(170, 0, 0.12, 0.16, 90); tone(392 * 2 ** ((n * 2) / 12), 0.02, 0.18, 'triangle', 0.09) },
  cheer() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.55 + i * 0.07, 0.3, 'triangle', 0.07)); hiss(0.5, 0.7, 0.03, 2500, 6000) },
}
function play(e: Say) {
  if (!mayPlay()) return
  const on = getData().sound
  if (e.k === 'off') { sfx.kitchenDing(e.n, e.ready); buzz(e.ready ? 15 : 6) } else if (e.k === 'on') sfx.kitchenOn(e.m)
  else if (e.k === 'busy' || e.k === 'wrong') { sfx.kitchenNo(); buzz(25) } else if (e.k === 'undo') sfx.kitchenRewind()
  else if (e.k === 'served') { if (e.how === 'late') sfx.kitchenLate(); else sfx.kitchenServed(e.how === 'best'); buzz(e.how === 'best' ? 60 : 30) }
  else if (e.k === 'wait' || e.k === 'cooking' || e.k === 'ready') sfx.tap()
  else if (!on) return
  else if (e.k === 'beat') snd.beat(e.n, e.who); else if (e.k === 'stack') { snd.stack(e.n); buzz(20) } else if (e.k === 'bang') { snd.bang(); buzz(30) }
  else if (e.k === 'fly') { snd.fly(); buzz(8) } else if (e.k === 'grab') snd.grab(); else if (e.k === 'drop') snd.drop(); else if (e.k === 'spit') snd.spit(); else if (e.k === 'pop') snd.pop(); else if (e.k === 'poke') snd.poke(); else if (e.k === 'cheer') snd.cheer(); else if (e.k === 'boing') snd.boing()
}

const painters = new WeakMap<HTMLCanvasElement, Painter>()
function Stage({ scene, label, onFail }: { scene: RefObject<Scene3>; label: string; onFail: () => void }) {
  const cv = useRef<HTMLCanvasElement>(null), top = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = cv.current!, o = top.current!, two = o.getContext('2d')!
    let P = painters.get(c), raf = 0, last = performance.now()
    try { if (!P) { P = new Painter(c); painters.set(c, P) } } catch { onFail(); return }
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const dt = Math.min(0.05, (now - last) / 1000), s = scene.current, w = c.clientWidth, h = c.clientHeight, d = Math.min(2, devicePixelRatio || 1)
      last = now
      if (!w || !h) return
      if (c.width !== Math.round(w * d)) { c.width = o.width = Math.round(w * d); c.height = o.height = Math.round(h * d) }
      for (let k = dt; k > 0; k -= 1 / 60) s.update(Math.min(k, 1 / 60))
      s.paint(P!, c.width, c.height); two.setTransform(d, 0, 0, d, 0, 0); s.over2d(two, w, h)
    }
    raf = requestAnimationFrame(frame)
    return () => cancelAnimationFrame(raf)
  }, [scene, onFail])
  const at = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height] as const }
  return (
    <div className="relative mx-auto mt-2 w-full max-w-[min(440px,56svh)] cursor-grab touch-none select-none overflow-hidden rounded-3xl shadow-[0_6px_0_var(--color-side)] active:cursor-grabbing" style={{ aspectRatio: '1 / 0.94' }} role="img" aria-label={label}
      onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); scene.current.down(...at(e)) }} onPointerMove={e => scene.current.moved(...at(e))} onPointerUp={e => scene.current.up(...at(e))} onPointerCancel={e => scene.current.up(...at(e))} onPointerLeave={() => scene.current.leave()}>
      <canvas ref={cv} className="absolute inset-0 size-full" /><canvas ref={top} className="pointer-events-none absolute inset-0 size-full" />
    </div>
  )
}

/** A kitchen of the kind a button needs. */
const deal = (l: Level, can?: boolean) => generate(l, Math.random, can)
const words = (b: Board, e: Say): string | null => {
  const min = (n: number) => `${n} ${n === 1 ? 'minute' : 'minutes'}`
  if (e.k === 'busy') return `The ${STATION_NAME[e.m]} is busy for ${min(e.left)} more.`
  if (e.k === 'cooking') return `${FOOD[b.dishes[e.d]].name}: ${min(e.left)} left at the ${STATION_NAME[e.m]}.`
  if (e.k === 'ready') return `${FOOD[b.dishes[e.d]].name}: all done.`
  if (e.k === 'wrong') return `Not the ${STATION_NAME[e.m]} yet. Its steps go left to right.`
  return null
}

export default function KitchenLift() {
  const [look, setLook] = useState<Look>('dragon'), [level, setLevel] = useState<Level>('Easy'), [board, setBoard] = useState(() => deal('Easy'))
  const [st, setSt] = useState<{ s: State; moves: number; moving: boolean }>({ s: START, moves: 0, moving: false }), [now, setNow] = useState(0), [msg, setMsg] = useState('')
  const [phase, setPhase] = useState<'play' | 'served' | 'end' | 'cant'>('play'), [wrong, setWrong] = useState(false), [failed, setFailed] = useState(false), [fail] = useState(() => () => setFailed(true))
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), scene = useRef<Scene3>(null!)
  if (!scene.current) scene.current = new Scene3(board, look)

  const start = (b: Board, l = look) => { scene.current = new Scene3(b, l); setBoard(b); setSt({ s: START, moves: 0, moving: false }); setNow(0); setMsg(''); setPhase('play'); setWrong(false) }
  const sync = () => { const c = scene.current.core; setSt({ s: c.state, moves: c.hist.length, moving: c.moving }) }
  useEffect(() => {
    const s = scene.current
    s.dark = dark; s.calm = calm
    s.tell = e => {
      play(e)
      const say = words(board, e)
      if (say) setMsg(say)
      if (e.k === 'send' || e.k === 'wait' || e.k === 'undo') { setMsg(''); sync() }
      if (e.k === 'minute') setNow(e.t)
      if (e.k === 'rest') { sync(); setNow(s.core.now) }
      if (e.k === 'served') { sync(); if (s.core.served) { setNow(s.core.now); setPhase('served') } }
    }
  })
  useEffect(() => { if (phase !== 'served') return; const id = setInterval(() => { if (scene.current.done) setPhase('end') }, 100); return () => clearInterval(id) }, [phase])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { const d = Number(e.key) - 1, s = scene.current; if (phase !== 'play') return; if (e.key === 'z') s.undo(); else if (e.key === 'w') s.core.wait(); else if (d >= 0 && d < board.dishes.length) s.core.tap(d) }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  })

  const live = phase === 'play', next = live && !st.moving ? wait(board, st.s) : null, cant = board.par === null, hard = RULES[level].impossible > 0
  const claim = () => { if (cant) { setPhase('cant'); setMsg(''); scene.current.proof() } else { setWrong(true); sfx.wrong(); setMsg('It can be done!') } }
  const moment = (how: 'best' | 'good' | 'late') => { start(board); scene.current.calm = calm; scene.current.dark = dark; scene.current.tell = play; scene.current.show(how) }
  /** Sends whatever is free until everybody who can work does. */
  const rush = () => { const b = deal('Hard', true); start(b); setTimeout(() => { let n = 0; const id = setInterval(() => { const s = scene.current; if (n++ > 3 || s.core.moving) { clearInterval(id); return } const d = b.dishes.findIndex((_, i) => canSend(b, s.core.state, i)); if (d >= 0) s.core.tap(d) }, 350) }, 1400) }
  const why = () => { const b = deal('Medium', false); setLevel('Medium'); start(b); setTimeout(() => { setPhase('cant'); scene.current.proof() }, 1500) }

  if (failed) return <Card>This browser has no WebGL 2, so the 3D looks can't be shown. The built game would fall back to today's kitchen.</Card>
  const end = st.s.t
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Kitchen in 3D" sub="Two looks. Tap a dish, or grab it and throw it." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={look} onChange={l => { setLook(l); start(board, l) }} options={[{ v: 'dragon', label: 'Three-headed dragon' }, { v: 'party', label: 'Dinner party' }]} /></div>
      <LevelBar levels={LEVELS} level={level} onLevel={l => { setLevel(l); start(deal(l)) }} info={<span>{board.dishes.length} dishes</span>} newLabel="New kitchen" onNew={() => start(deal(level))} />
      <Clocks kitchen={board} now={now} best={hard && live && !wrong ? '?' : cant ? '–' : clock(board, board.par!)} />
      <Stage scene={scene} onFail={fail} label={`A kitchen at ${clock(board, now)}`} />
      <div className="mx-auto mt-2.5 grid max-w-[min(440px,56svh)] gap-1.5" style={{ gridTemplateColumns: `repeat(${board.dishes.length}, 1fr)` }}>
        {board.dishes.map((f, d) => <Ticket key={f} kitchen={board} d={d} log={st.s.log} now={now} ready={live && !st.moving && canSend(board, st.s, d)} lit={phase === 'cant' ? busiest(board) : null} off={!live} onClick={() => scene.current.core.tap(d)} />)}
      </div>
      {(live || phase === 'served') && <>
        <div className="mx-auto mt-2 flex min-h-14 max-w-[430px] items-center gap-2">
          <Mascot mood={msg ? 'think' : 'focus'} size={44} /><p className="flex-1 text-[15px] font-bold leading-snug" aria-live="polite">{msg || (st.moving ? 'Cooking…' : !st.s.log.length ? 'Tap a dish, or throw it.' : 'Who goes next?')}</p>
          <Btn tone="white" depth={4} silent disabled={!st.moves || !live} onClick={() => scene.current.undo()} className="shrink-0 !px-4 !py-2 text-base">Undo</Btn>
        </div>
        <div className="mx-auto mt-1 grid max-w-[430px] grid-cols-2 gap-3">
          <Btn tone="sun" depth={5} silent disabled={!next} onClick={() => scene.current.core.wait()} className={`!py-2.5 text-base ${hard ? '' : 'col-span-2'}`}>{next ? `Wait ${next.t - st.s.t} min` : 'Wait'}</Btn>
          {hard && <CantBtn onClick={claim} disabled={wrong || st.moving || !live} className="!py-2.5" />}
        </div>
      </>}
      {phase === 'cant' && <Card className="mt-3"><h2 className="font-display text-xl font-bold">Right, it can't be done</h2><Count kitchen={board} /><div className="mt-3 text-center"><Btn onClick={() => start(deal(level))}>Next kitchen</Btn></div></Card>}
      {phase === 'end' && <div className="mt-3 grid gap-3">
        <p className="text-center font-display text-2xl font-bold">{cant ? "This one couldn't be done" : `Ready at ${clock(board, end)} ${'★'.repeat(starsFor(board, end, wrong))}`}</p>
        <Why kitchen={board} log={st.s.log} title="What each station did" />
        <Btn onClick={() => start(deal(level))}>Next kitchen</Btn>
      </div>}
      <Card className="mt-5">
        <h2 className="font-display text-lg font-bold">Jump to a moment</h2>
        <div className="mt-2 flex flex-wrap gap-2">
          {([['Perfect', () => moment('best')], ['Served', () => moment('good')], ['Late', () => moment('late')], ['Everyone cooking', rush], ["Can't be done", why]] as const).map(([t, f]) => <Btn key={t} tone="lilac" depth={4} onClick={f} className="!px-3 !py-2 text-sm">{t}</Btn>)}
          <Btn tone="lilac" depth={4} onClick={() => { const s = scene.current, a = solve(board, s.core.state).first; if (a === 'wait') s.core.wait(); else if (a !== null) s.core.tap(a) }} className="!px-3 !py-2 text-sm">Best next move</Btn>
        </div>
        <p className="mt-3 text-sm font-semibold leading-relaxed text-muted">Drag beside the dishes to look round. Throw a dish at a cook, or flick it upwards. Poke a cook. Throw one at the wrong cook.</p>
      </Card>
    </div>
  )
}
