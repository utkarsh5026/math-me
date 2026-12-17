import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import confetti from 'canvas-confetti'
import { Btn, Card, PageTitle, PALETTE, type Tone } from '../components/ui'
import Celebrate, { PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { afterWave, budget, canRelease, driftMs, example, familyOf, holdMs, levelFor, makeWave, newPlan, nextRule, popPoints, RELEASE_GAP, typeKey, waveBonus, type Plan, type Rule } from '../lib/pop'
import { comboMult, xpForAnswer, type Reward } from '../lib/game'
import { completeOther } from '../lib/play'
import { getData, setBest } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * Pop (Training): Pi holds up the wave's rule at the bottom of the tank, right
 * where the bubbles are born, so reading the rule and the bubbles is one
 * glance. Bubbles float up a few at a time (as much as the level's reading
 * budget allows: one or two sums, a handful of numbers); tap the ones that fit
 * before they float away. A wrong pop costs a heart (3 in a run), a right one
 * that gets away breaks the combo. The wave ends the moment its last right
 * bubble is gone, and a clean, quick wave earns a bonus. Rules, families and
 * tiers, batches, the reading budget and scoring live in src/lib/pop.ts.
 */

const HEARTS = 3
const H = 460, S = 64
/** Where bubbles are born: just above the rule banner. */
const BORN = H - 130
const COLS = [15, 38, 62, 85]
/** Sum bubbles are bigger, so they get three wider lanes. */
const SUM_COLS = [20, 50, 80]
const TONES: Tone[] = ['sky', 'pink', 'lime', 'lilac', 'mint', 'orange']
const GOLD: Tone = 'sun'

type St = 'wait' | 'live' | 'pop' | 'bad' | 'fizz' | 'gone'
interface Bub { id: number; wave: number; text: string; note: string; n?: number; hit: boolean; golden: boolean; cost: number; size: number; x: number; ry: number; dur: number; tone: Tone; st: St; at: number; gain?: number }
interface Slip { text: string; label: string; why: string }
interface Final { wave: number; score: number; popped: number; wrong: number; best: number; xp: number; slips: Slip[] }

/** A candy bubble: glossy highlight and a darker bottom rim, like the 3D buttons. Golden ones get a white ring. */
function Face({ n, t, size = S, dim, golden }: { n: number | string; t: Tone; size?: number; dim?: boolean; golden?: boolean }) {
  const [face, side] = PALETTE[t]
  // Numbers fill the bubble; a sum like "40 − 16" gets smaller type to fit.
  const len = String(n).length
  return (
    <div className="num grid place-items-center rounded-full font-bold text-deep"
      style={{ width: size, height: size, fontSize: size * (len <= 2 ? 0.38 : len === 3 ? 0.32 : 0.21), whiteSpace: 'nowrap', opacity: dim ? 0.45 : 1,
        background: `radial-gradient(circle at 30% 26%, rgba(255,255,255,.9) 0 11%, rgba(255,255,255,0) 12%), radial-gradient(circle at 50% 40%, rgba(255,255,255,.35), rgba(255,255,255,0) 60%), ${face}`,
        boxShadow: `inset 0 -${Math.round(size / 11)}px 0 ${side}, 0 3px 0 rgba(0,0,0,.08)${golden ? ', 0 0 0 3px #fff, 0 0 14px 4px rgba(255,200,61,.75)' : ''}` }}>{n}</div>
  )
}

/** The rule card. In play it is the banner Pi holds up at the bottom; a new rule bounces in with its family's name. */
function Sticker({ k, kicker = 'POP', ex, children }: { k: string | number; kicker?: string; ex?: { hit: string; miss: string } | null; children: ReactNode }) {
  return (
    <AnimatePresence mode="popLayout" initial={false}>
      <motion.div key={k} initial={{ scale: 0.6, opacity: 0, rotate: -4, y: 12 }} animate={{ scale: 1, opacity: 1, rotate: 0, y: 0 }} exit={{ opacity: 0, y: 16, transition: { duration: 0.1 } }}
        transition={{ type: 'spring', stiffness: 500, damping: 20 }} className="rounded-2xl bg-card px-4 py-2 text-center shadow-[0_5px_0_var(--color-side)]">
        <div className="text-[11px] font-extrabold uppercase tracking-widest text-pink-d">{kicker}</div>
        <div className="font-display text-2xl font-bold leading-tight" aria-live="polite">{children}</div>
        {ex && (
          <div className="num mt-0.5 flex justify-center gap-3 text-sm font-extrabold">
            <span className="text-mint-d">e.g. {ex.hit} ✓</span><span className="text-bad">{ex.miss} ✗</span>
          </div>
        )}
      </motion.div>
    </AnimatePresence>
  )
}

function Play({ onEnd, onQuit }: { onEnd: (f: Final) => void; onQuit: () => void }) {
  const reduce = useReducedMotion()
  const [, render] = useReducer((c: number) => c + 1, 0)
  const g = useRef({ wave: 0, hearts: HEARTS, run: 0, best: 0, score: 0, popped: 0, wrong: 0, xp: 0, last: performance.now(),
    start: 0, drift: 8000, rule: null as Rule | null, miss: 0, bad: 0, ending: false, over: false, id: 0, plan: newPlan() as Plan, aha: new Set<string>(), slips: [] as Slip[],
    level: 1, ready: 0, lastRelease: 0, quick: [] as number[], lanes: COLS, cols: COLS.map(() => 0) })
  const bubs = useRef<Bub[]>([])
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const [rule, setRule] = useState<Rule | null>(null)
  const [ex, setEx] = useState<{ hit: string; miss: string } | null>(null)
  const [burst, setBurst] = useState(0)
  const [chip, setChip] = useState<{ id: number; text: string; tone: Tone } | null>(null)
  const [aha, setAha] = useState<string | null>(null)
  const [escaped, setEscaped] = useState<{ id: number; x: number; text: string }[]>([])
  const [typed, setTyped] = useState('')
  const ahaNext = useRef<(() => void) | null>(null)
  const s = g.current
  const [pi, react] = usePi(s.hearts === 1 ? 'nervous' : 'focus')

  const set = (next: Bub[]) => { bubs.current = next; render() }
  const patch = (ids: number[], p: Partial<Bub>) => set(bubs.current.map(b => (ids.includes(b.id) ? { ...b, ...p } : b)))
  const flash = (text: string, tone: Tone, ms = 900) => { const id = Date.now(); setChip({ id, text, tone }); later(() => setChip(c => (c?.id === id ? null : c)), ms) }

  function startWave(w: number) {
    const level = levelFor(w)
    const next = nextRule(s.plan, level)
    const r = next.rule
    s.plan = next.plan
    s.wave = w; s.rule = r; s.level = level; s.ending = false; s.miss = 0; s.bad = 0; s.quick = []; s.lanes = r.kind === 'expr' ? SUM_COLS : COLS; s.cols = s.lanes.map(() => 0); s.drift = driftMs(level, r.kind === 'expr')
    setRule(r); setEx(next.fresh ? example(r) : null); sfx.wave()
    if (w > 0 && levelFor(w - 1) < level) { sfx.levelUp(); react('proud'); flash(`Level ${level}!`, 'pink', 1100) }
    // The whole batch waits below the banner, and the first bubble comes once the rule has been read (longer with an example to read).
    const size = r.kind === 'expr' ? 84 : S
    const dur = s.drift / 1000
    const fresh: Bub[] = makeWave(r, level).map(b => ({
      id: ++s.id, wave: w, ...b, size, x: 50, ry: 0, dur, tone: b.golden ? GOLD : TONES[Math.floor(Math.random() * TONES.length)], st: 'wait', at: 0,
    }))
    set([...bubs.current.filter(b => b.st === 'bad'), ...fresh])
    s.ready = performance.now() + (next.fresh ? 1300 : 750)
    s.start = s.ready
  }

  /** Floats up the next waiting bubble once the reading budget has room for it. */
  function release() {
    if (s.over || s.ending) return
    const now = performance.now()
    if (now < s.ready || now - s.lastRelease < RELEASE_GAP) return
    const next = bubs.current.find(b => b.wave === s.wave && b.st === 'wait')
    if (!next) return
    const live = bubs.current.filter(b => b.wave === s.wave && b.st === 'live').map(b => ({ cost: b.cost, age: now - b.at }))
    if (!canRelease(live, next.cost, budget(s.level), holdMs(s.drift))) return
    s.lastRelease = now
    // The column that has been free longest takes the next bubble, so bubbles never sit on each other.
    const free = Math.min(...s.cols)
    const pick = s.cols.map((t, i) => (t === free ? i : -1)).filter(i => i >= 0)
    const col = pick[Math.floor(Math.random() * pick.length)]
    s.cols[col] = now
    patch([next.id], { st: 'live', at: now, x: s.lanes[col] + Math.round(Math.random() * 6 - 3), ry: 40 + Math.round(Math.random() * (BORN - 120)) })
    later(() => escape(next.id), next.dur * 1000)
  }

  function escape(id: number) {
    const b = bubs.current.find(x => x.id === id)
    if (!b || (b.st !== 'live' && b.st !== 'bad')) return
    if (b.st === 'live' && b.hit && !s.over) {
      s.run = 0; s.miss++
      sfx.retract()
      setEscaped(c => [...c, { id, x: b.x, text: `${b.note} · combo lost` }])
      later(() => setEscaped(c => c.filter(x => x.id !== id)), 1300)
    }
    patch([id], { st: 'gone' })
    checkEnd()
  }

  function tap(id: number) {
    const b = bubs.current.find(x => x.id === id)
    const rule = s.rule
    if (!b || b.st !== 'live' || s.over || !rule) return
    const now = performance.now()
    if (b.hit) {
      s.run++; s.best = Math.max(s.best, s.run); s.popped++
      s.xp += xpForAnswer(s.run, now - s.last); s.last = now; s.quick.push(now - b.at)
      const gain = popPoints(s.run, b.golden)
      s.score += gain
      sfx.pop(s.run); if (b.golden) sfx.brim()
      buzz(15)
      patch([id], { st: 'pop', gain })
      if (comboMult(s.run) > comboMult(s.run - 1)) {
        sfx.combo(); setBurst(comboMult(s.run)); later(() => setBurst(0), 900); react('cheer')
        confetti({ particleCount: 30 + 15 * comboMult(s.run), spread: 70, origin: { y: 0.55 }, colors: ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493', '#7b61ff'], scalar: 0.9, disableForReducedMotion: true })
      } else react('correct')
    } else {
      s.hearts--; s.run = 0; s.bad++; s.wrong++
      s.slips.push({ text: b.text, label: rule.label, why: b.note })
      sfx.wrong(); buzz(80); react('oops')
      patch([id], { st: 'bad' })
      if (s.hearts <= 0) { gameOver(); return }
    }
    checkEnd()
  }

  function gameOver() {
    s.over = true; s.ending = true
    set(bubs.current.map(b => (b.st === 'live' ? { ...b, st: 'fizz' } : b.st === 'wait' ? { ...b, st: 'gone' } : b)))
    later(() => onEnd({ wave: s.wave + 1, score: s.score, popped: s.popped, wrong: s.wrong, best: s.best, xp: s.xp, slips: s.slips }), 1000)
  }

  /** The wave is over once no right bubble is left to pop: the misses fizzle out at once and the next batch comes. */
  function checkEnd() {
    const rule = s.rule
    if (s.ending || !rule) return
    const cur = bubs.current.filter(b => b.wave === s.wave)
    if (!cur.length || cur.some(b => (b.st === 'live' || b.st === 'wait') && b.hit)) return
    s.ending = true
    const left = cur.filter(b => b.st === 'live').map(b => b.id)
    set(bubs.current.map(b => (left.includes(b.id) ? { ...b, st: 'fizz' } : b.wave === s.wave && b.st === 'wait' ? { ...b, st: 'gone' } : b)))
    later(() => patch(left, { st: 'gone' }), 300)
    const clean = s.miss === 0 && s.bad === 0
    s.plan = afterWave(s.plan, rule.family, s.miss + s.bad)
    const quick = s.quick.length ? s.quick.reduce((a, b) => a + b, 0) / s.quick.length : s.drift
    const bonus = waveBonus(clean, quick, s.drift)
    s.score += bonus
    if (clean) { sfx.allLeft(); react('impressed'); flash(`Clean! +${bonus}`, 'mint') }
    else if (s.miss) flash(`${s.miss} got away`, 'sun')
    else flash('Wave done', 'lilac')
    const next = () => { ahaNext.current = null; setAha(null); startWave(s.wave + 1) }
    if (rule.aha && !s.aha.has(rule.id)) {
      s.aha.add(rule.id)
      later(() => { setAha(rule.aha!); react('aha'); ahaNext.current = next; later(() => ahaNext.current?.(), 2600) }, 500)
    } else later(next, 600)
  }

  useEffect(() => {
    const t = timers.current
    startWave(0)
    const tick = window.setInterval(release, 100)
    return () => { t.forEach(clearTimeout); clearInterval(tick) }
  }, [])

  // Type a bubble's number to pop it.
  const buf = useRef('')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (ahaNext.current && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); ahaNext.current(); return }
      const live = bubs.current.filter(b => b.st === 'live' && b.n !== undefined)
      const r = typeKey(buf.current, e.key, live.map(b => b.n!))
      buf.current = r.buf; setTyped(r.buf)
      if (r.pop !== undefined) { const b = live.find(x => x.n === r.pop); if (b) tap(b.id) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const cur = bubs.current.filter(b => b.wave === s.wave)
  const hitsLeft = cur.filter(b => b.hit && (b.st === 'live' || b.st === 'wait')).length
  const hitsAll = cur.filter(b => b.hit).length
  const mult = comboMult(s.run)
  const lastHeart = s.hearts === 1
  const shown = bubs.current.filter(b => b.st !== 'gone' && b.st !== 'wait')

  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      <div className="flex items-center gap-3">
        <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-11 place-items-center rounded-xl text-lilac-d hover:text-ink"><Icon name="x" size={24} weight={3} /></button>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line" role="img" aria-label={`${hitsAll - hitsLeft} of ${hitsAll} found`}>
          <motion.div className="h-full rounded-full bg-pink" animate={{ width: `${Math.max(hitsAll ? (hitsAll - hitsLeft) / hitsAll : 0, 0.03) * 100}%` }} transition={{ duration: 0.25 }}
            style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
        </div>
        <div className="flex gap-0.5" role="img" aria-label={`${s.hearts} of ${HEARTS} hearts left`}>
          {Array.from({ length: HEARTS }, (_, i) => (
            <motion.span key={i} animate={i < s.hearts ? (lastHeart && !reduce ? { scale: [1, 1.25, 1] } : { scale: 1, opacity: 1 }) : { scale: [1.5, 0.8], opacity: 0.3 }}
              transition={lastHeart && i < s.hearts ? { duration: 0.7, repeat: Infinity } : undefined} className={i < s.hearts ? 'text-coral' : 'text-lilac-d'}>
              <Icon name="heart" size={22} fill="currentColor" weight={0} />
            </motion.span>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm font-extrabold">
        <span className="num rounded-full bg-[light-dark(#ffe0ec,#3d1a2c)] px-3 py-1 text-[light-dark(#a8336a,#ff8fb8)]">Wave {s.wave + 1} · Level {levelFor(s.wave)}</span>
        <motion.span key={s.score} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className="num rounded-full bg-card px-3 py-1 text-muted">{s.score}</motion.span>
        <AnimatePresence mode="popLayout">
          {s.run > 0 && (
            <motion.span key={mult} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
              className="flex items-center gap-1 rounded-full bg-[light-dark(#ffe3d1,#3d2112)] px-3 py-1 text-[light-dark(#b8460c,#ffa76b)]">
              <Icon name="flame" size={15} />{s.run} in a row{mult > 1 && <span className="ml-1 rounded-full bg-[#d6702e] px-1.5 text-white">x{mult}</span>}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className={`relative mt-4 overflow-hidden rounded-[28px] border-[3px] bg-soft transition-colors ${lastHeart ? 'border-coral' : 'border-line'}`} style={{ height: H }}>
        {/* The rule, held up by Pi where the bubbles are born: read it and the bubbles in one glance. */}
        <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex items-end justify-center gap-1">
          <div className="shrink-0"><Mascot {...pi} combo={mult} size={60} /></div>
          <div className="min-w-0 pb-1">{rule && <Sticker k={s.wave} kicker={familyOf(rule).name} ex={ex}>{rule.label}</Sticker>}</div>
        </div>

        {shown.map(b => (
          <motion.div key={b.id} className="absolute top-0 z-10" style={{ marginLeft: -b.size / 2, left: `${b.x}%` }}
            initial={reduce ? { y: b.ry, opacity: 0 } : { y: BORN - b.size / 2, left: '50%' }}
            animate={reduce ? { y: b.ry, opacity: [0, 1, 1, 0] } : { y: -b.size - 30, left: `${b.x}%` }}
            transition={reduce ? { opacity: { duration: b.dur, times: [0, 0.04, 0.8, 1] } }
              : { y: { duration: b.dur, ease: [0.35, 0.15, 0.7, 1] }, left: { duration: 0.5, ease: 'easeOut' } }}>
            <motion.div animate={reduce ? undefined : { x: [0, 6, -6, 0] }} transition={{ duration: 2.4 + (b.id % 3) * 0.4, repeat: Infinity, ease: 'easeInOut' }}>
              <motion.button type="button" aria-label={`Bubble ${b.text}`} disabled={b.st !== 'live'} tabIndex={-1}
                onPointerDown={() => tap(b.id)}
                initial={{ scale: reduce ? 1 : 0.25 }}
                animate={b.st === 'pop' ? { scale: 1.45, opacity: 0 } : b.st === 'fizz' ? { scale: 0, opacity: 0 }
                  : b.st === 'bad' ? (reduce ? { scale: 1 } : { scale: 1, scaleX: [1, 1.3, 0.85, 1.08, 1], scaleY: [1, 0.75, 1.15, 0.95, 1] }) : { scale: 1 }}
                transition={b.st === 'pop' ? { duration: 0.16 } : b.st === 'fizz' ? { duration: 0.22 } : b.st === 'bad' ? { duration: 0.35 } : { type: 'spring', stiffness: 400, damping: 15 }}
                className="block cursor-pointer touch-manipulation rounded-full">
                <Face n={b.text} t={b.tone} size={b.size} dim={b.st === 'bad'} golden={b.golden && b.st === 'live'} />
              </motion.button>
              {b.st === 'pop' && !reduce && Array.from({ length: 6 }, (_, i) => (
                <motion.span key={i} className="pointer-events-none absolute left-1/2 top-1/2 size-2.5 rounded-full" style={{ background: PALETTE[b.tone][1], margin: -5 }}
                  initial={{ x: 0, y: 0, scale: 1 }} animate={{ x: Math.cos(i * 1.047) * 44, y: Math.sin(i * 1.047) * 44, scale: 0 }} transition={{ duration: 0.28, ease: 'easeOut' }} />
              ))}
              {b.st === 'pop' && (
                <motion.span className="num pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 text-2xl font-bold text-mint-d" initial={{ y: 0, opacity: 0 }} animate={{ y: -34, opacity: [0, 1, 0] }} transition={{ duration: 0.6 }}>+{b.gain}</motion.span>
              )}
              {b.st === 'bad' && rule && (
                <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                  className="num pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-card px-2 py-0.5 text-xs font-bold text-bad shadow-[0_2px_0_var(--color-side)]">
                  {b.note}
                </motion.span>
              )}
            </motion.div>
          </motion.div>
        ))}

        <AnimatePresence>
          {escaped.map(c => (
            <motion.span key={c.id} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
              className="num absolute top-2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-mint-l px-2.5 py-0.5 text-xs font-bold text-mint-d" style={{ left: `${Math.min(Math.max(c.x, 30), 70)}%` }}>
              {c.text}
            </motion.span>
          ))}
        </AnimatePresence>

        <AnimatePresence>
          {chip && (
            <motion.div key={chip.id} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 20 }} className="pointer-events-none absolute inset-x-0 top-1/3 z-20 flex justify-center">
              <Card tone={chip.tone} className="!px-5 !py-2.5 font-display text-2xl font-bold">{chip.text}</Card>
            </motion.div>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {aha && (
            <motion.button type="button" onClick={() => ahaNext.current?.()} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }} className="absolute inset-x-5 top-[22%] z-30 text-left">
              <Card tone="lilac" className="text-center">
                <div className="font-display text-2xl font-bold">Aha!</div>
                <div className="mt-1 font-bold">{aha}</div>
                <div className="mt-2 text-xs font-extrabold tracking-wider opacity-70">TAP TO GO ON</div>
              </Card>
            </motion.button>
          )}
        </AnimatePresence>

        <AnimatePresence>
          {burst > 0 && (
            <motion.div initial={{ scale: 0.3, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 1.6, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 14 }} className="pointer-events-none absolute inset-x-0 top-[12%] z-30 flex justify-center" aria-hidden="true">
              <div className="font-display text-4xl font-bold text-orange drop-shadow-[0_4px_0_#d6702e]" style={{ WebkitTextStroke: '2px white' }}>COMBO x{burst}!</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-2 h-6 text-center text-xs font-bold text-muted">
        {typed ? <span className="num rounded-full bg-card px-2 py-0.5 text-ink">typing {typed}… (Enter pops it)</span> : rule?.kind === 'expr' ? 'Tap the sums whose answer fits' : 'Tap a bubble, or type its number'}
      </div>
    </div>
  )
}

const DEMO: [number, Tone][] = [[21, 'sky'], [24, 'pink'], [49, 'lime'], [50, 'lilac']]

export default function Pop() {
  const reduce = useReducedMotion()
  const [phase, setPhase] = useState<'intro' | 'play' | 'done'>('intro')
  const [run, setRun] = useState(0)
  const [out, setOut] = useState<{ f: Final; reward: Reward; record: boolean } | null>(null)
  const t0 = useRef(0)
  useImmersive(phase !== 'intro')

  const start = () => { t0.current = performance.now(); setRun(r => r + 1); setPhase('play') }
  const end = (f: Final) => {
    const record = setBest('pop', f.wave)
    const reward = completeOther('pop', { correct: f.popped, attempted: f.popped + f.wrong, durationMs: Math.round(performance.now() - t0.current), score: f.score, xp: f.xp, bestCombo: f.best })
    setOut({ f, reward, record }); setPhase('done')
  }

  if (phase === 'play') return <Play key={run} onEnd={end} onQuit={() => setPhase('intro')} />

  if (phase === 'done' && out) {
    const { f } = out
    return (
      <Celebrate reward={out.reward} mood={out.record ? 'starstruck' : f.wave >= 7 ? 'party' : f.wave >= 4 ? 'proud' : 'encourage'}
        kicker={out.record ? 'NEW BEST!' : 'POPPED OUT ON'} headline={`Wave ${f.wave}`} sub={`${f.score} points · best wave ${getData().best.pop ?? f.wave}`} onAgain={start}
        tiles={<>
          <PopTile label="POPPED" tone="mint">{f.popped}</PopTile>
          <PopTile label="SCORE" tone="sun">{f.score}</PopTile>
          <PopTile label="BEST COMBO" tone="orange">{f.best}</PopTile>
        </>}>
        {f.slips.length > 0 && (
          <details className="rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]" open>
            <summary className="cursor-pointer font-display text-lg font-semibold">The ones that fooled you</summary>
            <ul className="mt-2 space-y-1 font-bold">
              {f.slips.map((s, i) => <li key={i} className="num flex justify-between gap-3"><span>{s.text} <span className="text-muted">· {s.label}</span></span><span className="text-bad">{s.why}</span></li>)}
            </ul>
          </details>
        )}
      </Celebrate>
    )
  }

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Pop" sub="Pop the bubbles that fit the rule. Practises divisibility, factors, primes, digits and quick sums." />
      <Card>
        <div className="flex justify-center"><Sticker k="demo" kicker="Multiples">Multiples of 7</Sticker></div>
        <div className="mt-4 flex h-24 items-end justify-around">
          {DEMO.map(([n, t], i) => (
            <motion.div key={n} animate={reduce ? undefined : { y: [0, -12, 0] }} transition={{ duration: 2.2 + i * 0.3, repeat: Infinity, ease: 'easeInOut' }}><Face n={n} t={t} size={56} /></motion.div>
          ))}
        </div>
        <ul className="mt-4 grid gap-1.5 font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={18} /></span>Tap the ones that fit the rule under the bubbles. Clear a wave fast for a bonus.</li>
          <li className="flex items-center gap-2"><span className="text-coral"><Icon name="heart" size={18} fill="currentColor" weight={0} /></span>A wrong pop costs a heart. You have 3.</li>
          <li className="flex items-center gap-2"><span className="text-orange"><Icon name="flame" size={18} /></span>Let a right one go and your combo resets.</li>
          <li className="flex items-center gap-2"><span className="text-sun-d"><Icon name="star" size={18} fill="currentColor" weight={0} /></span>Golden bubbles score double, if they fit.</li>
        </ul>
      </Card>
      <div className="mt-4 flex justify-center">
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Best: {getData().best.pop ? `wave ${getData().best.pop}` : '—'}</span>
      </div>
      <Btn tone="pink" onClick={start} className="mt-5 w-full py-4 text-2xl" autoFocus>START</Btn>
    </div>
  )
}
