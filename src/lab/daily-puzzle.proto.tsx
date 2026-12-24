import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PALETTE, PageTitle, Pill, Segmented, type Tone } from '../components/ui'
import { CantBtn } from '../components/PuzzleKit'
import { Jug, Station } from '../components/PourPieces'
import { blast, PopTile } from '../components/Celebrate'
import { Icon } from '../components/icons'
import MiniArt from '../components/MiniArt'
import Mascot from '../components/Mascot'
import { Pal } from '../components/Pal'
import { hasTarget, into, step, type Move } from '../lib/pour'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Prototype: the Daily puzzle (hook G2) and challenge links. Three directions:
 *   A Tear-off: a calm calendar. Today's page tears away to show the board; a solve stamps it.
 *   B Post:     a letter from Pi. The board arrives in an envelope and goes back out as a postcard.
 *   C Race:     a track of pegs with par as the flag. A friend's challenge runs beside you.
 * Fake data only: nothing is saved, no XP. The board is real enough to play (5 L and 3 L, make 4 L, par 6).
 */

type Dir = 'A' | 'B' | 'C'
type Screen = 'home' | 'play' | 'result' | 'challenge'
/** `capped`: a wrong "Can't be done" was claimed, so 2 stars at most. */
interface Result { moves: number; ms: number; capped?: boolean }

const CAPS = [5, 3], TARGET = 4, PAR = 6, NUMBER = 1
/** The friend's fake result on the same board. */
const FRIEND: Result = { moves: 8, ms: 112_000 }
/** Fake week, Friday to Wednesday: stars earned, or null for a missed day. Today is added at the end. */
const WEEK: { day: string; to: string; stars: number | null }[] = [
  { day: 'F', to: '/liars', stars: 2 }, { day: 'S', to: '/mines', stars: 3 }, { day: 'S', to: '/glow', stars: null },
  { day: 'M', to: '/pour', stars: 3 }, { day: 'T', to: '/loop', stars: 1 }, { day: 'W', to: '/code', stars: 3 },
]
const starsOf = (r: Result) => Math.min(r.capped ? 2 : 3, r.moves <= PAR ? 3 : r.moves <= PAR + 2 ? 2 : 1)
const clock = (ms: number) => `${Math.floor(ms / 60_000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
const starText = (n: number) => '★'.repeat(n) + '☆'.repeat(3 - n)

// ---------- proposed sounds, same style as src/lib/sound.ts ----------
let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.15, to?: number) {
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain(), t = c.currentTime + start
  o.type = type
  o.frequency.setValueAtTime(freq, t)
  if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur)
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(c.destination)
  o.start(t); o.stop(t + dur + 0.02)
}
const on = () => getData().sound
const snd = {
  /** A: the page tears. Nine tiny sawtooth ticks running up, like perforations giving way. */
  tear() { if (on()) for (let i = 0; i < 9; i++) note(700 + i * 170, i * 0.026, 0.03, 'sawtooth', 0.025) },
  /** A and B: a stamp lands. A low thump, then a small wooden click. */
  stamp() { if (!on()) return; note(150, 0, 0.13, 'sine', 0.22, 60); note(900, 0.02, 0.03, 'square', 0.03) },
  /** B: the envelope opens. A paper swish up, then two bright notes. */
  open() { if (!on()) return; note(420, 0, 0.14, 'triangle', 0.09, 980); note(784, 0.14, 0.1, 'triangle', 0.1); note(1046, 0.21, 0.2, 'triangle', 0.1) },
  /** B: the postcard flies off. One long glide up. */
  send() { if (on()) note(440, 0, 0.35, 'sine', 0.1, 1760) },
  /** C: one hop along the track, a whole tone higher per peg. */
  hop(n: number) { if (on()) note(392 * 2 ** ((Math.min(n, 9) * 2) / 12), 0, 0.08, 'triangle', 0.1) },
}

// ---------- shared pieces ----------
function Stars({ n, size = 26 }: { n: number; size?: number }) {
  return (
    <span className="inline-flex gap-0.5" role="img" aria-label={`${n} of 3 stars`}>
      {[0, 1, 2].map(i => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 2l3 6.5 7 .8-5.2 4.8 1.4 7-6.2-3.6-6.2 3.6 1.4-7L2 9.3l7-.8z" fill={i < n ? '#ffc83d' : 'rgba(120,100,190,.22)'} stroke={i < n ? '#d99a00' : 'transparent'} strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      ))}
    </span>
  )
}

/** The last seven days. Gold for 3 stars, mint for a solve, hollow for a miss: never a cross, never a "broken" streak. */
function Week({ today, onCandy }: { today: number | null; onCandy?: boolean }) {
  const days = [...WEEK, { day: 'T', to: '/pour', stars: today }]
  return (
    <div className="flex justify-between gap-1" role="img" aria-label={`Last 7 days: ${days.filter(d => d.stars).length} solved`}>
      {days.map((d, i) => {
        const now = i === 6, tone: Tone | null = d.stars === 3 ? 'sun' : d.stars ? 'mint' : null
        return (
          <span key={i} className="flex flex-col items-center gap-1">
            <motion.span key={String(d.stars)} initial={now && d.stars ? { scale: 0 } : false} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 16, delay: 0.5 }}
              className="grid size-7 place-items-center rounded-full text-deep"
              style={tone ? { background: PALETTE[tone][0], boxShadow: `0 2px 0 ${PALETTE[tone][1]}` } : { border: `2px ${now ? 'solid' : 'dashed'} ${onCandy ? 'rgba(42,31,92,.4)' : now ? 'var(--color-violet)' : 'var(--color-line)'}` }}>
              {tone && <Icon name={d.stars === 3 ? 'star' : 'check'} size={14} weight={3} />}
            </motion.span>
            <span className={`text-[11px] font-extrabold ${onCandy ? 'text-deep/80' : now ? 'text-ink' : 'text-muted'}`}>{now ? 'Today' : d.day}</span>
          </span>
        )
      })}
    </div>
  )
}

const shareLine = (r: Result) => `MathMe Daily #${NUMBER} · Pour · ${starText(starsOf(r))} · ${clock(r.ms)}`

function ShareBox({ r, onSend }: { r: Result; onSend?: () => void }) {
  const [note, setNote] = useState('')
  const copy = async () => {
    onSend?.()
    try { await navigator.clipboard.writeText(`${shareLine(r)}\nCan you do better? https://math-me.example/c/pour.5-3-4`); setNote('Copied. Paste it to a friend!') }
    catch { setNote("Couldn't copy here. The text above is what would be shared.") }
  }
  return (
    <Card>
      <div className="font-display text-lg font-bold">Challenge a friend</div>
      <div className="mt-2 rounded-2xl bg-soft p-3 text-[15px] font-bold">
        <div>{shareLine(r)}</div>
        <div className="text-violet-d">Can you do better?<br />math-me…/c/pour.5-3-4</div>
      </div>
      <Btn className="mt-3 w-full" onClick={copy} silent={!!onSend}>Share this board</Btn>
      <p className="mt-2 min-h-6 text-center text-sm font-bold text-muted" aria-live="polite">{note || 'Opens this exact board. No moves given away.'}</p>
    </Card>
  )
}

/** A stamp that lands on the page with a thump. */
function Stamp({ stars, className = '' }: { stars: number; className?: string }) {
  const still = useReducedMotion()
  return (
    <motion.div initial={still ? { opacity: 0 } : { scale: 2.2, rotate: -30, opacity: 0 }} animate={{ scale: 1, rotate: -11, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 24, delay: 0.25 }}
      className={`rounded-2xl border-4 border-[#138a66] bg-white/95 px-3 py-1.5 text-center text-[#138a66] ${className}`}>
      <div className="font-display text-xl font-bold leading-none tracking-wide">{stars === 3 ? 'PAR!' : 'SOLVED'}</div>
      <Stars n={stars} size={20} />
    </motion.div>
  )
}

/** The rest of Home, faked, so each card is seen in place. */
function FakeHome({ children, done }: { children: ReactNode; done: boolean }) {
  return (
    <div>
      <div className="flex gap-2"><Pill icon="flame" color="light-dark(#e8590c, #ff8a4c)">5</Pill><Pill icon="gem" color="light-dark(#4a2fc4, #b3a3ff)">42</Pill></div>
      <div className="mt-5 flex items-center gap-3">
        <Mascot mood={done ? 'proud' : 'greet'} size={88} tappable />
        <div className="relative flex-1 rounded-3xl bg-card px-4 py-3.5 shadow-[0_4px_0_var(--color-side)]">
          <span className="absolute top-1/2 -left-2 size-4 -translate-y-1/2 rotate-45 bg-card" aria-hidden="true" />
          <div className="relative font-display text-xl font-bold leading-tight">{done ? 'Nice one!' : "Today's board is here!"}</div>
          <div className="relative mt-0.5 font-semibold text-muted">{done ? 'A new one comes tomorrow.' : 'Everyone gets the same one.'}</div>
        </div>
      </div>
      <div className="mt-6">{children}</div>
      <div className="mt-7 mb-2 ml-2 text-xs font-extrabold tracking-widest text-muted">PICK UP WHERE YOU LEFT OFF</div>
      <div className="flex items-center gap-4 rounded-3xl p-4" style={{ background: PALETTE.lime[0], color: PALETTE.lime[2], boxShadow: `0 6px 0 ${PALETTE.lime[1]}` }}>
        <span className="flex-1 font-display text-2xl font-bold">Glow<span className="block font-sans text-sm opacity-80">Switch off every bulb</span></span><MiniArt to="/glow" />
      </div>
    </div>
  )
}

/** The fake board: real pouring rules, fixed jugs. `showPar` is off where boards may be impossible, so par never gives that away. */
function Board({ showPar, header, onMove, onWin }: { showPar: boolean; header?: (moves: number) => ReactNode; onMove?: (n: number) => void; onWin: (r: Result) => void }) {
  const [s, setS] = useState([0, 0]), [sel, setSel] = useState<number | null>(null), [moves, setMoves] = useState(0)
  const [flow, setFlow] = useState<{ from: number; to: number } | null>(null), [nudge, setNudge] = useState(0), [oops, setOops] = useState<number | null>(null)
  const [msg, setMsg] = useState('Tap a jug to pick it up.'), [won, setWon] = useState(false), [claimed, setClaimed] = useState(false)
  const start = useRef<number | null>(null), timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const act = (m: Move) => {
    if (won) return
    const n = step(CAPS, s, m)
    if (!n) { sfx.wrong(); buzz(40); setOops(m.i); later(() => setOops(null), 700); setMsg('Nothing can move that way.'); return }
    start.current ??= performance.now()
    const count = moves + 1
    setS([...n]); setMoves(count); setSel(null); setMsg('')
    if (m.k === 'fill') sfx.fill(); else if (m.k === 'empty') sfx.empty(); else { sfx.glug(); setFlow({ from: m.i, to: into(m) }); later(() => setFlow(null), 450) }
    onMove?.(count)
    if (hasTarget(n, TARGET)) { setWon(true); sfx.brim(); const ms = performance.now() - start.current; later(() => onWin({ moves: count, ms, capped: claimed }), 1100) }
  }
  const station = (k: 'fill' | 'empty') => { if (sel === null) { setNudge(x => x + 1); sfx.wrong(); setMsg('Pick a jug first.') } else act({ k, i: sel }) }
  return (
    <>
      {header?.(moves)}
      <Card>
        <div className="flex items-center justify-between">
          <span className="rounded-2xl bg-sun px-3 py-1.5 font-display font-bold text-deep shadow-[0_4px_0_#d99a00]">Make {TARGET} L</span>
          <span className="flex gap-4 text-sm font-extrabold text-muted">
            <span>Moves <b className="num font-display text-lg text-ink">{moves}</b></span>
            <span>Par <b className="num font-display text-lg text-ink">{showPar ? PAR : '?'}</b></span>
          </span>
        </div>
        <div className="mt-4 flex flex-col gap-4">
          <Station kind="faucet" active={sel !== null} nudge={nudge} onClick={() => station('fill')} />
          <div className="flex min-h-[180px] items-end justify-center gap-8">
            {CAPS.map((cap, i) => (
              <button key={i} type="button" aria-pressed={sel === i} aria-label={`${cap} litre jug holding ${s[i]} litres`} className="flex flex-col items-center rounded-2xl p-1"
                onClick={() => { if (won) return; if (sel === null) { sfx.tap(); setSel(i); setMsg('Now tap the tap, the sink or the other jug.') } else if (sel === i) setSel(null); else act({ k: 'pour', i: sel, j: i }) }}>
                <Jug cap={cap} amount={s[i]} unit={32} lifted={sel === i} tilt={flow?.from === i ? (flow.to > i ? 24 : -24) : 0} glow={won && s[i] === TARGET} pulse={false} look={i ? -1 : 1}
                  flow={flow?.from === i ? 'out' : flow?.to === i ? 'in' : null} oops={oops === i} end={won ? (s[i] === TARGET ? 'won' : 'cheer') : null} />
                <span className="num mt-1.5 font-display text-2xl font-bold leading-none">{s[i]} L</span>
                <span className="text-sm font-bold text-muted">holds {cap}</span>
              </button>
            ))}
          </div>
          <Station kind="sink" active={sel !== null} nudge={nudge} onClick={() => station('empty')} />
        </div>
        <p className="mt-3 min-h-6 text-center font-bold text-muted" aria-live="polite">{msg}</p>
        <div className="mt-2 flex gap-3">
          <Btn tone="white" className="flex-1 !px-3 !text-base" onClick={() => { if (won) return; setS([0, 0]); setMoves(0); setSel(null); onMove?.(0) }}>Restart</Btn>
          {!showPar && <CantBtn className="flex-1" disabled={claimed} onClick={() => { sfx.wrong(); buzz(60); setClaimed(true); setMsg('It can be done! Best is 2 stars now.') }} />}
        </div>
      </Card>
    </>
  )
}

/** Your result beside the friend's. Moves only appear here, after both have finished. */
function Versus({ r }: { r: Result }) {
  const better = r.moves < FRIEND.moves || (r.moves === FRIEND.moves && r.ms < FRIEND.ms), same = r.moves === FRIEND.moves
  const row = (who: string, face: ReactNode, x: Result, top: boolean) => (
    <div className="flex items-center gap-3 rounded-2xl p-2.5" style={{ background: top ? 'var(--color-mint-l)' : 'var(--color-soft)' }}>
      <span className="grid size-11 place-items-center">{face}</span>
      <span className="flex-1 font-display text-lg font-bold">{who}</span>
      <span className="text-right"><Stars n={starsOf(x)} size={18} /><span className="num block text-sm font-bold text-muted">{x.moves} moves · {clock(x.ms)}</span></span>
    </div>
  )
  return (
    <Card>
      <div className="mb-3 font-display text-xl font-bold">{better ? (same ? 'Same moves, faster!' : `You saved ${FRIEND.moves - r.moves} ${FRIEND.moves - r.moves === 1 ? 'move' : 'moves'}!`) : 'Your friend keeps the lead'}</div>
      <div className="grid gap-2">{row('You', <Mascot mood={better ? 'proud' : 'think'} size={44} />, r, better)}{row('Your friend', <Pal to="/robots" tone="orange" icon="robot" size={40} />, FRIEND, !better)}</div>
    </Card>
  )
}

// ---------- A: Tear-off ----------
function Page({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative overflow-hidden rounded-3xl bg-card shadow-[0_6px_0_var(--color-side)] ${className}`}>
      <div className="flex items-center justify-between bg-coral px-5 pt-4 pb-2 font-display font-bold text-deep"><span>THU 24 DEC</span><span className="num">DAILY #{NUMBER}</span></div>
      <span className="absolute top-1.5 left-1/2 flex -translate-x-1/2 gap-10" aria-hidden="true">{[0, 1].map(i => <span key={i} className="h-3 w-2 rounded-full bg-deep/40" />)}</span>
      {children}
    </div>
  )
}
function HomeA({ result, onOpen }: { result: Result | null; onOpen: () => void }) {
  const [torn, setTorn] = useState(false), still = useReducedMotion()
  const open = () => { if (torn) return; snd.tear(); buzz(15); setTorn(true); setTimeout(onOpen, still ? 150 : 420) }
  return (
    <div className="relative">
      <div className="absolute inset-x-2 -bottom-1.5 h-16 rounded-3xl bg-card shadow-[0_6px_0_var(--color-side)]" aria-hidden="true" />
      <motion.div style={{ transformOrigin: '0% 0%' }} animate={torn ? (still ? { opacity: 0 } : { rotate: 16, y: 260, x: 30, opacity: 0 }) : { rotate: 0, y: 0, opacity: 1 }} transition={{ duration: 0.38, ease: [0.5, 0, 0.8, 0.4] }} className="relative">
        <Page>
          <div className="p-5 pb-4">
            <div className="flex items-center gap-4">
              <span className="grid size-24 shrink-0 place-items-center rounded-3xl bg-sky"><span className="scale-125"><MiniArt to="/pour" /></span></span>
              <div><div className="font-display text-3xl font-bold leading-none">Pour</div><p className="mt-1.5 font-semibold text-muted">{result ? `${result.moves} moves in ${clock(result.ms)}` : 'Make the exact amount. Or is it impossible?'}</p></div>
            </div>
            {result ? <Stamp stars={starsOf(result)} className="absolute top-14 right-3" /> : <Btn className="mt-4 w-full" silent onClick={open}>Play today's board</Btn>}
            <div className="mt-5"><Week today={result ? starsOf(result) : null} /></div>
          </div>
        </Page>
      </motion.div>
    </div>
  )
}
function ResultA({ r, friend }: { r: Result; friend: boolean }) {
  useEffect(() => { const t = setTimeout(() => { snd.stamp(); buzz(25); sfx.win(); if (starsOf(r) === 3) blast(0.8) }, 330); return () => clearTimeout(t) }, [r])
  return (
    <div className="grid gap-4">
      <Page>
        <div className="flex flex-col items-center px-5 pt-5 pb-5 text-center">
          <Mascot mood="party" size={92} />
          <h2 className="mt-1 font-display text-3xl font-bold">4 litres!</h2>
          <p className="font-semibold text-muted">{r.moves <= PAR ? 'Nobody can do it in fewer.' : `Par was ${PAR}.`}</p>
          <Stamp stars={starsOf(r)} className="absolute top-14 right-3" />
          <motion.div initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.08, delayChildren: 0.45 } } }} className="mt-4 grid w-full grid-cols-3 gap-3">
            <PopTile label="MOVES" tone="sun">{r.moves}</PopTile><PopTile label="PAR" tone="sky">{PAR}</PopTile><PopTile label="TIME" tone="mint">{clock(r.ms)}</PopTile>
          </motion.div>
          {!friend && <div className="mt-5 w-full"><Week today={starsOf(r)} /></div>}
        </div>
      </Page>
      {friend && <Versus r={r} />}
      <ShareBox r={r} />
    </div>
  )
}
function ChallengeA({ onOpen }: { onOpen: () => void }) {
  return (
    <Page>
      <div className="p-5 text-center">
        <div className="flex justify-center"><Pal to="/robots" tone="orange" icon="robot" size={88} /></div>
        <h2 className="mt-2 font-display text-2xl font-bold">A friend saved you this page</h2>
        <p className="mt-1 font-semibold text-muted">They got <b className="text-ink">{starText(starsOf(FRIEND))}</b> in {clock(FRIEND.ms)}. Can you do better?</p>
        <Btn className="mt-4 w-full" silent onClick={() => { snd.tear(); onOpen() }}>Play their board</Btn>
      </div>
    </Page>
  )
}

// ---------- B: Post ----------
function Envelope({ from, sub, cta, onOpen }: { from: string; sub: ReactNode; cta: string; onOpen: () => void }) {
  const [open, setOpen] = useState(false), still = useReducedMotion(), [face, side] = PALETTE.pink
  const go = () => { if (open) return; setOpen(true); snd.open(); buzz(15); setTimeout(onOpen, still ? 200 : 650) }
  return (
    <motion.button type="button" onClick={go} whileTap={{ scale: 0.98 }} animate={open || still ? {} : { rotate: [0, -1.2, 1.2, 0] }} transition={{ duration: 0.5, repeat: Infinity, repeatDelay: 2.6 }}
      className="relative block h-60 w-full rounded-3xl text-deep" style={{ background: side, perspective: 900 }}>
      <motion.span animate={{ y: open ? -64 : 40 }} transition={{ type: 'spring', stiffness: 260, damping: 20, delay: open ? 0.18 : 0 }} className="absolute inset-x-6 top-0 flex h-40 items-start justify-center rounded-2xl bg-card pt-3 text-ink">
        <span className="flex items-center gap-3 font-display text-2xl font-bold"><span className="rounded-2xl bg-sky p-1"><MiniArt to="/pour" /></span>Pour</span>
      </motion.span>
      <svg viewBox="0 0 360 240" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden="true">
        <path d="M0 30L180 130L360 30V216a24 24 0 0 1-24 24H24a24 24 0 0 1-24-24z" fill={face} style={{ filter: `drop-shadow(0 6px 0 ${side})` }} />
        <motion.path d="M0 30Q0 0 26 0H334Q360 0 360 30L190 126Q180 132 170 126z" fill="#ffb3cf" stroke={side} strokeWidth="3" style={{ transformBox: 'fill-box', transformOrigin: '50% 0%' }} animate={{ scaleY: open ? 0 : 1 }} transition={{ duration: still ? 0 : 0.18 }} />
      </svg>
      {!open && <span className="absolute top-[88px] left-1/2 grid size-14 -translate-x-1/2 place-items-center rounded-full bg-sun font-display text-3xl font-bold text-deep shadow-[0_4px_0_#d99a00]" aria-hidden="true">π</span>}
      <span className="absolute inset-x-0 bottom-3 px-4 text-center"><span className="block font-display text-xl font-bold leading-tight">{from}</span><span className="block text-sm font-bold">{sub}</span><span className="mt-0.5 block text-sm font-extrabold underline">{cta}</span></span>
    </motion.button>
  )
}
function Postcard({ r }: { r: Result }) {
  return (
    <div className="relative rounded-3xl bg-card p-4 shadow-[0_6px_0_var(--color-side)]">
      <div className="flex min-h-44 gap-3 rounded-2xl border-2 border-dashed border-line p-4">
        <div className="flex-1"><div className="text-xs font-extrabold tracking-widest text-muted">DAILY #{NUMBER} · 24 DEC</div><div className="mt-1 font-display text-3xl font-bold">Pour</div>
          <p className="mt-1 font-semibold text-body">Dear friend,<br />4 litres in {clock(r.ms)}.<br />Your turn!</p></div>
        <div className="h-[84px] w-[76px] shrink-0 rounded-md border-4 border-dotted border-card bg-sky p-2 outline-2 outline-line"><MiniArt to="/pour" /></div>
      </div>
      <Stamp stars={starsOf(r)} className="absolute top-[104px] right-5" />
    </div>
  )
}
function HomeB({ result, onOpen }: { result: Result | null; onOpen: () => void }) {
  return (
    <div>
      {result ? <Postcard r={result} /> : <Envelope from="Today's puzzle" sub={`Daily #${NUMBER} · the same for everyone`} cta="Tap to open" onOpen={onOpen} />}
      <div className="mt-5 rounded-3xl bg-card p-4 shadow-[0_4px_0_var(--color-side)]"><Week today={result ? starsOf(result) : null} /></div>
    </div>
  )
}
function ResultB({ r, friend }: { r: Result; friend: boolean }) {
  const [sent, setSent] = useState(0), still = useReducedMotion()
  useEffect(() => { const t = setTimeout(() => { snd.stamp(); buzz(25); sfx.win(); blast(starsOf(r) === 3 ? 1.2 : 0.6) }, 330); return () => clearTimeout(t) }, [r])
  return (
    <div className="grid gap-4">
      <div className="flex items-center gap-3"><Mascot mood="party" size={84} /><div><h2 className="font-display text-3xl font-bold leading-tight">4 litres!</h2><p className="font-semibold text-muted">{r.moves} moves. Par {PAR}.</p></div></div>
      <motion.div key={sent} initial={false} animate={sent && !still ? { x: [0, -10, 420, -420, 0], y: [0, 6, -160, 0, 0], rotate: [0, -3, 14, 0, 0], opacity: [1, 1, 0, 0, 1] } : {}} transition={{ duration: 0.9, times: [0, 0.12, 0.5, 0.51, 1] }}><Postcard r={r} /></motion.div>
      {friend && <Versus r={r} />}
      <ShareBox r={r} onSend={() => { snd.send(); setSent(x => x + 1) }} />
    </div>
  )
}

// ---------- C: Race ----------
const PEGS = 10
/** Pegs from start to par's flag and past it. You hop one peg per move; the friend stands where they finished. */
function Track({ you, friend, onCandy }: { you: number; friend?: number; onCandy?: boolean }) {
  const x = (n: number) => `${(Math.min(n, PEGS) / PEGS) * 100}%`
  return (
    <div className="px-5 pt-16 pb-7" role="img" aria-label={`You are at move ${you}. Par is ${PAR}.${friend ? ` Your friend finished at ${friend}.` : ''}`}>
      <div className="relative h-3 rounded-full" style={{ background: onCandy ? 'rgba(42,31,92,.18)' : 'var(--color-line)' }}>
        <motion.div className="absolute inset-y-0 left-0 rounded-full" style={{ background: you > PAR ? PALETTE.orange[0] : PALETTE.mint[0] }} initial={false} animate={{ width: x(you) }} transition={{ type: 'spring', stiffness: 400, damping: 26 }} />
        {Array.from({ length: PEGS + 1 }, (_, i) => <span key={i} className="absolute top-1/2 size-2 -translate-1/2 rounded-full" style={{ left: x(i), background: onCandy ? '#2a1f5c' : 'var(--color-muted)' }} />)}
        <span className="num absolute top-4 -translate-x-1/2 whitespace-nowrap rounded-full bg-sun px-2 text-xs font-extrabold text-deep" style={{ left: x(PAR) }}>⚑ par {PAR}</span>
        {friend && <span className="absolute bottom-3 -translate-x-1/2 opacity-80" style={{ left: x(friend) }}><Pal to="/robots" tone="orange" icon="robot" size={34} /></span>}
        <motion.span className="absolute bottom-2.5 -ml-6" initial={false} animate={{ left: x(you) }} transition={{ type: 'spring', stiffness: 400, damping: 24 }}>
          <motion.span key={you} className="block" initial={you ? { y: 0 } : false} animate={you ? { y: [0, -14, 0] } : {}} transition={{ duration: 0.26 }}><Mascot mood={you > PAR ? 'worried' : 'focus'} size={48} /></motion.span>
        </motion.span>
      </div>
    </div>
  )
}
function HomeC({ result, onOpen }: { result: Result | null; onOpen: () => void }) {
  return (
    <div className="rounded-3xl p-5 text-deep" style={{ background: PALETTE.sky[0], boxShadow: `0 6px 0 ${PALETTE.sky[1]}` }}>
      <div className="flex items-start justify-between"><div><div className="text-xs font-extrabold tracking-widest">DAILY #{NUMBER} · THU 24 DEC</div><div className="font-display text-3xl font-bold">Pour</div></div><MiniArt to="/pour" /></div>
      <Track you={result?.moves ?? 0} onCandy />
      {result ? <div className="mb-4 flex items-center justify-between rounded-2xl bg-white/50 px-4 py-2 font-display text-lg font-bold"><Stars n={starsOf(result)} /><span className="num">{result.moves} moves · {clock(result.ms)}</span></div>
        : <Btn tone="sun" className="mb-4 w-full" onClick={onOpen}>Reach the flag</Btn>}
      <Week today={result ? starsOf(result) : null} onCandy />
    </div>
  )
}
function ResultC({ r, friend }: { r: Result; friend: boolean }) {
  // The race replays peg by peg, then the result lands.
  const still = useReducedMotion(), [at, setAt] = useState(still ? r.moves : 0), done = at >= r.moves
  useEffect(() => {
    if (done) { sfx.win(); if (starsOf(r) === 3) blast(1); return }
    const t = setTimeout(() => { snd.hop(at); setAt(at + 1) }, at ? 130 : 350)
    return () => clearTimeout(t)
  }, [at, done, r])
  return (
    <div className="grid gap-4">
      <Card><Track you={at} friend={friend ? FRIEND.moves : undefined} />
        <motion.div animate={{ opacity: done ? 1 : 0, scale: done ? 1 : 0.9 }} className="text-center"><Stars n={starsOf(r)} size={44} /><h2 className="font-display text-3xl font-bold">{r.moves <= PAR ? 'Right on the flag!' : `${r.moves - PAR} past the flag`}</h2><p className="font-semibold text-muted">{r.moves} moves in {clock(r.ms)}</p></motion.div></Card>
      {friend && <Versus r={r} />}
      <ShareBox r={r} />
    </div>
  )
}

// ---------- the page ----------
const ABOUT: Record<Dir, string> = {
  A: 'Tear-off: calm. A calendar page tears away; a solve gets stamped.',
  B: 'Post: warm and loud. Boards arrive as letters and leave as postcards.',
  C: 'Race: competitive. Hop towards par, with a friend on the same track.',
}
export default function DailyPuzzleProto() {
  const [dir, setDir] = useState<Dir>('A'), [screen, setScreen] = useState<Screen>('home')
  const [result, setResult] = useState<Result | null>(null), [friend, setFriend] = useState(false), [round, setRound] = useState(0)
  const go = (s: Screen) => { setScreen(s); setRound(x => x + 1) }
  const finish = (r: Result) => { setResult(r); go('result') }
  const play = (vs: boolean) => { setFriend(vs); go('play') }
  const last = result ?? { moves: PAR, ms: 84_000 }
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Daily puzzle" sub={ABOUT[dir]} back="/lab" />
      <Segmented value={dir} onChange={d => { setDir(d); setResult(null); setFriend(false); go('home') }} options={[{ v: 'A', label: 'A Tear-off' }, { v: 'B', label: 'B Post' }, { v: 'C', label: 'C Race' }]} />
      <div className="my-4 flex flex-wrap gap-2 text-sm">
        <Chip on={screen === 'home' && !result} onClick={() => { setResult(null); setFriend(false); go('home') }}>Home</Chip>
        <Chip on={screen === 'home' && !!result} onClick={() => { setResult(last); go('home') }}>Home, done</Chip>
        <Chip on={screen === 'play' && !friend} onClick={() => play(false)}>Play</Chip>
        <Chip on={screen === 'result'} onClick={() => finish(last)}>Result</Chip>
        <Chip on={screen === 'challenge'} onClick={() => { setResult(null); setFriend(true); go('challenge') }}>Friend's link</Chip>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={`${dir}-${round}`} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.16 }}>
          {screen === 'home' && <FakeHome done={!!result}>
            {dir === 'A' && <HomeA result={result} onOpen={() => play(false)} />}
            {dir === 'B' && <HomeB result={result} onOpen={() => play(false)} />}
            {dir === 'C' && <HomeC result={result} onOpen={() => play(false)} />}
          </FakeHome>}
          {screen === 'challenge' && (dir === 'A' ? <ChallengeA onOpen={() => play(true)} />
            : dir === 'B' ? <div className="pt-20"><Envelope from="A friend sent you a puzzle" sub={<>They got {starText(starsOf(FRIEND))} in {clock(FRIEND.ms)}</>} cta="Tap to open" onOpen={() => play(true)} /></div>
            : <Card><h2 className="font-display text-2xl font-bold">A friend is ahead of you!</h2><p className="font-semibold text-muted">They made it in {FRIEND.moves} moves. Beat them to the flag.</p><Track you={0} friend={FRIEND.moves} /><Btn tone="sun" className="w-full" onClick={() => play(true)}>Race them</Btn></Card>)}
          {screen === 'play' && <>
            <div className="mb-3 flex items-center justify-between font-extrabold text-muted"><span>{friend ? "A FRIEND'S BOARD" : `DAILY #${NUMBER}`} · POUR</span>{friend && dir !== 'C' && <span className="flex items-center gap-2"><Pal to="/robots" tone="orange" icon="robot" size={28} />{starText(starsOf(FRIEND))}</span>}</div>
            <Board showPar={dir === 'C'} onWin={finish} onMove={dir === 'C' ? n => { if (n) snd.hop(n) } : undefined}
              header={dir === 'C' ? m => <Card className="mb-4 !p-1"><Track you={m} friend={friend ? FRIEND.moves : undefined} /></Card> : undefined} />
          </>}
          {screen === 'result' && result && (dir === 'A' ? <ResultA r={result} friend={friend} /> : dir === 'B' ? <ResultB r={result} friend={friend} /> : <ResultC r={result} friend={friend} />)}
        </motion.div>
      </AnimatePresence>

      <details className="mt-10 rounded-3xl bg-soft p-4" open>
        <summary className="cursor-pointer font-display font-bold">Prototype controls</summary>
        <div className="mt-3 text-sm font-extrabold text-muted">Finish the board</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {[[6, 'At par'], [7, '2 stars'], [9, '1 star']].map(([m, l]) => <Chip key={m} on={false} onClick={() => finish({ moves: m as number, ms: 84_000 })}>{l}</Chip>)}
          <Chip on={friend} onClick={() => setFriend(f => !f)}>With a friend's result</Chip>
        </div>
        <div className="mt-4 text-sm font-extrabold text-muted">New sounds</div>
        <div className="mt-2 flex flex-wrap gap-2">
          {([['Tear', snd.tear], ['Stamp', snd.stamp], ['Open letter', snd.open], ['Send', snd.send], ['Hop', () => [0, 1, 2, 3, 4, 5].forEach(i => setTimeout(() => snd.hop(i), i * 130))]] as [string, () => void][]).map(([l, f]) => <Chip key={l} on={false} onClick={f}>{l}</Chip>)}
        </div>
      </details>
    </div>
  )
}
