import { useCallback, useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useAnimationControls, useReducedMotion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import Celebrate, { blast, PopTile } from '../components/Celebrate'
import { HowToBtn, useHowTo } from '../components/HowTo'
import BossHowTo from '../components/BossHowTo'
import Mascot, { usePi } from '../components/Mascot'
import { Icon } from '../components/icons'
import { AnswerBox, BossArt, CardFace, Charge, Hearts, HpBar, Keypad, OP_TONE, type BossMood } from '../components/BossPieces'
import {
  BOSSES, BOSS_OPS, block, comboBoost, HEARTS, land, levelsFrom, matchOf, matchup, miss, newRun, nextBoss, openParry, opsFrom,
  PARRY_AT, PARRY_MS, replaceCard, startFight, strike, strikeMs, styleTag, STYLES, SYM, tick, TURNS, WINDUP_AT, xpFor,
  type BossOp, type Hit, type Run, type Style,
} from '../lib/bossBattle'
import type { Answer } from '../lib/play'
import { completeDrill } from '../lib/play'
import type { Reward } from '../lib/game'
import { getData, setBest, update } from '../lib/storage'
import { loadPref, savePref } from '../lib/onboarding'
import { buzz, sfx } from '../lib/sound'
import { useImmersive } from '../lib/immersive'

/**
 * Boss Battle (Training): climb a tower of four bosses. Pick one of three
 * cards, type its answer, and it hits the boss: faster answers hit harder,
 * the boss's weak spot ×2, its shield ½, fast answers in a row build a combo.
 * The boss strikes when its red bar fills (or, with No clock, after every
 * three answers); just before a strike a parry sum gives you a chance to
 * block it. Rules live in src/lib/bossBattle.ts; the pieces in
 * src/components/BossPieces.tsx.
 */

const STYLE_KEY = 'mathme:boss:style'
const OPS_KEY = 'mathme:boss:ops'
const STYLE_LABEL: { v: Style; label: string }[] = [{ v: 'clock', label: 'Clock' }, { v: 'calm', label: 'No clock' }]
const NOTE: Record<Style, string> = {
  clock: 'Pick a card and type its answer before the boss’s red bar fills. An easy card, or the one the boss is weak to?',
  calm: `The same cards with no clock. The boss strikes after every ${TURNS} answers, so speed only adds damage.`,
}
const SPEED_WORD = { fast2: 'Very fast!', fast: 'Fast!', plain: '' } as const
const bestKey = (s: Style, what: 'beaten' | 'dmg') => `${styleTag(s)}:${what}`

/** The operations you picked last time, kept as a comma list. */
function loadOps(): BossOp[] {
  const all = BOSS_OPS.join(',')
  return opsFrom(String(loadPref<string>(OPS_KEY, all, [all, ...subsets()])).split(',')) ?? [...BOSS_OPS]
}
function subsets(): string[] {
  const out: string[] = []
  for (let m = 1; m < 16; m++) out.push(BOSS_OPS.filter((_, i) => m & (1 << i)).join(','))
  return out
}

interface End { run: Run; ms: number; answers: Answer[] }
interface Floater { id: number; text: string; sub: string; color: string }
interface Ui { run: Run; sel: number | null; input: string; reveal: string | null; pInput: string }

function Play({ style, ops, onEnd, onQuit }: { style: Style; ops: BossOp[]; onEnd: (e: End) => void; onQuit: () => void }) {
  const timed = style === 'clock'
  const reduce = useReducedMotion()
  const [ui, setUi] = useState<Ui>(() => ({ run: newRun(levelsFrom(getData().levels)), sel: null, input: '', reveal: null, pInput: '' }))
  const latest = useRef(ui)
  latest.current = ui
  const { run } = ui
  const [paused, setPaused] = useState(false)
  const [floaters, setFloaters] = useState<Floater[]>([])
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const [hurt, setHurt] = useState(0)
  const [bossMood, setBossMood] = useState<BossMood>('idle')
  const [pi, react] = usePi(run.hearts === 1 || run.charge >= WINDUP_AT ? 'nervous' : 'focus')
  const flinch = useAnimationControls()
  const exitHow = useRef<'hit' | 'miss'>('hit')
  const lastAt = useRef(0)
  const wound = useRef(false)
  const t0 = useRef(performance.now())
  const answers = useRef<Answer[]>([])
  const ended = useRef(false)
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const boss = BOSSES[run.boss]
  const mu = matchup(run.boss, ops)
  const fighting = run.phase === 'fight' || run.phase === 'ko' || run.phase === 'lost'

  // While the fight covers the screen, the page under it stays still.
  useEffect(() => {
    if (!fighting) return
    const before = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = before }
  }, [fighting])

  // Your levels are Adaptive's levels: what you practise here moves them there too.
  useEffect(() => { update(d => { for (const o of ops) d.levels[o] = run.levels[o] }) }, [run.levels, ops])

  // The run is over: a short pause on the last blow, then the results.
  useEffect(() => {
    if ((run.phase !== 'won' && run.phase !== 'lost') || ended.current) return
    ended.current = true
    const r = run
    later(() => onEnd({ run: r, ms: performance.now() - t0.current, answers: answers.current }), r.phase === 'lost' ? 1100 : 0)
  }, [run.phase]) // eslint-disable-line react-hooks/exhaustive-deps

  // The boss's attack bar fills on a clock.
  useEffect(() => {
    if (!timed || paused || run.phase !== 'fight') return
    const t = window.setInterval(() => setUi(u => ({ ...u, run: tick(u.run, 100, ops) })), 100)
    return () => clearInterval(t)
  }, [timed, paused, run.phase, ops])
  useEffect(() => {
    if (run.phase !== 'fight') return
    if (run.charge >= WINDUP_AT && !wound.current) { wound.current = true; sfx.bossWindup(); setBossMood('wind') }
    if (run.parry) return
    if (run.charge >= 1) took(latest.current.run, latest.current)
    else if (timed && run.charge >= PARRY_AT) parryOpens()
  }, [run.charge]) // eslint-disable-line react-hooks/exhaustive-deps

  function float(text: string, sub: string, color: string) {
    const id = Date.now() + Math.random()
    setFloaters(f => [...f, { id, text, sub, color }])
    later(() => setFloaters(f => f.filter(x => x.id !== id)), 1000)
  }
  function say(text: string) {
    const id = Date.now()
    setToast({ id, text })
    later(() => setToast(t => (t?.id === id ? null : t)), 1500)
  }
  function stepToast(op: BossOp, before: number, after: number) {
    const a = Math.round(before), b = Math.round(after)
    if (b > a) say(`${SYM[op]} sums step up to level ${b}`)
    else if (b < a) say(`${SYM[op]} sums step down to level ${b}`)
  }

  /** The boss reels from a hit: a shake, a squash and a hurt face. */
  function reel() {
    flinch.start(reduce ? { opacity: [1, 0.5, 1], transition: { duration: 0.2 } } : { x: [0, 12, -8, 4, 0], scale: [1, 0.92, 1], transition: { duration: 0.3 } })
    setBossMood('hurt'); later(() => setBossMood(b => (b === 'hurt' ? (latest.current.run.charge >= WINDUP_AT ? 'wind' : 'idle') : b)), 380)
  }

  /** The sound and shake of a strike you took (the rules already took the heart). */
  function struckFx(combo: number, hearts: number) {
    wound.current = false
    sfx.bossStrike(); buzz(120); setHurt(h => h + 1); setBossMood('idle')
    react(hearts <= 0 ? 'deflated' : 'oops')
    if (combo >= 2) later(() => sfx.bossComboBreak(), 250)
    lastAt.current = performance.now()
  }

  /** The boss strikes you. */
  function took(r: Run, u: Ui) {
    const next = strike(r)
    struckFx(r.combo, next.hearts)
    setUi({ ...u, run: next, pInput: '' })
  }

  /** A beaten boss tumbles; then the next one, or the tower is cleared. */
  function knockedOut() {
    sfx.bossKo(); react('cheer'); buzz(40); setBossMood('ko')
    if (!reduce) blast(0.6)
    later(() => {
      const next = nextBoss(latest.current.run)
      if (next.phase === 'intro') sfx.levelUp()
      setUi(u => ({ ...u, run: next, sel: null, input: '', reveal: null, pInput: '' }))
    }, 1600)
  }

  function showHit(h: Hit, parried: boolean) {
    const color = parried ? '#2a9fd6' : h.match === 'weak' ? '#d99a00' : h.match === 'shield' ? '#9a85e6' : '#d64545'
    const words = parried ? ['Parried!'] : [SPEED_WORD[h.speed], h.match === 'weak' ? 'Weak spot ×2' : h.match === 'shield' ? 'Shielded ½' : '']
    float(`−${h.damage}`, [...words, h.boost > 1 ? `Combo ×${h.boost}` : ''].filter(Boolean).join(' · '), color)
    reel()
    if (h.ko) knockedOut()
  }

  /** The bar is nearly full: an easy sum replaces the cards, on its own short clock. */
  function parryOpens() {
    const u = latest.current
    const next = openParry(u.run, ops)
    const pr = next.parry
    sfx.bossParryCall(); buzz(30)
    later(() => { const x = latest.current; if (x.run.phase === 'fight' && x.run.parry === pr) parryFails(x) }, PARRY_MS)
    setUi({ ...u, run: next, sel: null, input: '', pInput: '' })
  }
  function parryFails(u: Ui) {
    const pr = u.run.parry!
    answers.current.push({ problem: pr.p, correct: false, ms: PARRY_MS, given: u.pInput, xp: 0 })
    took({ ...u.run, parry: null }, u)
  }
  function parryBlocked(u: Ui) {
    const pr = u.run.parry!
    const { run: next, hit } = block(u.run)
    answers.current.push({ problem: pr.p, correct: true, ms: performance.now() - lastAt.current, given: String(pr.p.answer), xp: 0 })
    sfx.bossParry(); buzz(50); react('impressed')
    if (next.combo >= 2) later(() => sfx.bossCombo(next.combo), 120)
    wound.current = false
    lastAt.current = performance.now()
    setUi({ ...u, run: next, pInput: '' })
    showHit(hit, true)
  }

  function fight() {
    wound.current = false
    lastAt.current = performance.now()
    setBossMood('idle')
    setUi(u => ({ ...u, run: startFight(u.run, ops), sel: null, input: '', reveal: null, pInput: '' }))
  }

  /** A right answer: damage from speed and the boss's matchup, then the staircase steps that operation. */
  function right(u: Ui, i: number) {
    const c = u.run.hand[i]
    const ms = performance.now() - lastAt.current
    const { run: next, hit } = land(u.run, i, ms, ops, style)
    answers.current.push({ problem: c.p, correct: true, ms, given: String(c.p.answer), xp: next.xp - u.run.xp })
    if (hit.boost > 1 && next.combo > u.run.combo) later(() => sfx.bossCombo(next.combo), 110)
    stepToast(c.op, u.run.levels[c.op], next.levels[c.op])
    exitHow.current = 'hit'
    lastAt.current = performance.now()
    if (hit.match === 'shield') sfx.bossClank(); else if (hit.match === 'weak') sfx.bossWeak(); else sfx.bossHit(hit.speed)
    buzz(hit.match === 'weak' ? 40 : 20)
    react(hit.match === 'weak' || hit.speed === 'fast2' ? 'impressed' : 'correct')
    setUi({ ...u, run: next, sel: null, input: '' })
    showHit(hit, false)
    if (next.hearts < u.run.hearts) later(() => struckFx(0, next.hearts), 300) // no clock: the boss's turn came round
  }

  /** A wrong answer: no damage, the answer shows, the boss gets a head start. */
  function wrong(u: Ui) {
    if (u.sel === null) return
    const sel = u.sel, c = u.run.hand[sel]
    const ms = performance.now() - lastAt.current
    const next = miss(u.run, sel, ms, style)
    answers.current.push({ problem: c.p, correct: false, ms, given: u.input, xp: 0 })
    stepToast(c.op, u.run.levels[c.op], next.levels[c.op])
    sfx.wrong(); buzz(60); react('oops')
    if (u.run.combo >= 2) later(() => sfx.bossComboBreak(), 150)
    if (next.hearts < u.run.hearts) later(() => struckFx(0, next.hearts), 300)
    setUi({ ...u, run: next, reveal: `${c.p.text} = ${c.p.answer}`, input: '' })
    later(() => {
      exitHow.current = 'miss'
      lastAt.current = performance.now()
      setUi(x => (x.run.phase === 'fight' ? { ...x, reveal: null, sel: null, run: replaceCard(x.run, sel, ops) } : { ...x, reveal: null }))
    }, 1000)
  }

  function choose(i: number) {
    const u = latest.current
    if (u.run.phase !== 'fight' || u.reveal || u.run.parry) return
    sfx.tap()
    setUi({ ...u, sel: i, input: '' })
  }

  function key(k: string) {
    const u = latest.current
    if (u.run.phase !== 'fight') return
    if (u.run.parry) {
      if (k === 'del') { setUi({ ...u, pInput: u.pInput.slice(0, -1) }); return }
      if (k === 'ok') { if (u.pInput) parryFails(u); return }
      const v = (u.pInput + k).slice(0, 7)
      if (Number(v) === u.run.parry.p.answer) parryBlocked({ ...u, pInput: v })
      else setUi({ ...u, pInput: v })
      return
    }
    if (u.sel === null || u.reveal) return
    if (k === 'del') { setUi({ ...u, input: u.input.slice(0, -1) }); return }
    if (k === 'ok') { if (u.input) wrong(u); return }
    const v = (u.input + k).slice(0, 7)
    if (Number(v) === u.run.hand[u.sel].p.answer) right({ ...u, input: v }, u.sel)
    else setUi({ ...u, input: v })
  }

  // Keyboard: digits, Backspace, Enter checks; ← → move between cards.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      const u = latest.current
      if (u.run.phase === 'intro') { if (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement)) fight(); else return }
      else if (/^\d$/.test(e.key)) key(e.key)
      else if (e.key === 'Backspace') key('del')
      else if (e.key === 'Enter') key('ok')
      else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        const n = u.run.hand.length, d = e.key === 'ArrowRight' ? 1 : -1
        if (!n) return
        choose(u.sel === null ? (d > 0 ? 0 : n - 1) : (u.sel + d + n) % n)
      } else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const quit = () => { timers.current.forEach(clearTimeout); timers.current = []; sfx.tap(); onQuit() }

  // ---- a boss's intro: who it is, and what it's weak to ----
  if (run.phase === 'intro') {
    return (
      <div className="mx-auto max-w-md">
        <div className="mb-3 flex items-center gap-2">
          <button type="button" onClick={quit} aria-label="Quit" className="grid size-10 place-items-center rounded-2xl bg-card text-muted shadow-[0_3px_0_var(--color-side)]"><Icon name="x" size={20} /></button>
          <Hearts n={HEARTS} hurt={0} />
          <span className="ml-auto rounded-full bg-violet px-3 py-1.5 text-sm font-extrabold text-white">{style === 'clock' ? 'Clock' : 'No clock'}</span>
        </div>
        <Card className="text-center">
          <div className="text-[11px] font-extrabold tracking-widest text-muted">BOSS {run.boss + 1} OF {BOSSES.length}</div>
          <motion.div key={run.boss} initial={reduce ? false : { scale: 0.4, y: 30, opacity: 0 }} animate={{ scale: 1, y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 380, damping: 16 }} className="mx-auto w-fit">
            <BossArt shape={boss.shape} tone={boss.tone} mood="idle" size={140} />
          </motion.div>
          <div className="font-display text-3xl font-bold">{boss.name}</div>
          <div className="font-semibold text-muted">{boss.line} {boss.hp} health.</div>
          <div className="mt-4 grid gap-2 text-left">
            <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
              <span className="rounded-full bg-sun px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#d99a00]">×2</span>
              <span className="font-semibold"><b>Weak to {SYM[mu.weak]}.</b> {SYM[mu.weak]} cards hit twice as hard.</span>
            </div>
            {mu.shield && (
              <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
                <span className="rounded-full bg-lilac px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#9a85e6]">½</span>
                <span className="font-semibold"><b>Shielded against {SYM[mu.shield]}.</b> {SYM[mu.shield]} cards hit half as hard.</span>
              </div>
            )}
            <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
              <span className="text-coral"><Icon name="heart" size={26} fill="currentColor" weight={0} /></span>
              <span className="font-semibold">{timed ? `It strikes about every ${Math.round(strikeMs(run.boss, ops, run.levels) / 1000)} seconds, when its red bar fills.` : `It strikes after every ${TURNS} answers.`} You have {HEARTS} hearts.</span>
            </div>
            {timed && (
              <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
                <span className="rounded-full bg-sky px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#2a9fd6]">Parry</span>
                <span className="font-semibold">Just before it strikes, a quick sum appears. <b>Answer it in time</b> to block the hit and strike back.</span>
              </div>
            )}
            <div className="flex items-center gap-3 rounded-2xl bg-soft p-3">
              <span className="rounded-full bg-orange px-2.5 py-1 font-display font-bold text-deep shadow-[0_2px_0_#d6702e]">Combo</span>
              <span className="font-semibold"><b>Fast answers in a row</b> multiply your damage, up to ×2. A miss or a strike ends the combo.</span>
            </div>
          </div>
          <Btn tone="coral" className="mt-4 w-full" onClick={fight} autoFocus>Fight!</Btn>
        </Card>
      </div>
    )
  }

  // ---- the fight ----
  const picked = ui.sel !== null ? run.hand[ui.sel] : null
  const hint = run.phase !== 'fight' ? '' : run.parry ? 'Parry! Answer to block' : ui.reveal ? 'Missed: no damage' : picked ? 'Type the answer' : 'Pick a card to attack with'

  return (
    // The fight takes the whole screen, as one column that never scrolls: the boss grows and
    // shrinks with the space left, and the cards, answer and keypad keep their size.
    <div className="fixed inset-0 z-40 flex justify-center bg-bg">
      <div className="relative flex h-dvh w-full max-w-md select-none flex-col gap-2 px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-[max(0.5rem,env(safe-area-inset-top))]">
        <div className="flex shrink-0 items-center gap-2">
          <button type="button" aria-label="Quit" onClick={quit}
            className="grid size-9 place-items-center rounded-xl border-2 border-line bg-card text-muted shadow-[0_3px_0_var(--color-side)]">
            <Icon name="x" size={20} />
          </button>
          <Hearts n={run.hearts} hurt={hurt} />
          <Mascot {...pi} size={34} />
          <div className="min-w-0 flex-1 truncate text-right text-sm font-bold text-muted">{hint}</div>
          {timed && (
            <button type="button" aria-label={paused ? 'Resume the clock' : 'Pause the clock'} aria-pressed={paused} disabled={!!run.parry} onClick={() => setPaused(v => !v)}
              className={`grid size-9 place-items-center rounded-xl border-2 shadow-[0_3px_0_var(--color-side)] ${paused ? 'border-sky bg-sky text-deep' : 'border-line bg-card text-muted'}`}>
              <Icon name={paused ? 'skip' : 'clock'} size={20} />
            </button>
          )}
        </div>

        <Card className="relative flex min-h-0 flex-1 flex-col !p-3 short:!p-2">
          <div className="flex shrink-0 items-center gap-2">
            <span className="font-display text-lg font-bold">{boss.name}</span>
            <div className="flex-1"><HpBar hp={run.hp} max={boss.hp} /></div>
            <span className="num w-16 text-right font-display font-bold">{run.hp}/{boss.hp}</span>
          </div>
          <div className="relative flex min-h-0 flex-1 items-center justify-center py-1">
            <AnimatePresence>
              {run.combo >= 2 && (
                <motion.div key="combo" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={reduce ? { opacity: 0 } : { y: 24, rotate: -12, opacity: 0 }}
                  className="absolute left-0 top-1 z-10" aria-label={`Combo ${run.combo}, damage times ${comboBoost(run.combo)}`}>
                  <motion.div key={run.combo} initial={reduce ? false : { scale: 1.35 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 14 }}
                    className="rounded-2xl bg-orange px-2.5 py-1 text-center font-display font-bold leading-tight text-deep shadow-[0_3px_0_#d6702e]">
                    <div className="text-[10px] tracking-widest">COMBO {run.combo}</div>
                    <div className="num text-lg">×{comboBoost(run.combo)}</div>
                  </motion.div>
                </motion.div>
              )}
            </AnimatePresence>
            <motion.div animate={flinch} className="aspect-square h-full max-h-36">
              <motion.div className="size-full" animate={bossMood === 'wind' && !reduce ? { scale: [1, 1.06, 1] } : bossMood === 'ko' && !reduce ? { scaleY: 0.3, y: 40, opacity: 0 } : { scale: 1 }}
                transition={bossMood === 'ko' ? { duration: 0.6, delay: 0.3 } : { duration: 0.5, repeat: bossMood === 'wind' ? Infinity : 0 }}>
                <BossArt shape={boss.shape} tone={boss.tone} mood={bossMood} size="100%" />
              </motion.div>
            </motion.div>
            <div className="pointer-events-none absolute inset-x-0 top-2" aria-live="polite">
              <AnimatePresence>
                {floaters.map(f => (
                  <motion.div key={f.id} initial={{ y: 20, opacity: 0, scale: 0.5 }} animate={{ y: -10, opacity: [0, 1, 1, 0], scale: 1.15 }} exit={{ opacity: 0 }}
                    transition={{ duration: 0.95, ease: 'easeOut' }} className="absolute inset-x-0 text-center">
                    <div className="num font-display text-4xl font-bold" style={{ color: f.color, WebkitTextStroke: '1.5px white' }}>{f.text}</div>
                    {f.sub && <div className="font-display text-sm font-bold" style={{ color: f.color }}>{f.sub}</div>}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
            {run.phase === 'ko' && <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="absolute inset-0 grid place-items-center font-display text-4xl font-bold text-mint-d">Beaten!</motion.div>}
          </div>
          <div className="flex shrink-0 flex-wrap justify-center gap-1.5 text-xs font-extrabold tiny:hidden">
            <span className="rounded-full bg-[light-dark(#fff3d1,#3a2d0d)] px-2.5 py-1 text-[light-dark(#8a5a00,#ffd36b)]">Weak to {SYM[mu.weak]} · ×2</span>
            {mu.shield && <span className="rounded-full bg-soft px-2.5 py-1 text-muted">Shielded against {SYM[mu.shield]} · ½</span>}
          </div>
          <div className="mt-2 shrink-0"><Charge charge={run.charge} turns={timed ? undefined : run.turns} /></div>
        </Card>

        <div className="relative shrink-0 pt-2">
          <div className={`grid grid-cols-3 gap-2 transition-opacity ${run.parry ? 'pointer-events-none opacity-20' : ''}`}>
            <AnimatePresence mode="popLayout" custom={exitHow.current}>
              {run.hand.map((c, i) => (
                <motion.button key={c.id} type="button" layout custom={exitHow.current} onClick={() => choose(i)} aria-pressed={ui.sel === i} aria-label={c.p.text}
                  initial={reduce ? { opacity: 0 } : { y: 40, opacity: 0, scale: 0.8 }} animate={{ y: ui.sel === i ? -6 : 0, opacity: 1, scale: 1 }}
                  exit="gone" variants={{ gone: (how: 'hit' | 'miss') => (how === 'hit' ? { y: -240, scale: 0.4, rotate: 18, opacity: 0, transition: { duration: 0.28 } } : { y: 50, rotate: -8, opacity: 0, transition: { duration: 0.25 } }) }}
                  transition={{ type: 'spring', stiffness: 500, damping: 26 }} className="text-left">
                  <CardFace op={c.op} text={c.p.text} lv={c.lv} match={matchOf(c.op, mu)} picked={ui.sel === i} />
                </motion.button>
              ))}
            </AnimatePresence>
          </div>
          <AnimatePresence>
            {run.parry && (
              <motion.div key={run.parry.p.text + run.parries + run.hearts} role="alert" initial={reduce ? { opacity: 0 } : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={reduce ? { opacity: 0 } : { scale: 1.25, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 520, damping: 18 }}
                className="absolute inset-x-4 bottom-0 top-2 flex flex-col items-center justify-center rounded-2xl border-[3px] border-sky-d bg-card shadow-[0_5px_0_var(--color-sky-d)]">
                <div className="text-[11px] font-extrabold tracking-widest text-sky-d">PARRY! BLOCK THE STRIKE</div>
                <div className="num font-display text-[clamp(22px,6.5vw,32px)] font-bold leading-tight">{run.parry.p.text}</div>
                <div className="mt-1 h-2 w-3/4 overflow-hidden rounded-full bg-soft">
                  <motion.div className="h-full rounded-full bg-sky-d" initial={{ width: '100%' }} animate={{ width: '0%' }} transition={{ duration: PARRY_MS / 1000, ease: 'linear' }} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className="h-4 shrink-0 text-center text-xs font-bold leading-4 text-muted">
          <AnimatePresence mode="wait">
            {toast
              ? <motion.span key={toast.id} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="text-violet-d">{toast.text}</motion.span>
              : <motion.span key="legend" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>Fast ×1.5 · very fast ×2 · weak spot ×2 · shield ½</motion.span>}
          </AnimatePresence>
        </div>

        <div className="shrink-0"><AnswerBox value={run.parry ? ui.pInput : ui.input} reveal={ui.reveal} active={!!picked || !!run.parry} /></div>
        <div className="shrink-0"><Keypad onKey={key} disabled={(!picked && !run.parry) || !!ui.reveal || run.phase !== 'fight'} /></div>
        <p className="hidden shrink-0 text-center text-xs font-bold text-muted sm:block">← → pick a card · right answers hit instantly · Enter checks a wrong one</p>
      </div>
    </div>
  )
}

export default function BossBattle() {
  const help = useHowTo('boss')
  const [style, setStyleState] = useState<Style>(() => loadPref<Style>(STYLE_KEY, 'clock', STYLES))
  const [ops, setOpsState] = useState<BossOp[]>(loadOps)
  const [phase, setPhase] = useState<'setup' | 'play' | 'done'>('setup')
  const [runKey, setRunKey] = useState(0)
  const [out, setOut] = useState<{ end: End; reward: Reward; record: boolean } | null>(null)
  useImmersive(phase !== 'setup')

  const setStyle = (s: Style) => { setStyleState(s); savePref(STYLE_KEY, s) }
  const toggle = (o: BossOp) => {
    const next = ops.includes(o) ? ops.filter(x => x !== o) : [...ops, o]
    const ok = opsFrom(next)
    if (!ok) return
    setOpsState(ok); savePref(OPS_KEY, ok.join(','))
  }
  const start = () => { setRunKey(k => k + 1); setPhase('play') }
  const end = useCallback((e: End) => {
    const r = e.run
    const record = setBest(bestKey(style, 'beaten'), r.beaten)
    setBest(bestKey(style, 'dmg'), r.dmg)
    const reward = completeDrill('boss', { answers: e.answers, durationMs: Math.round(e.ms), bestCombo: r.bestCombo, xp: xpFor(r) }, { score: r.dmg, tag: styleTag(style) })
    setOut({ end: e, reward, record: record && r.beaten > 0 })
    setPhase('done')
  }, [style])

  if (phase === 'play') return <Play key={runKey} style={style} ops={ops} onEnd={end} onQuit={() => setPhase('setup')} />

  if (phase === 'done' && out) {
    const r = out.end.run
    const won = r.phase === 'won'
    const answered = r.hits + r.misses
    return (
      <Celebrate reward={out.reward} mood={won ? 'party' : r.beaten > 0 ? 'cheer' : 'encourage'} party={won}
        kicker={won ? 'TOWER CLEARED' : out.record ? 'NEW BEST!' : `${BOSSES[r.boss].name.toUpperCase()} WON THIS ONE`}
        headline={won ? 'Every boss beaten!' : `${r.beaten} of ${BOSSES.length} bosses`} sub={style === 'clock' ? 'Clock' : 'No clock'}
        onAgain={start} againLabel="Play again"
        tiles={<>
          <PopTile label="DAMAGE" tone="pink">{r.dmg}</PopTile>
          <PopTile label="BEST COMBO" tone="orange">{r.bestCombo}</PopTile>
          <PopTile label="RIGHT" tone="sky">{answered ? `${Math.round((r.hits / answered) * 100)}%` : '–'}</PopTile>
        </>}>
        <Card>
          <div className="flex flex-wrap gap-x-4 gap-y-1 font-bold text-body">
            <span>Best hit: <b className="num">{r.best}</b></span>
            {style === 'clock' && <span>Parries: <b className="num">{r.parries}</b></span>}
          </div>
          <div className="mt-3 text-[11px] font-extrabold tracking-widest text-muted">YOUR LEVELS NOW</div>
          <div className="mt-1 flex flex-wrap gap-2">
            {ops.map(o => <span key={o} className="num rounded-full bg-soft px-3 py-1 font-display font-bold">{SYM[o]} level {Math.round(r.levels[o])}</span>)}
          </div>
          <p className="mt-2 text-sm font-semibold text-muted">The same staircase as Adaptive, and the same levels: sums you answer quickly step up, misses step down.</p>
        </Card>
      </Celebrate>
    )
  }

  const best = getData().best
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Boss Battle" sub="Answer sums to hit the boss before it hits you." action={<HowToBtn onClick={help.show} />} />
      <div className="mb-2 flex justify-center"><Segmented value={style} onChange={setStyle} options={STYLE_LABEL} /></div>
      <p className="mb-3 text-center text-sm font-semibold text-muted">{NOTE[style]}</p>
      <div className="mb-1 flex flex-wrap items-center justify-center gap-2">
        {BOSS_OPS.map(o => <Chip key={o} on={ops.includes(o)} tone={OP_TONE[o]} onClick={() => toggle(o)}>{SYM[o]}</Chip>)}
      </div>
      <p className="mb-4 text-center text-xs font-bold text-muted">Pick at least two. Your levels come from Adaptive.</p>
      <Card className="flex items-center gap-3">
        <BossArt shape="blob" tone="lime" mood="idle" size={64} />
        <div className="flex-1">
          <div className="font-display text-lg font-bold">A tower of {BOSSES.length} bosses</div>
          <p className="text-sm font-semibold text-body">Each one is weak to one kind of sum and shielded against another. You have {HEARTS} hearts per boss.</p>
        </div>
      </Card>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Most bosses: {best[bestKey(style, 'beaten')] ?? '—'}</span>
        <span className="num rounded-full bg-card px-3 py-1 text-sm font-extrabold text-muted shadow-[0_3px_0_var(--color-side)]">Best damage: {best[bestKey(style, 'dmg')] ?? '—'}</span>
      </div>
      <Btn tone="violet" onClick={start} className="mt-5 w-full py-4 text-2xl" autoFocus>START</Btn>
      <AnimatePresence>{help.open && <BossHowTo onClose={help.close} />}</AnimatePresence>
    </div>
  )
}
