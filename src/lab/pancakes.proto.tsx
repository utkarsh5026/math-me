import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import Mascot, { usePi } from '../components/Mascot'
import { buzz, sfx } from '../lib/sound'
import { getData } from '../lib/storage'

/**
 * Pancakes: prototype (design stage only, see `.claude/commands/prototype-mode.md`).
 *
 * A messy stack of pancakes. Slide the spatula under one and flip: it and every
 * pancake above it turn over. Sort the stack, smallest on top, in as few flips as
 * par. The idea to discover: a "gap" is two neighbours that aren't next in size
 * (the plate counts as the biggest). A flip only changes the pair at the spatula,
 * so it closes at most one gap, and the gaps are a floor on the flips you need.
 *
 * Two directions, both phone-first:
 * - Tap: press a pancake to lift it and everything above, slide to change, let go to flip.
 * - Spatula: drag a big knob beside the stack to place the spatula, then press Flip.
 *
 * Fake, self-contained logic below (no new src/lib module, no storage writes).
 * When the mode is built it moves to `src/lib/pancakes.ts` with brute-force tests.
 */

type Level = 'learn' | 'easy' | 'hard'
type Look = 'tap' | 'spat'
type Board = { level: Level; stack: number[]; par: number; gaps: number }

// ---- Throwaway logic (ported from the tested standalone prototype) ----
const flip = (s: number[], k: number) => s.slice(0, k + 1).reverse().concat(s.slice(k + 1))
const isSorted = (s: number[]) => s.every((v, i) => v === i + 1)
function gapList(s: number[]) {
  const n = s.length, out: number[] = []
  for (let i = 0; i < n; i++) { const below = i === n - 1 ? n + 1 : s[i + 1]; if (Math.abs(s[i] - below) !== 1) out.push(i) }
  return out
}
const gaps = (s: number[]) => gapList(s).length
/** Exact shortest solution: IDA* with the gap count as the bound. */
function solve(start: number[]): number[] {
  if (isSorted(start)) return []
  let bound = gaps(start)
  const path: number[] = []
  const dfs = (s: number[], g: number, last: number): number | true => {
    const h = gaps(s)
    if (g + h > bound) return g + h
    if (h === 0) return true
    let min = Infinity
    for (let k = 1; k < s.length; k++) {
      if (k === last) continue
      path.push(k)
      const r = dfs(flip(s, k), g + 1, k)
      if (r === true) return true
      min = Math.min(min, r)
      path.pop()
    }
    return min
  }
  for (;;) { const r = dfs(start, 0, -1); if (r === true) return path.slice(); bound = r }
}
const LEVELS: Record<Level, { n: number; min: number; max: number }> = { learn: { n: 5, min: 3, max: 4 }, easy: { n: 7, min: 5, max: 7 }, hard: { n: 9, min: 8, max: 99 } }
function gen(level: Level): Board {
  const { n, min, max } = LEVELS[level]
  for (;;) {
    const s = Array.from({ length: n }, (_, i) => i + 1)
    for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [s[i], s[j]] = [s[j], s[i]] }
    if (isSorted(s)) continue
    const par = solve(s).length
    if (par >= min && par <= max) return { level, stack: s, par, gaps: gaps(s) }
  }
}
const starsFor = (flips: number, par: number, capped: boolean) => Math.min(capped ? 2 : 3, flips <= par ? 3 : flips <= par + 2 ? 2 : 1)

// ---- Proposed new sounds, played locally until the mode is built (then they move into sfx) ----
let ctx: AudioContext | null = null
function tone(f: number, start: number, dur: number, type: OscillatorType, vol = 0.1, to?: number) {
  try {
    if (!getData().sound) return
    ctx ??= new AudioContext()
    const c = ctx, o = c.createOscillator(), g = c.createGain()
    o.type = type; o.frequency.setValueAtTime(f, c.currentTime + start)
    if (to) o.frequency.exponentialRampToValueAtTime(to, c.currentTime + start + dur)
    g.gain.setValueAtTime(vol, c.currentTime + start); g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + start + dur)
    o.connect(g).connect(c.destination); o.start(c.currentTime + start); o.stop(c.currentTime + start + dur + 0.02)
  } catch { /* no audio */ }
}
const panSfx = {
  /** A flip: a quick rising whoosh as the pancakes lift, then a soft low thump as they land. */
  flip() { tone(260, 0, 0.13, 'triangle', 0.1, 560); tone(150, 0.2, 0.09, 'sine', 0.16, 85) },
  /** A gap closes while the gap hint is on: a small bright ding. */
  gapClosed() { tone(880, 0.24, 0.08, 'sine', 0.07, 1320) },
  /** The spatula clicks to a new slot (Spatula direction): a tiny tick that rises with depth. */
  notch(k: number) { tone(600 + k * 40, 0, 0.03, 'sine', 0.03) },
}

// ---- Page ----
const LOOKS: { v: Look; label: string }[] = [{ v: 'tap', label: 'Tap' }, { v: 'spat', label: 'Spatula' }]
const intro = (lv: Level, look: Look, par: number) => lv !== 'learn' ? `Sort it in ${par} flips if you can. Plan before you flip!`
  : look === 'tap' ? 'Tap a pancake to flip it and every pancake above it. Get the smallest on top.'
  : 'Slide the spatula under a pancake and press Flip: it turns over that pancake and all above it.'

export default function PancakesProto() {
  const reduce = useReducedMotion()
  const [look, setLook] = useState<Look>('tap')
  const [level, setLevel] = useState<Level>('learn')
  const [b, setB] = useState<Board>(() => gen('learn'))
  const [s, setS] = useState<number[]>(b.stack)
  const [hist, setHist] = useState<number[]>([])
  const [hintStep, setHintStep] = useState(0)
  const [capped, setCapped] = useState(false)
  const [next, setNext] = useState<number | null>(null)
  const [lift, setLift] = useState<number | null>(null)
  const [spat, setSpat] = useState(1)
  const [over, setOver] = useState<null | { stars: number }>(null)
  const [say, setSay] = useState(intro('learn', 'tap', b.par))
  const [pi, react] = usePi('focus')
  const stackRef = useRef<HTMLDivElement>(null)
  const held = useRef<number | null>(null)
  const anim = useRef<{ old: Map<number, number>; moved: number[]; k: number } | null>(null)

  const fresh = useCallback((lv: Level = level) => {
    const nb = gen(lv)
    setLevel(lv); setB(nb); setS(nb.stack); setHist([]); setHintStep(0); setCapped(false); setNext(null); setLift(null); setSpat(1); setOver(null)
    setSay(intro(lv, look, nb.par))
  }, [level, look])

  const doFlip = useCallback((k: number, undo = false) => {
    if (over) return
    if (k < 1) { sfx.bump(); react('oops'); setSay('Flipping only the top pancake changes nothing. Slide the spatula lower.'); return }
    const old = new Map<number, number>()
    stackRef.current?.querySelectorAll<HTMLElement>('[data-v]').forEach(p => old.set(+p.dataset.v!, p.getBoundingClientRect().top))
    anim.current = { old, moved: s.slice(0, k + 1), k }
    const ns = flip(s, k), nh = undo ? hist.slice(0, -1) : [...hist, k]
    setS(ns); setHist(nh); setNext(null); setLift(null)
    panSfx.flip(); buzz(12)
    if (hintStep >= 1 && gaps(ns) < gaps(s)) panSfx.gapClosed()
    if (isSorted(ns)) {
      const st = starsFor(nh.length, b.par, capped)
      setOver({ stars: st })
      setTimeout(() => { sfx.win(); react(st === 3 ? 'party' : 'proud') }, reduce ? 0 : 300)
      setSay(st === 3 ? 'Perfect! Right on par.' : 'Sorted! Can you match par next time?')
    } else if (!undo && nh.length === b.par) { react('encourage'); setSay("That's par used up, and it isn't sorted yet. Undo, or finish for fewer stars.") }
  }, [over, s, hist, hintStep, b, capped, react, reduce])

  // The flip animation: each moved pancake travels from its old spot in an arc and turns over once.
  useLayoutEffect(() => {
    const a = anim.current; anim.current = null
    if (!a || reduce || !stackRef.current) return
    stackRef.current.querySelectorAll<HTMLElement>('[data-v]').forEach(p => {
      const v = +p.dataset.v!; if (!a.moved.includes(v)) return
      const dy = a.old.get(v)! - p.getBoundingClientRect().top, up = 26 + a.k * 6
      p.animate([
        { transform: `translateY(${dy}px) rotateX(0deg)` },
        { transform: `translateY(${dy / 2 - up}px) rotateX(90deg)`, offset: 0.5 },
        { transform: `translateY(${dy / 2 - up}px) rotateX(-90deg)`, offset: 0.501 },
        { transform: 'translateY(0) rotateX(0deg)' },
      ], { duration: 320, easing: 'cubic-bezier(.3,.7,.4,1)' })
    })
  }, [s, reduce])

  const undo = () => { if (hist.length && !over) doFlip(hist[hist.length - 1], true) }
  const restart = () => { setS(b.stack); setHist([]); setOver(null); setNext(null); setLift(null); setSay('Fresh stack, same puzzle.') }
  const hint = () => {
    if (over || !hist.length) return
    if (hintStep === 0) { setHintStep(1); react('aha'); setSay("Look for gaps (✕): two neighbours that aren't next in size. One flip changes only the pair at the spatula, so it closes at most one gap.") }
    else { setHintStep(2); setCapped(true); const k = solve(s)[0]; setNext(k); if (look === 'spat') setSpat(k); react('encourage'); setSay(look === 'tap' ? 'Flip at the ringed pancake. (This caps you at 2 stars.)' : 'I moved the spatula to the best spot. (This caps you at 2 stars.)') }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (over) return
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); const k = Math.min(s.length - 1, Math.max(1, spat + (e.key === 'ArrowDown' ? 1 : -1))); setSpat(k); setLift(k) }
      else if (e.key === 'Enter' && (document.activeElement as HTMLElement | null)?.tagName !== 'BUTTON') { e.preventDefault(); doFlip(spat) }
      else if (e.key === 'z' || e.key === 'Z') undo()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const at = (x: number, y: number) => { const p = (document.elementFromPoint(x, y) as HTMLElement | null)?.closest<HTMLElement>('[data-i]'); return p ? +p.dataset.i! : null }
  const shown = look === 'spat' && !over ? spat : lift
  const gapSet = new Set(hintStep >= 1 && !over ? gapList(s) : [])
  const n = s.length, ph = n <= 5 ? 46 : n <= 7 ? 42 : 38
  const left = gaps(s)

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Pancakes (prototype)" sub="Flip the stack into order, smallest on top." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={look} onChange={v => { setLook(v); setLift(null); setSay(intro(level, v, b.par)) }} options={LOOKS} />
        <Segmented value={level} onChange={v => fresh(v)} options={[{ v: 'learn', label: 'Learn' }, { v: 'easy', label: 'Easy' }, { v: 'hard', label: 'Hard' }]} />
      </div>
      <div className="grid grid-cols-2 gap-2 text-center">
        <Card className="!py-2"><div className="num font-display text-2xl font-bold">{hist.length}</div><div className="text-xs text-muted">flips</div></Card>
        <Card className="!py-2"><div className="num font-display text-2xl font-bold">{b.par}</div><div className="text-xs text-muted">par</div></Card>
      </div>
      <div className="my-3 flex items-center gap-3">
        <Mascot {...pi} size={64} />
        <p className="rounded-2xl bg-soft px-3 py-2 text-[15px] font-semibold" aria-live="polite">{say}</p>
      </div>

      <div className="flex items-stretch justify-center gap-3 py-3" style={{ touchAction: 'none', userSelect: 'none' }}>
        <div ref={stackRef} className="relative flex max-w-[400px] flex-1 flex-col items-center" style={{ perspective: 700 }}
          onPointerDown={e => {
            if (over) return
            const k = at(e.clientX, e.clientY); if (k == null) return
            if (look === 'spat') { if (k > 0) setSpat(k); return }
            held.current = k; e.currentTarget.setPointerCapture(e.pointerId); setLift(k)
          }}
          onPointerMove={e => { if (look !== 'tap' || over) return; const k = at(e.clientX, e.clientY); if (held.current != null) { held.current = k; setLift(k) } else if (e.pointerType === 'mouse') setLift(k) }}
          onPointerUp={e => { if (look !== 'tap' || held.current == null) return; const k = at(e.clientX, e.clientY); held.current = null; if (k == null) setLift(null); else doFlip(k) }}
          onPointerCancel={() => { held.current = null; setLift(null) }}
          onPointerLeave={e => { if (look === 'tap' && held.current == null && e.pointerType === 'mouse') setLift(null) }}>
          {s.map((v, i) => (
            <div key={v} data-v={v} data-i={i} aria-label={`pancake size ${v}`}
              className={`relative my-[3px] flex items-center justify-center rounded-full font-display text-lg font-bold text-deep transition-[transform,filter] duration-150 ${i === 0 ? 'cursor-default' : 'cursor-pointer'}`}
              style={{
                width: `${34 + 66 * v / n}%`, height: ph, background: '#f7c66b',
                boxShadow: 'inset 0 -6px 0 #c9862e, inset 0 4px 0 #fbe2a8',
                transform: shown != null && shown > 0 && i <= shown ? 'translateY(-8px)' : undefined,
                filter: shown != null && shown > 0 && i <= shown ? 'brightness(1.07)' : undefined,
                outline: next === i && look === 'tap' ? '4px solid #7b61ff' : undefined, outlineOffset: 3,
              }}>
              {v}
              {gapSet.has(i) && <span aria-hidden className="absolute -bottom-2.5 left-[calc(100%+6px)] font-extrabold text-[#ff6b6b]">✕</span>}
              {shown === i && i > 0 && <span aria-hidden className="pointer-events-none absolute -bottom-[7px] -left-[6%] -right-[6%] h-1.5 rounded-full bg-[#7b61ff] shadow-[0_2px_0_#4a2fc4]" />}
            </div>
          ))}
          <div className="relative mt-1 h-4 w-full rounded-full bg-card shadow-[0_5px_0_var(--color-side)]">
            {gapSet.has(n - 1) && <span aria-hidden className="absolute -top-3 -right-6 font-extrabold text-[#ff6b6b]">✕</span>}
          </div>
        </div>
        {look === 'spat' && <SpatTrack n={n} ph={ph} k={spat} disabled={!!over} onPick={k => { if (k !== spat) panSfx.notch(k); setSpat(k) }} />}
      </div>

      <p className="min-h-5 text-center text-sm font-semibold text-[#ff6b6b]">
        {hintStep >= 1 && !over && (left ? `${left} gap${left > 1 ? 's' : ''} (✕): at least ${left} more flip${left > 1 ? 's' : ''}.` : '')}
      </p>
      {look === 'spat' && !over && <Btn tone="sun" className="mt-2 w-full text-xl" onClick={() => doFlip(spat)}>Flip</Btn>}

      {over
        ? <Card className="mt-4">
            <div className="text-3xl tracking-widest text-[#d99a00]">{[1, 2, 3].map(i => <span key={i} className={i <= over.stars ? '' : 'text-line'}>★</span>)}</div>
            <h2 className="font-display text-2xl font-bold">Sorted in {hist.length} flips</h2>
            <p className="mt-1">{hist.length <= b.par ? 'That matches par: no shorter way exists.' : `Par is ${b.par}, so a shorter way exists.`}{capped ? ' You used the next-flip hint, so 2 stars at most.' : ''}</p>
            <p className="mt-2"><b>Why {b.gaps} is a floor:</b> this stack started with <b>{b.gaps}</b> gaps, spots where neighbours aren't next in size (the plate counts as the biggest). A flip only changes the pair at the spatula, so it closes at most one gap. {b.par > b.gaps ? `Here par is ${b.par}: sometimes no flip can close a gap, and you spend one setting up.` : 'Here par equals the gaps: every perfect flip closes one.'}</p>
            <div className="mt-3 flex gap-2"><Btn tone="violet" className="flex-1" onClick={() => fresh()}>Next stack</Btn><Btn tone="white" onClick={restart}>Replay</Btn></div>
          </Card>
        : <div className="mt-3 grid grid-cols-4 gap-2">
            <Btn tone="white" className="!px-2 !text-base" onClick={undo} disabled={!hist.length}>Undo</Btn>
            <Btn tone="white" className="!px-2 !text-base" onClick={restart} disabled={!hist.length}>Restart</Btn>
            <Btn tone="white" className="!px-2 !text-base" onClick={hint} disabled={!hist.length}>{hintStep === 0 ? 'Hint' : 'Next flip'}</Btn>
            <Btn tone="white" className="!px-2 !text-base" onClick={() => fresh()}>New</Btn>
          </div>}

      <Card className="mt-6">
        <p className="font-display text-lg font-bold">Feedback moments</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => panSfx.flip()}>Flip</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => panSfx.gapClosed()}>Gap closed</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => [1, 3, 5, 7].forEach((k, i) => setTimeout(() => panSfx.notch(k), i * 120))}>Spatula notches</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { sfx.bump(); react('oops') }}>Top-only flip</Btn>
          <Btn tone="white" className="!px-3 !py-2 !text-base" onClick={() => { sfx.win(); react('party') }}>Sorted at par</Btn>
        </div>
        <p className="mt-3 text-sm text-muted">{look === 'tap'
          ? 'Tap: press a pancake to lift it and everything above, slide to change, let go to flip; let go off the stack to cancel. Keys: ↑ ↓, Enter, Z to undo.'
          : 'Spatula: drag the knob (or tap a pancake) to place the spatula, then press Flip. Keys: ↑ ↓, Enter, Z to undo.'}</p>
      </Card>
    </div>
  )
}

/** The Spatula direction's slider: a tall track beside the stack with a big knob that snaps between pancakes. */
function SpatTrack({ n, ph, k, disabled, onPick }: { n: number; ph: number; k: number; disabled: boolean; onPick: (k: number) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef(false)
  const slot = ph + 6
  const pick = (y: number) => {
    const top = ref.current!.getBoundingClientRect().top
    onPick(Math.min(n - 1, Math.max(1, Math.round((y - top - slot / 2) / slot))))
  }
  return (
    <div ref={ref} className="relative w-14 flex-none cursor-ns-resize rounded-2xl bg-soft" style={{ boxShadow: 'inset 0 0 0 2px var(--color-line)', touchAction: 'none' }}
      onPointerDown={e => { if (disabled) return; drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); pick(e.clientY) }}
      onPointerMove={e => { if (drag.current) pick(e.clientY) }}
      onPointerUp={() => { drag.current = false }}>
      <div className="absolute inset-x-1 flex h-[46px] items-center justify-center rounded-xl bg-[#7b61ff] font-display text-xl font-bold text-white shadow-[0_4px_0_#4a2fc4] transition-[top] duration-100"
        style={{ top: Math.max(0, k * slot + slot / 2 - 23) }}>⇅</div>
    </div>
  )
}
