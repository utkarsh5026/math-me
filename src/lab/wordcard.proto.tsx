import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { createPortal } from 'react-dom'
import { Btn, Card, PALETTE, PageTitle, Segmented, type Tone } from '../components/ui'
import { Icon } from '../components/icons'
import Mascot from '../components/Mascot'
import { getData } from '../lib/storage'
import { buzz } from '../lib/sound'

/**
 * G12 · Word card (docs/hooks/shared.md): tap a word on a word game's end
 * screen to see its meaning. Three directions on a fake Hive end screen:
 *
 * A Flip:        the chip you tap turns over into a card, right under its row.
 * B Pi explains: Pi reads the meaning out in a speech bubble; arrows step on.
 * C Deck:        a big candy card rises from the bottom; swipe through every
 *                word on the board; a NEW WORD stamp for your first time.
 *
 * Fake data only: the meanings below are copied from src/data/defs.json as it
 * is today (bad ones included, so we see the real quality), nothing is saved.
 */

type Kind = 'n' | 'v' | 'a' | 'r'
type Fake = { w: string; found: boolean; kind?: Kind; text?: string; base?: string; fresh?: boolean }

const KIND: Record<Kind, string> = { n: 'thing', v: 'doing word', a: 'describing word', r: 'how or when' }
const BASES: Record<string, { kind: Kind; text: string }> = {
  lend: { kind: 'v', text: 'bestow a quality on' },
  eat: { kind: 'v', text: 'take in solid food' },
}
const WORDS: Fake[] = [
  { w: 'lane', found: true, kind: 'n', text: 'a narrow way or road' },
  { w: 'late', found: true, kind: 'a', text: 'being or occurring at an advanced period of time or after a usual or expected time' },
  { w: 'leap', found: false, kind: 'v', text: 'move forward by leaps and bounds' },
  { w: 'lent', found: true, base: 'lend' },
  { w: 'neat', found: true, kind: 'a', text: 'clean or organized', fresh: true },
  { w: 'pale', found: false, kind: 'a', text: 'very light colored' },
  { w: 'pelt', found: true, kind: 'v', text: 'cast, hurl, or throw repeatedly with some missile', fresh: true },
  { w: 'tale', found: true, kind: 'n', text: 'a message that tells the particulars of an act or occurrence or course of events' },
  { w: 'eaten', found: true, base: 'eat' },
  { w: 'panel', found: false, kind: 'n', text: 'sheet that forms a distinct (usually flat and rectangular) section or component of something' },
  { w: 'petal', found: true, kind: 'n', text: 'part of the perianth that is usually brightly colored', fresh: true },
  { w: 'plane', found: true, kind: 'n', text: 'an aircraft that has a fixed wing and is powered by propellers or jets' },
  { w: 'plant', found: true, kind: 'n', text: 'buildings for carrying on industrial labor' },
  { w: 'plate', found: false, kind: 'n', text: 'base consisting of a rubber slab where the batter stands' },
  { w: 'penal', found: false, kind: 'a', text: 'of or relating to punishment' },
  { w: 'planet', found: true, kind: 'n', text: 'any of the nine large celestial bodies in the solar system that revolve around the sun and shine by reflected light', fresh: true },
  { w: 'tenpenny', found: false },
]
const ROWS = [WORDS.slice(0, 9), WORDS.slice(9, 15), WORDS.slice(15)]
const ROW_NAMES = ['4 letters', '5 letters', '6+']

const toneOf = (w: string): Tone => (w.length >= 7 ? 'pink' : w.length >= 6 ? 'sky' : w.length === 5 ? 'mint' : 'lime')
/** What the card shows for a word: its own meaning, its base word's, or none. */
function look(f: Fake) {
  if (f.base) return { ...BASES[f.base], base: f.base }
  return f.kind && f.text ? { kind: f.kind, text: f.text, base: null } : null
}

// ---- Proposed sounds (local helper in the style of src/lib/sound.ts) ----
let ctx: AudioContext | null = null
function note(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.12, to?: number) {
  try { if (!getData().sound) return } catch { return }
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
const snd = {
  /** A card turns over: a quick sine swish up an octave (E5 to E6), then a soft triangle tick. */
  flip() { note(659, 0, 0.08, 'sine', 0.08, 1318); note(1568, 0.07, 0.05, 'triangle', 0.06) },
  /** Back again: the same swish, downwards. */
  unflip() { note(1318, 0, 0.08, 'sine', 0.06, 659) },
  /** Pi speaks: two little triangle syllables, a third apart (A5, C#6). */
  chatter() { note(880, 0, 0.05, 'triangle', 0.08); note(1109, 0.07, 0.06, 'triangle', 0.07) },
  /** Pi doesn't know the word: one falling sine "hmm" (G4 to E4). */
  hmm() { note(392, 0, 0.2, 'sine', 0.08, 330) },
  /** NEW WORD stamp: a low sine thump, then a bright triangle C6 ring. */
  stamp() { note(200, 0, 0.08, 'sine', 0.16, 90); note(1046, 0.05, 0.18, 'triangle', 0.1) },
}

// ---- Shared pieces ----
function Chip({ f, on, onTap }: { f: Fake; on?: boolean; onTap: () => void }) {
  const [face, side, ink] = PALETTE[toneOf(f.w)]
  return (
    <motion.button type="button" onClick={onTap} whileTap={{ y: 2, boxShadow: `0 0 0 ${side}` }} transition={{ type: 'spring', stiffness: 700, damping: 30 }}
      aria-pressed={on} aria-label={`${f.w}: show its meaning`}
      className={`rounded-lg px-1.5 py-0.5 font-display text-sm font-bold uppercase outline-offset-2 ${f.found ? '' : 'bg-soft text-lilac-d'} ${on ? 'outline-2 outline-violet' : ''}`}
      style={f.found ? { background: face, color: ink, boxShadow: `0 2px 0 ${side}` } : undefined}>
      {f.w}
    </motion.button>
  )
}

function KindTag({ kind }: { kind: Kind }) {
  return <span className="rounded-full bg-white/60 px-2 py-0.5 text-xs font-extrabold text-deep">{KIND[kind]}</span>
}

/** The meaning block: kind, text, and "a form of X" when it points to a base word. */
function Meaning({ f, onBase }: { f: Fake; onBase?: (b: string) => void }) {
  const m = look(f)
  if (!m) return <p className="text-sm font-bold opacity-80">No meaning in Pi's word book yet. Little and rare words like this one are still to come.</p>
  return (
    <div>
      <div className="flex flex-wrap items-center gap-1.5"><KindTag kind={m.kind} />
        {m.base && <button type="button" onClick={() => onBase?.(m.base!)} className="rounded-full bg-white/60 px-2 py-0.5 text-xs font-extrabold text-deep underline decoration-2 underline-offset-2">a form of {m.base.toUpperCase()}</button>}
      </div>
      <p className="mt-1.5 font-semibold leading-snug">{m.text}</p>
    </div>
  )
}

function Legend() {
  return <p className="mt-2 text-xs font-bold text-muted">Coloured words are yours. Tap any word to see what it means.</p>
}

// ---- A · Flip ----
function Flip() {
  const [open, setOpen] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null) // base word shown instead, after "a form of"
  const tap = (w: string) => {
    if (open === w) { snd.unflip(); setOpen(null); return }
    snd.flip(); buzz(15); setOpen(w); setShown(null)
  }
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">Every word on this board</h2>
      <div className="mt-3 grid gap-2">
        {ROWS.map((row, i) => {
          const f = row.find(x => x.w === open)
          const word = f && shown ? { w: shown, found: true, ...BASES[shown] } : f
          const [face, side] = word ? PALETTE[toneOf(f!.w)] : ['', '']
          return (
            <div key={i}>
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="w-16 shrink-0 font-display text-sm font-bold text-violet-d">{ROW_NAMES[i]}</span>
                {row.map(x => <Chip key={x.w} f={x} on={open === x.w} onTap={() => tap(x.w)} />)}
              </div>
              <AnimatePresence initial={false} mode="popLayout">
                {word && (
                  <motion.div key={word.w} style={{ transformPerspective: 600, transformOrigin: 'top' }}
                    initial={{ rotateX: -90, opacity: 0, height: 0 }} animate={{ rotateX: 0, opacity: 1, height: 'auto' }} exit={{ rotateX: 90, opacity: 0, height: 0 }}
                    transition={{ type: 'spring', stiffness: 500, damping: 30 }} className="overflow-hidden">
                    <div className="mt-2 rounded-2xl p-3 text-deep" style={{ background: face, boxShadow: `0 4px 0 ${side}` }}>
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-display text-2xl font-bold uppercase leading-none">{word.w}</span>
                        <button type="button" aria-label="Close" onClick={() => tap(f!.w)} className="-m-1 rounded-lg p-1"><Icon name="x" size={18} /></button>
                      </div>
                      <div className="mt-2"><Meaning f={word} onBase={b => { snd.flip(); setShown(b) }} /></div>
                      {shown && <button type="button" onClick={() => { snd.unflip(); setShown(null) }} className="mt-2 text-xs font-extrabold underline">back to {f!.w.toUpperCase()}</button>}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )
        })}
      </div>
      <Legend />
    </Card>
  )
}

// ---- B · Pi explains ----
function PiSays() {
  const list = WORDS
  const [at, setAt] = useState<number | null>(null)
  const [play, setPlay] = useState(0)
  const [via, setVia] = useState<string | null>(null) // base word Pi turned to
  const at0 = at === null ? null : list[at]
  const f: Fake | null = at0 && via ? { w: via, found: true, ...BASES[via] } : at0
  const go = (i: number) => {
    const next = list[(i + list.length) % list.length]
    look(next) ? snd.chatter() : snd.hmm()
    setAt((i + list.length) % list.length); setVia(null); setPlay(p => p + 1)
  }
  const mood = !f ? 'idle' : look(f) ? 'explain' : 'shrug'
  return (
    <Card className="text-left">
      <h2 className="font-display text-xl font-bold">Every word on this board</h2>
      <div className="mt-3 grid gap-2">
        {ROWS.map((row, i) => (
          <div key={i} className="flex flex-wrap items-center gap-1.5">
            <span className="w-16 shrink-0 font-display text-sm font-bold text-violet-d">{ROW_NAMES[i]}</span>
            {row.map(x => <Chip key={x.w} f={x} on={at0?.w === x.w} onTap={() => go(list.indexOf(x))} />)}
          </div>
        ))}
      </div>
      <div className="mt-4 flex items-end gap-2">
        <div className="shrink-0"><Mascot mood={mood} play={play} size={64} /></div>
        <div className="relative min-h-[5.5rem] flex-1 rounded-2xl bg-soft p-3">
          <span aria-hidden className="absolute -left-1.5 bottom-5 h-3 w-3 rotate-45 bg-soft" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={f?.w ?? 'none'} initial={{ opacity: 0, y: 6, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -4 }}
              transition={{ type: 'spring', stiffness: 600, damping: 30 }} aria-live="polite">
              {f ? (
                <>
                  <p className="font-display text-lg font-bold uppercase leading-none" style={{ color: PALETTE[toneOf(f.w)][1] }}>{f.w}</p>
                  <div className="mt-1.5 text-body"><Meaning f={f} onBase={b => { snd.chatter(); setVia(b); setPlay(p => p + 1) }} /></div>
                </>
              ) : <p className="pt-3 text-sm font-bold text-muted">Tap a word and I'll tell you what it means.</p>}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
      {f && (
        <div className="mt-3 flex justify-end gap-2">
          <Btn tone="white" depth={4} className="!px-3 !py-2 text-base" onClick={() => go(at! - 1)} aria-label="Previous word"><span className="inline-block rotate-0"><Icon name="back" size={18} /></span></Btn>
          <Btn tone="violet" depth={4} className="!px-3 !py-2 text-base" onClick={() => go(at! + 1)} aria-label="Next word"><span className="inline-block rotate-180"><Icon name="back" size={18} /></span></Btn>
        </div>
      )}
    </Card>
  )
}

// ---- C · Deck ----
function Deck() {
  const list = WORDS
  const [at, setAt] = useState<number | null>(null)
  const [dir, setDir] = useState(1)
  const [seen, setSeen] = useState<Set<string>>(new Set())
  const [via, setVia] = useState<string | null>(null) // base word the card turned to
  const at0 = at === null ? null : list[at]
  const f: Fake | null = at0 && via ? { w: via, found: at0.found, ...BASES[via] } : at0
  const show = (i: number, d = 1) => {
    const j = (i + list.length) % list.length
    const w = list[j]
    setDir(d); setAt(j); setVia(null)
    if (w.fresh && !seen.has(w.w)) { setTimeout(snd.stamp, 220); buzz(25); setSeen(s => new Set(s).add(w.w)) } else snd.flip()
  }
  const [face, side] = at0 ? PALETTE[toneOf(at0.w)] : ['', '']
  return (
    <div className="relative">
      <Card className="text-left">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold">Every word on this board</h2>
          <span title="Words in your word book" className="flex shrink-0 items-center gap-1 rounded-full bg-soft px-2.5 py-1 text-xs font-extrabold text-violet-d"><Icon name="book" size={14} /><span className="num">312</span></span>
        </div>
        <div className="mt-3 grid gap-2">
          {ROWS.map((row, i) => (
            <div key={i} className="flex flex-wrap items-center gap-1.5">
              <span className="w-16 shrink-0 font-display text-sm font-bold text-violet-d">{ROW_NAMES[i]}</span>
              {row.map(x => (
                <span key={x.w} className="relative">
                  <Chip f={x} on={at0?.w === x.w} onTap={() => show(list.indexOf(x))} />
                  {x.fresh && x.found && <span aria-label="new word" className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-card bg-coral" />}
                </span>
              ))}
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs font-bold text-muted">A red dot is a word new to your word book. Tap any word to see what it means.</p>
      </Card>

      {createPortal(<>
      <AnimatePresence>
        {f && (
          <motion.div key="backdrop" className="fixed inset-0 z-[60] bg-deep/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => { snd.unflip(); setAt(null) }} />
        )}
      </AnimatePresence>
      <AnimatePresence custom={dir} mode="popLayout">
        {f && (
          <motion.div key={at0!.w} custom={dir} className="fixed inset-x-0 bottom-0 z-[70] mx-auto max-w-md px-4 pb-6"
            initial={{ y: 260, x: 0, rotate: 0, opacity: 0 }} animate={{ y: 0, x: 0, rotate: 0, opacity: 1 }}
            exit={{ x: -dir * 320, rotate: -dir * 8, opacity: 0 }} transition={{ type: 'spring', stiffness: 420, damping: 32 }}
            drag="x" dragConstraints={{ left: 0, right: 0 }} dragElastic={0.6}
            onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 80) show(at! + (info.offset.x < 0 ? 1 : -1), info.offset.x < 0 ? 1 : -1) }}>
            <div className="relative rounded-3xl p-5 text-deep" style={{ background: face, boxShadow: `0 6px 0 ${side}` }}>
              <div className="flex items-start justify-between gap-2">
                <span className="font-display text-4xl font-bold uppercase leading-none">{f.w}</span>
                <button type="button" aria-label="Close" onClick={() => { snd.unflip(); setAt(null) }} className="-m-1 rounded-lg p-1"><Icon name="x" size={22} /></button>
              </div>
              <div className="mt-3 text-base"><Meaning f={f} onBase={b => { snd.flip(); setVia(b) }} /></div>
              <div className="mt-4 flex items-center justify-between text-xs font-extrabold opacity-70">
                {via ? <button type="button" className="underline" onClick={() => { snd.unflip(); setVia(null) }}>back to {at0!.w.toUpperCase()}</button>
                  : <span>{f.found ? 'You found it' : 'You missed this one'}</span>}
                <span>{at! + 1} / {list.length} · swipe for more</span>
              </div>
              <AnimatePresence>
                {f.fresh && f.found && !via && (
                  <motion.span key={`stamp-${f.w}`} className="pointer-events-none absolute -top-3 right-6 rounded-xl border-4 border-coral bg-card px-2 py-0.5 font-display text-lg font-bold text-coral"
                    initial={{ scale: 2.2, rotate: -18, opacity: 0 }} animate={{ scale: 1, rotate: -8, opacity: 1 }} transition={{ type: 'spring', stiffness: 520, damping: 18, delay: 0.18 }}>
                    NEW WORD
                  </motion.span>
                )}
              </AnimatePresence>
            </div>
            <div className="mt-3 flex justify-center gap-3">
              <Btn tone="white" depth={4} className="!px-4 !py-2" onClick={() => show(at! - 1, -1)} aria-label="Previous word"><Icon name="back" size={20} /></Btn>
              <Btn tone="violet" depth={4} className="!px-4 !py-2" onClick={() => show(at! + 1, 1)} aria-label="Next word"><span className="inline-block rotate-180"><Icon name="back" size={20} /></span></Btn>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </>, document.body)}
    </div>
  )
}

// ---- Page ----
const DIRS = { flip: Flip, pi: PiSays, deck: Deck } as const
type Dir = keyof typeof DIRS

export default function WordCardProto() {
  const [dir, setDir] = useState<Dir>('flip')
  const Page = DIRS[dir]
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Word card" sub="G12: tap a word on an end screen to see what it means. Fake Hive board." back="/lab" />
      <div className="mb-4 flex justify-center">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'flip', label: 'A Flip' }, { v: 'pi', label: 'B Pi explains' }, { v: 'deck', label: 'C Deck' }]} />
      </div>
      <Page key={dir} />
      <Card className="mt-5 text-left">
        <h3 className="font-display text-lg font-bold">Proposed sounds</h3>
        <div className="mt-2 flex flex-wrap gap-2">
          {([['Flip', snd.flip], ['Flip back', snd.unflip], ['Pi talks', snd.chatter], ['Pi: hmm', snd.hmm], ['New word stamp', snd.stamp]] as const).map(([l, s]) => (
            <Btn key={l} tone="lilac" depth={4} silent className="!px-3 !py-2 text-sm" onClick={() => s()}>{l}</Btn>
          ))}
        </div>
        <p className="mt-2 text-xs font-bold text-muted">Try: LENT and EATEN point to their base word; TENPENNY has no meaning; NEAT, PELT, PETAL and PLANET are "new" in C. The meanings are today's real data, odd ones included (PLANT, PLATE, PLANET).</p>
      </Card>
    </div>
  )
}
