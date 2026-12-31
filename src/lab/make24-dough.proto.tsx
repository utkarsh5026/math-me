import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { ClearKey, DelKey, ExprBox, NumTile, SignKey, ValueLine } from '../components/TargetPieces'
import { useBuddies } from '../components/buddies/useBuddies'
import { closest, deal, evaluate, fractionTraps, impossibleHands, solve, usesExactly, type Frac } from '../lib/target'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'
import { useTheme } from '../lib/theme'
import { DoughHand, stepsOf, text, type Lump } from './blender/doughHand'
import { DoughShow, loadDough, tintOf, type Noise } from './blender/doughShow'

/**
 * Make 24, three ways to play it, for the user to choose from: dough on a
 * baker's table (all 3D), a flat board under Pi's 3D scale, and today's typed
 * sum. The same hands and the same rules. Nothing is saved, and there's no XP.
 */
type Look = 'table' | 'flat' | 'today'
const NOISE: Record<Noise, (n: number) => void> = {
  plop: n => { sfx.pancakePlop(n) }, lift: () => { sfx.pick() }, touch: () => { sfx.squish(); buzz(10) }, squash: () => { sfx.squelch(); buzz(15) }, stamp: () => { sfx.stamp(); buzz(25) }, split: () => { sfx.squelch() },
  leap: () => { sfx.pancakeLeap() }, pan: n => { sfx.balanceLand(true, 0.6 + n * 0.1) }, bell: () => { sfx.bell(); sfx.win(); buzz(40) }, near: () => { sfx.womp() }, far: () => { sfx.balanceNo() }, poke: () => { sfx.squish() }, gather: () => { sfx.drumroll(700) },
}
const some = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)], mixed = (xs: readonly number[]) => xs.map(x => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(x => x[1])
const HANDS = [
  { label: 'Any hand', make: () => deal(Math.random, 9).nums }, { label: 'Big numbers', make: () => deal(Math.random, 13).nums },
  { label: 'Fraction trap', make: () => mixed(some(fractionTraps(9))) }, { label: "Can't be done", make: () => mixed(some(impossibleHands(9))) },
]
const SHOWS = [
  { label: '24!', nums: [2, 6, 3, 9], expr: '(9 − 3) × (6 − 2)' }, { label: 'So close', nums: [3, 8, 2, 1], expr: '3 × 8 − (2 − 1)' },
  { label: 'Way off', nums: [9, 8, 7, 5], expr: '9 × 8 × 7 × 5' }, { label: 'Through a fraction', nums: [8, 3, 8, 3], expr: '8 ÷ (3 − 8 ÷ 3)' },
]

export default function Make24Dough() {
  const [look, setLook] = useState<Look>('table'), [nums, setNums] = useState<number[]>([8, 3, 6, 2]), [n, setN] = useState(0), [auto, setAuto] = useState<string | null>(null)
  useImmersive(true)
  const fresh = (to: number[], play: string | null = null) => { setNums(to); setAuto(play); setN(k => k + 1); window.scrollTo({ top: 0 }) }
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Make 24" back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={look} onChange={v => { setLook(v); setAuto(null); setN(k => k + 1) }} options={[{ v: 'table', label: "Baker's table" }, { v: 'flat', label: 'Flat board' }, { v: 'today', label: 'Today' }]} /></div>
      {look === 'today' ? <Today key={n} nums={nums} /> : <Dough key={`${look}${n}`} nums={nums} flat={look === 'flat'} auto={auto} onNext={() => { fresh(HANDS[0].make()) }} />}
      <Card className="mt-6">
        <p className="mb-2 font-bold text-muted">Deal</p>
        <div className="flex flex-wrap gap-2">{HANDS.map(h => <Btn key={h.label} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => { fresh(h.make()) }}>{h.label}</Btn>)}</div>
        {look !== 'today' && <>
          <p className="mb-2 mt-4 font-bold text-muted">Watch</p>
          <div className="flex flex-wrap gap-2">{SHOWS.map(s => <Btn key={s.label} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => { fresh(s.nums, s.expr) }}>{s.label}</Btn>)}</div>
        </>}
      </Card>
    </div>
  )
}

function Dough({ nums, flat, auto, onNext }: { nums: number[]; flat: boolean; auto: string | null; onNext: () => void }) {
  const [told, setTold] = useState(false), [hand] = useState(() => new DoughHand(nums)), dark = useTheme() === 'dark', calm = !!useReducedMotion(), [, redraw] = useState(0), [weighed, setWeighed] = useState(false), [wrong, setWrong] = useState(false), [shown, setShown] = useState<string | null>(auto)
  const best = useMemo(() => solve(nums), [nums])
  const { canvas, show, live, failed } = useBuddies(() => new DoughShow(hand, flat), { now: true, dark, also: loadDough })
  useEffect(() => hand.on(e => { redraw(k => k + 1); if (e.kind === 'join' || e.kind === 'undo') setWeighed(false) }), [hand])
  useEffect(() => {
    if (!show) return
    show.on = (what, k) => { NOISE[what](k) }; show.onWeighed = () => { setWeighed(true) }
    if (import.meta.env.DEV) (window as unknown as { dough: unknown }).dough = { show, hand }
    return () => { show.on = undefined; show.close() }
  }, [show, hand])
  // A sum that plays itself: the same joins you would make.
  useEffect(() => {
    if (!shown || !show) return
    let k = 0; const steps = stepsOf(shown, nums)
    const id = window.setInterval(() => {
      const s = steps[k++]; if (!s) { clearInterval(id); return }
      const a = hand.lumps.find(l => l.id === s.first), b = hand.lumps.find(l => l.id === s.second), c = a && b && hand.choices(a, b).find(q => q.op === s.op && q.first === a)
      if (c) hand.join(c); else clearInterval(id)
    }, 1250)
    return () => { clearInterval(id) }
  }, [shown, show, hand, nums])

  const { ask, last, proved } = hand, chips = ask ? hand.choices(ask.a, ask.b) : [], hit = hand.hit, over = proved !== null || (hit && weighed), busy = !!shown && !last
  const at = (e: PointerEvent) => { const r = e.currentTarget.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height, r.width / r.height] as const }
  const cant = () => { if (best === null) { hand.prove(closest(nums)) } else { setWrong(true); sfx.wrong(); buzz(60); hand.wrong() } }
  const say = proved ? (weighed ? `${told ? "It can't be done. " : 'Right! '}The closest they get is ${text(proved)}.` : 'Can these really not make 24?')
    : last ? (!weighed ? 'And it weighs…' : hit ? (shown ? 'That makes 24.' : 'It rings! 24!') : `${text(last.value)}${Math.abs(last.value[0] / last.value[1] - 24) <= 2 ? '. So close!' : ', not 24.'}${shown ? '' : ' Undo and try another way.'}`)
    : shown ? 'Watch how it goes together.' : wrong ? 'It can be done. Keep looking!' : ask ? 'How do they go together?' : 'Drop one number on another.'
  return (
    <div>
      <div className={`relative w-full overflow-hidden rounded-[28px] ${flat ? 'h-44' : 'h-[min(44dvh,30rem)] min-h-72'}`} style={{ background: dark ? 'linear-gradient(#4b3a72, #a37196)' : 'linear-gradient(#cfeaff, #fff0e2)' }}>
        <canvas ref={canvas} aria-hidden className={`absolute inset-0 size-full touch-none ${live ? '' : 'opacity-0'}`}
          onPointerDown={e => { if (busy) return; e.currentTarget.setPointerCapture(e.pointerId); show?.down(...at(e)); redraw(k => k + 1) }}
          onPointerMove={e => { if (e.pointerType === 'mouse' && !e.buttons) show?.hover(at(e)[0]); else show?.move(...at(e)) }} onPointerUp={() => { show?.up(); redraw(k => k + 1) }} onPointerCancel={() => show?.cancel()} />
        {failed && <p className="p-4 font-semibold text-deep" role="status">This browser can't show the 3D part.</p>}
      </div>
      {flat && <FlatBoard hand={hand} calm={calm} busy={busy} />}
      <p className="mt-2 min-h-7 text-center font-display text-lg font-bold" aria-live="polite">{say}</p>
      {!flat && !last && !proved && <div className="sr-only" role="group" aria-label="Numbers">{hand.lumps.map(l => <button key={l.id} type="button" aria-pressed={show?.chosen === l.id} onClick={() => { show?.tap(l.id); redraw(k => k + 1) }}>{text(l.value)}</button>)}</div>}
      {/* The signs always sit here, under your thumb, so nothing on the page jumps. */}
      <div className="mt-2 h-[6.75rem]">
        <AnimatePresence mode="popLayout" initial={false}>
          {ask ? (
            <motion.div key={`${ask.a.id}-${ask.b.id}`} className={`grid gap-2 ${chips.length > 4 ? 'grid-cols-3' : 'grid-cols-2'}`} initial={calm ? false : { y: 16, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} transition={{ type: 'spring', stiffness: 520, damping: 26 }}>
              {/* Two columns that match: the same sign both ways round sits one above the other. */}
              {(chips.length === 6 ? [0, 2, 3, 1, 4, 5] : chips.map((_, i) => i)).map(i => chips[i]).map(c => <motion.button key={c.label} whileTap={{ y: 4 }} onClick={() => { sfx.squelch(); hand.join(c) }} className="num h-12 rounded-2xl bg-lilac text-xl font-bold text-deep shadow-[0_4px_0_#9a85e6]">{c.label}</motion.button>)}
            </motion.div>
          ) : (
            <motion.div key="made" initial={calm ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.08 } }} className="flex flex-wrap content-start justify-center gap-2">
              {hand.past.map(({ made }, i) => { const c = made.expr, k = hand.past[i]; return <span key={made.id} title={c} className="num rounded-xl bg-soft px-3 py-1.5 text-lg font-bold text-body">{stepText(k.a, k.b, made)}</span> })}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <div className="flex gap-3">
        {over || (shown && last) ? <Btn tone="mint" className="flex-1" onClick={onNext}>Next hand</Btn> : <>
          <Btn tone="white" className="flex-1 whitespace-nowrap !px-1 text-[15px]" disabled={busy || (!hand.past.length && !ask)} onClick={() => { hand.undo(); redraw(k => k + 1) }}>Undo</Btn>
          <Btn tone="white" className="flex-1 whitespace-nowrap !px-1 text-[15px]" disabled={busy || wrong || !!shown} onClick={cant}>Can't be done</Btn>
          <Btn tone="white" className="flex-1 whitespace-nowrap !px-1 text-[15px]" disabled={busy || !!shown} onClick={() => { while (hand.past.length || hand.ask) hand.undo(); if (best) setShown(best); else { setTold(true); hand.prove(closest(nums)) } }}>Show me</Btn>
        </>}
      </div>
    </div>
  )
}
/** One join, written down. The sum's own order is in the text the lump keeps. */
function stepText(a: Lump, b: Lump, made: Lump) { const first = made.expr.startsWith(`(${a.expr} `) ? a : b, second = first === a ? b : a, op = made.expr[first.expr.length + 2]; return `${text(first.value)} ${op} ${text(second.value)} = ${text(made.value)}` }

/** The same joining on flat, sharp numbers. */
const SPOT = [[25, 27], [75, 27], [25, 75], [75, 75]] as const
function FlatBoard({ hand, calm, busy }: { hand: DoughHand; calm: boolean; busy: boolean }) {
  const box = useRef<HTMLDivElement>(null), refs = useRef(new Map<number, HTMLButtonElement>()), [picked, setPicked] = useState<number | null>(null), dragged = useRef(false), { ask } = hand
  const over = (id: number, x: number, y: number) => { let best: number | null = null, near = 1e9; for (const [k, el] of refs.current) { if (k === id) continue; const r = el.getBoundingClientRect(), d = Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2); if (d < r.width * 1.05 && d < near) { near = d; best = k } } return best }
  const tap = (id: number) => { if (busy) return; if (dragged.current) { dragged.current = false; return } if (picked === null || picked === id) { hand.never(); setPicked(picked === id ? null : id); sfx.pick() } else { hand.touch(picked, id); setPicked(null) } }
  if (hand.proved) return null
  return (
    <div ref={box} className="relative mt-2 h-60 rounded-[28px] bg-soft">
      <AnimatePresence>
        {(hand.last ? [] : hand.lumps).map(l => {
          const s = 5.25 * Math.cbrt(l.size), held = ask?.a.id === l.id ? ask.b : null, to = SPOT[held?.slot ?? l.slot], side = held ? (SPOT[l.slot][0] <= to[0] && l.slot !== held.slot ? -1 : 1) * 15 : 0
          return (
            <motion.button key={l.id} ref={el => { if (el) refs.current.set(l.id, el); else refs.current.delete(l.id) }} type="button" drag={!busy && hand.lumps.length > 1} dragSnapToOrigin dragElastic={0.6} dragConstraints={box} whileDrag={{ scale: 1.08, zIndex: 5 }}
              onDragStart={() => { dragged.current = true; hand.never(); setPicked(null) }} onDragEnd={(_, i) => { const t = over(l.id, i.point.x - window.scrollX, i.point.y - window.scrollY); if (t !== null) hand.touch(l.id, t); window.setTimeout(() => { dragged.current = false }, 0) }} onClick={() => { tap(l.id) }}
              initial={calm ? false : { scale: 0.4 }} animate={{ scale: 1, left: `${to[0] + side}%`, top: `${to[1]}%`, y: picked === l.id ? -8 : 0 }} exit={{ scale: 0, opacity: 0, transition: { duration: calm ? 0 : 0.1 } }} transition={calm ? { duration: 0 } : { type: 'spring', stiffness: 480, damping: 17 }}
              className="num absolute grid touch-none place-items-center rounded-full font-bold text-deep"
              style={{ width: `${s}rem`, height: `${s}rem`, marginLeft: `${-s / 2}rem`, marginTop: `${-s / 2}rem`, background: tint(l), boxShadow: `inset 0 -0.4rem 0 rgb(42 31 92 / .13), 0 ${picked === l.id ? 12 : 4}px ${picked === l.id ? 14 : 0}px rgb(42 31 92 / .16)`, outline: picked === l.id ? '4px solid #fff' : undefined, zIndex: held ? 4 : undefined }}>
              <Num v={l.value} size={s} />
            </motion.button>
          )
        })}
      </AnimatePresence>
    </div>
  )
}
const tint = (l: Lump) => `rgb(${tintOf(l).map(x => Math.round(x * 255)).join(' ')})`
function Num({ v, size }: { v: Frac; size: number }) {
  const top = text([v[0], 1]), long = Math.max(top.length, v[1] === 1 ? 0 : String(v[1]).length), f = v[1] === 1 ? Math.min(0.5, 1.25 / long) : Math.min(0.33, 0.95 / long)
  return v[1] === 1 ? <span style={{ fontSize: `${size * f}rem` }}>{top}</span> : <span className="grid justify-items-center leading-none" style={{ fontSize: `${size * f}rem` }}><span className="border-b-4 border-deep px-1 pb-0.5">{top}</span><span className="pt-1">{v[1]}</span></span>
}

/** How it is played today, with the real pieces, to compare. */
function Today({ nums }: { nums: number[] }) {
  const [expr, setExpr] = useState(''), [done, setDone] = useState(false), calm = !!useReducedMotion(), r = evaluate(expr), left = [...nums], used = nums.map(() => false)
  for (const u of r.ok ? r.used : (expr.match(/\d+/g) ?? []).map(Number)) { const k = left.findIndex((x, i) => x === u && !used[i]); if (k >= 0) used[k] = true }
  const all = r.ok && usesExactly(r.used, nums), hit = r.ok && all && r.value[0] === 24 && r.value[1] === 1, add = (s: string) => { sfx.tap(); setExpr(e => e + (/\d$/.test(e) && /^\d/.test(s) ? ' ' : '') + s) }
  return (
    <Card>
      <div className="mb-6 flex justify-center gap-3">{nums.map((n, i) => <NumTile key={i} i={i} n={n} used={used[i]} disabled={done} still={calm} onClick={() => { add(String(n)) }} />)}</div>
      <ExprBox expr={expr} hit={hit} />
      <div className="mt-2"><ValueLine error={expr && !r.ok ? r.error : null} value={r.ok ? r.value : null} hit={hit} usesAll={all} /></div>
      <div className="mt-3 grid grid-cols-4 gap-2">{['+', '−', '×', '÷', '(', ')'].map(o => <SignKey key={o} op={o} disabled={done} onClick={() => { add(o) }} />)}<DelKey onClick={() => { setExpr(e => e.slice(0, -1)) }} /><ClearKey onClick={() => { setExpr('') }} /></div>
      <Btn tone="mint" className="mt-5 w-full" disabled={!hit || done} onClick={() => { setDone(true); sfx.win() }}>{done ? 'Solved!' : 'Check'}</Btn>
    </Card>
  )
}
