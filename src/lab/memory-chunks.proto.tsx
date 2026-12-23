import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, Chip, PALETTE, PageTitle, Segmented, type Tone } from '../components/ui'
import { PopTile } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Prototype for Digit span's Chunks (memory-1 in docs/hooks/memory.md). Fake data only.
 * Three looks for the same rules: digits land one a second, in threes, and a group
 * stays on screen until it is full.
 */
type Look = 'snap' | 'train' | 'fuse'
type Screen = 'stuck' | 'card' | 'start' | 'show' | 'recall' | 'feedback' | 'end'
const BEST = 6
const TONES: Tone[] = ['sky', 'sun', 'pink', 'lime', 'orange', 'lilac']
const tone = (i: number) => PALETTE[TONES[i % TONES.length]]
const chunks = (s: string) => s.match(/.{1,3}/g) ?? []
const spring = { type: 'spring', stiffness: 500, damping: 26 } as const

/** The one new sound (Train): two soft chuffs as a full wagon rolls off. */
let ctx: AudioContext | null = null
function chuff() {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext())
  for (const [at, hz] of [[0, 210], [0.12, 170]]) {
    const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at
    o.type = 'triangle'; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(hz / 2, t + 0.09)
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.13, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09)
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.11)
  }
}
const closeSound: Record<Look, () => void> = { snap: () => sfx.snap(), train: chuff, fuse: () => sfx.trio() }

function deal(n: number) {
  let s = ''
  while (s.length < n) { const x = String(Math.floor(Math.random() * 10)); if (x !== s.at(-1)) s += x }
  return s
}

const Wheels = ({ size = 18 }: { size?: number }) => (
  <div className="flex justify-around px-3" style={{ marginTop: -size / 3 }}>
    {[0, 1].map(i => <span key={i} className="rounded-full border-4 border-deep bg-lilac" style={{ width: size, height: size }} />)}
  </div>
)

/* ---------- Digits arriving ---------- */

/** Finished groups wait here face down, so you see how many things you are holding, not how many digits. */
function Held({ seq, cur }: { seq: string; cur: number }) {
  return (
    <div className="absolute inset-x-0 top-4 flex justify-center gap-2">
      {chunks(seq).map((c, i) => (
        <motion.span key={i} animate={{ scale: i === cur ? 1.15 : 1 }} transition={spring} className="h-4 rounded-md"
          style={{ width: 12 * c.length, background: i < cur ? tone(i)[0] : 'var(--color-line)', outline: i === cur ? `2px solid ${tone(i)[1]}` : undefined }} />
      ))}
    </div>
  )
}

function SnapShow({ seq, pos }: { seq: string; pos: number }) {
  const cur = Math.max(0, Math.floor(pos / 3)), c = chunks(seq)[cur], shown = pos - cur * 3
  const [face, side] = tone(cur), full = shown === c.length - 1
  return (
    <>
      <Held seq={seq} cur={pos < 0 ? -1 : cur} />
      <AnimatePresence mode="popLayout">
        {pos >= 0 && (
          <motion.div key={cur} initial={{ y: 60, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -110, scale: 0.15, opacity: 0 }} transition={spring}>
            <motion.div animate={full ? { scale: [1, 1.1, 1], gap: '0px' } : { gap: '8px' }} transition={{ duration: 0.25 }} className="flex rounded-3xl p-3" style={{ background: face, boxShadow: `0 7px 0 ${side}` }}>
              {[...c].map((x, k) => (
                <div key={k} className="grid h-28 w-[4.6rem] place-items-center rounded-2xl" style={{ background: k <= shown ? 'transparent' : 'rgba(255,255,255,.4)' }}>
                  {k <= shown && <motion.span initial={{ y: -70, scale: 0.4, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ ...spring, damping: 18 }} className="num text-8xl font-bold leading-none text-deep">{x}</motion.span>}
                </div>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

const WAGON = 250
function TrainShow({ seq, pos }: { seq: string; pos: number }) {
  const cur = pos < 0 ? -1 : Math.floor(pos / 3)
  return (
    <>
      <Held seq={seq} cur={cur} />
      <div className="absolute inset-x-0 bottom-9 h-1.5 bg-line" />
      <motion.div className="absolute bottom-9 left-1/2 flex items-end" style={{ marginLeft: -WAGON / 2 }} initial={false} animate={{ x: -(cur + 1) * WAGON }} transition={{ type: 'spring', stiffness: 260, damping: 26 }}>
        <div className="shrink-0" style={{ width: WAGON }}>
          <div className="mx-3 flex h-28 items-end justify-center rounded-3xl rounded-tl-[56px] bg-violet pb-2 shadow-[0_6px_0_#4a2fc4]"><Mascot mood="memorize" size={84} /></div><Wheels size={26} />
        </div>
        {chunks(seq).map((c, i) => (
          <div key={i} className="shrink-0" style={{ width: WAGON }}>
            <div className="relative mx-1.5 flex h-32 justify-center gap-1 overflow-hidden rounded-3xl p-2.5" style={{ background: tone(i)[0], boxShadow: `0 6px 0 ${tone(i)[1]}` }}>
              {[...c].map((x, k) => (
                <div key={k} className="grid flex-1 place-items-center rounded-2xl bg-white/40">
                  {i === cur && i * 3 + k <= pos && <motion.span initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, damping: 16 }} className="num text-7xl font-bold leading-none text-deep">{x}</motion.span>}
                </div>
              ))}
            </div>
            <Wheels size={26} />
          </div>
        ))}
      </motion.div>
    </>
  )
}

function FuseShow({ seq, pos }: { seq: string; pos: number }) {
  const cur = Math.max(0, Math.floor(pos / 3)), c = chunks(seq)[cur], shown = pos - cur * 3, full = shown === c.length - 1
  return (
    <>
      <Held seq={seq} cur={pos < 0 ? -1 : cur} />
      <AnimatePresence mode="popLayout">
        {pos >= 0 && (
          <motion.div key={cur} className="flex" exit={{ scale: 0.2, y: -90, opacity: 0 }} transition={{ duration: 0.2 }}>
            {[...c].slice(0, shown + 1).map((x, k) => (
              <motion.span layout key={k} initial={{ scale: 0.2, rotate: -30, opacity: 0 }}
                animate={{ scale: full ? [1, 1.15, 1] : 1, rotate: 0, opacity: 1, marginLeft: full ? 1 : 10, marginRight: full ? 1 : 10 }} transition={full && k < shown ? { duration: 0.28 } : { type: 'spring', stiffness: 500, damping: 18, scale: { duration: 0.28 } }}
                className="num text-[8rem] font-bold leading-none" style={{ color: `light-dark(${tone(cur)[1]}, ${tone(cur)[0]})` }}>{x}</motion.span>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}
const SHOW = { snap: SnapShow, train: TrainShow, fuse: FuseShow }

/* ---------- Typing back, and the answer ---------- */

/** The same groups, to type into. With `check`, each group says whether it was right and shows what it was. */
function Groups({ look, seq, input, check }: { look: Look; seq: string; input: string; check?: boolean }) {
  return (
    <div className="flex flex-wrap justify-center gap-x-2.5 gap-y-3">
      {chunks(seq).map((c, i) => {
        const [face, side] = tone(i), ok = input.slice(i * 3, i * 3 + 3) === c, bad = check && !ok
        return (
          <motion.div key={i} animate={bad ? { x: [0, -7, 7, -5, 5, 0] } : { x: 0 }} transition={{ duration: 0.35 }} className="relative">
            <div className="flex gap-1 rounded-2xl p-1.5" style={look === 'fuse'
              ? { borderBottom: `5px solid ${bad ? 'var(--color-coral)' : face}`, borderRadius: 0 }
              : { background: face, boxShadow: `0 4px 0 ${side}`, outline: bad ? '4px solid var(--color-coral)' : undefined }}>
              {[...c].map((x, k) => {
                const at = i * 3 + k, v = check ? x : input[at], wrong = check && input[at] !== x
                return (
                  <span key={k} className={`num grid h-12 w-[1.7rem] place-items-center rounded-lg text-3xl font-bold ${look === 'fuse' ? (wrong ? 'text-bad' : 'text-ink') : 'text-deep'}`}
                    style={{ background: look === 'fuse' ? (at === input.length && !check ? 'var(--color-soft)' : undefined) : wrong ? '#fff' : v ? undefined : at === input.length ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.35)' }}>
                    {v && <motion.span initial={{ y: -16, scale: 0.5 }} animate={{ y: 0, scale: 1 }} transition={spring}>{v}</motion.span>}
                  </span>
                )
              })}
            </div>
            {look === 'train' && <Wheels />}
            {check && <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full text-white" style={{ background: ok ? '#138a66' : '#d64545' }}><Icon name={ok ? 'check' : 'x'} size={14} weight={3} /></span>}
          </motion.div>
        )
      })}
    </div>
  )
}

/* ---------- The card ---------- */

const LOOSE = [[6, 34], [58, 4], [108, 46], [160, 8], [212, 40], [262, 12]]
function ChunkCard({ look, onTry, onSkip }: { look: Look; onTry: () => void; onSkip: () => void }) {
  const [on, setOn] = useState(false)
  const [run, setRun] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => { setOn(true); sfx.trio() }, 1500)
    return () => clearTimeout(t)
  }, [run])
  return (
    <Card className="text-center">
      <h2 className="font-display text-2xl font-bold">Stuck at {BEST}? Try chunks</h2>
      <button type="button" aria-label="Play it again" onClick={() => { setOn(false); setRun(r => r + 1) }} className="relative mx-auto mt-4 block h-28 w-[300px]">
        {[0, 1].map(g => {
          const [face, side] = tone(g)
          return (
            <motion.div key={g} className="absolute top-3 w-[140px]" style={{ left: g * 160 }} initial={false} animate={{ opacity: on ? 1 : 0, scale: on ? 1 : 0.5 }} transition={spring}>
              <div className="h-[76px] rounded-2xl" style={look === 'fuse' ? { borderBottom: `6px solid ${face}`, borderRadius: 0 } : { background: face, boxShadow: `0 6px 0 ${side}` }} />
              {look === 'train' && <Wheels size={20} />}
            </motion.div>
          )
        })}
        {[...'472916'].map((x, i) => {
          const g = Math.floor(i / 3)
          return <motion.span key={i} className={`num absolute left-0 top-0 w-9 text-center text-6xl font-bold leading-none ${on && look !== 'fuse' ? 'text-deep' : 'text-ink'}`} initial={false}
            animate={on ? { x: g * 160 + 14 + (i % 3) * 38, y: 20, rotate: 0 } : { x: LOOSE[i][0], y: LOOSE[i][1], rotate: i % 2 ? 12 : -10 }} transition={{ type: 'spring', stiffness: 320, damping: 20, delay: on ? (i % 3) * 0.04 : 0 }}>{x}</motion.span>
        })}
      </button>
      <p className="mt-1 font-display text-xl font-bold">{on ? 'Now it’s two things to hold.' : 'Six things to hold.'}</p>
      <p className="mt-1 font-semibold text-muted">Say it like a number: “four seventy-two, nine sixteen”.</p>
      <Btn tone="mint" className="mt-4 w-full" onClick={onTry}>Try it in chunks</Btn>
      <button type="button" onClick={onSkip} className="mt-3 font-bold text-muted">Not now</button>
    </Card>
  )
}

/* ---------- The page ---------- */

function Stage({ children }: { children: ReactNode }) {
  return <div className="relative grid h-64 place-items-center overflow-hidden rounded-[32px] bg-card shadow-[0_6px_0_var(--color-side)]">{children}</div>
}

export default function MemoryChunksProto() {
  const [look, setLook] = useState<Look>('snap')
  const [screen, setScreen] = useState<Screen>('stuck')
  const [seq, setSeq] = useState('47291')
  const [pos, setPos] = useState(-1)
  const [input, setInput] = useState('')
  const [strikes, setStrikes] = useState(0)
  const [span, setSpan] = useState(0)
  const ok = input === seq

  const show = (n: number) => { setSeq(deal(n)); setPos(-1); setInput(''); setScreen('show') }
  const start = () => { setStrikes(0); setSpan(0); show(Math.max(4, BEST - 1)) }
  const go = (s: Screen) => { if (s === 'show') start(); else { if (s === 'recall') setInput(''); if (s === 'end') { setSpan(8); sfx.win() } setScreen(s) } }

  // One digit a second, as in the real game. A group stays until the next one starts.
  useEffect(() => {
    if (screen !== 'show') return
    let i = -1
    let t = window.setTimeout(function step() {
      i++
      if (i >= seq.length) { setPos(-1); setScreen('recall'); return }
      setPos(i); sfx.plink((i % 3) * 2)
      if (i % 3 === 2 || i === seq.length - 1) closeSound[look]()
      t = window.setTimeout(step, 1000)
    }, 900)
    return () => clearTimeout(t)
  }, [screen, seq, look])

  const check = (given = input) => {
    if (screen !== 'recall' && given === input) return
    setInput(given); setScreen('feedback')
    if (given === seq) { setSpan(s => Math.max(s, seq.length)); setStrikes(0); sfx.correct(seq.length - 3) }
    else { setStrikes(s => s + 1); sfx.wrong(); buzz(150) }
  }
  useEffect(() => {
    if (screen !== 'feedback') return
    const t = setTimeout(() => {
      if (!ok && strikes >= 2) { sfx.win(); setScreen('end') } else show(seq.length + (ok ? 1 : 0))
    }, ok ? 900 : 2000)
    return () => clearTimeout(t)
  }, [screen, ok, strikes, seq])

  const press = (k: string) => { if (k === 'del') setInput(x => x.slice(0, -1)); else if (k === 'ok') check(); else setInput(x => (x.length < seq.length ? x + k : x)) }
  useEffect(() => {
    if (screen !== 'recall') return
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) press(e.key)
      else if (e.key === 'Backspace') press('del')
      else if (e.key === 'Enter' && input) { e.preventDefault(); press('ok') }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const Show = SHOW[look]
  const slip = seq.slice(0, -1) + String((Number(seq.at(-1)) + 1) % 10)
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Digit span: Chunks" sub="memory-1 · three looks, same rules" back="/lab" />
      <div className="mb-3 flex justify-center"><Segmented value={look} onChange={setLook} options={[{ v: 'snap', label: 'A Snap' }, { v: 'train', label: 'B Train' }, { v: 'fuse', label: 'C Fuse' }]} /></div>
      <div className="mb-5 flex flex-wrap justify-center gap-2 text-sm">
        {([['stuck', 'Stuck'], ['card', 'Card'], ['start', 'Start'], ['show', 'Play'], ['recall', 'Type'], ['end', 'End']] as [Screen, string][]).map(([s, l]) => <Chip key={s} on={screen === s} onClick={() => go(s)}>{l}</Chip>)}
        <Chip on={false} onClick={() => check(seq)}>Correct</Chip>
        <Chip on={false} onClick={() => check(slip)}>Wrong</Chip>
      </div>

      {screen === 'stuck' && (
        <div className="space-y-4 text-center">
          <div className="flex justify-center"><Mascot mood="proud" size={96} /></div>
          <div><div className="font-extrabold tracking-wider text-muted">YOUR SPAN · FORWARD</div><div className="font-display text-4xl font-bold">{BEST} digits</div></div>
          <motion.div initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay: 0.4 }}>
            <Card tone="sun" className="flex items-center gap-3 text-left">
              <div className="flex-1"><div className="font-display text-xl font-bold">Stuck at {BEST}?</div><div className="font-semibold">There’s a trick for that.</div></div>
              <Btn tone="violet" onClick={() => go('card')}>Show me</Btn>
            </Card>
          </motion.div>
          <Btn tone="mint" className="w-full">Play again</Btn>
        </div>
      )}

      {screen === 'card' && <ChunkCard key={look} look={look} onTry={start} onSkip={() => go('start')} />}

      {screen === 'start' && (
        <div>
          <Card tone="orange" className="flex items-center gap-4">
            <Mascot mood="ready" size={90} />
            <div className="num flex flex-1 justify-between text-center">{[['Forward', BEST], ['Back', 5], ['Chunks', 8]].map(([l, n]) => <div key={l}><div className="text-4xl font-bold">{n}</div><div className="font-bold">{l}</div></div>)}</div>
          </Card>
          <div className="mt-4 flex justify-center"><Segmented value="c" onChange={() => {}} options={[{ v: 'f', label: 'Forwards' }, { v: 'b', label: 'Backwards' }, { v: 'c', label: 'Chunks' }]} /></div>
          <Btn tone="mint" className="mt-4 w-full py-4 text-2xl" onClick={start}>START</Btn>
          <button type="button" onClick={() => go('card')} className="mx-auto mt-4 block font-bold text-muted">What are chunks?</button>
        </div>
      )}

      {(screen === 'show' || screen === 'recall' || screen === 'feedback') && (
        <div className="select-none text-center">
          <div className="mb-3 flex items-center justify-between font-bold">
            <span className="rounded-full bg-card px-3 py-1 shadow-[0_3px_0_var(--color-side)]"><span className="num">{seq.length}</span> digits · <span className="num">{chunks(seq).length}</span> chunks</span>
            <span className="flex gap-1">{[0, 1].map(i => <Icon key={i} name="heart" size={22} fill="currentColor" weight={0} className={i < 2 - strikes ? 'text-coral' : 'text-line'} />)}</span>
          </div>
          <Stage>
            {screen === 'show' && <>{pos < 0 && look !== 'train' && <Mascot mood="memorize" size={90} />}<Show key={seq} seq={seq} pos={pos} /></>}
            {screen === 'recall' && <div className="px-3"><p className="mb-4 font-bold text-muted">Type them in order</p><Groups look={look} seq={seq} input={input} /></div>}
            {screen === 'feedback' && (
              <div className="px-3">
                <div className="flex items-center justify-center gap-2"><Mascot mood={ok ? 'correct' : 'oops'} rest={ok ? 'idle' : 'worried'} size={64} />
                  <div className={`font-display text-2xl font-bold ${ok ? 'text-mint-d' : 'text-bad'}`}>{ok ? 'Got it!' : 'This one slipped'}</div></div>
                <div className="mt-4"><Groups look={look} seq={seq} input={input} check /></div>
              </div>
            )}
          </Stage>
          {screen === 'recall' && (
            <div className="mt-5 grid grid-cols-3 gap-2.5">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok'].map(k => (
                <motion.button key={k} type="button" whileTap={{ y: 5 }} disabled={k === 'ok' && !input} onClick={() => { sfx.tap(); press(k) }}
                  className={`num grid h-16 place-items-center rounded-2xl text-3xl font-bold ${k === 'ok' ? 'bg-mint text-white shadow-[0_5px_0_#138a66]' : 'bg-card shadow-[0_5px_0_var(--color-side)]'}`}>
                  {k === 'del' ? <Icon name="del" /> : k === 'ok' ? <Icon name="check" weight={3} /> : k}
                </motion.button>
              ))}
            </div>
          )}
        </div>
      )}

      {screen === 'end' && (
        <div className="space-y-4 text-center">
          <div className="flex justify-center"><Mascot mood={span > BEST ? 'starstruck' : 'proud'} size={96} /></div>
          <div><div className="font-extrabold tracking-wider text-muted">IN CHUNKS</div><div className="font-display text-4xl font-bold">{span} digits</div></div>
          <div className="grid grid-cols-2 gap-3"><PopTile label="ONE BY ONE" tone="lilac">{BEST}</PopTile><PopTile label="IN CHUNKS" tone="sun">{span}</PopTile></div>
          <p className="font-semibold text-muted">Next, the digits come one by one again. Group them in your head.</p>
          <Btn tone="mint" className="w-full">Try it without tiles</Btn>
          <Btn tone="white" className="w-full" onClick={start}>Chunks again</Btn>
        </div>
      )}
    </div>
  )
}
