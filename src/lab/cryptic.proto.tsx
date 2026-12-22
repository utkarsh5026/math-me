import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Btn, Card, PageTitle, PALETTE, Segmented } from '../components/ui'
import { blast } from '../components/Celebrate'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Cryptic clues prototype (ROADMAP word games, row 10). Nothing is saved, no XP.
 *
 * A cryptic clue is a tiny program: one end of it means the answer, and the
 * rest is wordplay (a signal word plus the letters it works on). You tap the
 * parts in order: the meaning, the signal, the letters. Then you run the
 * wordplay yourself: mix the letters, find the word hiding across the gap, or
 * flip them. The answer has to fit both halves.
 *
 * Three hand-written clues, one per kind, each checked below (the anagram
 * really is one, the hidden word really is there, the reversal really reads
 * back). The real mode moves that check into src/lib/cryptic.ts with tests.
 *
 * Three looks: Highlighter (pens on a paper strip), Machine (the clue as a
 * program: meaning slot, signal machine, letters in) and Case file (Pi stamps
 * each part like evidence).
 */

type Role = 'mean' | 'sign' | 'fod' | 'link'
type Kind = 'mix' | 'hide' | 'flip'
interface Clue { id: Kind; words: string[]; roles: Role[]; answer: string; near?: string[] }

const CLUES: Record<Kind, Clue> = {
  mix: { id: 'mix', words: ['Notes', 'played', 'on', 'rock'], roles: ['fod', 'sign', 'link', 'mean'], answer: 'STONE', near: ['ONSET', 'TONES'] },
  hide: { id: 'hide', words: ['Gem', 'hidden', 'in', 'hippo', 'palace'], roles: ['mean', 'sign', 'sign', 'fod', 'fod'], answer: 'OPAL' },
  flip: { id: 'flip', words: ['Pots', 'turned', 'over', 'to', 'halt'], roles: ['fod', 'sign', 'sign', 'link', 'mean'], answer: 'STOP' },
}
const KIND_LABEL: Record<Kind, string> = { mix: 'Mix', hide: 'Hidden', flip: 'Flip' }
const ROLE_TONE = { mean: 'sun', sign: 'pink', fod: 'mint' } as const
const ROLE_NAME = { mean: 'Meaning', sign: 'Signal', fod: 'Letters' } as const

// ---------- the clue check (moves to src/lib/cryptic.ts with tests) ----------

const part = (c: Clue, r: Role) => c.words.filter((_, i) => c.roles[i] === r)
const letters = (ws: string[]) => ws.join('').toUpperCase().replace(/[^A-Z]/g, '')
const sorted = (s: string) => [...s].sort().join('')
/** True when the wordplay really makes the answer. */
function checks(c: Clue) {
  const f = letters(part(c, 'fod'))
  if (c.id === 'mix') return f !== c.answer && sorted(f) === sorted(c.answer)
  if (c.id === 'flip') return [...f].reverse().join('') === c.answer
  return f.includes(c.answer) && !part(c, 'fod').some(w => w.toUpperCase() === c.answer)
}
const ALL_OK = Object.values(CLUES).every(checks)

// ---------- proposed new sounds (move into sfx when built) ----------

let ctx: AudioContext | null = null
function note(f: number, start: number, dur: number, type: OscillatorType, vol: number, to?: number) {
  if (!getData().sound) return
  const c = (ctx ??= new AudioContext()), o = c.createOscillator(), g = c.createGain()
  o.type = type; o.frequency.setValueAtTime(f, c.currentTime + start)
  if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
  g.gain.setValueAtTime(0.0001, c.currentTime + start)
  g.gain.exponentialRampToValueAtTime(vol, c.currentTime + start + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + start + dur)
  o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
}
const SOUNDS = {
  /** Highlighter: a pen swipe, a quick squeaky rise. Pitch climbs with each part marked. */
  pen: (k: number) => { const f = 1400 * 2 ** (k * 3 / 12); note(f, 0, 0.09, 'sine', 0.06, f * 1.6); note(f * 2, 0.03, 0.05, 'triangle', 0.02) },
  /** Machine: a part clanks into its slot. */
  clank: (k: number) => { note(180 + k * 40, 0, 0.08, 'square', 0.05, 120); note(1200 + k * 200, 0.02, 0.06, 'triangle', 0.06) },
  /** Machine: the wordplay runs, a rising whirr ending in a ding. */
  run: () => { note(140, 0, 0.45, 'sawtooth', 0.025, 520); note(1568, 0.48, 0.5, 'sine', 0.09); note(2349, 0.48, 0.3, 'sine', 0.04) },
  /** Case file: a rubber stamp lands. */
  stamp: (k: number) => { note(150, 0, 0.12, 'sine', 0.16, 80); note(2400 - k * 300, 0, 0.03, 'square', 0.025) },
  /** Case file: a typewriter key for each answer letter. */
  key: (i: number) => { note(2000 + (i % 3) * 120, 0, 0.025, 'square', 0.03); note(220, 0.01, 0.03, 'sine', 0.06) },
}
type Look = 'pen' | 'machine' | 'case'

// ---------- one game, shared by the three looks ----------

type Phase = 'mean' | 'sign' | 'fod' | 'build' | 'done'
const NEXT: Record<Phase, Phase> = { mean: 'sign', sign: 'fod', fod: 'build', build: 'done', done: 'done' }
const ASK: Record<Exclude<Phase, 'build' | 'done'>, string> = {
  mean: 'Tap the meaning. It sits at one end.',
  sign: 'Now the signal: the word that says what to do.',
  fod: 'Now the letters it works on.',
}

function useClue(c: Clue, look: Look) {
  const reduce = !!useReducedMotion()
  const [phase, setPhase] = useState<Phase>('mean')
  const [miss, setMiss] = useState(0)
  const [hint, setHint] = useState(false)
  const [built, setBuilt] = useState<number[]>([])
  const [flipped, setFlipped] = useState(false)
  const [shake, setShake] = useState({ at: -1, n: 0 })
  const [msg, setMsg] = useState(ASK.mean)
  const [pi, react] = usePi('think')
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, reduce ? 0 : ms)) }
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const fod = letters(part(c, 'fod'))
  const meaning = part(c, 'mean').join(' ').toLowerCase()
  const marked = (r: Role) => r !== 'link' && (['mean', 'sign', 'fod'] as Role[]).indexOf(r) < (['mean', 'sign', 'fod', 'build', 'done'] as Phase[]).indexOf(phase)
  const stars = miss === 0 && !hint ? 3 : miss <= 2 ? 2 : 1

  const wrong = (at: number, text: string) => { sfx.wrong(); buzz(40); setShake(s => ({ at, n: s.n + 1 })); setMiss(m => m + 1); setMsg(text); react('oops') }
  const buildMsg = () => c.id === 'mix' ? `Mix the letters into a word that means “${meaning}”.` : c.id === 'hide' ? `A ${c.answer.length}-letter word hides across the gap. Tap where it starts.` : 'Flip the letters.'
  const win = () => {
    setPhase('done'); setMsg('Solved!'); react('party'); buzz(30)
    if (look === 'case') [...c.answer].forEach((_, i) => later(() => SOUNDS.key(i), 120 * i))
    later(() => { sfx.win(); blast(0.7) }, look === 'case' ? 120 * c.answer.length + 80 : 120)
  }

  const tapWord = (i: number) => {
    if (phase === 'build' || phase === 'done') return
    const r = c.roles[i]
    if (r !== phase) {
      if (marked(r)) return
      wrong(i, r === 'link' ? 'That word is just glue between the parts.' : phase === 'mean' ? 'Not that one. The meaning is a plain word or two at one end.' : phase === 'sign' ? 'Those are the letters. Which word says what to do with them?' : 'That one is the signal. Which letters does it work on?')
      return
    }
    const k = ['mean', 'sign', 'fod'].indexOf(r)
    if (look === 'pen') SOUNDS.pen(k); else if (look === 'machine') SOUNDS.clank(k); else SOUNDS.stamp(k)
    react('correct')
    const nx = NEXT[phase]; setPhase(nx)
    setMsg(nx === 'build' ? buildMsg() : r === 'sign' ? `${KIND_LABEL[c.id]}! ${ASK.fod}` : ASK[nx as 'sign' | 'fod'])
  }

  /** Mix: tap a letter tile to add it to the answer. */
  const tapTile = (i: number) => {
    if (phase !== 'build' || c.id !== 'mix' || built.includes(i)) return
    const next = [...built, i]; sfx.plink(next.length); setBuilt(next)
    if (next.length < c.answer.length) return
    const w = next.map(j => fod[j]).join('')
    if (w === c.answer) { if (look === 'machine') SOUNDS.run(); later(win, look === 'machine' ? 500 : 0); return }
    later(() => { setBuilt([]); wrong(-2, c.near?.includes(w) ? `${w} is a word, but does it mean “${meaning}”?` : `${w} isn't a word.`) }, 250)
  }
  const unTile = () => { if (phase === 'build' && built.length) { sfx.retract(); setBuilt(b => b.slice(0, -1)) } }
  /** Hidden: tap where the hidden word starts. */
  const tapStart = (i: number) => {
    if (phase !== 'build' || c.id !== 'hide') return
    if (fod.slice(i, i + c.answer.length) === c.answer) { setBuilt(Array.from({ length: c.answer.length }, (_, k) => i + k)); if (look === 'machine') SOUNDS.run(); later(win, look === 'machine' ? 500 : 250); return }
    wrong(-3 - i, `${fod.slice(i, i + c.answer.length).padEnd(c.answer.length, '·')} doesn't mean “${meaning}”.`)
  }
  const flip = () => { if (phase !== 'build' || c.id !== 'flip') return; setFlipped(true); sfx.swish(true); if (look === 'machine') SOUNDS.run(); later(win, 600) }
  const useHint = () => { if (phase === 'build' || phase === 'done') return; setHint(true); sfx.tap() }

  return { c, phase, miss, hint, built, flipped, shake, msg, pi, fod, stars, reduce, meaning, marked, tapWord, tapTile, unTile, tapStart, flip, useHint }
}
type G = ReturnType<typeof useClue>
const enumOf = (c: Clue) => `(${c.answer.length})`
const isHinted = (g: G, i: number) => g.hint && g.c.roles[i] === g.phase

/** The answer boxes, as letters the player has built so far. */
function answerNow(g: G): (string | null)[] {
  const n = g.c.answer.length
  if (g.phase === 'done') return [...g.c.answer]
  if (g.c.id === 'mix') return Array.from({ length: n }, (_, k) => (g.built[k] !== undefined ? g.fod[g.built[k]] : null))
  return Array(n).fill(null)
}

/** The play controls under the clue in every look: letter tiles, hidden strip or flip. */
function Wordplay({ g, tile }: { g: G; tile: (ch: string, used: boolean, i: number) => ReactNode }) {
  if (g.phase !== 'build') return null
  const gaps = part(g.c, 'fod').map(w => w.length).reduce<number[]>((a, l) => [...a, (a.at(-1) ?? 0) + l], [])
  if (g.c.id === 'mix') return <div className="flex flex-wrap justify-center gap-2">{[...g.fod].map((ch, i) => <button key={i} onClick={() => g.tapTile(i)} disabled={g.built.includes(i)}>{tile(ch, g.built.includes(i), i)}</button>)}</div>
  if (g.c.id === 'hide') return (
    <div className="flex flex-wrap justify-center gap-1">{[...g.fod].map((ch, i) => (
      <motion.button key={i} onClick={() => g.tapStart(i)} animate={g.shake.at <= -3 && i >= -3 - g.shake.at && i < -3 - g.shake.at + g.c.answer.length ? { x: [0, -5, 5, -3, 0] } : {}} transition={{ duration: 0.3 }} className={gaps.includes(i) ? 'ml-3' : ''}>{tile(ch, false, i)}</motion.button>
    ))}</div>
  )
  return (
    <div className="flex flex-col items-center gap-3">
      <div className="flex gap-2">{[...g.fod].map((ch, i) => <motion.div key={ch + i} layout transition={{ type: 'spring', stiffness: 500, damping: 26 }}>{tile(ch, false, i)}</motion.div>)}</div>
      <Btn tone="mint" onClick={g.flip}><Icon name="swap" size={18} className="mr-1 inline" />Flip</Btn>
    </div>
  )
}

/** Shows the program behind the clue after a solve: STONE = mix(NOTES), means "rock". */
function Program({ g }: { g: G }) {
  if (g.phase !== 'done') return null
  const fn = { mix: 'mix', hide: 'hidden in', flip: 'flip' }[g.c.id]
  return (
    <motion.div initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: g.reduce ? 0 : 0.5 }} className="mt-4 rounded-2xl bg-soft p-3 text-center">
      <div className="font-display text-lg font-bold text-ink">
        <span className="rounded-lg px-1.5" style={{ background: PALETTE.mint[0], color: PALETTE.mint[2] }}>{g.c.answer}</span> = {fn}(<span style={{ color: 'light-dark(#138a66, #22c493)' }}>{letters(part(g.c, 'fod'))}</span>)
      </div>
      <div className="text-sm font-semibold text-muted">and it means “{g.meaning}”. Both halves agree. <Icon name="check" size={14} className="inline" /> {'★'.repeat(g.stars)}{'☆'.repeat(3 - g.stars)}</div>
    </motion.div>
  )
}

function DailyBar({ g }: { g: G }) {
  return (
    <div className="mb-3 flex items-center justify-between text-sm font-bold text-muted">
      <span><Icon name="calendar" size={16} className="mr-1 inline" />Today’s clue · Tue 22 Dec</span>
      <span className="flex items-center gap-3"><span><Icon name="flame" size={16} className="mr-0.5 inline text-[#ffa76b]" />4</span><span>Slips {g.miss}</span></span>
    </div>
  )
}

function Msg({ g }: { g: G }) {
  return <AnimatePresence mode="wait"><motion.p key={g.msg} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="min-h-[3rem] text-center font-semibold text-body">{g.msg}</motion.p></AnimatePresence>
}

function HintRow({ g }: { g: G }) {
  if (g.phase === 'build' || g.phase === 'done') return null
  return <div className="mt-3 flex justify-center"><Btn tone="white" depth={4} className="px-3 py-2 text-sm" disabled={g.hint} onClick={g.useHint}><Icon name="lightbulb" size={16} className="mr-1 inline" />{g.hint ? 'Dotted line shows it' : 'Hint'}</Btn></div>
}

// ---------- Look A: Highlighter ----------

function PenLook({ g }: { g: G }) {
  return (
    <div>
      <DailyBar g={g} />
      <Card className="relative overflow-hidden !p-5" >
        <div className="pointer-events-none absolute inset-0 opacity-40" style={{ backgroundImage: 'repeating-linear-gradient(transparent 0 38px, var(--color-line) 38px 39px)' }} />
        <p className="relative flex flex-wrap items-baseline gap-x-2 gap-y-3 font-display text-3xl font-bold leading-snug text-ink">
          {g.c.words.map((w, i) => {
            const r = g.c.roles[i], on = g.marked(r) && r !== 'link'
            const face = on ? PALETTE[ROLE_TONE[r as 'mean']][0] : 'transparent'
            return (
              <motion.button key={i} onClick={() => g.tapWord(i)} animate={g.shake.at === i ? { x: [0, -6, 6, -4, 0] } : {}} transition={{ duration: 0.3 }} className={`relative px-1 ${isHinted(g, i) ? 'rounded-md outline-2 outline-dashed outline-muted' : ''} ${g.phase === 'done' && r === 'link' ? 'opacity-40' : ''}`}>
                <motion.span className="absolute inset-x-0 bottom-1 top-2 -z-0 rounded-md" style={{ background: face, originX: 0, opacity: 0.85 }} initial={false} animate={{ scaleX: on ? 1 : 0 }} transition={{ duration: g.reduce ? 0 : 0.22, ease: 'easeOut' }} />
                <span className="relative">{w}</span>
              </motion.button>
            )
          })}
          <span className="font-display text-2xl text-muted">{enumOf(g.c)}</span>
        </p>
        <div className="relative mt-3 flex gap-2 text-xs font-extrabold">
          {(['mean', 'sign', 'fod'] as const).map(r => <span key={r} className="rounded-full px-2 py-0.5" style={{ background: g.marked(r) ? PALETTE[ROLE_TONE[r]][0] : 'var(--color-soft)', color: g.marked(r) ? PALETTE[ROLE_TONE[r]][2] : 'var(--color-muted)' }}>{ROLE_NAME[r]}{r === 'sign' && g.marked('sign') ? `: ${KIND_LABEL[g.c.id]}` : ''}</span>)}
        </div>
      </Card>
      <motion.button onClick={g.unTile} animate={g.shake.at === -2 ? { x: [0, -8, 8, -5, 0] } : {}} className="mx-auto my-5 flex justify-center gap-1.5">
        {answerNow(g).map((ch, k) => (
          <div key={k} className="grid h-12 w-12 place-items-center border-[3px] border-ink bg-card font-display text-2xl font-bold text-ink">
            <AnimatePresence>{ch && <motion.span key={ch + k} initial={{ scale: g.phase === 'done' ? 1.8 : 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 22, delay: g.phase === 'done' && !g.reduce ? k * 0.07 : 0 }}>{ch}</motion.span>}</AnimatePresence>
          </div>
        ))}
      </motion.button>
      <Msg g={g} />
      <Wordplay g={g} tile={(ch, used) => <div className={`grid h-12 w-10 place-items-center rounded-lg border-2 border-line bg-card font-display text-2xl font-bold text-ink shadow-[0_3px_0_var(--color-side)] ${used ? 'opacity-25' : ''}`} style={{ background: used ? undefined : `color-mix(in srgb, ${PALETTE.mint[0]} 30%, var(--color-card))` }}>{ch}</div>} />
      <HintRow g={g} />
      <Program g={g} />
    </div>
  )
}

// ---------- Look B: Machine ----------

function Slot({ label, tone, children, wide }: { label: string; tone: 'sun' | 'pink' | 'mint'; children: ReactNode; wide?: boolean }) {
  const [face, side, text] = PALETTE[tone]
  return (
    <div className={`flex flex-col items-center ${wide ? 'flex-[1.3]' : 'flex-1'}`}>
      <div className="mb-1 text-[11px] font-extrabold tracking-wider text-muted">{label}</div>
      <div className="grid min-h-16 w-full place-items-center rounded-2xl border-2 border-dashed p-2 text-center" style={{ borderColor: side, background: `color-mix(in srgb, ${face} 18%, transparent)`, color: text }}>{children}</div>
    </div>
  )
}

function MachineLook({ g }: { g: G }) {
  const chip = (r: 'mean' | 'sign' | 'fod') => {
    const [face, side, text] = PALETTE[ROLE_TONE[r]]
    return g.marked(r)
      ? <motion.div initial={{ y: -40, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 20 }} className="rounded-xl px-2 py-1 font-display text-base font-bold" style={{ background: face, color: text, boxShadow: `0 3px 0 ${side}` }}>{r === 'sign' ? KIND_LABEL[g.c.id] : part(g.c, r).join(' ')}</motion.div>
      : <span className="text-xs font-bold text-muted">?</span>
  }
  const running = g.phase === 'done'
  return (
    <div>
      <DailyBar g={g} />
      <div className="flex flex-wrap justify-center gap-2">
        {g.c.words.map((w, i) => {
          const r = g.c.roles[i], on = g.marked(r) && r !== 'link'
          const [face, side, text] = on ? PALETTE[ROLE_TONE[r as 'mean']] : PALETTE.white
          return (
            <motion.button key={i} onClick={() => g.tapWord(i)} whileTap={{ y: 4 }} animate={g.shake.at === i ? { x: [0, -6, 6, -4, 0] } : { opacity: g.phase === 'done' && r === 'link' ? 0.4 : 1 }}
              className={`rounded-2xl px-3 py-2 font-display text-2xl font-bold ${isHinted(g, i) ? 'outline-2 outline-dashed outline-offset-2 outline-muted' : ''}`}
              style={{ background: face, color: text, boxShadow: `0 5px 0 ${side}`, border: on ? undefined : '2px solid var(--color-line)' }}>{w}</motion.button>
          )
        })}
        <span className="self-center font-display text-xl font-bold text-muted">{enumOf(g.c)}</span>
      </div>
      <Card className="mt-5 !p-3">
        <div className="flex items-stretch gap-2">
          <Slot label="MEANS" tone="sun">{chip('mean')}</Slot>
          <Slot label="MACHINE" tone="pink" wide>
            <motion.div animate={running && !g.reduce ? { rotate: [0, 360] } : {}} transition={{ duration: 0.5 }}><Icon name="gear" size={22} className="mx-auto" /></motion.div>
            {chip('sign')}
          </Slot>
          <Slot label="LETTERS IN" tone="mint">{chip('fod')}</Slot>
        </div>
        <div className="mx-auto my-1 h-4 w-1 rounded-full bg-line" />
        <motion.div onClick={g.unTile} animate={g.shake.at === -2 ? { x: [0, -8, 8, -5, 0] } : running && !g.reduce ? { y: [0, -6, 0] } : {}} className="flex justify-center gap-1.5">
          {answerNow(g).map((ch, k) => {
            const [face, side, text] = ch ? PALETTE.mint : PALETTE.white
            return <div key={k} className="grid h-12 w-11 place-items-center rounded-xl font-display text-2xl font-bold" style={{ background: face, color: text, boxShadow: `0 4px 0 ${side}`, border: ch ? undefined : '2px solid var(--color-line)' }}>
              <AnimatePresence>{ch && <motion.span key={ch + k} initial={{ y: -24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 24, delay: running && !g.reduce ? k * 0.06 : 0 }}>{ch}</motion.span>}</AnimatePresence>
            </div>
          })}
        </motion.div>
      </Card>
      <div className="mt-3"><Msg g={g} /></div>
      <Wordplay g={g} tile={(ch, used) => <div className={`grid h-12 w-11 place-items-center rounded-xl font-display text-2xl font-bold ${used ? 'opacity-25' : ''}`} style={{ background: PALETTE.mint[0], color: PALETTE.mint[2], boxShadow: `0 4px 0 ${PALETTE.mint[1]}` }}>{ch}</div>} />
      <HintRow g={g} />
      <Program g={g} />
    </div>
  )
}

// ---------- Look C: Case file ----------

function CaseLook({ g }: { g: G }) {
  const word = (r: Role) => r === 'link' ? null : { mean: 'MEANS', sign: KIND_LABEL[g.c.id].toUpperCase(), fod: 'LETTERS' }[r]
  return (
    <div>
      <DailyBar g={g} />
      <div className="mb-2 flex items-end gap-2">
        <Mascot {...g.pi} size={84} />
        <div className="relative mb-4 flex-1 rounded-2xl bg-card px-3 py-2 text-sm font-semibold text-body shadow-[0_3px_0_var(--color-side)]"><Msg g={g} /></div>
      </div>
      <div className="relative rounded-3xl p-5 pt-8 shadow-[0_6px_0_#d99a00]" style={{ background: 'light-dark(#ffe9a8, #4a3a12)' }}>
        <div className="absolute -top-3 left-6 rounded-t-xl px-3 py-1 text-xs font-extrabold tracking-wider" style={{ background: 'light-dark(#ffe9a8, #4a3a12)', color: 'light-dark(#7a5200, #ffc83d)' }}>CASE No. 22</div>
        <p className="flex flex-wrap items-end gap-x-3 gap-y-6 font-display text-3xl font-bold" style={{ color: 'light-dark(#3d2a00, #fff1cc)' }}>
          {g.c.words.map((w, i) => {
            const r = g.c.roles[i], first = g.c.roles.indexOf(r) === i, on = g.marked(r) && r !== 'link'
            const tone = r !== 'link' ? PALETTE[ROLE_TONE[r]] : null
            return (
              <motion.button key={i} onClick={() => g.tapWord(i)} animate={g.shake.at === i ? { x: [0, -6, 6, -4, 0] } : {}} className={`relative ${isHinted(g, i) ? 'rounded-md outline-2 outline-dashed outline-offset-4 outline-[#7a5200]' : ''} ${g.phase === 'done' && r === 'link' ? 'opacity-40' : ''}`}>
                <AnimatePresence>{on && first && tone && (
                  <motion.span initial={g.reduce ? { opacity: 0 } : { scale: 2.2, opacity: 0, rotate: -14 }} animate={{ scale: 1, opacity: 1, rotate: -6 }} transition={{ type: 'spring', stiffness: 700, damping: 18 }}
                    className="absolute -top-5 left-0 whitespace-nowrap rounded border-2 px-1 text-[11px] font-extrabold tracking-widest" style={{ borderColor: tone[1], color: tone[1], background: 'light-dark(#fff8e0, #2e2408)' }}>{word(r)}</motion.span>
                )}</AnimatePresence>
                <span style={on && tone ? { textDecoration: `underline 4px ${tone[0]}`, textUnderlineOffset: 6 } : undefined}>{w}</span>
              </motion.button>
            )
          })}
          <span className="text-2xl opacity-60">{enumOf(g.c)}</span>
        </p>
      </div>
      <motion.div onClick={g.unTile} animate={g.shake.at === -2 ? { x: [0, -8, 8, -5, 0] } : {}} className="my-5 flex justify-center gap-2">
        {answerNow(g).map((ch, k) => (
          <div key={k} className="grid h-12 w-10 place-items-end justify-center border-b-4 border-ink pb-1 font-mono text-3xl font-bold text-ink">
            <AnimatePresence>{ch && <motion.span key={ch + k} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.05, delay: g.phase === 'done' && !g.reduce ? k * 0.12 : 0 }}>{ch}</motion.span>}</AnimatePresence>
          </div>
        ))}
      </motion.div>
      <Wordplay g={g} tile={(ch, used) => <div className={`grid h-12 w-10 place-items-center rounded-lg font-mono text-2xl font-bold ${used ? 'opacity-25' : ''}`} style={{ background: 'light-dark(#fff8e0, #2e2408)', color: 'light-dark(#3d2a00, #fff1cc)', boxShadow: '0 3px 0 #d99a00', border: '2px solid #d99a00' }}>{ch}</div>} />
      <HintRow g={g} />
      <Program g={g} />
    </div>
  )
}

// ---------- the page ----------

const LOOKS: { v: Look; label: string }[] = [{ v: 'pen', label: 'Highlighter' }, { v: 'machine', label: 'Machine' }, { v: 'case', label: 'Case file' }]

function Game({ c, look }: { c: Clue; look: Look }) {
  const g = useClue(c, look)
  return look === 'pen' ? <PenLook g={g} /> : look === 'machine' ? <MachineLook g={g} /> : <CaseLook g={g} />
}

export default function CrypticProto() {
  const [look, setLook] = useState<Look>('machine')
  const [kind, setKind] = useState<Kind>('mix')
  const [n, setN] = useState(0)
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Cryptic" back="/lab" sub="Prototype: three looks, same rules, one clue a day" />
      <div className="mb-3 flex justify-center"><Segmented value={look} onChange={v => { setLook(v); setN(k => k + 1) }} options={LOOKS} /></div>
      <div className="mb-4 flex justify-center"><Segmented value={kind} onChange={v => { setKind(v); setN(k => k + 1) }} options={(Object.keys(CLUES) as Kind[]).map(v => ({ v, label: KIND_LABEL[v] }))} /></div>
      <Game key={`${look}-${kind}-${n}`} c={CLUES[kind]} look={look} />
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Btn tone="white" depth={4} className="px-3 py-2 text-sm" onClick={() => setN(k => k + 1)}><Icon name="refresh" size={16} className="mr-1 inline" />Again</Btn>
        {look === 'pen' && <Btn tone="white" depth={4} className="px-3 py-2 text-sm" silent onClick={() => [0, 1, 2].forEach(k => setTimeout(() => SOUNDS.pen(k), k * 250))}>Pen sounds</Btn>}
        {look === 'machine' && <><Btn tone="white" depth={4} className="px-3 py-2 text-sm" silent onClick={() => [0, 1, 2].forEach(k => setTimeout(() => SOUNDS.clank(k), k * 250))}>Clank sounds</Btn><Btn tone="white" depth={4} className="px-3 py-2 text-sm" silent onClick={SOUNDS.run}>Run sound</Btn></>}
        {look === 'case' && <><Btn tone="white" depth={4} className="px-3 py-2 text-sm" silent onClick={() => [0, 1, 2].forEach(k => setTimeout(() => SOUNDS.stamp(k), k * 250))}>Stamp sounds</Btn><Btn tone="white" depth={4} className="px-3 py-2 text-sm" silent onClick={() => [0, 1, 2, 3, 4].forEach(k => setTimeout(() => SOUNDS.key(k), k * 120))}>Typewriter</Btn></>}
      </div>
      <p className="mt-4 text-center text-xs font-semibold text-muted">Clue check: {ALL_OK ? 'all three clues pass (anagram, hidden word, reversal)' : 'a clue fails its check'}.</p>
    </div>
  )
}
