import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Card, Btn, Chip, PageTitle, Segmented } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import { ProofCard } from '../components/CheckoutPieces'
import { makeCanvas, useShow } from '../components/show/stage'
import { bustWhy, canFinish, dartByLabel, deal, LEVELS, par, parseDart, routeText, SPECS, spotOf, VISIT, type Level, type Verdict } from '../lib/checkout'
import { useTheme } from '../lib/theme'
import { play } from './checkout-sound'
import { CheckoutShow, type Hit } from './checkout-show'
import { STAGES, type Look } from './checkout-stages'

/**
 * Lab: Checkout with the score as a height, in three places (docs/feel,
 * Checkout). Real rules and real cards; no clock, and nothing is saved.
 */
const LOOKS: { v: Look; label: string }[] = [{ v: 'ride', label: 'Ride' }, { v: 'tower', label: 'Tower' }, { v: 'cable', label: 'Cable car' }]
const ABOUT: Record<Look, string> = {
  ride: 'The camera falls with Pi through a house full of neighbours. Big board. The gate itself only shows near the bottom, so a small strip on the right keeps the whole drop in view.',
  tower: 'The whole drop beside the board, gate and all, the whole time. The board is about a fifth smaller, and so is Pi.',
  cable: 'Down a mountain, from far away to right in front of you. Big board and the whole trip in view, but Pi is tiny on big scores.',
}
interface Demo { id: number; level: Level; card?: number; darts?: string[]; run?: 'prove' | 'nope' | 'off' }
const JUMPS: { label: string; demo: Omit<Demo, 'id'> }[] = [
  { label: 'Home at par', demo: { level: 'Easy', card: 52, darts: ['20', 'D16'] } },
  { label: 'Home, over par', demo: { level: 'Easy', card: 36, darts: ['20', 'D8'] } },
  { label: 'Too much', demo: { level: 'Easy', card: 32, darts: ['T20'] } },
  { label: 'Bottom, but no key', demo: { level: 'Easy', card: 27, darts: ['20', '7'] } },
  { label: '1 left', demo: { level: 'Easy', card: 21, darts: ['20'] } },
  { label: 'Out of darts', demo: { level: 'Easy', card: 40, darts: ['5', '8', '7'] } },
  { label: 'Same spot three times', demo: { level: 'Hard', card: 170, darts: ['T20', 'T20', 'Bull'] } },
  { label: 'Off the board', demo: { level: 'Easy', card: 40, run: 'off' } },
  { label: "Can't be done, right", demo: { level: 'Hard', card: 169, run: 'prove' } },
  { label: "Can't be done, wrong", demo: { level: 'Hard', card: 121, run: 'nope' } },
]
/** Real throws never land in quite the same place. */
const hit = (label: string, i = 0): Hit => { const d = dartByLabel(label)!, [x, y] = spotOf(d), j = d.label === 'Bull' ? 2 : 4; return { d, x: x + [0, j, -j][i % 3], y: y + [0, -j / 2, j / 2][i % 3] } }

export default function CheckoutLift() {
  const [look, setLook] = useState<Look>('ride')
  const [demo, setDemo] = useState<Demo>({ id: 0, level: 'Easy' })
  const go = (d: Omit<Demo, 'id'>) => setDemo(e => ({ ...d, id: e.id + 1 }))
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Checkout, Pi's lift" sub="Three places for the lift. Real rules, no clock, nothing is saved." back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={look} options={LOOKS} onChange={v => { setLook(v); go({ level: demo.level }) }} /></div>
      <Game key={`${look}${demo.id}`} look={look} demo={demo} />
      <p className="mt-4 text-[15px] font-semibold text-muted">{ABOUT[look]}</p>
      <h2 className="mb-2 mt-5 font-display text-lg font-bold">Level</h2>
      <Segmented value={demo.level} options={LEVELS.map(l => ({ v: l, label: l }))} onChange={l => go({ level: l })} />
      <h2 className="mb-2 mt-5 font-display text-lg font-bold">Jump to a moment</h2>
      <div className="flex flex-wrap gap-2">{JUMPS.map(j => <Chip key={j.label} on={false} onClick={() => { window.scrollTo({ top: 0, behavior: 'smooth' }); go(j.demo) }}>{j.label}</Chip>)}</div>
    </div>
  )
}

function Game({ look, demo }: { look: Look; demo: Demo }) {
  const { level } = demo, stage = STAGES[look], calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const [card, setCard] = useState(() => demo.card ?? deal(level))
  const [left, setLeft] = useState(card)
  const [say, setSay] = useState<{ head: string; sub: string; tone: 'mint' | 'sky' | 'coral' | 'orange' } | null>(null)
  const [proof, setProof] = useState(false)
  const [claimed, setClaimed] = useState(false)
  const [typed, setTyped] = useState('')
  const [thrown, setThrown] = useState(0)
  const show = useRef<CheckoutShow | null>(null), cv = useShow(show), timers = useRef<number[]>([]), held = useRef(false)
  const later = (go: () => void, ms: number) => { timers.current.push(window.setTimeout(go, ms)) }

  useEffect(() => {
    const s = new CheckoutShow({ look, level, card, calm, dark, tell: play, make: makeCanvas, quick: !!(demo.darts || demo.run) }), list = timers.current
    show.current = s
    demo.darts?.forEach((l, i) => list.push(window.setTimeout(() => toss(hit(l, i)), 700 + i * 950)))
    if (demo.run === 'off') list.push(window.setTimeout(() => s.off(), 700))
    else if (demo.run) list.push(window.setTimeout(claim, 700))
    return () => { list.forEach(clearTimeout); if (show.current === s) show.current = null }
    // One show per visit to this moment. The theme and the motion setting are handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])

  function next() {
    const c = deal(level, show.current?.card)
    show.current?.next(c); setCard(c); setLeft(c); setSay(null); setProof(false); setClaimed(false); setThrown(0); setTyped('')
  }
  function toss(h: Hit) {
    const s = show.current
    if (!s || s.state !== 'play') return
    const v = s.throwAt(h), way = routeText(s.card)
    setLeft(s.left); setThrown(s.darts.length)
    if (!v) return
    const said: Record<Verdict, NonNullable<typeof say>> = {
      par: { head: 'Checkout!', sub: `${s.darts.map(d => d.label).join(' ')} · par ${par(s.card)}`, tone: 'mint' }, over: { head: `Out in ${s.darts.length}`, sub: `Par was ${par(s.card)}: ${way}`, tone: 'sky' },
      bust: { head: 'Bust!', sub: `${bustWhy(s.card, s.darts)}. Pi's way: ${way}`, tone: 'coral' }, noout: { head: 'No checkout', sub: `${s.left} left. Pi's way: ${way}`, tone: 'orange' },
    }
    later(() => setSay(said[v]), 750); later(next, v === 'par' ? 1900 : 3000)
  }
  function claim() {
    const s = show.current
    if (!s || s.state !== 'play' || s.darts.length) return
    if (canFinish(s.card)) { setClaimed(true); s.nope(); return }
    s.prove(); later(() => setProof(true), 1100)
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'Enter') { const d = parseDart(typed); if (d) { e.preventDefault(); toss(hit(d.label, thrown)) } setTyped('') }
      else if (e.key === 'Backspace') setTyped(x => x.slice(0, -1)); else if (/^[0-9a-zA-Z]$/.test(e.key)) setTyped(x => (x + e.key).slice(-4))
    }
    window.addEventListener('keydown', key); return () => window.removeEventListener('keydown', key)
  })
  const at = (e: { clientX: number; clientY: number }) => { const r = cv.current!.getBoundingClientRect(); return show.current!.spot(e.clientX - r.left, e.clientY - r.top, r.width) }

  if (proof) return <><Card tone="mint" className="!py-2 text-center font-display text-xl font-bold">Proved!</Card><ProofCard score={card} /><Btn tone="violet" className="mt-3 w-full" onClick={next}>Next card</Btn></>
  return (<>
    <canvas ref={cv} role="img" aria-label={`Dartboard. Pi's lift is ${left} up, with ${VISIT - thrown} darts left.`}
      className="mx-auto block w-full cursor-crosshair select-none rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `360 / ${stage.H}`, maxWidth: `min(420px, calc((100svh - 150px) * ${360 / stage.H}))`, touchAction: 'none' }}
      onPointerDown={e => { if (!show.current) return; e.currentTarget.setPointerCapture(e.pointerId); held.current = true; show.current.aim(at(e)) }}
      onPointerMove={e => { if (show.current && (held.current || e.pointerType === 'mouse')) show.current.aim(at(e)) }}
      onPointerUp={e => { const s = show.current; if (!s || !held.current) return; held.current = false; const h = s.aim(at(e)); if (h) toss({ d: h.d, x: h.x, y: h.y }); else s.off() }}
      onPointerLeave={() => { if (!held.current) show.current?.aim(null) }} onPointerCancel={() => { held.current = false; show.current?.aim(null) }} />
    <p className="sr-only" aria-live="polite">{`${left} left`}</p>
    <div className="mt-3 min-h-14">
      {say ? <Card tone={say.tone} className="!py-2 text-center"><div className="font-display text-lg font-bold leading-tight">{say.head}</div><div className="text-sm font-bold opacity-80">{say.sub}</div></Card>
        : typed ? <p className="text-center font-bold text-muted">{typed.toUpperCase()}, Enter throws</p>
        : SPECS[level].cant ? <div className="flex justify-center"><CantBtn className="w-full max-w-xs" disabled={claimed || thrown > 0} onClick={claim} /></div> : null}
    </div>
  </>)
}
