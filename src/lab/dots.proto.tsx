import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { Btn, Card, Chip, PALETTE, PageTitle, Segmented } from '../components/ui'
import { PopTile } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * PROTOTYPE: Dots (Projective Set). Fake, throwaway game state for looking at the
 * design only: nothing here is stored, scored or awarded. Three directions differ in
 * how the "is every colour even?" state is shown: A Tally (counts), B Lamps (odd = lit,
 * like Glow), C Tray (the dots of the picked cards pile into a tray and pairs cancel).
 */

// ---------- colours: one per dot, straight from PALETTE, each with a fixed spot on the card ----------
const DOT = (['coral', 'orange', 'sun', 'mint', 'sky', 'violet'] as const).map(t => ({ tone: t, face: PALETTE[t][0], side: PALETTE[t][1] }))

type LevelId = 'learn' | 'medium' | 'hard'
const LEVELS: Record<LevelId, { label: string; k: number; n: number }> = {
  learn: { label: 'Learn', k: 4, n: 5 },
  medium: { label: 'Medium', k: 5, n: 6 },
  hard: { label: 'Hard', k: 6, n: 7 },
}
type Dir = 'A' | 'B' | 'C'
type Screen = 'setup' | 'play' | 'results'

const bits = (k: number) => Array.from({ length: k }, (_, i) => i)
const has = (m: number, c: number) => ((m >> c) & 1) === 1
const fmt = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** All valid groups on the table (slot lists), by brute force over subsets: fine for a prototype. */
function groups(table: (number | null)[]): number[][] {
  const slots = table.flatMap((c, i) => (c === null ? [] : [i]))
  const out: number[][] = []
  for (let s = 1; s < 1 << slots.length; s++) {
    let x = 0; const g: number[] = []
    slots.forEach((slot, j) => { if (has(s, j)) { x ^= table[slot]!; g.push(slot) } })
    if (x === 0) out.push(g)
  }
  return out.sort((a, b) => a.length - b.length)
}

// ---------- proposed new sounds, played locally (they move into sfx only when the mode is built) ----------
let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext())
  const o = c.createOscillator(), g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination)
  o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
const proto = {
  /** Two dots of one colour cancel: a tiny bright pop that falls an octave. Pitch climbs with the dot's colour slot so a double cancel sounds like a chord. */
  cancel(slot = 0) { note(1320 * Math.pow(2, slot / 12), 0, 0.07, 'sine', 0.09, 660 * Math.pow(2, slot / 12)) },
  /** A colour turns odd (a lamp lights, a dot lands in the tray): a soft rising blip. */
  odd(slot = 0) { note(520 * Math.pow(2, slot / 12), 0, 0.05, 'triangle', 0.06, 780 * Math.pow(2, slot / 12)) },
  /** Deck empty: everything left on the table is one group. A shimmering four-note rise. */
  allLeft() { [659, 880, 1109, 1319].forEach((f, i) => note(f, i * 0.07, 0.2, 'sine', 0.1)) },
}

// ---------- pieces ----------

/** The new Home icon, in the icons.tsx stroke style: six dots in the card's 2x3 layout. */
function DotsIcon({ size = 40 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden="true">
      <rect x="4" y="2.5" width="16" height="19" rx="3.5" />
      {[[9, 7.5], [15, 7.5], [9, 12], [15, 12], [9, 16.5], [15, 16.5]].map(([x, y], i) => <circle key={i} cx={x} cy={y} r={i === 1 || i === 4 ? 0.6 : 1.4} fill="currentColor" />)}
    </svg>
  )
}

function Dot({ c, size }: { c: number; size: number }) {
  return <span className="block rounded-full" style={{ width: size, height: size, background: DOT[c].face, boxShadow: `0 ${Math.max(2, size / 6)}px 0 ${DOT[c].side}` }} />
}

/** One card: dots on a fixed 2-column grid, so position backs up colour (colour-blind friendly). */
function DotCard({ mask, k, selected, dim, glow, faded, onTap, small }: { mask: number; k: number; selected: boolean; dim?: boolean; glow?: boolean; faded?: boolean; onTap: () => void; small?: boolean }) {
  const d = small ? 13 : 17
  return (
    <motion.button type="button" onClick={onTap} aria-pressed={selected} aria-label={`Card: ${bits(k).filter(c => has(mask, c)).map(c => DOT[c].tone).join(', ')}`}
      initial={{ y: -40, opacity: 0, scale: 0.7 }}
      animate={{ y: selected ? -10 : 0, opacity: dim ? 0.3 : 1, scale: selected ? 1.04 : 1 }}
      exit={{ y: -70, opacity: 0, scale: 0.5, transition: { duration: 0.22 } }}
      transition={{ type: 'spring', stiffness: 500, damping: 26 }}
      whileTap={{ scale: 0.95 }}
      className={`relative grid aspect-[3/4] w-full place-content-center rounded-2xl bg-card ${glow ? 'ring-4 ring-sun' : selected ? 'ring-4 ring-violet' : ''}`}
      style={{ boxShadow: selected ? '0 10px 0 var(--color-violet-d)' : '0 5px 0 var(--color-side)' }}>
      <div className="grid grid-cols-2" style={{ gap: small ? 6 : 9 }}>
        {bits(k).map(c => (
          <span key={c} className="grid place-items-center" style={{ width: d, height: d }}>
            {has(mask, c)
              ? <motion.span animate={{ opacity: faded ? 0.35 : 1 }}><Dot c={c} size={d} /></motion.span>
              : <span className="block rounded-full bg-soft" style={{ width: d * 0.55, height: d * 0.55 }} />}
          </span>
        ))}
      </div>
      {glow && <motion.span className="absolute inset-0 rounded-2xl ring-4 ring-sun" animate={{ opacity: [1, 0.2, 1] }} transition={{ repeat: Infinity, duration: 1 }} />}
    </motion.button>
  )
}

/** A: Tally. Each colour shows how many picked cards have it; odd counts are flagged. */
function Tally({ k, counts }: { k: number; counts: number[] }) {
  return (
    <div className="grid gap-2 rounded-3xl bg-card p-3 shadow-[0_5px_0_var(--color-side)]" style={{ gridTemplateColumns: `repeat(${k}, 1fr)` }}>
      {bits(k).map(c => {
        const odd = counts[c] % 2 === 1
        return (
          <div key={c} className={`flex flex-col items-center gap-1 rounded-2xl py-2 transition-colors bg-soft ${odd ? 'ring-2 ring-coral' : ''}`}>
            <Dot c={c} size={16} />
            <motion.span key={counts[c]} initial={{ scale: 1.4 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 20 }}
              className={`num text-2xl font-bold ${odd ? 'text-bad' : 'text-ink'}`}>{counts[c]}</motion.span>
            <span className={`text-[10px] font-extrabold tracking-wider ${odd ? 'text-bad' : 'text-mint-d'}`}>{odd ? 'ODD' : 'EVEN'}</span>
          </div>
        )
      })}
    </div>
  )
}

/** B: Lamps. A colour's lamp is lit while it is odd. Switch every lamp off (Glow's language). */
function Lamps({ k, x }: { k: number; x: number }) {
  return (
    <div className="flex justify-center gap-3 rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
      {bits(k).map(c => {
        const lit = has(x, c)
        return (
          <motion.span key={c} className="block size-10 rounded-full"
            animate={{ scale: lit ? 1.08 : 1, background: lit ? DOT[c].face : 'var(--color-soft)', boxShadow: lit ? `0 0 18px 4px ${DOT[c].face}, 0 4px 0 ${DOT[c].side}` : '0 0 0 0 rgba(0,0,0,0), inset 0 3px 0 var(--color-line)' }}
            transition={{ duration: 0.12 }} />
        )
      })}
    </div>
  )
}

/** C: Tray. The picked cards' dots pile in; two of a colour cancel with a pop. Empty the tray. */
function Tray({ k, x, any }: { k: number; x: number; any: boolean }) {
  return (
    <div className="relative mx-auto grid w-40 place-items-center rounded-3xl bg-card p-4 shadow-[0_6px_0_var(--color-side)]">
      <div className="grid grid-cols-2 gap-3">
        {bits(k).map(c => (
          <span key={c} className="relative grid size-12 place-items-center rounded-full bg-soft">
            <AnimatePresence>
              {has(x, c) && <motion.span key="d" className="absolute" initial={{ scale: 0, y: 30 }} animate={{ scale: 1, y: 0 }}
                exit={{ scale: 1.7, opacity: 0, transition: { duration: 0.18 } }} transition={{ type: 'spring', stiffness: 600, damping: 22 }}>
                <Dot c={c} size={36} />
              </motion.span>}
            </AnimatePresence>
          </span>
        ))}
      </div>
      {!any && <span className="pointer-events-none absolute inset-0 grid place-items-center text-sm font-extrabold tracking-wider text-muted">TAP CARDS</span>}
    </div>
  )
}

// ---------- play state (fake, local) ----------

interface G { level: LevelId; deck: number[]; table: (number | null)[]; sel: number[]; groups: number; combo: number; best: number; hints: number; step: 0 | 1 | 2 | 3; t0: number; penalty: number; endgame: boolean }
function deal(level: LevelId): G {
  const { k, n } = LEVELS[level]
  const deck = Array.from({ length: (1 << k) - 1 }, (_, i) => i + 1)
  for (let i = deck.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [deck[i], deck[j]] = [deck[j], deck[i]] }
  return { level, deck: deck.slice(n), table: deck.slice(0, n), sel: [], groups: 0, combo: 0, best: 0, hints: 0, step: 0, t0: performance.now(), penalty: 0, endgame: false }
}

/** Card rows per direction: B is a honeycomb (2-3-2 for 7 cards), A and C are centred rows. */
const ROWS: Record<Dir, Record<number, number[]>> = {
  A: { 7: [4, 3], 6: [3, 3], 5: [3, 2] },
  B: { 7: [2, 3, 2], 6: [3, 3], 5: [2, 3] },
  C: { 7: [4, 3], 6: [3, 3], 5: [3, 2] },
}

function Play({ dir, level, onFinish, onBack }: { dir: Dir; level: LevelId; onFinish: (r: Result) => void; onBack: () => void }) {
  const { k, n } = LEVELS[level]
  const [g, setG] = useState(() => deal(level))
  const [now, setNow] = useState(() => performance.now())
  const [pi, react] = usePi('focus')
  const [floats, setFloats] = useState<{ id: number; text: string; color: string }[]>([])
  const [banner, setBanner] = useState<string | null>(null)
  const [scope, animate] = useAnimate()
  const gRef = useRef(g); gRef.current = g
  const fid = useRef(0)

  useEffect(() => { const id = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(id) }, [])
  useEffect(() => { setG(deal(level)) }, [level])

  const x = g.sel.reduce((a, s) => a ^ (g.table[s] ?? 0), 0)
  const counts = bits(k).map(c => g.sel.filter(s => has(g.table[s] ?? 0, c)).length)
  const all = useMemo(() => groups(g.table), [g.table])
  const elapsed = now - g.t0 + g.penalty
  const left = g.deck.length + g.table.filter(c => c !== null).length

  const float = (text: string, color: string) => {
    const id = ++fid.current
    setFloats(f => [...f, { id, text, color }])
    setTimeout(() => setFloats(f => f.filter(z => z.id !== id)), 900)
  }

  const clear = useCallback((cur: G) => {
    const combo = cur.combo + 1
    const big = cur.sel.length >= 4
    sfx.correct(combo); buzz(30)
    if (combo >= 3 && combo % 3 === 0) { setTimeout(() => sfx.combo(), 120); react('cheer') } else react(big ? 'impressed' : 'correct')
    float(big ? `${cur.sel.length} cards!` : 'Group!', '#138a66')
    const deck = [...cur.deck]
    const table = cur.table.map((c, i) => (cur.sel.includes(i) ? deck.shift() ?? null : c))
    const refilled = cur.sel.filter(i => table[i] !== null).length
    if (refilled) setTimeout(() => sfx.slide(refilled), 200)
    const endgame = deck.length === 0 && table.some(c => c !== null)
    if (endgame && !cur.endgame) { setTimeout(() => { proto.allLeft(); react('aha'); setBanner('Deck empty: everything left is one group!') }, 350) }
    const next: G = { ...cur, deck, table, sel: [], groups: cur.groups + 1, combo, best: Math.max(cur.best, combo), step: 0, endgame }
    setG(next)
    if (table.every(c => c === null)) setTimeout(() => onFinish({ level, ms: performance.now() - cur.t0 + cur.penalty, groups: next.groups, hints: cur.hints, best: next.best }), 500)
  }, [level, onFinish, react])

  const tap = (slot: number) => {
    const cur = gRef.current
    const card = cur.table[slot]
    if (card === null) return
    if (cur.sel.includes(slot)) {
      // Untapping is backtracking: allowed and cheap, but it breaks the combo.
      sfx.tap()
      if (cur.combo > 0) { sfx.bump(); react('oops'); float('combo lost', 'var(--color-bad)'); animate(scope.current, { x: [0, -8, 8, -5, 5, 0] }, { duration: 0.3 }) }
      setG({ ...cur, sel: cur.sel.filter(s => s !== slot), combo: 0 })
      return
    }
    sfx.tap(); buzz(10)
    const before = cur.sel.reduce((a, s) => a ^ cur.table[s]!, 0)
    const after = before ^ card
    bits(k).forEach((c, j) => {
      if (!has(card, c)) return
      setTimeout(() => (has(after, c) ? proto.odd(c) : proto.cancel(c)), 60 + j * 25)
    })
    const next = { ...cur, sel: [...cur.sel, slot] }
    setG(next)
    if (after === 0) setTimeout(() => clear(next), 260)
  }

  // ----- demo triggers -----
  const solve = (extraCombo = 0) => {
    const target = groups(gRef.current.table)[0]
    if (!target) return
    setG(c => ({ ...c, sel: [], combo: c.combo + extraCombo }))
    target.forEach((s, i) => setTimeout(() => tap(s), 80 + i * 200))
  }
  const hint = () => {
    const cur = gRef.current
    const step = Math.min(3, cur.step + 1) as 1 | 2 | 3
    sfx.aim(); react('encourage')
    float('+5s', 'var(--color-bad)')
    setG({ ...cur, step, hints: cur.hints + 1, penalty: cur.penalty + 5000, combo: 0 })
  }
  const emptyDeck = () => {
    const cur = gRef.current
    // Throw the deck away for the demo, then deal a table that XORs to zero, as the real endgame guarantees.
    const cards = groups(cur.table).at(-1) ?? []
    const table = cur.table.map((c, i) => (cards.includes(i) ? c : null))
    setG({ ...cur, deck: [], table, sel: [], endgame: true })
    setTimeout(() => { proto.allLeft(); react('aha'); setBanner('Deck empty: everything left is one group!') }, 200)
  }
  useEffect(() => { if (!banner) return; const id = setTimeout(() => setBanner(null), 2200); return () => clearTimeout(id) }, [banner])

  // Hint step 2: dim a card that is in no group. Step 3: glow one card of the smallest group.
  const inSome = new Set(all.flat())
  const dimSlot = g.step >= 2 ? g.table.findIndex((c, i) => c !== null && !inSome.has(i)) : -1
  const glowSlot = g.step >= 3 ? all[0]?.find(s => !g.sel.includes(s)) ?? -1 : -1
  const lonely = bits(k).find(c => g.table.filter(m => m !== null && has(m, c)).length === 1)

  const card = (slot: number, small?: boolean) => {
    const m = g.table[slot]
    return (
      <div key={slot} className="relative">
        <AnimatePresence mode="popLayout">
          {m !== null && <DotCard key={m} mask={m} k={k} small={small} selected={g.sel.includes(slot)} dim={slot === dimSlot} glow={slot === glowSlot}
            faded={dir === 'C' && g.sel.includes(slot)} onTap={() => tap(slot)} />}
        </AnimatePresence>
        {m === null && <div className="aspect-[3/4] w-full rounded-2xl border-2 border-dashed border-line" />}
      </div>
    )
  }
  const slots = Array.from({ length: n }, (_, i) => i)
  const rows = (width: string, small?: boolean) => (
    <div className="flex flex-col items-center gap-2.5">
      {ROWS[dir][n].reduce<number[][]>((acc, len) => { const start = acc.flat().length; acc.push(slots.slice(start, start + len)); return acc }, []).map((row, r) => (
        <div key={r} className="flex w-full justify-center gap-2.5">{row.map(s => <div key={s} style={{ width }}>{card(s, small)}</div>)}</div>
      ))}
    </div>
  )

  return (
    <div className="mx-auto max-w-md select-none">
      {/* header: back, Pi, timer, deck, combo */}
      <div className="mb-3 flex items-center gap-2">
        <button onClick={onBack} className="rounded-full bg-card px-3 py-1 font-bold text-muted shadow-[0_3px_0_var(--color-side)]">✕</button>
        <span className="num rounded-full bg-card px-3 py-1 font-bold shadow-[0_3px_0_var(--color-side)]">{fmt(elapsed)}</span>
        <span className="rounded-full bg-card px-3 py-1 font-bold shadow-[0_3px_0_var(--color-side)]"><span className="num">{left}</span> cards</span>
        <AnimatePresence>
          {g.combo >= 2 && <motion.span key={g.combo} initial={{ scale: 0.4, rotate: -12 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 15 }} className="rounded-full bg-orange px-3 py-1 font-display font-bold text-deep shadow-[0_3px_0_#d6702e]">×{g.combo}</motion.span>}
        </AnimatePresence>
        <div className="ml-auto"><Mascot {...pi} size={52} /></div>
      </div>

      {/* deck progress */}
      <div className="mb-4 h-3 overflow-hidden rounded-full bg-soft">
        <motion.div className="h-full rounded-full bg-lime" animate={{ width: `${(1 - left / ((1 << k) - 1)) * 100}%` }} transition={{ type: 'spring', stiffness: 200, damping: 26 }} />
      </div>

      <div ref={scope} className="relative">
        {dir === 'A' && <>
          <Tally k={k} counts={counts} />
          <p className="my-3 text-center text-sm font-bold text-muted">Make every colour <b className="text-mint-d">EVEN</b></p>
          {rows('23%')}
        </>}
        {dir === 'B' && <>
          <Lamps k={k} x={x} />
          <p className="my-3 text-center text-sm font-bold text-muted">Switch every lamp off</p>
          {rows('84px')}
        </>}
        {dir === 'C' && <>
          <Tray k={k} x={x} any={g.sel.length > 0} />
          <p className="my-3 text-center text-sm font-bold text-muted">Empty the tray: two of a colour cancel</p>
          {rows('22%', true)}
        </>}

        {/* floating feedback */}
        <div className="pointer-events-none absolute inset-x-0 top-6 flex justify-center">
          <AnimatePresence>
            {floats.map(f => <motion.span key={f.id} initial={{ y: 0, opacity: 1, scale: 0.8 }} animate={{ y: -40, opacity: 0, scale: 1.1 }} transition={{ duration: 0.85 }}
              className="absolute font-display text-2xl font-bold" style={{ color: f.color }}>{f.text}</motion.span>)}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {banner && <motion.div initial={{ y: 20, opacity: 0, scale: 0.9 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 400, damping: 20 }}
            className="absolute inset-x-4 top-1/3 rounded-3xl bg-sun p-4 text-center font-display text-xl font-bold text-deep shadow-[0_6px_0_#d99a00]">{banner}</motion.div>}
        </AnimatePresence>
      </div>

      {/* hint ladder */}
      <div className="mt-6 flex items-center gap-3">
        <Btn tone="white" depth={4} className="px-4 py-2 text-base" onClick={hint}>💡 Hint {g.step < 3 ? g.step + 1 : 3}/3</Btn>
        <AnimatePresence mode="wait">
          {g.step >= 1 && <motion.p key={g.step} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} className="text-sm font-bold text-body">
            {g.step === 1 && (lonely !== undefined ? <>A colour on just <b>one</b> card can never be even. Look for one.</> : <>A colour on exactly two cards: take both or neither.</>)}
            {g.step === 2 && (dimSlot >= 0 ? <>That faded card can't be in any group.</> : <>Every card is in some group here: start anywhere.</>)}
            {g.step === 3 && <>The glowing card is in a group. Build from it.</>}
          </motion.p>}
        </AnimatePresence>
      </div>

      <DemoPanel>
        <Chip on={false} onClick={() => solve()}>Correct</Chip>
        <Chip on={false} onClick={() => solve(2)}>Combo ×3</Chip>
        <Chip on={false} onClick={() => { const s = gRef.current.table.findIndex(c => c !== null); if (s >= 0) { setG(c => ({ ...c, combo: Math.max(2, c.combo), sel: [s] })); setTimeout(() => tap(s), 250) } }}>Untap (combo break)</Chip>
        <Chip on={false} onClick={hint}>Hint step</Chip>
        <Chip on={false} onClick={emptyDeck}>Deck empty</Chip>
        <Chip on={false} onClick={() => onFinish({ level, ms: elapsed, groups: g.groups + 9, hints: g.hints, best: Math.max(g.best, 4) })}>Finish</Chip>
      </DemoPanel>
    </div>
  )
}

function DemoPanel({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 rounded-3xl border-2 border-dashed border-line p-3">
      <div className="mb-2 text-xs font-extrabold tracking-widest text-muted">PROTOTYPE CONTROLS</div>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  )
}

// ---------- setup and results ----------

function Setup({ level, setLevel, onStart }: { level: LevelId; setLevel: (l: LevelId) => void; onStart: () => void }) {
  const [face, , text] = PALETTE.lime
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Dots" sub="Pick cards so every colour shows up an even number of times." back="/lab" />
      <div className="grid grid-cols-3 gap-2.5">
        {(Object.keys(LEVELS) as LevelId[]).map(id => {
          const L = LEVELS[id]
          return (
            <motion.button key={id} whileTap={{ y: 4 }} onClick={() => { sfx.tap(); setLevel(id) }} aria-pressed={level === id}
              className={`rounded-3xl p-3 text-center ${level === id ? 'bg-lime text-deep shadow-[0_5px_0_#7cc24a]' : 'bg-card shadow-[0_5px_0_var(--color-side)]'}`}>
              <div className="font-display text-lg font-bold">{L.label}</div>
              <div className="mx-auto my-2 flex w-fit flex-wrap justify-center gap-1" style={{ maxWidth: 46 }}>{bits(L.k).map(c => <Dot key={c} c={c} size={12} />)}</div>
              <div className="text-xs font-bold opacity-80"><span className="num">{L.k}</span> colours · <span className="num">{(1 << L.k) - 1}</span> cards</div>
            </motion.button>
          )
        })}
      </div>
      <Btn tone="mint" onClick={onStart} className="mt-5 w-full py-4 text-2xl">START</Btn>
      <Card className="mt-5">
        <h2 className="font-display text-xl font-bold">How it works</h2>
        <p className="mt-1 font-semibold text-body">These three cards make a group: red, orange and yellow each appear <b>twice</b>.</p>
        <div className="mt-3 grid grid-cols-3 gap-2.5 rounded-2xl bg-soft p-3 pb-4">{[0b0101, 0b0110, 0b0011].map(m => <DotCard key={m} mask={m} k={4} small selected={false} onTap={() => {}} />)}</div>
        <p className="mt-3 font-semibold text-body">There is <b>always</b> at least one group on the table. Your job is to find it.</p>
      </Card>
      <div className="mt-6 text-xs font-extrabold tracking-widest text-muted">PROPOSED HOME CARD (lime: no puzzle uses it yet)</div>
      <div className="mt-2 flex aspect-square w-40 flex-col justify-between rounded-3xl p-4" style={{ background: face, color: text, boxShadow: `0 6px 0 ${PALETTE.lime[1]}` }}>
        <DotsIcon />
        <div><div className="font-display text-xl font-bold leading-tight">Dots</div><div className="text-sm font-bold opacity-80">Make every colour even</div></div>
      </div>
    </div>
  )
}

interface Result { level: LevelId; ms: number; groups: number; hints: number; best: number }

function Results({ r, onAgain }: { r: Result; onAgain: () => void }) {
  const [newBest, setNewBest] = useState(true)
  useEffect(() => { sfx.win() }, [])
  return (
    <div className="mx-auto max-w-md">
      <div className="text-center">
        <motion.div initial={{ scale: 0.3, y: 40 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }} className="inline-block">
          <Mascot mood={newBest ? 'starstruck' : r.hints ? 'proud' : 'party'} loop size={120} />
        </motion.div>
        <div className="mt-1 text-sm font-extrabold tracking-widest text-lilac-d">{newBest ? 'NEW BEST TIME!' : `${LEVELS[r.level].label.toUpperCase()} · DECK CLEARED`}</div>
        <div className="font-display text-5xl font-bold text-violet-d">{fmt(r.ms)}</div>
        <div className="mt-1 font-bold text-muted">{r.hints ? `${r.hints} hint${r.hints > 1 ? 's' : ''} (+${r.hints * 5}s)` : 'No hints: pure deduction'}</div>
      </div>
      <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.08, delayChildren: 0.25 } } }} className="mt-5 grid grid-cols-3 gap-2.5">
        <PopTile label="GROUPS" tone="mint">{r.groups}</PopTile>
        <PopTile label="BEST RUN" tone="orange">×{r.best}</PopTile>
        <PopTile label="HINTS" tone="sky">{r.hints}</PopTile>
      </motion.div>
      <Card className="mt-5">
        <h2 className="font-display text-xl font-bold">Why was there always a group?</h2>
        <div className="mt-2 space-y-2 font-semibold leading-relaxed text-body">
          <p>Each colour is just <b>odd or even</b>. With 6 colours a pile of cards can only end up in <b className="num">2⁶ = 64</b> odd/even patterns.</p>
          <p>But 7 cards can be picked in <b className="num">2⁷ = 128</b> ways. More picks than patterns, so two different picks share a pattern. Put them together, drop the cards they share, and every colour is even.</p>
        </div>
        <div className="mt-3 flex items-center justify-center gap-3 font-display text-lg font-bold">
          <span className="rounded-2xl bg-violet px-3 py-2 text-white shadow-[0_4px_0_#4a2fc4]">128 picks</span><span className="text-muted">→</span>
          <span className="rounded-2xl bg-sun px-3 py-2 text-deep shadow-[0_4px_0_#d99a00]">64 patterns</span>
        </div>
      </Card>
      <div className="mt-6 flex flex-col gap-3">
        <Btn tone="mint" onClick={onAgain} className="w-full text-xl">Play again</Btn>
      </div>
      <DemoPanel><Chip on={newBest} onClick={() => setNewBest(b => !b)}>New best</Chip></DemoPanel>
    </div>
  )
}

// ---------- page ----------

export default function DotsProto() {
  const [dir, setDir] = useState<Dir>('C')
  const [screen, setScreen] = useState<Screen>('setup')
  const [level, setLevel] = useState<LevelId>('learn')
  const [result, setResult] = useState<Result>({ level: 'learn', ms: 83_000, groups: 6, hints: 1, best: 3 })
  const [run, setRun] = useState(0)
  useImmersive(screen === 'play')
  const finish = useCallback((r: Result) => { setResult(r); setScreen('results') }, [])

  return (
    <div>
      <div className="mx-auto mb-4 flex max-w-md flex-col items-center gap-2">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'A', label: 'A · Tally' }, { v: 'B', label: 'B · Lamps' }, { v: 'C', label: 'C · Tray' }]} />
        <Segmented value={screen} onChange={setScreen} options={[{ v: 'setup', label: 'Setup' }, { v: 'play', label: 'Play' }, { v: 'results', label: 'Results' }]} />
        <div className="flex gap-2">
          <Chip on={false} onClick={() => proto.cancel(2)}>♪ cancel</Chip>
          <Chip on={false} onClick={() => proto.odd(2)}>♪ odd</Chip>
          <Chip on={false} onClick={() => proto.allLeft()}>♪ all left</Chip>
        </div>
      </div>
      {screen === 'setup' && <Setup level={level} setLevel={setLevel} onStart={() => { setRun(r => r + 1); setScreen('play') }} />}
      {screen === 'play' && <Play key={`${run}-${dir}`} dir={dir} level={level} onFinish={finish} onBack={() => setScreen('setup')} />}
      {screen === 'results' && <Results r={result} onAgain={() => setScreen('setup')} />}
    </div>
  )
}
