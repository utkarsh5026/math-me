import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react'
import { useReducedMotion } from 'motion/react'
import { Link } from 'react-router-dom'
import { useBuddies } from '../components/buddies/useBuddies'
import { Hearts, HOLD_MS, keyNav, Pennant, TwistCard, usePress } from '../components/MinesPieces'
import { useShow } from '../components/show/stage'
import { useTilt } from '../components/show/tilt'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { useImmersive } from '../lib/immersive'
import { generate, LEVELS, TWISTS, type Level } from '../lib/mines'
import { zip, type Seen } from '../lib/minesDig'
import { useTheme } from '../lib/theme'
import { HoneycombMine, loadCave } from './mines/cave'
import { loadMole, MoleGarden } from './mines/mole'
import { bombsLeft, moment, play, see, start, streakOf, type Move, type MomentName, type Round } from './mines/round'
import { ASPECT, RECT, type DigShow } from './mines/show'
import type { SolidShow } from './mines/solid'
import { hear, type Voice } from './mines/sounds'
import { SugarGlass } from './mines/sugar'

/**
 * Mines, three ways to dig, on the real rules and real boards. Nothing is
 * saved, and there's no XP. See the Mines section of docs/feel/games-2-lift.md.
 */
const LOOKS: { v: Voice; label: string; line: string }[] = [
  { v: 'mole', label: "Mole's garden", line: 'You tap, and the mole does the digging. In 3D.' },
  { v: 'cave', label: 'Honeycomb mine', line: 'You break crunchy honeycomb off a cave wall, and Pi keeps the sweets. In 3D.' },
  { v: 'sugar', label: 'Sugar glass', line: "Today's sweet tiles, but they crack like boiled sugar. Flat." },
]
const MOMENTS: { name: MomentName; label: string }[] = [
  { name: 'one', label: 'Dig one' }, { name: 'eight', label: 'Eight at once' }, { name: 'zip', label: 'A zip round a number' }, { name: 'flag', label: 'Plant a flag' }, { name: 'bomb', label: 'A bomb' }, { name: 'lucky', label: 'A lucky guess' }, { name: 'last', label: 'The last safe cell' },
]
const deal = (level: Level) => start(generate(level, level === 'Easy' ? 'classic' : TWISTS[Math.floor(Math.random() * TWISTS.length)]))

interface StageProps { look: Voice; seen: () => Seen; shown: RefObject<DigShow | null>; children: ReactNode }
function Flat({ look, seen, shown, children }: StageProps) {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), [show] = useState(() => { const s = new SugarGlass(seen()); s.on(h => { hear(look, h) }); return s }), ref = useRef<DigShow | null>(show), cv = useShow(ref)
  useEffect(() => { show.dark = dark; show.calm = calm }, [show, dark, calm])
  useEffect(() => { shown.current = show; return () => { shown.current = null } }, [show, shown])
  return <Frame>{<canvas ref={cv} aria-hidden className="absolute inset-0 size-full" />}{children}</Frame>
}
function Solid({ look, seen, shown, children }: StageProps) {
  const dark = useTheme() === 'dark', calm = !!useReducedMotion(), mole = look === 'mole'
  const make = useCallback((): SolidShow => { const s = mole ? new MoleGarden(seen()) : new HoneycombMine(seen()); s.on(h => { hear(look, h) }); return s }, [look, mole, seen])
  const { canvas, show, live, failed } = useBuddies(make, { now: true, dark, also: mole ? loadMole : loadCave }), box = useRef<HTMLDivElement>(null)
  const tilt = useTilt(at => { show?.lean(at?.x ?? 0, at?.y ?? 0) }, calm)
  useEffect(() => { if (!show) return; show.reset(seen()); shown.current = show; return () => { shown.current = null } }, [show, shown, seen])
  return (
    <div ref={box} onPointerMove={e => { const r = box.current?.getBoundingClientRect(); if (r && e.pointerType === 'mouse') show?.lean(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2) }} onPointerLeave={() => show?.lean(0, 0)}>
      <Frame>
        <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />
        {!live && <p className="absolute inset-0 grid place-items-center p-6 text-center font-semibold text-deep" role="status">{failed ? "This browser can't show the 3D looks. Sugar glass works everywhere." : 'Getting the spade…'}</p>}
        {live && children}
      </Frame>
      {tilt.can && <button type="button" onClick={() => { void tilt.toggle() }} className="mx-auto mt-1 block min-h-11 px-3 text-sm font-bold text-muted">{tilt.on ? 'Tilt: on' : 'Tilt: off'}{tilt.refused ? ' (your phone said no)' : ''}</button>}
    </div>
  )
}
const Frame = ({ children }: { children: ReactNode }) => <div className="relative mx-auto w-full max-w-[420px] overflow-hidden rounded-[28px] bg-[#f3e2cf]" style={{ aspectRatio: ASPECT }}>{children}</div>

/** One real button over each cell. It looks the same wherever the bombs are, because it is only told what you can see. */
function Spot({ i, w, h, name, style, onTap, onLong, onTouch, onPoint }: { i: number; w: number; h: number; name: string; style: CSSProperties; onTap: () => void; onLong: () => void; onTouch: (down: boolean) => void; onPoint: (on: boolean) => void }) {
  const { holding, handlers } = usePress(onTap, onLong), shut = name === 'hidden' || name === 'flagged'
  return (
    <button type="button" data-mine-cell={i} aria-label={name} {...handlers} style={style} onKeyDown={e => { keyNav(e, i, w, h, onLong) }}
      onPointerDown={e => { handlers.onPointerDown(e); onTouch(true) }} onPointerUp={() => { handlers.onPointerUp(); onTouch(false) }} onPointerCancel={() => { handlers.onPointerCancel(); onTouch(false) }}
      onPointerEnter={e => { if (e.pointerType === 'mouse') onPoint(true) }} onPointerLeave={() => { handlers.onPointerLeave(); onTouch(false); onPoint(false) }} onFocus={() => { onPoint(true) }} onBlur={() => { onPoint(false) }}
      className="absolute touch-manipulation select-none rounded-xl outline-none focus-visible:ring-4 focus-visible:ring-violet">
      {holding && shut && <svg aria-hidden viewBox="0 0 40 40" className="pointer-events-none absolute inset-0 size-full -rotate-90"><circle cx={20} cy={20} r={15} fill="none" stroke="#fff" strokeWidth={3.5} strokeLinecap="round" pathLength={1} strokeDasharray="1 1"><animate attributeName="stroke-dashoffset" from="1" to="0" dur={`${HOLD_MS / 1000}s`} fill="freeze" /></circle></svg>}
    </button>
  )
}

export default function MinesDig() {
  const [look, setLook] = useState<Voice>('mole'), [level, setLevel] = useState<Level>('Easy'), [mode, setMode] = useState<'dig' | 'flag'>('dig')
  const [round, setRound] = useState<Round>(() => deal('Easy')), now = useRef(round), shown = useRef<DigShow | null>(null), [took, setTook] = useState<string | null>(null), timers = useRef<number[]>([])
  useImmersive(true)
  const seen = useCallback(() => see(now.current), [])
  const stop = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => stop, [])
  const put = (r: Round) => { now.current = r; setRound(r); shown.current?.reset(see(r)); setTook(null) }
  const fresh = (l: Level) => { stop(); setLevel(l); put(deal(l)) }
  /** The rules answer first, and then the picture is told. So a fast second tap always meets the right board. */
  const act = (m: Move) => {
    const d = play(now.current, m); now.current = d.r; setRound(d.r); shown.current?.play(see(d.r), d.tell)
    if (d.tell.k === 'open') { const n = d.tell.cells.length, z = zip(d.r.b.w, d.tell.from, d.tell.cells), last = z[z.length - 1]; if (n > 1) setTook(`${n} cells, last lid gone after ${(last.at + last.dur).toFixed(2)} s`); else setTook(null) }
  }
  const tap = (i: number, primary: boolean) => { stop(); const c = see(now.current).cells[i]; act({ do: c.s === 'open' ? 'chord' : (mode === 'dig') === primary ? 'dig' : 'flag', i }) }
  const jump = (name: MomentName) => { stop(); const m = moment(name, 1 + Math.floor(Math.random() * 40)); put(m.round); setLevel(m.round.b.w === 5 ? 'Easy' : 'Medium'); timers.current.push(window.setTimeout(() => { act(m.move) }, 1000)) }
  const streak = () => { stop(); const s = streakOf(1 + Math.floor(Math.random() * 40)); put(s.round); setLevel('Medium'); s.moves.forEach((m, k) => { timers.current.push(window.setTimeout(() => { act(m) }, 1000 + k * 430)) }) }
  const s = see(round), { w, h } = s, L = LOOKS.find(x => x.v === look)!, Stage = look === 'sugar' ? Flat : Solid
  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Mines: digging" back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={look} onChange={v => { stop(); setLook(v) }} options={LOOKS.map(x => ({ v: x.v, label: x.label }))} /></div>
      <p className="mb-2 text-center text-sm font-semibold text-muted">{L.line}</p>
      {round.b.twist !== 'classic' && <div className="mb-2"><TwistCard twist={round.b.twist} bad={false} /></div>}
      <div className="mb-2 flex min-h-8 items-center justify-between text-sm font-bold text-muted">
        <Hearts n={round.hearts} />
        <span aria-live="polite">{round.streak >= 3 && round.phase === 'play' ? <b className="rounded-full bg-sun px-2.5 py-0.5 font-display text-deep">Sweet ×{round.streak}</b> : null}</span>
        <span><b className="num text-ink">{bombsLeft(round)}</b> bombs left</span>
      </div>
      <Stage key={look} look={look} seen={seen} shown={shown}>
        <div role="grid" aria-label={`Mines board, ${w} by ${h}`} className="absolute" style={{ left: `${RECT.left}%`, top: `${RECT.top}%`, width: `${RECT.width}%`, height: `${RECT.height}%` }}>
          {s.cells.map((c, i) => <Spot key={i} i={i} w={w} h={h} name={c.s === 'open' ? (c.n ? `${c.n}${c.done ? ', done' : ''}` : 'empty') : c.s === 'flag' ? 'flagged' : c.s === 'boom' || c.s === 'mine' ? 'mine' : c.s === 'candy' ? 'candy' : 'hidden'}
            style={{ left: `${((i % w) / w) * 100}%`, top: `${(Math.floor(i / w) / h) * 100}%`, width: `${100 / w}%`, height: `${100 / h}%` }}
            onTap={() => { tap(i, true) }} onLong={() => { tap(i, false) }} onTouch={down => { shown.current?.touch(down ? i : -1) }} onPoint={on => { shown.current?.point(on ? i : -1) }} />)}
        </div>
      </Stage>
      <div className="mt-3 flex items-center justify-between gap-2">
        {round.phase === 'play' ? <div className="flex rounded-2xl bg-soft p-1" role="radiogroup" aria-label="What a tap does">
          {(['dig', 'flag'] as const).map(m => <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => { setMode(m) }} className={`flex min-h-11 items-center gap-1.5 rounded-xl px-4 font-display font-bold text-ink ${mode === m ? 'bg-pink text-deep shadow-[0_3px_0_#d65a8a]' : ''}`}>{m === 'flag' && <Pennant size={16} />}{m === 'dig' ? 'Dig' : 'Flag'}</button>)}
        </div> : <p className="font-display text-lg font-bold text-ink" role="status">{round.phase === 'won' ? 'All sweets!' : 'Out of hearts'}</p>}
        <Btn tone="pink" depth={4} className="!px-4 !py-2" onClick={() => { fresh(level) }}>New board</Btn>
      </div>
      <p className="mt-2 text-center text-sm font-semibold text-muted">{took ?? `Tap to ${mode}, hold for the other. Tap a number with a green ring to open the rest around it.`}</p>
      <Card className="mt-4">
        <p className="mb-2 font-bold text-muted">Jump to a moment</p>
        <div className="flex flex-wrap gap-2">
          {MOMENTS.map(m => <Btn key={m.name} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => { jump(m.name) }}>{m.label}</Btn>)}
          <Btn tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={streak}>A Sweet streak</Btn>
        </div>
        <p className="mb-2 mt-4 font-bold text-muted">Board</p>
        <Segmented value={level} onChange={fresh} options={LEVELS.map(l => ({ v: l, label: l }))} />
        <p className="mt-4 text-sm font-semibold text-muted"><Link to="/mines" className="font-bold text-violet underline">Today's Mines</Link>, to compare.</p>
      </Card>
    </div>
  )
}
