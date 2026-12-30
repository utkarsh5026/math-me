import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { Sticker } from '../components/PopPieces'
import { makeCanvas, mayPlay, useShow } from '../components/show/stage'
import { useTilt } from '../components/show/tilt'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { comboMult } from '../lib/game'
import { familyOf, typeKey, type Rule } from '../lib/pop'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { HEARTS, PopRun, type News } from './pop-run'
import { H, PopShow, type Look, type Tell } from './pop-show'
import { water } from './pop-sound'

/**
 * Pop with somebody in every bubble (docs/feel/games-2-lift.md#pop), in three
 * tanks to choose from. The waves, the pace and the points are the real ones,
 * from src/lib/pop.ts. Nothing is saved. The creatures and the tanks are in
 * pop-art.ts, pop-tank.ts and pop-show.ts.
 */
const LOOKS: readonly { v: Look; label: string; what: string; cost: string }[] = [
  { v: 'lagoon', label: 'Lagoon', what: 'Shallow water by day. Whoever you let out joins a shoal that swims to and fro over the sand, and after a clean wave it goes once round the tank.', cost: 'The simplest and the calmest to read. It is flat, seen from the side.' },
  { v: 'puffers', label: 'Balloons', what: 'No glass: everyone has puffed themselves up, and the number is on their tummy. Pop one and it lets go and whizzes round like a balloon, down onto the shelf with the others.', cost: 'The silliest. It leaves the bubbles out, and the shelf stays still while you think.' },
  { v: 'deep', label: 'Big tank', what: 'A tank you look into. The shoal swims a ring behind the stone arch and in front of it, small far away and bigger near you, and after a clean wave it rushes right past your nose. Tilt the phone to look round.', cost: 'The most to look at behind the bubbles, and the most to draw.' },
]
const START: Record<string, number> = { '1': 0, '4': 9, '8': 21 }
interface View { hearts: number; score: number; run: number; wave: number; level: number; freed: number; live: { id: number; text: string }[]; over: boolean }
const EMPTY: View = { hearts: HEARTS, score: 0, run: 0, wave: 0, level: 1, freed: 0, live: [], over: false }

const last: Partial<Record<Tell['k'], number>> = {}
function sound(e: Tell) {
  if (!mayPlay() || e.k === 'born') return
  const now = performance.now()
  if (now - (last[e.k] ?? -99) < 45) return
  last[e.k] = now
  if (e.k === 'pop') { water.pop(e.run, e.golden); buzz(15) } else water[e.k]()
  if (e.k === 'thud') buzz(60)
  if (e.k === 'loop') buzz(20)
}

export default function PopCreatures() {
  const [look, setLook] = useState<Look>('deep'), [level, setLevel] = useState('1'), [round, setRound] = useState(0)
  const at = LOOKS.find(l => l.v === look)!
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Pop: who lives in the bubbles?" sub="Three tanks, playable with the real rules. Nothing is saved." back="/lab" />
      <Segmented value={look} onChange={setLook} options={LOOKS.map(({ v, label }) => ({ v, label }))} />
      <div className="mt-3"><Tank key={`${look}|${level}|${round}`} look={look} wave={START[level]} onAgain={() => setRound(r => r + 1)} /></div>
      <Card className="mt-4">
        <h2 className="font-display text-xl font-bold">{at.label}</h2>
        <p className="mt-1 font-semibold text-body">{at.what}</p>
        <p className="mt-1 font-semibold text-muted">{at.cost}</p>
      </Card>
      <p className="mb-1 mt-4 font-bold">Start at level</p>
      <Segmented value={level} onChange={setLevel} options={Object.keys(START).map(v => ({ v, label: v }))} />
    </div>
  )
}

function Tank({ look, wave, onAgain }: { look: Look; wave: number; onAgain: () => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark'
  const show = useRef<PopShow | null>(null), run = useRef<PopRun | null>(null)
  const [v, setV] = useState<View>({ ...EMPTY, wave }), [rule, setRule] = useState<Rule | null>(null), [ex, setEx] = useState<{ hit: string; miss: string } | null>(null)
  const [chip, setChip] = useState<string | null>(null), [aha, setAha] = useState<string | null>(null), [typed, setTyped] = useState('')
  const [pi, react] = usePi(v.hearts === 1 ? 'nervous' : 'focus')
  const cv = useShow(show), tilt = useTilt(p => { if (show.current) show.current.tilt = p }, calm || look !== 'deep')
  const wish = useRef<(() => boolean) | null>(null), feel = useRef(react)
  useEffect(() => { feel.current = react })

  useEffect(() => {
    const now = () => performance.now()
    const s = new PopShow({ look, calm, dark, make: makeCanvas, now, tell: sound, seed: 1 + Math.floor(Math.random() * 1e6) })
    let off: number | undefined
    const flash = (text: string) => { setChip(text); clearTimeout(off); off = window.setTimeout(() => setChip(null), 1000) }
    const hear = (e: News) => {
      switch (e.k) {
        case 'wave': setRule(e.rule); setEx(e.ex); setAha(null); if (mayPlay()) (e.up ? sfx.levelUp : sfx.wave)(); if (e.up) flash(`Level ${e.level}!`); break
        case 'rise': s.rise(e.b); break
        case 'right': s.right(e.id, e.gain, e.run); if (e.more) s.combo(comboMult(e.run)); feel.current(e.more ? 'cheer' : 'correct'); break
        case 'wrong': s.wrong(e.id, e.why); feel.current('oops'); break
        case 'away': s.away(e.id, e.why); break
        case 'gone': s.gone(e.id); break
        case 'rush': s.rush(e.id, e.at); break
        case 'end': s.end(e.left, e.clean); if (e.clean) feel.current('impressed'); flash(e.clean ? `Clean! +${e.bonus}` : e.missed ? `${e.missed} got away` : 'Wave done'); break
        case 'aha': setAha(e.text); feel.current('aha'); break
        case 'over': s.over(e.left); break
        case 'final': setV(o => ({ ...o, over: true })); break
      }
      setV(o => ({ ...o, hearts: r.hearts, score: r.score, run: r.run, wave: r.wave, level: r.level, freed: s.freed, live: s.riders.filter(x => x.st === 'live').map(x => ({ id: x.b.id, text: x.b.text })) }))
    }
    const r = new PopRun(Math.random, hear)
    show.current = s; run.current = r; r.start(now(), wave)
    const tick = window.setInterval(() => { if (wish.current?.()) wish.current = null; r.tick(now()) }, 50)
    return () => { clearInterval(tick); clearTimeout(off); if (show.current === s) show.current = null }
    // The theme and the motion setting are handed over below, so changing one never restarts a run.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [look, wave])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])

  const tap = (id?: number) => { if (id !== undefined) run.current?.tap(id, performance.now()) }
  const buf = useRef('')
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (aha && e.key === 'Enter') { run.current?.goOn(performance.now()); return }
      const nums = v.live.filter(b => /^\d+$/.test(b.text)), q = typeKey(buf.current, e.key, nums.map(b => +b.text))
      buf.current = q.buf; setTyped(q.buf); if (q.pop !== undefined) tap(nums.find(b => +b.text === q.pop)?.id)
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  })
  /** Does it as soon as there is a bubble to do it with. */
  const when = (go: (r: PopRun) => boolean) => () => { wish.current = () => (run.current ? go(run.current) : true) }
  const one = (hit: boolean) => when(r => { const id = r.find(hit); if (id === undefined) return r.over; r.tap(id, performance.now()); return true })
  const mult = comboMult(v.run), low = v.hearts === 1

  return (
    <div className="select-none">
      <div className="flex items-center justify-between gap-2 text-sm font-extrabold">
        <span className="num rounded-full bg-[light-dark(#ffe0ec,#3d1a2c)] px-3 py-1 text-[light-dark(#a8336a,#ff8fb8)]">Wave {v.wave + 1} · Level {v.level}</span>
        <span className="num rounded-full bg-card px-3 py-1 text-muted">{v.score}{v.run > 1 && ` · ${v.run} in a row`}{mult > 1 && ` x${mult}`}</span>
        <span className="flex gap-0.5" role="img" aria-label={`${v.hearts} of ${HEARTS} hearts left`}>
          {Array.from({ length: HEARTS }, (_, i) => <motion.span key={i} animate={i < v.hearts ? { scale: 1, opacity: 1 } : { scale: [1.5, 0.8], opacity: 0.3 }} className={i < v.hearts ? 'text-coral' : 'text-lilac-d'}><Icon name="heart" size={22} fill="currentColor" weight={0} /></motion.span>)}
        </span>
      </div>

      <div className={`relative mt-3 overflow-hidden rounded-[28px] border-[3px] transition-colors ${low ? 'border-coral' : 'border-line'}`} style={{ height: H + 6 }}
        onPointerMove={e => { if (e.pointerType !== 'mouse' || calm || look !== 'deep' || !show.current) return; const b = e.currentTarget.getBoundingClientRect(); show.current.tilt = { x: ((e.clientX - b.left) / b.width) * 2 - 1, y: ((e.clientY - b.top) / b.height) * 2 - 1 } }}
        onPointerLeave={e => { if (e.pointerType === 'mouse' && show.current) show.current.tilt = null }}>
        <canvas ref={cv} role="img" aria-label={`A tank with ${v.live.length} bubbles in it and ${v.freed} let out so far`} className="block w-full cursor-pointer touch-manipulation" style={{ height: H }}
          onPointerDown={e => { const b = e.currentTarget.getBoundingClientRect(); tap(show.current?.hit(e.clientX - b.left, e.clientY - b.top)) }} />
        {/* The same bubbles for a screen reader, which can't see a canvas. */}
        <div className="sr-only">{v.live.map(b => <button key={b.id} type="button" tabIndex={-1} onClick={() => tap(b.id)}>Bubble {b.text}</button>)}</div>
        <div className="pointer-events-none absolute inset-x-2 bottom-2 z-20 flex items-end justify-center gap-1">
          <div className="shrink-0"><Mascot {...pi} combo={mult} size={60} /></div>
          <div className="min-w-0 pb-1">{rule && <Sticker k={v.wave} kicker={familyOf(rule).name} ex={ex}>{rule.label}</Sticker>}</div>
        </div>
        <AnimatePresence>
          {chip && !v.over && <motion.div key={chip} initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="pointer-events-none absolute inset-x-0 top-1/3 z-20 flex justify-center"><Card tone="mint" className="!px-5 !py-2.5 font-display text-2xl font-bold">{chip}</Card></motion.div>}
          {aha && <motion.button key="aha" type="button" onClick={() => run.current?.goOn(performance.now())} initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.9, opacity: 0 }} className="absolute inset-x-5 top-[22%] z-30 text-left"><Card tone="lilac" className="text-center"><div className="font-display text-2xl font-bold">Aha!</div><div className="mt-1 font-bold">{aha}</div><div className="mt-2 text-xs font-extrabold tracking-wider opacity-70">TAP TO GO ON</div></Card></motion.button>}
          {v.over && <motion.div key="over" initial={{ y: 30, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="absolute inset-x-5 top-[24%] z-30"><Card className="text-center"><div className="font-display text-2xl font-bold">Wave {v.wave + 1}, {v.score} points</div><p className="font-semibold text-muted">You let {v.freed} out.</p><Btn tone="mint" className="mt-3 w-full" onClick={onAgain}>Play again</Btn></Card></motion.div>}
        </AnimatePresence>
        {tilt.can && look === 'deep' && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }} className="absolute right-2 top-2 z-20 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink"><span role="status">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</span></button>}
      </div>
      <p className="mt-2 h-6 text-center text-xs font-bold text-muted">{typed ? `typing ${typed}… (Enter pops it)` : 'Tap the ones that fit the rule, or type a number'}</p>

      <p className="mb-2 mt-2 font-bold">Jump to a moment</p>
      <div className="grid grid-cols-2 gap-2">
        <Btn tone="mint" className="!px-2 !py-2.5 !text-base" onClick={one(true)}>Pop a right one</Btn>
        <Btn tone="coral" className="!px-2 !py-2.5 !text-base" onClick={one(false)}>Pop a wrong one</Btn>
        <Btn tone="sun" className="!px-2 !py-2.5 !text-base" onClick={when(r => r.over || r.rush(performance.now()))}>One gets away</Btn>
        <Btn tone="sky" className="!px-2 !py-2.5 !text-base" onClick={when(r => { const id = r.find(true); if (id === undefined) return r.over; r.tidy(); for (let q: number | undefined = id; q !== undefined; q = r.find(true)) r.tap(q, performance.now()); return true })}>Clean wave</Btn>
        <Btn tone="lilac" className="!px-2 !py-2.5 !text-base" onClick={() => { show.current?.fillUp(12); setV(o => ({ ...o, freed: show.current?.freed ?? 0 })) }}>12 more in the shoal</Btn>
        <Btn tone="white" className="!px-2 !py-2.5 !text-base" onClick={when(r => { const id = r.find(false); if (id === undefined) return r.over; r.hearts = 1; r.tap(id, performance.now()); return true })}>Out of hearts</Btn>
        <Btn tone="violet" className="col-span-2 !py-2.5 !text-base" onClick={onAgain}>Start again</Btn>
      </div>
    </div>
  )
}
