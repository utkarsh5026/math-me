import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion, useAnimate } from 'motion/react'
import { Btn, Card, PALETTE, PageTitle, Ring } from '../components/ui'
import Strategy from '../components/Strategy'
import Celebrate, { Burst, PopTile, blast } from '../components/Celebrate'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { DOT_COLOURS, DOT_NAMES, Prism, wedgeCentre } from '../components/Prism'
import { bestKey, coloursOf, deal, hintFor, HINT_MS, isOver, LEVELS, nextHint, SPEC, tap, xpForClear, type Level, type Run } from '../lib/dots'
import { markTried, setBest, useData } from '../lib/storage'
import { completeOther } from '../lib/play'
import type { Reward } from '../lib/game'
import { useImmersive } from '../lib/immersive'
import { buzz, sfx } from '../lib/sound'

const BOARD = { face: PALETTE.violet[0], side: PALETTE.violet[1] }
/** Cards per row, centred: 4-3 for seven cards and so on. */
const ROWS: Record<number, number[]> = { 7: [4, 3], 6: [3, 3], 5: [3, 2] }
const clock = (ms: number) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

/** The violet play board with a faint candy-dot pattern. */
function Board({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div className={`relative rounded-[32px] p-4 pb-5 text-white ${className}`}
      style={{ background: BOARD.face, boxShadow: `0 8px 0 ${BOARD.side}`, backgroundImage: 'radial-gradient(rgba(255,255,255,0.13) 1.6px, transparent 1.8px)', backgroundSize: '18px 18px' }}>
      {children}
    </div>
  )
}

interface Done { ms: number; reward: Reward; newBest: boolean; run: Run }

/**
 * Dots: pick cards so every colour shows up an even number of times. Each card is a prism
 * tile cut into colour wedges; picked tiles stack onto the big prism, where two wedges of a
 * colour cancel. Clear the prism to take the group. The rules and the maths are in src/lib/dots.ts.
 */
export default function Dots() {
  const d = useData()
  const [level, setLevel] = useState<Level>('Learn')
  const [run, setRun] = useState<Run | null>(null)
  const [done, setDone] = useState<Done | null>(null)
  useImmersive(run !== null && done === null)

  const start = (lv = level) => { setLevel(lv); setDone(null); setRun(deal(Math.random, lv)) }

  if (done) return (
    <Celebrate reward={done.reward} mood={done.newBest ? 'starstruck' : done.run.hints ? 'proud' : 'party'} party
      kicker={done.newBest ? 'NEW BEST TIME!' : `${done.run.level.toUpperCase()} · DECK CLEARED`} headline={clock(done.ms)}
      sub={done.run.hints ? `${done.run.hints} hint${done.run.hints > 1 ? 's' : ''} (+${(done.run.hints * HINT_MS) / 1000}s)` : 'No hints: pure deduction.'}
      onAgain={() => start(done.run.level)}
      tiles={<>
        <PopTile label="GROUPS" tone="mint">{done.run.groups}</PopTile>
        <PopTile label="BEST RUN" tone="orange">×{done.run.best}</PopTile>
        <PopTile label="HINTS" tone="sky">{done.run.hints}</PopTile>
      </>}>
      <Card>
        <h2 className="font-display text-xl font-bold">Why was there always a group?</h2>
        <p className="mt-2 font-semibold leading-relaxed text-body">
          Each colour is just <b>odd or even</b>, so {SPEC[done.run.level].colours} colours make only <b className="num">2<sup>{SPEC[done.run.level].colours}</sup> = {2 ** SPEC[done.run.level].colours}</b> patterns.
          But {SPEC[done.run.level].table} cards can be picked in <b className="num">2<sup>{SPEC[done.run.level].table}</sup> = {2 ** SPEC[done.run.level].table}</b> ways.
          Two different picks must share a pattern: put them together, drop the cards they share, and every colour is even.
        </p>
        <p className="mt-2 font-semibold leading-relaxed text-body">And the last cards always clear together: each colour is on an even number of cards in the deck, and every group you take is even too, so whatever is left must be even.</p>
      </Card>
    </Celebrate>
  )

  if (run) return <Play key={`${run.level}-${run.deck.join()}`} initial={run} onQuit={() => { markTried('dots'); setRun(null) }} onDone={setDone} />

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Dots" sub="Pick cards so every colour shows up an even number of times." />
      <Board className="mb-5">
        <div className="text-center font-display text-xl font-bold">These three make a group</div>
        <div className="mt-3 flex items-end justify-center gap-3">
          {[0b0101, 0b0110, 0b0011].map((m, i) => (
            <motion.div key={m} className="w-[24%]" initial={{ y: -30, opacity: 0, rotate: -8 }} animate={{ y: 0, opacity: 1, rotate: [-4, 0, 4][i] }}
              transition={{ delay: 0.1 * i, type: 'spring', stiffness: 400, damping: 14 }}>
              <Prism k={4} mask={m} size={76} />
            </motion.div>
          ))}
        </div>
        <p className="mt-4 text-center font-bold text-white/90">Red, orange and yellow each show up <b className="text-sun">twice</b>. There is always a group on the table: find it!</p>
      </Board>
      <div className="grid grid-cols-3 gap-2.5">
        {LEVELS.map(lv => {
          const on = level === lv, best = d.best[bestKey(lv)]
          return (
            <motion.button key={lv} type="button" whileTap={{ y: 4 }} onClick={() => { sfx.tap(); setLevel(lv) }} aria-pressed={on}
              className={`rounded-3xl p-3 text-center ${on ? 'text-deep' : 'bg-card'}`}
              style={on ? { background: PALETTE.lime[0], boxShadow: `0 5px 0 ${PALETTE.lime[1]}` } : { boxShadow: '0 5px 0 var(--color-side)' }}>
              <div className="font-display text-lg font-bold">{lv}</div>
              <div className="mx-auto my-2 flex w-fit justify-center gap-0.5">{DOT_COLOURS.slice(0, SPEC[lv].colours).map((c, i) => <span key={i} className="block size-2.5 rounded-full" style={{ background: c.face }} />)}</div>
              <div className="text-xs font-bold opacity-80"><span className="num">{2 ** SPEC[lv].colours - 1}</span> cards</div>
              <div className="num mt-0.5 text-xs font-bold opacity-70">{best ? `best ${clock(best)}` : '–'}</div>
            </motion.button>
          )
        })}
      </div>
      <Btn tone="mint" onClick={() => start()} className="mt-5 w-full py-4 text-2xl" autoFocus>PLAY</Btn>
      <Strategy mode="dots" className="mt-5">
        <p className="mt-2 font-semibold leading-relaxed text-body">Only odd or even matters, so two of a colour cancel. A colour that is on just one card can never pair up, so that card is out. A colour on exactly two cards means take both or neither. Keep cancelling and the group appears.</p>
      </Strategy>
      <p className="mt-3 text-center text-sm font-bold text-muted">Tap a card again to take it back (it breaks your combo). Hints cost 5 seconds each. Keys: <b>1</b>–<b>7</b> pick cards, <b>H</b> for a hint.</p>
    </div>
  )
}

function Play({ initial, onQuit, onDone }: { initial: Run; onQuit: () => void; onDone: (d: Done) => void }) {
  const k = SPEC[initial.level].colours, n = SPEC[initial.level].table
  const [run, setRun] = useState(initial)
  const [startedAt, setStartedAt] = useState<number | null>(null)
  const [now, setNow] = useState(0)
  const [pi, react] = usePi('focus')
  const [pops, setPops] = useState<{ id: number; c: number }[]>([])
  const [float, setFloat] = useState<{ id: number; text: string; good: boolean } | null>(null)
  const [banner, setBanner] = useState<string | null>(null)
  const [shake, animateShake] = useAnimate<HTMLDivElement>()
  const [big, animateBig] = useAnimate<HTMLDivElement>()
  const runRef = useRef(run); runRef.current = run
  const ids = useRef(0)
  const finished = useRef(false)
  /** True during the short beat between completing a group and clearing it, so extra taps don't land on the old table. */
  const busy = useRef(false)

  useEffect(() => { const t = setInterval(() => setNow(performance.now()), 250); return () => clearInterval(t) }, [])
  useEffect(() => { if (!banner) return; const t = setTimeout(() => setBanner(null), 2200); return () => clearTimeout(t) }, [banner])

  const say = (text: string, good: boolean) => { const id = ++ids.current; setFloat({ id, text, good }); setTimeout(() => setFloat(f => (f?.id === id ? null : f)), 900) }
  const penalty = run.hints * HINT_MS
  const elapsed = (startedAt === null ? 0 : now - startedAt) + penalty

  const press = useCallback((slot: number) => {
    const r = runRef.current
    if (finished.current || busy.current) return
    const t = tap(r, slot)
    if (t.kind === 'none') return
    const t0 = startedAt ?? performance.now()
    if (startedAt === null) setStartedAt(t0)
    sfx.tap(); buzz(10)
    if (t.kind === 'unpick') {
      if (r.combo > 0) { sfx.bump(); react('oops'); say('combo lost', false); if (shake.current) animateShake(shake.current, { x: [0, -8, 8, -5, 5, 0] }, { duration: 0.3 }) }
      setRun(t.run); runRef.current = t.run
      return
    }
    // Each wedge of the new card lands with its own note: a pop where a pair cancels, a blip where a colour turns odd.
    coloursOf(r.table[slot]!, k).forEach((c, j) => setTimeout(() => (t.cancelled.includes(c) ? sfx.cancel(c) : sfx.odd(c)), 70 + j * 30))
    if (t.cancelled.length) {
      const fresh = t.cancelled.map(c => ({ id: ++ids.current, c }))
      setTimeout(() => setPops(p => [...p, ...fresh]), 120)
      setTimeout(() => setPops(p => p.filter(x => !fresh.includes(x))), 600)
    }
    if (t.kind === 'pick') { setRun(t.run); runRef.current = t.run; return }

    // A group: show the prism clear for a beat, then take the cards and deal new ones.
    const picked = { ...r, sel: [...r.sel, slot] }
    setRun(picked); runRef.current = picked
    busy.current = true
    if (isOver(t.run)) finished.current = true
    setTimeout(() => {
      busy.current = false
      const c = t.run.combo, size = t.cleared.length
      sfx.correct(c); buzz(30)
      if (c % 3 === 0) { setTimeout(() => sfx.combo(), 120); react('cheer'); blast(0.35) } else react(size >= 4 ? 'impressed' : 'correct')
      say(size >= 4 ? `${size} cards!` : c >= 2 ? `×${c}` : 'Group!', true)
      if (big.current) animateBig(big.current, { rotate: [0, 360], scale: [1, 1.12, 1] }, { duration: 0.55, ease: 'easeOut' })
      const dealt = t.cleared.filter(s => t.run.table[s] !== null).length
      if (dealt) setTimeout(() => sfx.slide(dealt), 220)
      if (t.deckEmptied) setTimeout(() => { sfx.allLeft(); react('aha'); setBanner('Deck empty! Everything left is one group.') }, 380)
      setRun(t.run); runRef.current = t.run
      if (isOver(t.run)) {
        const ms = performance.now() - t0 + t.run.hints * HINT_MS
        setTimeout(() => {
          const newBest = setBest(bestKey(t.run.level), Math.round(ms), true)
          const reward = completeOther('dots', {
            correct: 1, attempted: 1, durationMs: ms, score: t.run.groups, xp: xpForClear(t.run.level, t.run.hints),
            bestCombo: t.run.best, tag: bestKey(t.run.level), helped: t.run.hints > 0,
          })
          onDone({ ms, reward, newBest, run: t.run })
        }, 700)
      }
    }, 300)
  }, [startedAt, k, react, shake, animateShake, big, animateBig, onDone])

  const hint = useCallback(() => {
    const r = runRef.current
    if (busy.current) return
    const next = nextHint(r)
    if (next === r) return
    sfx.aim(); react('encourage'); say(`+${HINT_MS / 1000}s`, false)
    setRun(next); runRef.current = next
  }, [react])

  // Keyboard: 1–7 pick the cards in reading order, H asks for a hint.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const i = Number(e.key)
      if (Number.isInteger(i) && i >= 1 && i <= n) press(i - 1)
      else if (e.key.toLowerCase() === 'h') hint()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press, hint, n])

  const x = run.sel.reduce((a, s) => a ^ run.table[s]!, 0)
  const h = hintFor(run.table, k)
  const ruledOut = run.step >= 2 ? h.ruledOut : -1
  const glow = run.step >= 3 && !run.sel.includes(h.start) ? h.start : -1
  const hintText = run.step === 1 ? (h.lonely ? 'A colour on just ONE card can never pair up. That card is out.' : h.paired ? 'A colour on exactly two cards? Take both, or neither.' : 'Pick any card, then cancel its colours one by one.')
    : run.step === 2 ? (h.ruledOut >= 0 ? "The faded card can't be in any group." : 'Every card is in some group here. Start anywhere!')
    : run.step === 3 ? 'The glowing card is in a group. Build from it.' : null
  const deckSize = 2 ** k - 1
  const left = run.deck.length + run.table.filter(c => c !== null).length
  const slots = Array.from({ length: n }, (_, i) => i)
  const rows = ROWS[n].reduce<number[][]>((acc, len) => { const s = acc.flat().length; acc.push(slots.slice(s, s + len)); return acc }, [])

  return (
    <div className="mx-auto max-w-md select-none">
      <div className="mb-3 flex items-center gap-2">
        <button type="button" onClick={onQuit} aria-label="Quit" className="grid size-10 place-items-center rounded-full bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={18} /></button>
        <span className="num rounded-full bg-card px-3.5 py-1.5 text-lg font-bold shadow-[0_3px_0_var(--color-side)]" aria-label="Time">{clock(elapsed)}</span>
        <AnimatePresence>
          {run.combo >= 2 && <motion.span key={run.combo} initial={{ scale: 0.3, rotate: -15 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 600, damping: 14 }} className="flex items-center gap-1 rounded-full bg-orange px-3 py-1.5 font-display text-lg font-bold text-deep shadow-[0_3px_0_#d6702e]">
            <Icon name="flame" size={18} />×{run.combo}</motion.span>}
        </AnimatePresence>
        <div className="ml-auto flex items-center gap-2">
          <motion.button type="button" whileTap={{ y: 3 }} onClick={hint} disabled={run.step === 3} aria-label="Hint (adds 5 seconds)"
            className="grid size-11 place-items-center rounded-full bg-sun text-deep shadow-[0_4px_0_#d99a00] disabled:opacity-50"><Icon name="lightbulb" size={22} /></motion.button>
          <Ring value={1 - left / deckSize} size={62} stroke={6} color={PALETTE.lime[0]} track="rgba(123,97,255,0.2)"><Mascot {...pi} size={42} /></Ring>
        </div>
      </div>

      <AnimatePresence mode="wait">
        {hintText && <motion.div key={hintText} initial={{ opacity: 0, y: -6, scale: 0.95 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0 }}
          className="relative mb-3 rounded-2xl bg-card px-4 py-2.5 text-sm font-bold text-body shadow-[0_3px_0_var(--color-side)]">
          <span className="absolute -top-1.5 right-8 size-3 rotate-45 bg-card" />{hintText}
        </motion.div>}
      </AnimatePresence>

      <div ref={shake} className="relative">
        <Board>
          <div className="relative mx-auto -mt-1 mb-2 w-fit" role="img"
            aria-label={x ? `Odd colours: ${coloursOf(x, k).map(c => DOT_NAMES[c]).join(', ')}` : run.sel.length ? 'Every colour even' : 'Prism empty'}>
            <div ref={big}><Prism k={k} mask={x} size={170} animated side={BOARD.side} /></div>
            {pops.map(p => { const [cx, cy] = wedgeCentre(k, p.c); return <span key={p.id} className="absolute" style={{ left: `${cx * 100}%`, top: `${cy * 100}%` }}><Burst color={DOT_COLOURS[p.c].face} r={40} /></span> })}
          </div>
          <p className="mb-3 text-center font-display text-lg font-bold" aria-live="polite">{run.sel.length ? (x ? 'Clear the prism' : 'Clear!') : 'Stack tiles to clear the prism'}</p>
          <div className="flex flex-col items-center gap-3">
            {rows.map((row, ri) => (
              <div key={ri} className="flex w-full justify-center gap-2.5">
                {row.map(slot => {
                  const m = run.table[slot], sel = run.sel.includes(slot)
                  return (
                    <div key={slot} className="relative w-[22%]">
                      <AnimatePresence mode="popLayout">
                        {m !== null && (
                          <motion.button key={m} type="button" onClick={() => press(slot)} aria-pressed={sel} className="relative grid w-full place-items-center"
                            aria-label={`Card ${slot + 1}: ${coloursOf(m, k).map(c => DOT_NAMES[c]).join(', ')}${slot === ruledOut ? ' (in no group)' : ''}`}
                            initial={{ y: -60, opacity: 0, scale: 0.6, rotate: -10 }}
                            animate={{ y: sel ? -12 : 0, opacity: slot === ruledOut ? 0.3 : 1, scale: sel ? 1.06 : 1, rotate: sel ? (slot % 2 ? 4 : -4) : 0 }}
                            exit={{ y: -90, opacity: 0, scale: 0.4, rotate: 20, transition: { duration: 0.25 } }}
                            transition={{ type: 'spring', stiffness: 520, damping: 22 }} whileTap={{ scale: 0.93 }}>
                            <Prism k={k} mask={m} size={78} ring={sel ? PALETTE.sun[0] : undefined} />
                            {slot === glow && <motion.span aria-hidden className="pointer-events-none absolute inset-0 rounded-full" style={{ boxShadow: `0 0 0 4px ${PALETTE.sun[0]}` }}
                              animate={{ opacity: [1, 0.1, 1] }} transition={{ repeat: Infinity, duration: 0.9 }} />}
                          </motion.button>
                        )}
                      </AnimatePresence>
                      {m === null && <div className="aspect-square w-full" />}
                    </div>
                  )
                })}
              </div>
            ))}
          </div>
        </Board>

        <div className="pointer-events-none absolute inset-x-0 top-1/3 z-10 flex justify-center">
          <AnimatePresence>
            {float && <motion.span key={float.id} initial={{ y: 10, opacity: 0, scale: 0.6 }} animate={{ y: -30, opacity: [0, 1, 1, 0], scale: 1.15 }} transition={{ duration: 0.85 }}
              className="absolute font-display text-4xl font-bold" style={{ color: float.good ? '#fff' : '#ffe1e1', textShadow: `0 3px 0 ${float.good ? PALETTE.mint[1] : PALETTE.coral[1]}` }}>{float.text}</motion.span>}
          </AnimatePresence>
        </div>
        <AnimatePresence>
          {banner && <motion.div initial={{ y: 20, opacity: 0, scale: 0.85 }} animate={{ y: 0, opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ type: 'spring', stiffness: 400, damping: 18 }}
            role="status" className="absolute inset-x-6 top-1/3 z-20 rounded-3xl bg-sun p-4 text-center font-display text-xl font-bold text-deep shadow-[0_6px_0_#d99a00]">{banner}</motion.div>}
        </AnimatePresence>
      </div>
      <p className="mt-4 text-center text-sm font-bold text-muted"><span className="num">{left}</span> cards left · {run.groups} groups</p>
    </div>
  )
}
