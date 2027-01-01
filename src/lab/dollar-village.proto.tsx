import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import Mascot from '../components/Mascot'
import { CAST, fmt } from '../components/DollarPieces'
import { useBuddies } from '../components/buddies/useBuddies'
import { useShow } from '../components/show/stage'
import { useTilt } from '../components/show/tilt'
import { adjacency, generate, LEVELS, solve, solved, starsFor, tap, total, type Level } from '../lib/dollar'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import type { Tell, Village } from './blender/villageShow'
import { DrawnVillage } from './blender/villageDrawn'
import { villageSound } from './blender/villageSound'
import folkBin from './blender/villageFolk.bin?url'
import clayBin from './blender/villageClay.bin?url'
import paperBin from './blender/villagePaper.bin?url'

/**
 * The Dollar Game as a village, in three looks on the game's own rules, par
 * and boards (src/lib/dollar.ts). Nothing is saved, and there's no XP.
 */
type Look = 'canyon' | 'book' | 'drawn'
type Edges = readonly (readonly [number, number])[]
/** One board, and what plays by itself when it opens. */
interface Setup { id: number; edges: Edges; money: readonly number[]; par: number | null; auto?: { tap?: number; stars?: number; proof?: boolean } }
const LOOKS: { v: Look; label: string; line: string }[] = [
  { v: 'canyon', label: 'Clay canyon', line: 'Candle houses of fired clay, in the last sun of the day.' },
  { v: 'book', label: 'Pop-up book', line: 'Paper houses that stand up out of debt and sink into the page in it.' },
  { v: 'drawn', label: 'Drawn', line: 'Today’s villagers with houses, flat. Nothing to download.' },
]
const models = (own: string) => import('../components/buddies/painter').then(p => Promise.all([p.loadModels(folkBin, true), p.loadModels(own, true)]))
const canyon = async () => { const [m] = await Promise.all([import('./blender/villageClay'), models(clayBin)]); return (e: Edges, m0: readonly number[]): Village => new m.ClayVillage(e, m0) }
const book = async () => { const [m] = await Promise.all([import('./blender/villagePaper'), models(paperBin)]); return (e: Edges, m0: readonly number[]): Village => new m.PaperVillage(e, m0) }

let ids = 0
const real = (level: Level, impossible?: boolean): Setup => { const b = generate(level, Math.random, undefined, impossible); return { id: ++ids, edges: b.edges, money: b.money, par: b.par } }
const RING5: Edges = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 2]]
/** Small boards that show one moment each. The taps are real ones. */
const MOMENTS: { label: string; of: () => Setup }[] = [
  { label: 'Out of debt', of: () => ({ id: ++ids, edges: RING5, money: [0, 2, -1, -2, 3], par: null, auto: { tap: 1 } }) },
  { label: 'Into debt', of: () => ({ id: ++ids, edges: RING5, money: [2, 0, 1, -1, 1], par: null, auto: { tap: 1 } }) },
  { label: 'Gives to everyone', of: () => ({ id: ++ids, edges: RING5, money: [6, -1, -2, 1, -3], par: null, auto: { tap: 0 } }) },
  { label: 'A good evening', of: () => ({ id: ++ids, edges: RING5, money: [4, -1, 0, 1, -1], par: 1, auto: { tap: 0, stars: 2 } }) },
  { label: 'A perfect evening', of: () => ({ id: ++ids, edges: RING5, money: [4, -1, 0, 1, -1], par: 1, auto: { tap: 0, stars: 3 } }) },
  { label: 'Can’t be done', of: () => ({ ...real('Medium', true), auto: { proof: true } }) },
]
const pick = (a: readonly string[]) => a[Math.floor(Math.random() * a.length)]

export default function DollarVillage() {
  const [look, setLook] = useState<Look>('canyon'), [level, setLevel] = useState<Level>('Easy'), [set, setSet] = useState<Setup>(() => real('Easy')), [figures, setFigures] = useState(true)
  const open = (s: Setup) => { setSet(s); window.scrollTo({ top: 0 }) }
  return (
    <div className="mx-auto max-w-xl select-none">
      <PageTitle title="Dollar Game" back="/lab" sub="Tap a villager and they give $1 down every path. Get everyone to $0 or more." />
      <div className="mb-1 flex justify-center"><Segmented value={look} onChange={setLook} options={LOOKS.map(l => ({ v: l.v, label: l.label }))} /></div>
      <p className="mb-2 text-center text-sm font-bold text-muted">{LOOKS.find(l => l.v === look)!.line}</p>
      <Board key={`${look}${set.id}`} look={look} set={set} figures={figures} onNext={() => { open(real(level)) }} onAgain={() => { open({ ...set, id: ++ids }) }} />
      <Card className="mt-5">
        <p className="mb-2 font-bold text-muted">Read it without numbers</p>
        <p className="mb-2 font-semibold text-body">A coin on the doorstep is $1. A patch on the roof is $1 owed. No patches, and the fire is lit.</p>
        <Segmented value={figures ? 'on' : 'off'} onChange={v => { setFigures(v === 'on') }} options={[{ v: 'on', label: 'With numbers' }, { v: 'off', label: 'Without' }]} />
        <p className="mb-2 mt-4 font-bold text-muted">Watch a moment</p>
        <div className="flex flex-wrap gap-2">{MOMENTS.map(m => <Btn key={m.label} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => { open(m.of()) }}>{m.label}</Btn>)}</div>
        <p className="mb-2 mt-4 font-bold text-muted">New board</p>
        <Segmented value={level} onChange={l => { setLevel(l); open(real(l)) }} options={LEVELS.map(l => ({ v: l, label: l }))} />
      </Card>
    </div>
  )
}

interface Said { id: number; v: number; text: string }
function Board({ look, set, figures, onNext, onAgain }: { look: Look; set: Setup; figures: boolean; onNext: () => void; onAgain: () => void }) {
  const adj = useRef(adjacency(set.money.length, set.edges)).current, [money, setMoney] = useState<readonly number[]>(set.money), now = useRef(set.money), [log, setLog] = useState<number[]>([]), [end, setEnd] = useState<null | { stars: number } | 'cant'>(null), [sheet, setSheet] = useState(false), [wrong, setWrong] = useState(false), [said, setSaid] = useState<Said | null>(null), [note, setNote] = useState('')
  const show = useRef<Village | null>(null), timers = useRef<number[]>([]), calm = !!useReducedMotion(), over = useRef(false), count = useRef(0)
  const later = useCallback((f: () => void, ms: number) => { timers.current.push(window.setTimeout(f, ms)) }, [])
  useEffect(() => () => { timers.current.forEach(clearTimeout) }, [])
  const say = useCallback((v: number, text: string) => { const id = ++ids; setSaid({ id, v, text }); later(() => { setSaid(s => (s?.id === id ? null : s)) }, 1500) }, [later])
  const finish = useCallback(() => {
    if (over.current) return
    over.current = true; const stars = set.auto?.stars ?? starsFor(count.current, set.par, wrong)
    later(() => { show.current?.finish(stars); setEnd({ stars }); buzz(30) }, calm ? 0 : 260); later(() => { setSheet(true) }, calm ? 700 : 3600)
  }, [set, wrong, calm, later])
  const hear = useCallback((e: Tell) => {
    if (e.k === 'leave') { villageSound.leave(e.i); buzz(8) }
    else if (e.k === 'land') { villageSound.clink(e.i); if (show.current!.homes[e.v].m <= 0) villageSound.rip(); if (solved(now.current) && !show.current!.busy) finish() }
    else if (e.k === 'free') { villageSound.door(); say(e.v, CAST[e.v].free) }
    else if (e.k === 'broke') { villageSound.out(); say(e.v, pick(CAST[e.v].broke)) }
    else if (e.k === 'dusk') villageSound.dusk()
    else if (e.k === 'light') villageSound.light(e.i)
    else if (e.k === 'dance') villageSound.dance(show.current?.done?.stars ?? 2)
    else if (e.k === 'pair') villageSound.pair(e.i)
    else { villageSound.sum(); later(() => { setSheet(true) }, 900) }
  }, [finish, say, later])
  const press = (v: number) => {
    const s = show.current; if (!s) return
    // A tap during the evening goes straight to the score; before that, every villager can give, debt or not.
    if (end) { if (end !== 'cant') { s.poke(v); setSheet(true) } return }
    if (over.current) return
    const m = tap(now.current, adj, v); now.current = m; count.current++; setMoney(m); setLog(l => [...l, v]); setNote('')
    villageSound.roll(); s.give(v); if (Math.random() < 0.3) say(v, pick(CAST[v].give)); if (solved(m) && !s.busy) finish()
  }
  const undo = () => { if (!log.length || over.current) return; sfx.tap(); const l = log.slice(0, -1), m = l.reduce((a, v) => tap(a, adj, v), [...set.money]); setLog(l); count.current = l.length; now.current = m; setMoney(m); setNote(''); show.current?.set(m) }
  const cant = useCallback(() => {
    if (over.current || !show.current) return
    if (total(now.current) < 0) { over.current = true; setEnd('cant'); show.current.proof(); return }
    sfx.wrong(); setWrong(true); const left = solve(now.current, adj); setNote(left ? `It can be done, in ${left.par} more ${left.par === 1 ? 'tap' : 'taps'}.` : 'It can be done.')
  }, [adj])
  const ready = (s: Village) => {
    s.figures = figures; s.tell = hear; if (show.current === s) return
    show.current = s
    if (import.meta.env.DEV) (window as unknown as { village: unknown }).village = { s, press, cant }
    if (set.auto) later(() => { if (set.auto!.proof) cant(); else press(set.auto!.tap!) }, 1000)
  }
  useEffect(() => { if (show.current) show.current.figures = figures }, [figures])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (/^[1-7]$/.test(e.key) && +e.key <= money.length) press(+e.key - 1); else if (e.key.toLowerCase() === 'z') undo() }
    window.addEventListener('keydown', key); return () => { window.removeEventListener('keydown', key) }
  })
  const debts = money.filter(m => m < 0).length, Stage = look === 'drawn' ? FlatStage : look === 'canyon' ? CanyonStage : BookStage
  const label = `Village of ${money.length}: ${money.map((m, v) => `${CAST[v].name} ${m < 0 ? `owes $${-m}` : `has $${m}`}`).join(', ')}`
  return (
    <div>
      <div className="mb-2 flex items-center justify-between rounded-3xl bg-card px-4 py-1.5 text-sm font-extrabold text-muted shadow-[0_5px_0_var(--color-side)]">
        <span>Taps <b className="num font-display text-lg text-ink">{log.length}</b></span><span>In debt <b className={`num font-display text-lg ${debts ? 'text-bad' : 'text-ink'}`}>{debts}</b></span><span>Par <b className="num font-display text-lg text-ink">{set.par ?? '?'}</b></span>
      </div>
      <Stage edges={set.edges} money={set.money} onReady={ready} label={label} said={said} onPress={press} calm={calm} over={!!end} names={money.map((m, v) => `${CAST[v].name}: ${m < 0 ? `owes $${-m}` : `has $${m}`}`)} />
      <p className="sr-only" aria-live="polite">{said ? `${CAST[said.v].name}: ${said.text}` : ''}</p>
      <AnimatePresence mode="wait">
        {sheet && end ? (
          <motion.div key="end" initial={calm ? false : { y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-3"><Card className="text-center">
            <div className="flex items-center justify-center gap-2"><Mascot mood={end === 'cant' ? 'aha' : 'party'} size={52} /><h2 className="font-display text-2xl font-bold">{end === 'cant' ? 'Right, it can’t be done' : 'Nobody is in debt!'}</h2></div>
            <p className="mt-1 font-semibold text-body">{end === 'cant' ? `Every coin has paid for a patch, and ${-total(money)} ${total(money) === -1 ? 'patch is' : 'patches are'} left. Giving only moves coins, so the sum stays at ${fmt(total(money))}.` : `${'★'.repeat(end.stars)}${'☆'.repeat(3 - end.stars)}  ${log.length} ${log.length === 1 ? 'tap' : 'taps'}, par ${set.par ?? '?'}`}</p>
            <div className="mt-3 flex justify-center gap-3"><Btn tone="white" depth={5} onClick={onAgain}>Again</Btn><Btn onClick={onNext}>Next board</Btn></div>
          </Card></motion.div>
        ) : !end && (
          <motion.div key="play" exit={{ opacity: 0 }} className="mt-3">
            {note && <p role="status" className="mb-2 rounded-2xl bg-soft px-3 py-2 text-[15px] font-bold">{note}</p>}
            <div className="grid grid-cols-2 gap-3"><Btn tone="white" depth={5} className="px-3 text-base" disabled={!log.length} onClick={undo}>Undo</Btn><CantBtn disabled={wrong} onClick={cant} /></div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

interface StageProps { edges: Edges; money: readonly number[]; onReady: (s: Village) => void; label: string; said: Said | null; onPress: (v: number) => void; calm: boolean; over: boolean; names: readonly string[] }
const CanyonStage = (p: StageProps) => <SolidStage {...p} also={canyon} back="#e0a27e" />
const BookStage = (p: StageProps) => <SolidStage {...p} also={book} back="#8fc4b8" />
function SolidStage({ also, back, ...p }: StageProps & { also: () => Promise<(e: Edges, m: readonly number[]) => Village>; back: string }) {
  const dark = useTheme() === 'dark', { canvas, show, live, failed } = useBuddies((_, make) => make(p.edges, p.money), { now: true, dark, also })
  const ready = useRef(p.onReady); useEffect(() => { ready.current = p.onReady }); useEffect(() => { if (show) ready.current(show) }, [show])
  return <Frame {...p} show={show} back={back}>{failed ? <p role="status" className="p-4 font-semibold text-deep">This browser can’t show the 3D village. Try Drawn.</p> : <canvas ref={canvas} role="img" aria-label={p.label} className={`absolute inset-0 size-full transition-opacity duration-300 ${live ? '' : 'opacity-0'}`} />}</Frame>
}
function FlatStage(p: StageProps) {
  const dark = useTheme() === 'dark', [show] = useState<Village>(() => new DrawnVillage(p.edges, p.money)), ref = useRef<Village | null>(show), cv = useShow(ref)
  useEffect(() => { show.dark = dark; show.pi.calm = p.calm }, [show, dark, p.calm])
  const ready = useRef(p.onReady); useEffect(() => { ready.current = p.onReady }); useEffect(() => { ready.current(show) }, [show])
  return <Frame {...p} show={show} back="#bfe6a4"><canvas ref={cv} role="img" aria-label={p.label} className="absolute inset-0 size-full" /></Frame>
}
/** The picture, a real button over every villager, and what somebody says. */
function Frame({ show, back, said, onPress, calm, names, over, children }: StageProps & { show: Village | null; back: string; children: React.ReactNode }) {
  const tilt = useTilt(at => { if (show) show.tilt = at }, calm)
  const head = said && show ? show.head(said.v) : null
  return (
    <div className="relative mx-auto w-full max-w-[460px] overflow-hidden rounded-[28px] shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: 0.94, background: back, touchAction: 'manipulation' }}>
      {children}
      {show?.at.map(([x, z], v) => { const s = show.spot([x, 0.28, z + 0.14]); return <button key={v} type="button" aria-label={names[v]} aria-disabled={over} onPointerDown={e => { e.preventDefault(); onPress(v) }} onClick={e => { if (e.detail === 0) onPress(v) }} className="absolute rounded-3xl outline-none focus-visible:ring-4 focus-visible:ring-violet" style={{ left: `${s.x * 100 - 12}%`, top: `${s.y * 100 - 12}%`, width: '24%', height: '24%' }} /> })}
      <AnimatePresence>
        {said && head && <motion.p key={said.id} aria-hidden initial={calm ? { opacity: 0 } : { scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.1 } }} transition={{ type: 'spring', stiffness: 480, damping: 20 }}
          className="pointer-events-none absolute z-10 w-max rounded-2xl bg-white px-2.5 py-1 font-display text-[15px] font-bold leading-tight text-[#2a1f5c] shadow-[0_3px_0_#0003]"
          style={{ left: `${head.x * 100}%`, top: `${Math.max(8, head.y * 100)}%`, translate: `${-head.x * 100}% -100%`, transformOrigin: `${head.x * 100}% 100%` }}>{said.text}</motion.p>}
      </AnimatePresence>
      {tilt.can && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }} className="absolute bottom-2 right-2 rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-deep"><span role="status">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</span></button>}
    </div>
  )
}
