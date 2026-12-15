import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useReducer, useRef, useState, type ReactNode } from 'react'
import confetti from 'canvas-confetti'
import { Btn, Card, PageTitle, PALETTE, Segmented, Tile, CountUp, type Tone } from '../components/ui'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'
import { comboMult } from '../lib/game'

/**
 * Prototype: Pop (Training). Bubbles float up carrying numbers; each wave has a
 * rule. Tap the ones that fit; a wrong tap costs a heart, a right one that gets
 * away only breaks the combo. Three directions to compare:
 *
 *  A  Float  - a loud, continuous stream at random spots.
 *  B  Lanes  - three lanes, calmer and readable; keys 1, 2, 3 pop a lane.
 *  C  Batch  - Pi blows one batch per wave; you study it, then a reveal.
 *
 * Fake data and throwaway logic only: no storage, XP or src/lib module.
 */

// ---------- fake rules (the real ones would live in src/lib/pop.ts) ----------
type Rule = { label: string; test: (n: number) => boolean; why: (n: number) => string; fit: (n: number) => string; decoys: number[]; max: number; aha?: string }
const isPrime = (n: number) => { if (n < 2) return false; for (let d = 2; d * d <= n; d++) if (n % d === 0) return false; return true }
const leastFactor = (n: number) => { for (let d = 2; d * d <= n; d++) if (n % d === 0) return d; return n }
const mult = (k: number, decoys: number[], max = k * 12): Rule => ({
  label: `Multiples of ${k}`, test: n => n % k === 0, max, decoys,
  why: n => `${n} = ${k} × ${Math.floor(n / k)} + ${n % k}`, fit: n => `${n} = ${k} × ${n / k}`,
})
const RULES: Rule[] = [
  { label: 'Even numbers', test: n => n % 2 === 0, why: n => `${n} = 2 × ${Math.floor(n / 2)} + 1`, fit: n => `${n} = 2 × ${n / 2}`, decoys: [], max: 40 },
  mult(5, [24, 26, 49, 51, 36, 14]),
  mult(3, [20, 22, 25, 28, 32, 35]),
  mult(7, [48, 50, 22, 36, 64, 71, 57], 84),
  { label: 'Squares', test: n => Math.round(Math.sqrt(n)) ** 2 === n, max: 100, decoys: [24, 35, 48, 50, 63, 65, 80, 99],
    why: n => { const a = Math.floor(Math.sqrt(n)); return `${a}² = ${a * a}, ${a + 1}² = ${(a + 1) ** 2}` }, fit: n => `${n} = ${Math.sqrt(n)}²` },
  { label: 'Factors of 36', test: n => 36 % n === 0, max: 36, decoys: [5, 7, 8, 10, 16, 24, 27],
    why: n => `36 ÷ ${n} isn't whole`, fit: n => `36 = ${n} × ${36 / n}` },
  { label: 'Primes', test: isPrime, max: 60, decoys: [21, 27, 39, 49, 51, 57, 87, 91],
    why: n => `${n} = ${leastFactor(n)} × ${n / leastFactor(n)}`, fit: n => `${n} has no factors but 1 and ${n}` },
  { label: 'Even and a multiple of 3', test: n => n % 6 === 0, max: 72, decoys: [9, 15, 21, 27, 8, 14, 16, 20],
    why: n => (n % 2 ? `${n} is odd` : `${n} = 3 × ${Math.floor(n / 3)} + ${n % 3}`), fit: n => `${n} = 6 × ${n / 6}`,
    aha: 'Even and a multiple of 3 is just a multiple of 6.' },
]

const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1))
const shuffle = <T,>(xs: T[]) => { const a = [...xs]; for (let i = a.length - 1; i > 0; i--) { const j = rnd(0, i); [a[i], a[j]] = [a[j], a[i]] } return a }

/** About 40% hits, 30% near-miss decoys, the rest plain misses. Never repeats a number. */
function makeWave(rule: Rule, size: number) {
  const all = Array.from({ length: rule.max - 1 }, (_, i) => i + 2)
  const hits = shuffle(all.filter(rule.test)).slice(0, Math.round(size * 0.4))
  const decoys = shuffle(rule.decoys.filter(n => !rule.test(n))).slice(0, Math.round(size * 0.3))
  const used = new Set([...hits, ...decoys])
  const misses = shuffle(all.filter(n => !rule.test(n) && !used.has(n))).slice(0, size - hits.length - decoys.length)
  return shuffle([...hits, ...decoys, ...misses])
}

// ---------- proposed new sounds (move into sfx when the mode is built) ----------
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.18, to?: number) {
  const c = ac(), o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
const on = () => { try { return getData().sound } catch { return false } }
const newSfx = {
  /** A wet little pop: a fast upward sine flick plus a tiny bright tick, a semitone higher per combo step. */
  pop(run = 0) { if (!on()) return; const p = Math.pow(2, Math.min(run, 12) / 12); tone(520 * p, 0, 0.07, 'sine', 0.16, 1050 * p); tone(2100 * p, 0.01, 0.025, 'triangle', 0.04) },
  /** A new rule: two bubbly rising blips, like bubbles leaving a wand. */
  wave() { if (!on()) return; tone(440, 0, 0.09, 'sine', 0.1, 660); tone(660, 0.09, 0.11, 'sine', 0.1, 990) },
}

// ---------- shared bits ----------
const H = 440, S = 66
const TONES: Tone[] = ['sky', 'pink', 'lime', 'sun', 'lilac', 'mint', 'orange']
type St = 'live' | 'pop' | 'bad' | 'gone'
type Bub = { id: number; wave: number; n: number; hit: boolean; x: number; from?: number; ry: number; delay: number; dur: number; born: number; tone: Tone; lane?: number; st: St; gain?: number }
type Dir = 'A' | 'B' | 'C'
type Stats = { waves: number; score: number; best: number; popped: number }

function BubbleIcon({ size = 36 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
      <path d="M11 3a8 8 0 1 0 0 16a8 8 0 1 0 0-16M7 9.5a4 4 0 0 1 3-3.2M19 17.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5" />
    </svg>
  )
}

/** One candy bubble: a glossy highlight and a darker bottom rim, like the 3D buttons. */
function Face({ n, t, size = S, dim }: { n: number | string; t: Tone; size?: number; dim?: boolean }) {
  const [face, side] = PALETTE[t]
  return (
    <div className="num grid place-items-center rounded-full font-bold text-deep"
      style={{ width: size, height: size, fontSize: size * 0.38, opacity: dim ? 0.45 : 1,
        background: `radial-gradient(circle at 30% 26%, rgba(255,255,255,.9) 0 11%, rgba(255,255,255,0) 12%), radial-gradient(circle at 50% 40%, rgba(255,255,255,.35), rgba(255,255,255,0) 60%), ${face}`,
        boxShadow: `inset 0 -${Math.round(size / 11)}px 0 ${side}, 0 3px 0 rgba(0,0,0,.08)` }}>{n}</div>
  )
}

const Sticker = ({ children, k }: { children: ReactNode; k: number | string }) => (
  <AnimatePresence mode="popLayout" initial={false}>
    <motion.div key={k} initial={{ scale: 0.6, opacity: 0, rotate: -4 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ opacity: 0, y: -20, transition: { duration: 0.12 } }}
      transition={{ type: 'spring', stiffness: 500, damping: 22 }}
      className="rounded-2xl bg-card px-4 py-2 text-center shadow-[0_5px_0_var(--color-side)]">
      <div className="text-[11px] font-extrabold tracking-widest text-pink-d">POP</div>
      <div className="font-display text-2xl font-bold leading-tight">{children}</div>
    </motion.div>
  </AnimatePresence>
)

// ---------- play ----------
type Cmd = { k: string; n: number }

function Play({ dir, cmd, onEnd }: { dir: Dir; cmd: Cmd; onEnd: (s: Stats) => void }) {
  const reduce = useReducedMotion()
  const [, render] = useReducer((c: number) => c + 1, 0)
  const g = useRef({ wave: 0, hearts: 3, run: 0, best: 0, score: 0, popped: 0, miss: 0, bad: 0, ending: false, over: false, id: 0 })
  const bubs = useRef<Bub[]>([])
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const [rule, setRule] = useState(RULES[0])
  const [burst, setBurst] = useState(0)
  const [reveal, setReveal] = useState<{ title: string; sub: string; tone: Tone } | null>(null)
  const [chips, setChips] = useState<{ id: number; x: number; text: string }[]>([])
  const [typed, setTyped] = useState('')
  const [pi, react] = usePi(g.current.hearts === 1 ? 'nervous' : 'focus')
  const level = 1 + Math.floor(g.current.wave / 3)

  const set = (next: Bub[]) => { bubs.current = next; render() }
  const patch = (id: number, p: Partial<Bub>) => set(bubs.current.map(b => (b.id === id ? { ...b, ...p } : b)))

  function startWave(w: number) {
    const s = g.current
    s.wave = w; s.ending = false; s.miss = 0; s.bad = 0
    const r = RULES[w % RULES.length]
    setRule(r); setReveal(null); newSfx.wave(); render()
    if (w > 0 && w % 3 === 0) { sfx.levelUp(); react('proud') }
    later(() => spawn(w, r), dir === 'C' ? 700 : 900)
  }

  function spawn(w: number, r: Rule) {
    const lvl = 1 + Math.floor(w / 3)
    const size = dir === 'C' ? 8 : 10
    const nums = makeWave(r, size)
    const now = performance.now()
    const gap = Math.max(0.55, 1.05 - 0.1 * lvl)
    const cols = shuffle([14, 36, 58, 80])
    const fresh: Bub[] = nums.map((n, i) => {
      const lane = rnd(0, 2)
      const base = { id: ++g.current.id, wave: w, n, hit: r.test(n), tone: TONES[rnd(0, TONES.length - 1)], st: 'live' as St, born: now, ry: rnd(40, H - 140) }
      if (dir === 'C') return { ...base, x: cols[i % 4] + rnd(-4, 4), from: 50, delay: i < 4 ? i * 0.12 : 1.9 + (i - 4) * 0.12, dur: Math.max(7, 10.5 - 0.6 * lvl), ry: i < 4 ? 70 : 220 }
      if (dir === 'B') return { ...base, lane, x: [20, 50, 80][lane], delay: i * gap, dur: Math.max(4.8, 7 - 0.4 * lvl) }
      return { ...base, x: rnd(12, 88), delay: i * gap, dur: Math.max(4.5, 6.8 - 0.4 * lvl) }
    })
    set([...bubs.current.filter(b => b.st === 'bad' || b.st === 'live'), ...fresh])
    fresh.forEach(b => later(() => escape(b.id), (b.delay + b.dur) * 1000))
  }

  function escape(id: number) {
    const b = bubs.current.find(x => x.id === id)
    if (!b) return
    if (b.st === 'live' && b.hit && !g.current.over) {
      g.current.run = 0; g.current.miss++
      sfx.retract()
      const cid = id
      setChips(c => [...c, { id: cid, x: b.x, text: `${b.n} fit` }])
      later(() => setChips(c => c.filter(x => x.id !== cid)), 1100)
    }
    patch(id, { st: 'gone' })
    checkEnd()
  }

  function tap(id: number) {
    const s = g.current
    const b = bubs.current.find(x => x.id === id)
    if (!b || b.st !== 'live' || s.over) return
    if (b.hit) {
      s.run++; s.best = Math.max(s.best, s.run); s.popped++
      const gain = 10 * comboMult(s.run)
      s.score += gain
      newSfx.pop(s.run); buzz(15)
      patch(id, { st: 'pop', gain })
      if (comboMult(s.run) > comboMult(s.run - 1)) {
        sfx.combo(); setBurst(comboMult(s.run)); later(() => setBurst(0), 900); react('cheer')
        confetti({ particleCount: 30 + 15 * comboMult(s.run), spread: 70, origin: { y: 0.5 }, colors: ['#ffc83d', '#ff8fb8', '#6fd3ff', '#22c493', '#7b61ff'], scalar: 0.9, disableForReducedMotion: true })
      } else react('correct')
    } else {
      s.hearts--; s.run = 0; s.bad++
      sfx.wrong(); buzz(80); react('oops')
      patch(id, { st: 'bad' })
      if (s.hearts <= 0) {
        s.over = true; s.ending = true
        later(() => onEnd({ waves: s.wave + 1, score: s.score, best: s.best, popped: s.popped }), 1100)
      }
    }
    checkEnd()
  }

  function checkEnd() {
    const s = g.current
    const cur = bubs.current.filter(b => b.wave === s.wave)
    if (!cur.length || cur.some(b => b.st === 'live') || s.ending) return
    s.ending = true
    const clean = s.miss === 0 && s.bad === 0
    const r = RULES[s.wave % RULES.length]
    if (clean) { s.score += 50; sfx.allLeft(); react('impressed') }
    const missed = cur.filter(b => b.hit && b.st === 'gone').map(b => b.n)
    setReveal(clean ? { title: 'Clean sweep! +50', sub: `Every ${r.label.toLowerCase().replace(/s$/, '')} found`, tone: 'mint' }
      : { title: missed.length ? `${missed.length} got away` : 'Wave done', sub: missed.length ? missed.map(r.fit).slice(0, 2).join(' · ') : `${s.bad} wrong pop${s.bad === 1 ? '' : 's'}`, tone: 'sun' })
    if (r.aha) later(() => { setReveal({ title: 'Aha!', sub: r.aha!, tone: 'lilac' }); react('aha') }, 1300)
    later(() => startWave(s.wave + 1), r.aha ? 3200 : dir === 'C' ? 1800 : 1200)
  }

  useEffect(() => { startWave(0); return () => timers.current.forEach(clearTimeout) }, [])

  // Keyboard: lanes take 1, 2, 3 (the highest live bubble in that lane); the others take typed numbers.
  const buf = useRef('')
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!/^\d$/.test(e.key)) return
      const live = bubs.current.filter(b => b.st === 'live')
      if (dir === 'B') {
        const lane = Number(e.key) - 1
        const now = performance.now()
        const top = live.filter(b => b.lane === lane).sort((a, b) => (now - b.born) / b.dur - (now - a.born) / a.dur - (b.delay - a.delay) / a.dur)[0]
        if (top) tap(top.id)
        return
      }
      buf.current += e.key
      if (!live.some(b => String(b.n).startsWith(buf.current))) buf.current = e.key
      const exact = live.find(b => String(b.n) === buf.current)
      const longer = live.some(b => String(b.n).length > buf.current.length && String(b.n).startsWith(buf.current))
      if (exact && !longer) { tap(exact.id); buf.current = '' }
      setTyped(buf.current)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  // Trigger buttons from the panel.
  useEffect(() => {
    if (!cmd.n) return
    const s = g.current
    const live = bubs.current.filter(b => b.st === 'live')
    const hit = live.find(b => b.hit), miss = live.find(b => !b.hit)
    if (cmd.k === 'correct' && hit) tap(hit.id)
    if (cmd.k === 'wrong' && miss) tap(miss.id)
    if (cmd.k === 'escape' && hit) escape(hit.id)
    if (cmd.k === 'combo' && hit) { s.run = 2; tap(hit.id) }
    if (cmd.k === 'last') { s.hearts = 1; render() }
    if (cmd.k === 'wave') { timers.current.forEach(clearTimeout); set([]); startWave(s.wave + 1) }
    if (cmd.k === 'clear') { s.score += 50; sfx.allLeft(); react('impressed'); setReveal({ title: 'Clean sweep! +50', sub: 'Every multiple found', tone: 'mint' }); later(() => setReveal(null), 1500) }
    if (cmd.k === 'aha') { react('aha'); setReveal({ title: 'Aha!', sub: RULES[7].aha!, tone: 'lilac' }); later(() => setReveal(null), 2200) }
    if (cmd.k === 'level') { sfx.levelUp(); react('proud'); setReveal({ title: `Level ${level + 1}`, sub: 'Faster bubbles, trickier rules', tone: 'pink' }); later(() => setReveal(null), 1500) }
    if (cmd.k === 'finish') { s.over = true; onEnd({ waves: s.wave + 1, score: s.score, best: s.best, popped: s.popped }) }
  }, [cmd.n])

  const s = g.current
  const cur = bubs.current.filter(b => b.wave === s.wave)
  const done = cur.filter(b => b.st !== 'live').length
  const mult = comboMult(s.run)
  const lastHeart = s.hearts === 1

  return (
    <div className="mx-auto flex max-w-md flex-col select-none">
      {/* Top bar, as in Drill: quit, wave progress, hearts */}
      <div className="flex items-center gap-3">
        <span className="grid size-11 place-items-center rounded-xl text-lilac-d"><Icon name="x" size={24} weight={3} /></span>
        <div className="h-[18px] flex-1 overflow-hidden rounded-full bg-line">
          <motion.div className="h-full rounded-full bg-pink" animate={{ width: `${Math.max(cur.length ? done / cur.length : 0, 0.03) * 100}%` }} transition={{ duration: 0.3 }}
            style={{ boxShadow: 'inset 0 -5px 0 rgba(0,0,0,.12), inset 0 4px 0 rgba(255,255,255,.35)' }} />
        </div>
        <div className="flex gap-0.5" role="img" aria-label={`${s.hearts} of 3 hearts left`}>
          {[0, 1, 2].map(i => (
            <motion.span key={i} animate={i < s.hearts ? (lastHeart && !reduce ? { scale: [1, 1.25, 1] } : { scale: 1, opacity: 1 }) : { scale: [1.5, 0.8], opacity: 0.3 }}
              transition={lastHeart && i < s.hearts ? { duration: 0.7, repeat: Infinity } : undefined} className={i < s.hearts ? 'text-coral' : 'text-lilac-d'}>
              <Icon name="heart" size={22} fill="currentColor" weight={0} />
            </motion.span>
          ))}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm font-extrabold">
        <span className="num rounded-full bg-[light-dark(#ffe0ec,#3d1a2c)] px-3 py-1 text-[light-dark(#a8336a,#ff8fb8)]">Wave {s.wave + 1} · Level {level}</span>
        <span className="num rounded-full bg-card px-3 py-1 text-muted">{s.score}</span>
        <AnimatePresence mode="popLayout">
          {s.run > 0 && (
            <motion.span key={mult} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.4, opacity: 0 }}
              className="flex items-center gap-1 rounded-full bg-[light-dark(#ffe3d1,#3d2112)] px-3 py-1 text-[light-dark(#b8460c,#ffa76b)]">
              <Icon name="flame" size={15} />{s.run} in a row{mult > 1 && <span className="ml-1 rounded-full bg-[#d6702e] px-1.5 text-white">x{mult}</span>}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      {/* Rule sticker; Pi sits on it in A and B */}
      <div className="relative mt-5 flex justify-center">
        {dir !== 'C' && <div className="absolute -top-7 left-0 z-10"><Mascot {...pi} combo={mult} size={60} /></div>}
        <Sticker k={s.wave}>{rule.label}</Sticker>
      </div>

      {/* The field */}
      <div className={`relative mt-4 overflow-hidden rounded-[28px] border-[3px] bg-soft transition-colors ${lastHeart ? 'border-coral' : 'border-line'}`} style={{ height: H }}>
        {dir === 'B' && [20, 50, 80].map((x, i) => (
          <div key={x} className="absolute inset-y-0 w-[26%] -translate-x-1/2 rounded-3xl bg-card/60" style={{ left: `${x}%` }}>
            <span className="num absolute bottom-2 left-1/2 grid size-7 -translate-x-1/2 place-items-center rounded-lg bg-card text-sm font-bold text-muted shadow-[0_2px_0_var(--color-side)]">{i + 1}</span>
          </div>
        ))}
        {dir === 'C' && <div className="absolute bottom-1 left-1/2 z-10 -translate-x-1/2"><Mascot {...pi} combo={mult} size={72} /></div>}

        {bubs.current.filter(b => b.st !== 'gone').map(b => (
          <motion.div key={b.id} className="absolute top-0" style={{ marginLeft: -S / 2, left: `${b.x}%` }}
            initial={reduce ? { y: b.ry, opacity: 0 } : { y: dir === 'C' ? H - 70 : H + 6, left: `${b.from ?? b.x}%` }}
            animate={reduce ? { y: b.ry, opacity: [0, 1, 1, 0] } : { y: -S - 30, left: `${b.x}%` }}
            transition={reduce ? { opacity: { duration: b.dur, delay: b.delay, times: [0, 0.05, 0.8, 1] } }
              : { y: { duration: b.dur, delay: b.delay, ease: dir === 'C' ? [0.3, 0.1, 0.7, 1] : 'linear' }, left: { duration: 1.3, delay: b.delay, ease: 'easeOut' } }}>
            {/* gentle sway, so the stream feels like bubbles, not cards */}
            <motion.div animate={reduce || dir === 'B' ? undefined : { x: [0, 7, -7, 0] }} transition={{ duration: 2.6 + (b.id % 3) * 0.4, repeat: Infinity, ease: 'easeInOut' }}>
              <motion.button type="button" aria-label={`Bubble ${b.n}`} disabled={b.st !== 'live'} onPointerDown={() => tap(b.id)}
                initial={dir === 'C' && !reduce ? { scale: 0.25 } : { scale: 0.6 }}
                animate={b.st === 'pop' ? { scale: 1.45, opacity: 0 } : b.st === 'bad' ? (reduce ? { scale: 1 } : { scale: 1, scaleX: [1, 1.3, 0.85, 1.08, 1], scaleY: [1, 0.75, 1.15, 0.95, 1] }) : { scale: 1 }}
                transition={b.st === 'pop' ? { duration: 0.16 } : b.st === 'bad' ? { duration: 0.35 } : { type: 'spring', stiffness: 400, damping: 15, delay: b.delay }}
                className="block cursor-pointer rounded-full">
                <Face n={b.n} t={b.tone} dim={b.st === 'bad'} />
              </motion.button>
              {b.st === 'pop' && !reduce && [0, 1, 2, 3, 4, 5].map(i => (
                <motion.span key={i} className="pointer-events-none absolute left-1/2 top-1/2 size-2.5 rounded-full" style={{ background: PALETTE[b.tone][1], margin: -5 }}
                  initial={{ x: 0, y: 0, scale: 1 }} animate={{ x: Math.cos(i * 1.047) * 44, y: Math.sin(i * 1.047) * 44, scale: 0 }} transition={{ duration: 0.28, ease: 'easeOut' }} />
              ))}
              {b.st === 'pop' && (
                <motion.span className="num pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 text-2xl font-bold text-mint-d" initial={{ y: 0, opacity: 0 }} animate={{ y: -34, opacity: [0, 1, 0] }} transition={{ duration: 0.6 }}>+{b.gain}</motion.span>
              )}
              {b.st === 'bad' && (
                <motion.span initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }}
                  className="num pointer-events-none absolute left-1/2 top-full mt-1 -translate-x-1/2 whitespace-nowrap rounded-full bg-card px-2 py-0.5 text-xs font-bold text-bad shadow-[0_2px_0_var(--color-side)]">
                  {rule.why(b.n)}
                </motion.span>
              )}
            </motion.div>
          </motion.div>
        ))}

        {/* A right bubble got away: a chip at the top edge where it left */}
        <AnimatePresence>
          {chips.map(c => (
            <motion.span key={c.id} initial={{ y: -20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}
              className="num absolute top-2 -translate-x-1/2 whitespace-nowrap rounded-full bg-mint-l px-2.5 py-0.5 text-xs font-bold text-mint-d" style={{ left: `${c.x}%` }}>
              {c.text} · combo lost
            </motion.span>
          ))}
        </AnimatePresence>

        {/* Wave reveal: a card in C, a chip in A and B */}
        <AnimatePresence>
          {reveal && (
            <motion.div key={reveal.title} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0, transition: { duration: 0.12 } }}
              transition={{ type: 'spring', stiffness: 500, damping: 24 }}
              className={`absolute inset-x-6 z-20 ${dir === 'C' ? 'top-1/3' : 'top-3'}`}>
              <Card tone={reveal.tone} className={`text-center ${dir === 'C' ? '' : '!p-3'}`}>
                <div className={`font-display font-bold ${dir === 'C' ? 'text-2xl' : 'text-lg'}`}>{reveal.title}</div>
                <div className="num text-sm font-bold opacity-80">{reveal.sub}</div>
              </Card>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Combo burst, as in Drill */}
        <AnimatePresence>
          {burst > 0 && (
            <motion.div initial={{ scale: 0.3, opacity: 0, rotate: -10 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} exit={{ scale: 1.6, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 400, damping: 14 }} className="pointer-events-none absolute inset-x-0 top-1/2 z-30 flex justify-center">
              <div className="font-display text-4xl font-bold text-orange drop-shadow-[0_4px_0_#d6702e]" style={{ WebkitTextStroke: '2px white' }}>COMBO x{burst}!</div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="mt-2 h-6 text-center text-xs font-bold text-muted">
        {dir === 'B' ? 'Keys 1 · 2 · 3 pop the top bubble in a lane' : typed ? <span className="num rounded-full bg-card px-2 py-0.5 text-ink">typing {typed}…</span> : 'Tap a bubble, or type its number'}
      </div>
    </div>
  )
}

// ---------- setup and results ----------
function Setup({ onStart }: { onStart: () => void }) {
  const reduce = useReducedMotion()
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Pop" sub="Pop the bubbles that fit the rule." back="/lab" />
      <Card className="relative overflow-hidden">
        <div className="flex justify-center"><Sticker k="demo">Multiples of 7</Sticker></div>
        <div className="mt-4 flex h-28 items-end justify-around">
          {([[21, 'sky'], [24, 'pink'], [49, 'lime'], [50, 'sun']] as [number, Tone][]).map(([n, t], i) => (
            <motion.div key={n} animate={reduce ? undefined : { y: [0, -14, 0] }} transition={{ duration: 2.2 + i * 0.3, repeat: Infinity, ease: 'easeInOut' }}><Face n={n} t={t} size={58} /></motion.div>
          ))}
        </div>
        <ul className="mt-4 grid gap-1.5 font-bold text-body">
          <li className="flex items-center gap-2"><span className="text-mint-d"><Icon name="check" size={18} /></span>Tap the ones that fit.</li>
          <li className="flex items-center gap-2"><span className="text-coral"><Icon name="heart" size={18} fill="currentColor" weight={0} /></span>A wrong pop costs a heart. You have 3.</li>
          <li className="flex items-center gap-2"><span className="text-orange"><Icon name="flame" size={18} /></span>Let a right one go and your combo resets.</li>
        </ul>
      </Card>
      <div className="mt-4 flex justify-center"><span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Best: wave 9</span></div>
      <Btn tone="pink" className="mt-5 w-full text-xl" onClick={onStart}>Start</Btn>
    </div>
  )
}

function Results({ s, onAgain }: { s: Stats; onAgain: () => void }) {
  const isBest = s.waves > 9
  useEffect(() => { if (isBest) sfx.win() }, [isBest])
  return (
    <div className="mx-auto max-w-md text-center">
      <div className="flex justify-center"><Mascot mood={isBest ? 'party' : s.waves >= 4 ? 'proud' : 'encourage'} loop size={120} /></div>
      <h2 className="mt-2 font-display text-3xl font-bold">Popped out on wave {s.waves}</h2>
      <AnimatePresence>{isBest && <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 15 }} className="mt-2 inline-block rounded-full bg-pink px-3 py-1 font-display font-bold text-deep">New best!</motion.div>}</AnimatePresence>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <Tile label="WAVES" tone="pink"><CountUp to={s.waves} /></Tile>
        <Tile label="SCORE" tone="sun"><CountUp to={s.score} /></Tile>
        <Tile label="POPPED" tone="mint"><CountUp to={s.popped} /></Tile>
        <Tile label="BEST COMBO" tone="orange"><CountUp to={s.best} /></Tile>
      </div>
      <Btn tone="pink" className="mt-6 w-full text-xl" onClick={onAgain}>Play again</Btn>
    </div>
  )
}

function HomeCard() {
  const [face, side, text] = PALETTE.pink
  return (
    <div className="mx-auto max-w-md">
      <p className="mb-3 text-sm font-bold text-muted">The Training banner on Home. Pink is the one tone Training doesn't use yet.</p>
      <div className="rounded-3xl" style={{ boxShadow: `0 6px 0 ${side}` }}>
        <div className="flex items-center gap-4 rounded-3xl p-4" style={{ background: face, color: text }}>
          <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-white/40"><BubbleIcon /></span>
          <span className="flex flex-1 flex-col"><span className="font-display text-2xl font-bold leading-tight">Pop</span><span className="text-sm font-bold opacity-80">Pop what fits the rule</span></span>
          <span className="relative mr-1 h-12 w-14">
            <span className="absolute left-0 top-3"><Face n={7} t="sky" size={28} /></span>
            <span className="absolute right-0 top-0"><Face n={14} t="sun" size={34} /></span>
            <span className="absolute bottom-0 left-5"><Face n={9} t="lime" size={22} /></span>
          </span>
        </div>
      </div>
      <p className="mt-3 text-sm font-bold text-muted">New icon "bubble" in the icons.tsx stroke style: a circle with a highlight arc and a little bubble beside it.</p>
    </div>
  )
}

// ---------- page ----------
const DIRS: Record<Dir, { name: string; blurb: string }> = {
  A: { name: 'Float', blurb: 'Loud: a steady stream rises at random spots and sways. Most arcade-like, hardest to read at speed.' },
  B: { name: 'Lanes', blurb: 'Calm and tidy: three lanes, no sway; keys 1, 2, 3 pop the top bubble of a lane. Best for keyboard and reduced motion, least bubbly.' },
  C: { name: 'Batch', blurb: 'Pi blows one batch of 8 per wave from the bottom; they drift up slowly so you can study them. Each wave ends with a reveal: a clean sweep, which right ones got away and why, or an "aha" for a hidden rule. My pick.' },
}

export default function PopProto() {
  const [dir, setDir] = useState<Dir>('C')
  const [screen, setScreen] = useState<'setup' | 'play' | 'results' | 'home'>('play')
  const [stats, setStats] = useState<Stats>({ waves: 6, score: 640, best: 8, popped: 21 })
  const [cmd, setCmd] = useState<Cmd>({ k: '', n: 0 })
  const [run, setRun] = useState(0)
  const fire = (k: string) => { if (screen !== 'play') setScreen('play'); setCmd(c => ({ k, n: c.n + 1 })) }

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={dir} onChange={d => { setDir(d); setRun(r => r + 1) }} options={(['A', 'B', 'C'] as Dir[]).map(v => ({ v, label: `${v} · ${DIRS[v].name}` }))} />
      </div>
      <p className="mb-3 text-sm font-semibold text-muted">{DIRS[dir].blurb}</p>
      <div className="mb-5 flex flex-wrap gap-2">
        <Segmented value={screen} onChange={v => { setScreen(v); if (v === 'play') setRun(r => r + 1) }}
          options={[{ v: 'setup', label: 'Setup' }, { v: 'play', label: 'Play' }, { v: 'results', label: 'Results' }, { v: 'home', label: 'Home card' }]} />
      </div>

      {screen === 'setup' && <Setup onStart={() => { setScreen('play'); setRun(r => r + 1) }} />}
      {screen === 'play' && <Play key={`${dir}-${run}`} dir={dir} cmd={cmd} onEnd={s => { setStats(s); setScreen('results') }} />}
      {screen === 'results' && <Results s={stats} onAgain={() => { setScreen('play'); setRun(r => r + 1) }} />}
      {screen === 'home' && <HomeCard />}

      <Card className="mx-auto mt-8 max-w-md">
        <div className="mb-2 font-display text-lg font-bold">Try each moment</div>
        <div className="flex flex-wrap gap-2">
          {([['correct', 'Correct pop'], ['wrong', 'Wrong pop'], ['escape', 'Right one escapes'], ['combo', 'Combo x2'], ['last', 'Last heart'], ['wave', 'New wave'], ['clear', 'Clean sweep'], ['aha', 'Aha reveal'], ['level', 'Level up'], ['finish', 'Finish']] as const).map(([k, l]) => (
            <Btn key={k} tone="white" depth={4} className="!px-3 !py-2 text-sm" onClick={() => fire(k)}>{l}</Btn>
          ))}
        </div>
        <div className="mb-2 mt-4 font-display text-lg font-bold">Proposed new sounds</div>
        <div className="flex flex-wrap gap-2">
          {[0, 3, 6, 9].map(r => <Btn key={r} tone="pink" depth={4} className="!px-3 !py-2 text-sm" onClick={() => newSfx.pop(r)}>pop (combo {r})</Btn>)}
          <Btn tone="pink" depth={4} className="!px-3 !py-2 text-sm" onClick={() => newSfx.wave()}>wave</Btn>
        </div>
        <p className="mt-3 text-xs font-semibold text-muted">Uses the app's sound toggle. Everything else reuses sfx: wrong, combo, retract (one got away), allLeft (clean sweep), levelUp, win.</p>
      </Card>
    </div>
  )
}
