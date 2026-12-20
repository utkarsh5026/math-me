import { useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import confetti from 'canvas-confetti'
import { Btn, Card, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import { dayKey } from '../lib/dates'
import { apply, bestPlay, bestRun, dailyRun, linePoints, OP_POINTS, PERKS, ROUNDS, type Hand, type Op, type PerkId } from './deckrun.score'

/**
 * Deck Run prototypes (ROADMAP "Deck Run": daily seeded card run).
 *
 * Today's real seeded run from deckrun.score.ts: 5 rounds, each a hand of
 * 5 number cards and 3 operator cards and a target. Lay a line left to right
 * (number, operator, number...) that lands exactly on the target. Every card
 * used scores points; bank the line, then see par, the most points any exact
 * line from that hand could score. Pick a perk between rounds.
 *
 * Three looks, switched at the top:
 * - Table: Pi deals at a candy table. Cards fan out at the bottom, the line
 *   builds in the middle with a running-total bubble after each step.
 * - Train: number cards are carriages and operators are couplings. The train
 *   rolls toward the target's station; each carriage shows the total so far.
 * - Tower: cards stack up from the floor beside a ruler. The top block is the
 *   running total and the target is a flag on the wall.
 *
 * Fake progress only: nothing is saved, no XP. Sounds proposed here move into
 * sfx when the mode is built.
 */

type Look = 'table' | 'train' | 'tower'
type Placed = { kind: 'num'; i: number; v: number; face: number } | { kind: 'op'; i: number; op: Op }
type Result = { you: number; par: number; parLine: string; folded: boolean }

const GLYPH: Record<Op, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' }
const OP_TONE: Record<Op, Tone> = { '+': 'mint', '-': 'sky', '*': 'pink', '/': 'orange' }
const NUM_TONES: Tone[] = ['sun', 'lilac', 'lime', 'sun', 'lilac', 'lime', 'sun', 'lilac', 'lime', 'sun']

// ------------------------------------------------------------- local sounds

let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'triangle', vol = 0.12, to?: number) {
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
  o.start(c.currentTime + start)
  o.stop(c.currentTime + start + dur + 0.02)
}
/** Proposed new sounds. */
const snd = {
  /** A card flicked onto the line: a quick downward swish. */
  flick() { note(1400, 0, 0.05, 'sawtooth', 0.03, 500) },
  /** An operator card clicks into place: a short wood-block knock. */
  knock() { note(320, 0, 0.06, 'triangle', 0.14, 220) },
  /** Banking an exact line: coins dropping, one ping per 10 points (max 8). */
  bank(points: number) { const n = Math.min(8, Math.max(3, Math.round(points / 10))); for (let k = 0; k < n; k++) note(1320 + (k % 3) * 220, k * 0.055, 0.09, 'sine', 0.1) },
  /** Train look: two-note horn as the train pulls into the station. */
  toot() { note(392, 0, 0.28, 'square', 0.05); note(494, 0, 0.28, 'square', 0.05); note(392, 0.32, 0.4, 'square', 0.05); note(494, 0.32, 0.4, 'square', 0.05) },
  /** Tower look: a block lands, pitch rising with the tower's height. */
  thunk(h: number) { note(180 + h * 24, 0, 0.08, 'sine', 0.2, 120 + h * 16) },
  /** A perk picked: a sparkly up-run. */
  perk() { [880, 1108, 1318, 1760].forEach((f, i) => note(f, i * 0.045, 0.14, 'sine', 0.1)) },
  /** Par matched: the win jingle plus a high sparkle. */
  par() { sfx.win(); note(2093, 0.4, 0.3, 'sine', 0.08) },
}

// ------------------------------------------------------------- round state

function lineText(nums: number[], ops: Op[]) {
  return nums.map((n, i) => (i === 0 ? `${n}` : `${GLYPH[ops[i - 1]]} ${n}`)).join(' ')
}

/** The running totals after each number in the line (null once a step breaks). */
function totals(line: Placed[]): number[] {
  const out: number[] = []
  let acc: number | null = null, op: Op | null = null
  for (const c of line) {
    if (c.kind === 'op') { op = c.op; continue }
    acc = acc === null ? c.v : op ? apply(acc, op, c.v) : null
    if (acc === null) break
    out.push(acc)
  }
  return out
}

function useRound(hand: Hand, perks: PerkId[]) {
  const [line, setLine] = useState<Placed[]>([])
  const [shake, setShake] = useState<{ key: string; n: number } | null>(null)
  const [wildFor, setWildFor] = useState<number | null>(null)
  const sums = totals(line)
  const value = sums.length ? sums[sums.length - 1] : null
  const wantsNum = line.length === 0 || line[line.length - 1].kind === 'op'
  const used = (kind: 'num' | 'op', i: number) => line.some(c => c.kind === kind && c.i === i)
  const set = new Set(perks)
  const faces = line.flatMap(c => (c.kind === 'num' ? [c.face] : []))
  const ops = line.flatMap(c => (c.kind === 'op' ? [c.op] : []))
  const points = line.length ? linePoints(faces, ops, set, hand.ops.length) : 0
  const exact = faces.length >= 2 && wantsNum === false && value === hand.target

  const tryNum = (i: number, v: number) => {
    const face = hand.nums[i]
    const prevOp = line.length ? (line[line.length - 1] as { op: Op }).op : null
    const next = value === null ? v : apply(value, prevOp!, v)
    if (next === null) { setShake({ key: `num-${i}`, n: Date.now() }); sfx.wrong(); buzz(40); return false }
    setLine(l => [...l, { kind: 'num', i, v, face }])
    snd.flick()
    return true
  }
  const play = (kind: 'num' | 'op', i: number): 'ok' | 'bad' | 'skip' => {
    if (used(kind, i)) return 'skip'
    if (kind === 'op') {
      if (wantsNum) return 'skip'
      setLine(l => [...l, { kind: 'op', i, op: hand.ops[i] }])
      snd.knock()
      return 'ok'
    }
    if (!wantsNum) return 'skip'
    if (set.has('wild7') && hand.nums[i] === 7) { setWildFor(i); return 'skip' }
    return tryNum(i, hand.nums[i]) ? 'ok' : 'bad'
  }
  const pickWild = (v: number) => { if (wildFor !== null) { const ok = tryNum(wildFor, v); setWildFor(null); return ok } return false }
  const undo = () => { setLine(l => l.slice(0, -1)); sfx.tap() }
  const clear = () => setLine([])
  return { line, sums, value, wantsNum, used, points, exact, shake, play, undo, clear, wildFor, pickWild, cancelWild: () => setWildFor(null) }
}
type RoundApi = ReturnType<typeof useRound>

// ------------------------------------------------------------- shared bits

function NumCard({ face, v, size = 'md', dim }: { face: number; v?: number; size?: 'sm' | 'md'; dim?: boolean }) {
  const [bg, side, ink] = PALETTE[NUM_TONES[face - 1]]
  const w = size === 'md' ? 'h-[76px] w-[54px] text-3xl' : 'h-14 w-10 text-2xl'
  return (
    <div className={`relative grid place-items-center rounded-2xl font-display font-bold num ${w} ${dim ? 'opacity-35' : ''}`} style={{ background: bg, color: ink, boxShadow: `0 4px 0 ${side}` }}>
      {v ?? face}
      {v !== undefined && v !== face && <span className="absolute -top-2 -right-2 rounded-full bg-card px-1.5 text-[10px] text-ink shadow">7★</span>}
      <span className="absolute bottom-1 right-1.5 text-[10px] opacity-60">{face}</span>
    </div>
  )
}
function OpChip({ op, size = 'md', dim }: { op: Op; size?: 'sm' | 'md'; dim?: boolean }) {
  const [bg, side, ink] = PALETTE[OP_TONE[op]]
  const w = size === 'md' ? 'h-12 w-12 text-3xl' : 'h-9 w-9 text-xl'
  return <div className={`grid place-items-center rounded-full font-display font-bold ${w} ${dim ? 'opacity-35' : ''}`} style={{ background: bg, color: ink, boxShadow: `0 4px 0 ${side}` }}>{GLYPH[op]}</div>
}

function HandTray({ hand, api, onPlay }: { hand: Hand; api: RoundApi; onPlay: (r: 'ok' | 'bad' | 'skip') => void }) {
  return (
    <div className="grid gap-3">
      <div className="flex justify-center gap-2">
        {hand.nums.map((n, i) => api.used('num', i) ? <div key={i} className="h-[76px] w-[54px] rounded-2xl border-2 border-dashed border-line" /> : (
          <motion.button key={i} layoutId={`num-${i}`} onClick={() => onPlay(api.play('num', i))}
            animate={api.shake?.key === `num-${i}` ? { x: [0, -8, 8, -5, 5, 0] } : {}} transition={{ duration: 0.3 }}
            whileTap={{ y: 3 }}>
            <NumCard face={n} dim={!api.wantsNum} />
          </motion.button>
        ))}
      </div>
      <div className="flex justify-center gap-3">
        {hand.ops.map((op, j) => api.used('op', j) ? <div key={j} className="h-12 w-12 rounded-full border-2 border-dashed border-line" /> : (
          <motion.button key={j} layoutId={`op-${j}`} onClick={() => onPlay(api.play('op', j))} whileTap={{ y: 3 }}>
            <OpChip op={op} dim={api.wantsNum} />
          </motion.button>
        ))}
      </div>
      <AnimatePresence>
        {api.wildFor !== null && (
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="rounded-2xl bg-soft p-2">
            <p className="mb-1 text-center text-sm font-bold text-muted">Play the wild 7 as…</p>
            <div className="flex flex-wrap justify-center gap-1.5">
              {Array.from({ length: 10 }, (_, k) => k + 1).map(v => (
                <button key={v} onClick={() => onPlay(api.pickWild(v) ? 'ok' : 'bad')} className="num h-9 w-9 rounded-xl bg-card font-display font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{v}</button>
              ))}
              <button onClick={api.cancelWild} className="h-9 rounded-xl px-2 text-sm font-bold text-muted">Cancel</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

function Controls({ api, onBank, onFold }: { api: RoundApi; onBank: () => void; onFold: () => void }) {
  return (
    <div className="flex items-center gap-2">
      <Btn tone="white" className="!px-3 !py-2.5 text-base" onClick={api.undo} disabled={!api.line.length}>Undo</Btn>
      <Btn tone="white" className="!px-3 !py-2.5 text-base" onClick={onFold}>Pass</Btn>
      <motion.div className="flex-1" animate={api.exact ? { scale: [1, 1.05, 1] } : {}} transition={{ repeat: api.exact ? Infinity : 0, duration: 1.2 }}>
        <Btn tone={api.exact ? 'mint' : 'white'} className="w-full" disabled={!api.exact} onClick={onBank}>
          {api.exact ? `Bank ${api.points} points` : 'Land on the target'}
        </Btn>
      </motion.div>
    </div>
  )
}

function RoundDots({ r, results }: { r: number; results: Result[] }) {
  return (
    <div className="flex gap-1.5">
      {Array.from({ length: ROUNDS }, (_, k) => {
        const res = results[k]
        const full = res && res.you === res.par
        return <span key={k} className={`h-2.5 w-6 rounded-full ${k === r ? 'bg-ink' : res ? (full ? 'bg-[#ffc83d]' : 'bg-[#22c493]') : 'bg-line'}`} />
      })}
    </div>
  )
}

function PerkBadges({ perks }: { perks: PerkId[] }) {
  if (!perks.length) return null
  return (
    <div className="flex flex-wrap gap-1">
      {perks.map(p => <span key={p} className="rounded-full bg-[#c9b8ff] px-2 py-0.5 text-xs font-bold text-deep">{PERKS.find(x => x.id === p)!.name}</span>)}
    </div>
  )
}

// ------------------------------------------------------------- the three lines

function TableLine({ hand, api }: { hand: Hand; api: RoundApi }) {
  let n = 0
  return (
    <div className="rounded-[28px] p-3" style={{ background: 'radial-gradient(circle at 50% 30%, #22c49333, transparent 70%)' }}>
      <div className="flex min-h-[110px] flex-wrap items-center justify-center gap-1.5">
        {api.line.length === 0 && <p className="text-sm font-bold text-muted">Tap a number card to start your line</p>}
        {api.line.map((c, k) => {
          if (c.kind === 'op') return <motion.div key={`op-${c.i}`} layoutId={`op-${c.i}`}><OpChip op={c.op} size="sm" /></motion.div>
          const total = api.sums[n++]
          return (
            <div key={`num-${c.i}`} className="flex flex-col items-center gap-1">
              <motion.div layoutId={`num-${c.i}`}><NumCard face={c.face} v={c.v} size="sm" /></motion.div>
              {k > 0 && <motion.span key={total} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 22 }}
                className={`num rounded-full px-2 text-sm font-bold ${total === hand.target ? 'bg-[#22c493] text-deep' : 'bg-soft text-ink'}`}>={total}</motion.span>}
            </div>
          )
        })}
      </div>
    </div>
  )
}

function TrainLine({ hand, api }: { hand: Hand; api: RoundApi }) {
  let n = 0
  const arrived = api.exact
  return (
    <div className="relative overflow-x-auto pb-2">
      <div className="flex min-h-[120px] items-end gap-0 pr-2">
        <motion.div className="flex items-end" animate={arrived ? { x: [0, 6, 0] } : {}} transition={{ duration: 0.5 }}>
          {/* engine */}
          <div className="mr-1 grid h-16 w-14 place-items-center rounded-t-2xl rounded-bl-lg bg-[#7b61ff] text-white shadow-[0_4px_0_#4a2fc4]">
            <span className="text-2xl">🚂</span>
          </div>
          {api.line.map(c => {
            if (c.kind === 'op') return (
              <motion.div key={`op-${c.i}`} layoutId={`op-${c.i}`} className="relative mx-[-4px] mb-3 z-10"><OpChip op={c.op} size="sm" /></motion.div>
            )
            const total = api.sums[n++]
            return (
              <div key={`num-${c.i}`} className="flex flex-col items-center">
                <motion.span key={total} initial={{ y: 8, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                  className={`num mb-1 rounded-t-lg px-2 text-xs font-bold ${total === hand.target ? 'bg-[#22c493] text-deep' : 'bg-soft text-ink'}`}>{total}</motion.span>
                <motion.div layoutId={`num-${c.i}`}><NumCard face={c.face} v={c.v} size="sm" /></motion.div>
                <div className="mt-0.5 flex gap-2"><span className="h-2.5 w-2.5 rounded-full bg-ink" /><span className="h-2.5 w-2.5 rounded-full bg-ink" /></div>
              </div>
            )
          })}
        </motion.div>
        <div className="ml-auto flex flex-col items-center pl-3">
          <motion.div animate={arrived ? { rotate: [0, -12, 12, 0] } : {}} transition={{ duration: 0.6 }}
            className={`num rounded-xl px-3 py-1 font-display text-2xl font-bold ${arrived ? 'bg-[#22c493] text-deep' : 'bg-[#ffc83d] text-deep'}`}>{hand.target}</motion.div>
          <div className="h-10 w-1.5 rounded bg-ink/60" />
          <span className="text-[10px] font-bold uppercase text-muted">station</span>
        </div>
      </div>
      <div className="h-1.5 rounded-full bg-line" />
    </div>
  )
}

function TowerLine({ hand, api }: { hand: Hand; api: RoundApi }) {
  const top = api.value ?? 0
  const max = Math.max(hand.target * 1.25, top, 10)
  const pct = (v: number) => `${Math.min(100, (v / max) * 100)}%`
  let n = 0
  return (
    <div className="grid grid-cols-[44px_1fr_44px] gap-2">
      {/* ruler with the running total as a rising level */}
      <div className="relative h-[230px] rounded-xl bg-soft">
        <motion.div className="absolute inset-x-0 bottom-0 rounded-xl bg-[#6fd3ff]" animate={{ height: pct(top) }} transition={{ type: 'spring', stiffness: 240, damping: 24 }} />
        <div className="absolute inset-x-[-6px] h-1 rounded bg-[#ff6b6b]" style={{ bottom: pct(hand.target) }} />
        <motion.span key={top} initial={{ scale: 0.5 }} animate={{ scale: 1 }} className="num absolute inset-x-0 text-center font-display text-lg font-bold text-ink" style={{ bottom: `calc(${pct(top)} + 4px)` }}>{top || ''}</motion.span>
      </div>
      {/* the stack, bottom up */}
      <div className="flex h-[230px] flex-col-reverse items-center justify-start gap-1 overflow-y-auto">
        {api.line.length === 0 && <p className="mb-6 text-sm font-bold text-muted">Stack your first card</p>}
        {api.line.map(c => {
          if (c.kind === 'op') return <motion.div key={`op-${c.i}`} layoutId={`op-${c.i}`}><OpChip op={c.op} size="sm" /></motion.div>
          const total = api.sums[n++]
          return (
            <motion.div key={`num-${c.i}`} className="flex items-center gap-2" initial={{ y: -30 }} animate={{ y: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 18 }}>
              <motion.div layoutId={`num-${c.i}`}><NumCard face={c.face} v={c.v} size="sm" /></motion.div>
              <span className={`num w-9 text-sm font-bold ${total === hand.target ? 'text-[#138a66]' : 'text-muted'}`}>{total}</span>
            </motion.div>
          )
        })}
      </div>
      <div className="relative h-[230px]">
        <motion.div className="absolute left-0 flex items-center" style={{ bottom: `calc(${pct(hand.target)} - 14px)` }}
          animate={api.exact ? { y: [0, -14, 0], rotate: [0, 10, 0] } : {}} transition={{ duration: 0.5 }}>
          <span className="num rounded-lg bg-[#ff6b6b] px-1.5 font-display text-lg font-bold text-white">{hand.target}</span>
        </motion.div>
      </div>
    </div>
  )
}

// ------------------------------------------------------------- screens

function Round({ look, hand, r, perks, results, onDone }: { look: Look; hand: Hand; r: number; perks: PerkId[]; results: Result[]; onDone: (res: Result) => void }) {
  const api = useRound(hand, perks)
  const [pi, react] = usePi('focus')
  const [shown, setShown] = useState<Result | null>(null)
  const par = useMemo(() => bestPlay(hand, new Set(perks))!, [hand, perks])

  const onPlay = (res: 'ok' | 'bad' | 'skip') => {
    if (res === 'bad') react('oops')
    if (res === 'ok' && look === 'tower') snd.thunk(api.line.length)
  }
  const bank = () => {
    const res = { you: api.points, par: par.points, parLine: lineText(par.nums, par.ops), folded: false }
    if (look === 'train') snd.toot()
    if (res.you === res.par) { snd.par(); react('party'); confetti({ particleCount: 70, spread: 80, origin: { y: 0.4 }, disableForReducedMotion: true }) }
    else { snd.bank(res.you); react('correct') }
    setShown(res)
  }
  const fold = () => { sfx.wrong(); react('shrug'); setShown({ you: 0, par: par.points, parLine: lineText(par.nums, par.ops), folded: true }) }

  const Line = look === 'table' ? TableLine : look === 'train' ? TrainLine : TowerLine
  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between">
        <RoundDots r={r} results={results} />
        <span className="text-sm font-bold text-muted">Round {r + 1} of {ROUNDS}</span>
      </div>
      <div className="flex items-center gap-3">
        <Mascot {...pi} size={64} />
        <div className="flex-1">
          {look !== 'train' && look !== 'tower' && <p className="font-display text-sm font-bold text-muted">Make exactly</p>}
          {look === 'table' && <motion.p key={hand.target} initial={{ scale: 0.6 }} animate={{ scale: 1 }} className="num font-display text-5xl font-bold text-ink">{hand.target}</motion.p>}
          {look !== 'table' && <p className="font-display text-xl font-bold text-ink">{look === 'train' ? `Get the train to ${hand.target}` : `Build up to ${hand.target}`}</p>}
          <PerkBadges perks={perks} />
        </div>
        <div className="text-right">
          <p className="text-xs font-bold text-muted">points</p>
          <motion.p key={api.points} initial={{ scale: 1.3 }} animate={{ scale: 1 }} className="num font-display text-3xl font-bold text-ink">{api.points}</motion.p>
        </div>
      </div>

      <LayoutGroup id={`round-${r}`}>
        <Card className="!p-3"><Line hand={hand} api={api} /></Card>
        {!shown && <HandTray hand={hand} api={api} onPlay={onPlay} />}
      </LayoutGroup>

      {!shown ? <Controls api={api} onBank={bank} onFold={fold} /> : (
        <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
          <Card tone={shown.you === shown.par ? 'sun' : 'white'} className="grid gap-2">
            <p className="font-display text-xl font-bold">{shown.folded ? 'Passed' : shown.you === shown.par ? 'Par! The best line there is.' : `${Math.round((shown.you / shown.par) * 100)}% of par`}</p>
            <div className="flex gap-4 font-bold">
              <span>You <span className="num font-display text-2xl">{shown.you}</span></span>
              <span>Par <span className="num font-display text-2xl">{shown.par}</span></span>
            </div>
            {shown.you !== shown.par && <p className="text-sm font-semibold">Best line: <span className="num font-display">{shown.parLine} = {hand.target}</span></p>}
            <Btn tone="violet" onClick={() => onDone(shown)}>{r === ROUNDS - 1 ? 'See your run' : 'Pick a perk'}</Btn>
          </Card>
        </motion.div>
      )}
      <p className="text-center text-xs font-semibold text-muted">
        Points: card number, + {OP_POINTS['+']}, − {OP_POINTS['-']}, × {OP_POINTS['*']}, ÷ {OP_POINTS['/']}. Steps stay whole and 0 or more.
      </p>
    </div>
  )
}

function Shop({ offers, perks, onPick }: { offers: PerkId[]; perks: PerkId[]; onPick: (p: PerkId) => void }) {
  const [picked, setPicked] = useState<PerkId | null>(null)
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3">
        <Mascot mood="explain" size={64} />
        <div>
          <p className="font-display text-2xl font-bold text-ink">Pick a perk</p>
          <p className="text-sm font-semibold text-muted">Everyone gets these three today. It changes how your cards score from now on.</p>
        </div>
      </div>
      <div className="grid gap-3">
        {offers.map((id, k) => {
          const p = PERKS.find(x => x.id === id)!
          const have = perks.includes(id)
          return (
            <motion.button key={id} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1, scale: picked === id ? 1.04 : picked ? 0.95 : 1 }}
              transition={{ delay: k * 0.08, type: 'spring', stiffness: 300, damping: 22 }}
              disabled={!!picked || have} onClick={() => { setPicked(id); snd.perk(); setTimeout(() => onPick(id), 450) }}
              className={`rounded-3xl p-4 text-left ${have ? 'opacity-40' : ''}`} style={{ background: PALETTE.lilac[0], boxShadow: `0 5px 0 ${PALETTE.lilac[1]}` }}>
              <p className="font-display text-lg font-bold text-deep">{p.name}{have ? ' (have it)' : ''}</p>
              <p className="text-sm font-semibold text-deep">{p.text}</p>
            </motion.button>
          )
        })}
      </div>
    </div>
  )
}

function End({ results, best, onAgain }: { results: Result[]; best: number; onAgain: () => void }) {
  const you = results.reduce((a, r) => a + r.you, 0)
  const par = results.reduce((a, r) => a + r.par, 0)
  const pct = par ? Math.round((you / par) * 100) : 0
  const stars = pct >= 90 ? 3 : pct >= 70 ? 2 : pct > 0 ? 1 : 0
  return (
    <div className="grid gap-4 text-center">
      <Mascot mood={stars === 3 ? 'party' : stars === 2 ? 'proud' : 'encourage'} loop size={96} className="mx-auto" />
      <p className="font-display text-3xl font-bold text-ink">{pct}% of par</p>
      <p className="text-2xl">{'★'.repeat(stars)}{'☆'.repeat(3 - stars)}</p>
      <Card className="grid gap-1 text-left">
        {results.map((r, k) => (
          <div key={k} className="flex justify-between font-bold text-ink">
            <span>Round {k + 1}</span><span className="num">{r.you} / {r.par}{r.you === r.par ? ' ★' : ''}</span>
          </div>
        ))}
        <div className="mt-1 flex justify-between border-t border-line pt-1 font-display text-lg font-bold text-ink"><span>Run</span><span className="num">{you} / {par}</span></div>
      </Card>
      <p className="text-sm font-semibold text-muted">Best possible run today, with the best perk picks: <span className="num font-bold text-ink">{best}</span> points</p>
      <Btn tone="violet" onClick={onAgain}>Play the run again</Btn>
    </div>
  )
}

function Run({ look }: { look: Look }) {
  const day = dayKey()
  const run = useMemo(() => dailyRun(day), [day])
  const best = useMemo(() => bestRun(run).total, [run])
  const [r, setR] = useState(0)
  const [screen, setScreen] = useState<'play' | 'shop' | 'end'>('play')
  const [perks, setPerks] = useState<PerkId[]>([])
  const [results, setResults] = useState<Result[]>([])
  const again = () => { setR(0); setScreen('play'); setPerks([]); setResults([]) }

  return (
    <AnimatePresence mode="wait">
      <motion.div key={`${screen}-${r}`} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.2 }}>
        {screen === 'play' && <Round look={look} hand={run.hands[r]} r={r} perks={perks} results={results}
          onDone={res => { const next = [...results, res]; setResults(next); setScreen(r === ROUNDS - 1 ? 'end' : 'shop') }} />}
        {screen === 'shop' && <Shop offers={run.offers[r]} perks={perks} onPick={p => { setPerks(ps => (ps.includes(p) ? ps : [...ps, p])); setR(r + 1); setScreen('play') }} />}
        {screen === 'end' && <End results={results} best={best} onAgain={again} />}
      </motion.div>
    </AnimatePresence>
  )
}

function Notes({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-soft p-3 text-sm font-semibold text-body">{children}</p>
}

export default function DeckRunProto() {
  const [look, setLook] = useState<Look>('table')
  return (
    <div className="mx-auto grid max-w-2xl gap-4">
      <PageTitle title="Deck Run" sub="Prototype: today's seeded run, real par from the solver" back="/lab" />
      <Segmented value={look} onChange={setLook} options={[{ v: 'table', label: 'Table' }, { v: 'train', label: 'Train' }, { v: 'tower', label: 'Tower' }]} />
      <Notes>
        {look === 'table' && 'Table: Pi deals at a candy table. The line builds in the middle, with the running total under each number.'}
        {look === 'train' && 'Train: numbers are carriages, operators are couplings. Each carriage shows the total so far; land on the station and the train toots in.'}
        {look === 'tower' && 'Tower: cards stack from the floor. The level on the ruler rises with the running total; hit the red flag exactly.'}
      </Notes>
      <Run key={look} look={look} />
    </div>
  )
}
