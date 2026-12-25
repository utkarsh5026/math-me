import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, PageTitle, Segmented } from '../components/ui'
import { usePi } from '../components/Mascot'
import { PiSays } from '../components/KeysPieces'
import { canon, NETS, norm, variants, type Face } from '../lib/fold'
import { pick, shuffle } from '../lib/rng'
import { buzz, sfx } from '../lib/sound'
import { OPENINGS, PAL_LEVELS, palNet, palRound, PART_OF, STRAIGHT, TWISTY, wrongSquares, type PalLevel, type PalNet, type Part, type Sticker } from './fold-kit'
import { PALS, StickerArt, type PalLook } from './fold-pals'
import { BoxStage, type StageEvent } from './fold-stage'
import { canStill, MiniPal, openingNames, Outline, shapeOf, SnipStage } from './fold-snip'

/**
 * Fold, three new ways to play, on one paper engine:
 *
 * - Box pals: stick a pal's ears, paws, tail and feet on the flat paper so
 *   they're in the right places once it folds up. Get it wrong and it folds
 *   anyway, with its tail on its head.
 * - Snip: the other way round. Cut a box open so it falls into a given shape.
 * - Parade: one question a box, three hearts, how long a parade can you make?
 *
 * Nothing here is saved.
 */
type Way = 'pals' | 'snip' | 'parade'
export default function FoldNew() {
  const [way, setWay] = useState<Way>('pals')
  return (
    <div className="mx-auto max-w-md select-none">
      <PageTitle title="Fold, three ways" sub="Same paper, three games. Which one would you play again?" back="/lab" />
      <div className="mb-3"><Segmented value={way} onChange={setWay} options={[{ v: 'pals', label: 'Box pals' }, { v: 'snip', label: 'Snip' }, { v: 'parade', label: 'Parade' }]} /></div>
      {way === 'pals' ? <Pals /> : way === 'snip' ? <Snip /> : <Parade />}
    </div>
  )
}

const WHERE: Record<Face, string> = { front: 'its face', back: 'its back', left: 'its side', right: 'its side', top: 'its head', bottom: 'its bottom' }
/** What came out wrong, in words. */
function blunder(pal: PalLook, net: PalNet, on: readonly (Sticker | null)[], wrong: readonly number[]): string {
  const i = wrong.find(j => on[j] && on[j]!.part !== PART_OF[net.place[j]]) ?? wrong.find(j => on[j])
  if (i === undefined) return 'Something is missing.'
  const s = on[i]!, w = pal.words[s.part as Part]
  return s.part === PART_OF[net.place[i]] ? `The ${w} ended up in the right place, but the wrong way round!` : `Oh no, ${pal.name} has ${/s$/.test(w) ? '' : 'a '}${w} on ${WHERE[net.place[i]]}!`
}
/** The sounds of a box folding, the same wherever one folds. */
function hear(e: StageEvent, n: number, pal: PalLook) {
  switch (e) {
    case 'lift': sfx.swish(true); sfx.foldCrease(3); break
    case 'clack': sfx.knock(); sfx.pluck(n); break
    case 'hop': sfx.boing(); break
    case 'land': sfx.thud(); buzz(25); break
    case 'pop': sfx.pop(n); break
    case 'alive': sfx.found(); sfx.villager(pal.voice, true); break
    case 'silly': sfx.womp(); buzz(50); break
    case 'flop': sfx.flop()
  }
}

function Queue({ pals, slots, dance }: { pals: readonly PalLook[]; slots?: number; dance?: boolean }) {
  const all = Array.from({ length: Math.max(slots ?? 0, pals.length) }, (_, i) => pals[i])
  return (
    <div className="flex min-h-16 items-end justify-center gap-1 rounded-3xl bg-card px-2 pt-3 pb-1.5 shadow-[0_5px_0_var(--color-side)]" role="img" aria-label={`${pals.length} pals in the parade`}>
      {all.slice(-8).map((p, i) => (
        <div key={i} className="grid h-14 w-11 place-items-end justify-center">
          {p ? (
            <motion.svg viewBox="-75 -125 150 130" width={50} height={44} style={{ overflow: 'visible' }} initial={{ y: -40, scale: .4 }} animate={dance ? { y: [0, -9, 0], scale: 1 } : { y: 0, scale: 1 }}
              transition={dance ? { y: { duration: .5, repeat: Infinity, delay: i * .08 }, scale: { type: 'spring', stiffness: 420, damping: 17 } } : { type: 'spring', stiffness: 420, damping: 17 }}>
              <MiniPal pal={p} size={78} mood="happy" />
            </motion.svg>
          ) : <span className="mb-1 block size-8 rounded-xl border-2 border-dashed border-line" />}
        </div>
      ))}
    </div>
  )
}
const Board = ({ children }: { children: ReactNode }) => <div className="mt-3 overflow-hidden rounded-3xl bg-soft shadow-[inset_0_0_0_2px_var(--color-line)]">{children}</div>

/* ---- Box pals ---- */

const RUN = 5
type Carry = { from: 'tray' | number; k: number; part: Part; r: number; x: number; y: number; moved: boolean }

function Pals() {
  const [level, setLevel] = useState<PalLevel>('Learn')
  const [run, setRun] = useState(0)
  return <>
    <div className="mb-3"><Segmented value={level} onChange={l => { setLevel(l); setRun(r => r + 1) }} options={PAL_LEVELS.map(v => ({ v, label: v }))} /></div>
    <PalsRun key={`${level}${run}`} level={level} onAgain={() => setRun(r => r + 1)} />
  </>
}

function PalsRun({ level, onAgain }: { level: PalLevel; onAgain: () => void }) {
  const cast = useMemo(() => shuffle(Math.random, [...PALS]).slice(0, RUN), [])
  const [k, setK] = useState(0)
  const [round, setRound] = useState(() => palRound(level))
  const [on, setOn] = useState(round.start)
  const [tray, setTray] = useState<(Part | null)[]>(round.tray)
  const [hand, setHand] = useState<number | null>(null)
  const [carry, setCarry] = useState<Carry | null>(null)
  const [hot, setHot] = useState<number | null>(null)
  const [bump, setBump] = useState<readonly [number, number] | null>(null)
  const [phase, setPhase] = useState<'make' | 'fold' | 'alive' | 'silly'>('make')
  const [flops, setFlops] = useState(0)
  const [first, setFirst] = useState(0)
  const [clean, setClean] = useState(true)
  const [done, setDone] = useState<PalLook[]>([])
  const [said, setSaid] = useState<string | null>(null)
  const [pi, react] = usePi('think')
  const later = useRef(0)
  useEffect(() => () => clearTimeout(later.current), [])
  const pal = cast[k], { net } = round
  const wrong = useMemo(() => wrongSquares(net, on, round.turns), [net, on, round.turns])
  const mine = (i: number) => !round.start[i]
  const ready = tray.every(t => t === null)

  const put = (i: number, part: Part, r: number, from: 'tray' | number, slot: number) => {
    if (!mine(i) || i === net.face) return false
    const was = on[i], n = on.slice(), t = tray.slice()
    // Auto-turned to stand up on the box, until turning is part of the puzzle.
    n[i] = { part, r: round.turns ? r : net.up[i] }
    if (from === 'tray') t[slot] = was ? (was.part as Part) : null
    else if (from !== i) n[from] = was ? { part: was.part, r: round.turns ? was.r : net.up[from] } : null
    setOn(n); setTray(t); setHand(null); setBump([i, (bump?.[1] ?? 0) + 1]); sfx.stamp(); sfx.squish(n.filter(Boolean).length); buzz(12); setSaid(null)
    return true
  }
  /** The tray with one more sticker in it. */
  const stow = (part: Part) => { const t = tray.slice(), free = t.indexOf(null); if (free < 0) t.push(part); else t[free] = part; return t }
  const off = (i: number) => { const s = on[i]; if (s) { setTray(stow(s.part as Part)); setOn(on.map((x, j) => (j === i ? null : x))) } }
  const tapSquare = (i: number) => {
    if (phase !== 'make' || carry?.moved) return
    if (hand !== null && tray[hand]) { put(i, tray[hand]!, 0, 'tray', hand); return }
    const s = on[i]
    if (!s) { setSaid('Pick a sticker first, then tap a square.'); return }
    if (!mine(i)) { setSaid('That one is printed on. It stays put.'); sfx.bump(); return }
    if (round.turns) { setOn(on.map((x, j) => (j === i ? { ...x!, r: (x!.r + 1) % 4 } : x))); setBump([i, (bump?.[1] ?? 0) + 1]); sfx.dial(s.r); return }
    // Peel it off, back to the first free place in the tray.
    off(i); sfx.retract()
  }

  // Dragging a sticker, from the tray or from a square.
  const under = (x: number, y: number) => { const el = document.elementFromPoint?.(x, y)?.closest?.('[data-sq]'); return el ? Number(el.getAttribute('data-sq')) : null }
  const live = useRef({ carry, put, off })
  live.current = { carry, put, off }
  const held = carry !== null
  useEffect(() => {
    if (!held) return
    const move = (e: PointerEvent) => {
      const c = live.current.carry
      if (!c) return
      const moved = c.moved || Math.hypot(e.clientX - c.x, e.clientY - c.y) > 8
      if (!moved) return
      e.preventDefault(); setCarry({ ...c, x: e.clientX, y: e.clientY, moved }); setHot(under(e.clientX, e.clientY))
    }
    const up = (e: PointerEvent) => {
      const c = live.current.carry, i = under(e.clientX, e.clientY)
      // Dropped anywhere but on a free square, it goes back; one peeled off the paper goes back to the tray.
      if (c?.moved && (i === null || !live.current.put(i, c.part, c.r, c.from, c.k))) { sfx.retract(); if (c.from !== 'tray' && i === null) live.current.off(c.from) }
      setHot(null); window.setTimeout(() => setCarry(null), 0)
    }
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
  }, [held])

  const fold = () => { setPhase('fold'); setSaid(null); setHand(null) }
  const settled = () => {
    if (wrong.length === 0) {
      setPhase('alive'); react('party'); setDone([...done, pal]); setSaid(`${pal.name} is awake!${clean ? ' First try, too.' : ''}`)
      if (clean) setFirst(f => f + 1)
      return
    }
    setPhase('silly'); react('giggle'); setSaid(blunder(pal, net, on, wrong)); setFlops(f => f + 1); setClean(false)
    // Flop open again: what was right stays, the rest peels off.
    later.current = window.setTimeout(() => {
      setPhase('make')
      const loose = wrong.filter(mine), keep = on.map((s, i) => (loose.includes(i) && !(s && s.part === PART_OF[net.place[i]]) ? null : s))
      const back = loose.filter(i => !keep[i]).map(i => on[i]?.part as Part)
      setOn(keep); setTray(Array.from({ length: Math.max(back.length, 1) }, (_, i) => back[i] ?? null))
      setSaid(back.length ? 'What was right has stayed on. Where do these go?' : 'All in the right places. Tap the ones to turn.')
    }, 1900)
  }
  const next = () => {
    if (k + 1 >= RUN) { setK(k + 1); sfx.tada(); return }
    const r = palRound(level)
    setK(k + 1); setRound(r); setOn(r.start); setTray(r.tray); setPhase('make'); setClean(true); setSaid(null); setBump(null)
  }

  if (k >= RUN) return (
    <div className="mt-2 rounded-3xl bg-card p-5 text-center shadow-[0_6px_0_var(--color-side)]">
      <h2 className="font-display text-2xl font-bold">What a parade!</h2>
      <p className="mt-1 mb-4 font-semibold text-muted">{first} of {RUN} woke up first try{flops ? `, with ${flops} silly ${flops === 1 ? 'box' : 'boxes'} on the way` : ''}.</p>
      <Queue pals={done} dance />
      <Btn tone="mint" className="mt-5 w-full text-xl" onClick={onAgain}>Five more pals</Btn>
    </div>
  )

  const ask = level === 'Hard' ? `Put ${pal.name} together. Tap a sticker you've placed to turn it.` : `${pal.name} is asleep on the paper. Stick the rest on so it folds up right!`
  return <>
    <Queue pals={done} slots={RUN} />
    <div className="mt-3"><PiSays pi={pi}>{said ?? ask}</PiSays></div>
    <Board>
      <BoxStage key={k} pal={pal} net={net} on={on} folded={phase !== 'make'} wrong={wrong} hot={hot} bumped={bump} ghost={carry?.moved && carry.from !== 'tray' ? carry.from : null} onSquare={tapSquare}
        onGrab={(i, e) => { const s = on[i]; if (phase === 'make' && s && mine(i)) setCarry({ from: i, k: -1, part: s.part as Part, r: s.r, x: e.clientX, y: e.clientY, moved: false }) }}
        onEvent={(e, n) => hear(e, n, pal)} onSettled={settled} />
    </Board>
    <div className="mt-3 flex min-h-24 items-center justify-center gap-2">
      {phase === 'alive' ? <Btn tone="mint" className="w-full text-xl" onClick={next}>{k + 1 >= RUN ? 'See the parade' : 'Next pal'}</Btn>
        : phase !== 'make' ? null
          : ready ? <motion.div className="w-full" initial={{ scale: .8 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 14 }}><Btn tone="violet" className="w-full text-xl" onClick={fold}>Fold it up!</Btn></motion.div>
            : tray.map((part, i) => (
              <div key={i} className="size-16">
                <AnimatePresence>
                  {part && (
                    <motion.button type="button" aria-label={`${pal.words[part]} sticker`} aria-pressed={hand === i} className="block size-16 touch-none cursor-grab" initial={{ scale: 0, rotate: -25 }} exit={{ scale: 0 }}
                      animate={{ scale: hand === i ? 1.16 : 1, rotate: hand === i ? 5 : 0, y: hand === i ? -6 : 0, opacity: carry?.moved && carry.k === i ? .25 : 1 }} transition={{ type: 'spring', stiffness: 480, damping: 18 }}
                      onPointerDown={e => setCarry({ from: 'tray', k: i, part, r: 0, x: e.clientX, y: e.clientY, moved: false })}
                      onClick={() => { if (carry?.moved) return; setHand(hand === i ? null : i); sfx.tap() }}>
                      <svg viewBox="-46 -46 92 92" className="block size-16 drop-shadow-[0_4px_0_rgb(42_31_92/.18)]"><StickerArt pal={pal} part={part} /></svg>
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            ))}
    </div>
    {carry?.moved && (
      <div className="pointer-events-none fixed z-50" style={{ left: carry.x - 40, top: carry.y - 58, transform: 'rotate(-6deg)' }}>
        <svg viewBox="-46 -46 92 92" width={80} height={80} className="drop-shadow-[0_12px_6px_rgb(42_31_92/.3)]"><StickerArt pal={pal} part={carry.part} turn={carry.r} /></svg>
      </div>
    )}
  </>
}

/* ---- Snip ---- */

const SNIP_LEVELS = ['Learn', 'Easy', 'Hard'] as const
type SnipLevel = (typeof SNIP_LEVELS)[number]
const HEAD_START: Record<SnipLevel, number> = { Learn: 4, Easy: 2, Hard: 0 }
/** All eleven shapes, by the name `shapeOf` gives them. */
const ALL = NETS.map(n => [...n])
function snipRound(level: SnipLevel, not?: string) {
  const pool = (level === 'Learn' ? STRAIGHT : level === 'Easy' ? NETS : [...NETS, ...TWISTY]).map(n => norm(n))
  for (;;) {
    const shape = pick(Math.random, pool), name = canon(shape)
    if (name === not) continue
    const ways = OPENINGS.filter((_, i) => openingNames()[i] === name)
    return { name, shape: pick(Math.random, variants(shape)), start: new Set(shuffle(Math.random, [...pick(Math.random, ways)]).slice(0, HEAD_START[level])) as ReadonlySet<number> }
  }
}

function Snip() {
  const [level, setLevel] = useState<SnipLevel>('Learn')
  const [round, setRound] = useState(() => snipRound('Learn'))
  const [n, setN] = useState(0)
  const [cuts, setCuts] = useState<number[]>([])
  const [open, setOpen] = useState<null | boolean>(null)
  const [found, setFound] = useState<string[]>([])
  const [slips, setSlips] = useState(0)
  const [said, setSaid] = useState<string | null>(null)
  const [pi, react] = usePi('think')
  const pal = PALS[n % PALS.length]
  const cut = useMemo(() => new Set([...round.start, ...cuts]), [round, cuts])
  const deal = (l: SnipLevel) => { setLevel(l); setRound(snipRound(l, round.name)); setN(n + 1); setCuts([]); setOpen(null); setSaid(null); setSlips(0) }
  const made = cut.size === 7 ? shapeOf(cut) : null
  const onCut = (e: number) => {
    const next = new Set([...cut, e])
    setCuts([...cuts, e]); sfx.cutTumble(2); buzz(14)
    setSaid(next.size === 7 ? 'It’s coming open…' : level === 'Learn' && !canStill(next, round.name) ? 'Hmm, that cut leads to a different shape. Tape it up and try another?' : null)
  }
  const onOpen = () => {
    const good = made === round.name
    setOpen(good); setFound(f => (made && !f.includes(made) ? [...f, made] : f))
    if (good) { react('party'); sfx.found(); sfx.villager(pal.voice, true); setSaid(slips === 0 ? `${pal.name} is out, and that’s the shape. No tape needed!` : `${pal.name} is out, and that’s the shape!`) }
    else { react('oops'); sfx.womp(); setSaid(`${pal.name} is out, but that’s a different shape. Tape it up and try again?`) }
  }
  const tape = (all: boolean) => { setCuts(all ? [] : cuts.slice(0, -1)); setOpen(null); setSlips(s => s + 1); setSaid(null); sfx.keysFlip(3) }

  return <>
    <div className="mb-3"><Segmented value={level} onChange={deal} options={SNIP_LEVELS.map(v => ({ v, label: v }))} /></div>
    <PiSays pi={pi}>{said ?? <>Someone is stuck inside! Drag to turn the box, tap an edge to snip it. Seven cuts and it falls open: <b className="text-ink">make it this shape</b>.</>}</PiSays>
    <Board>
      <div className="relative">
        <div className="absolute left-3 top-3 z-10 rounded-2xl bg-card px-3 py-2 shadow-[0_4px_0_var(--color-side)]">
          <div className="mb-1 text-[10px] font-extrabold tracking-widest text-muted">OPEN IT INTO</div>
          <Outline sqs={round.shape} size={17} fill={open ? '#22c493' : undefined} />
        </div>
        <div className="num absolute right-3 top-3 z-10 rounded-2xl bg-card px-3 py-1.5 text-sm font-extrabold text-muted shadow-[0_4px_0_var(--color-side)]"><b className="font-display text-xl text-ink">{7 - cut.size}</b> to cut</div>
        <SnipStage key={n} pal={pal} cut={cut} verdict={open} onSnip={() => sfx.cutSnip()} onCut={onCut} onOpen={onOpen}
          onRefuse={() => { sfx.clunk(); react('shrug'); setSaid('That cut would take a piece right off. Leave it on by one edge.') }} />
      </div>
    </Board>
    <div className="mt-4 flex gap-3">
      {open ? <Btn tone="mint" className="w-full text-xl" onClick={() => deal(level)}>Next box</Btn>
        : open === false ? <Btn tone="sun" className="w-full text-xl" onClick={() => tape(true)}>Tape it back up</Btn>
          : <><Btn tone="white" className="flex-1" disabled={cuts.length === 0} onClick={() => tape(false)}>Tape last cut</Btn><Btn tone="white" className="flex-1" onClick={() => deal(level)}>New box</Btn></>}
    </div>
    <div className="mt-4 rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
      <div className="mb-3 flex justify-between text-sm font-extrabold text-muted"><span>A box can open 11 ways</span><span className="num">{found.length} of 11 found</span></div>
      <div className="flex flex-wrap items-center justify-center gap-3">
        {ALL.map(s => { const got = found.includes(canon(s)); return <motion.div key={canon(s)} animate={{ scale: got ? [1, 1.35, 1] : 1 }} transition={{ duration: .5 }}><Outline sqs={norm(s)} size={9} fill={got ? '#ffc83d' : 'var(--color-soft)'} stroke={got ? '#d99a00' : 'var(--color-line)'} /></motion.div> })}
      </div>
    </div>
  </>
}

/* ---- Parade ---- */

type Ask = { pal: PalLook; net: PalNet; part: Part }
function askRound(k: number, last?: PalLook): Ask {
  const sqs = pick(Math.random, variants(pick(Math.random, k < 4 ? STRAIGHT : k < 9 ? NETS : TWISTY)))
  const net = palNet(sqs, Math.floor(Math.random() * 6), k < 3 ? 0 : Math.floor(Math.random() * 4))
  return { pal: pick(Math.random, PALS.filter(p => p !== last)), net, part: pick(Math.random, ['top', 'back', 'feet', ...(k > 5 ? ['back', 'top'] as const : [])] as const) }
}
function Parade() {
  const [k, setK] = useState(0)
  const [q, setQ] = useState(() => askRound(0))
  const [at, setAt] = useState<number | null>(null)
  const [hearts, setHearts] = useState(3)
  const [line, setLine] = useState<PalLook[]>([])
  const [best, setBest] = useState(0)
  const [said, setSaid] = useState<string | null>(null)
  const [pi, react] = usePi('think')
  const timer = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])
  const { pal, net, part } = q
  const right = at !== null && PART_OF[net.place[at]] === part
  // Once you've chosen, the rest of the pal is printed on, so it folds up whole: all but what your square took the place of.
  const on = net.sqs.map((_, i): Sticker | null => {
    const p = PART_OF[net.place[i]]
    if (p === 'face') return { part: p, r: net.up[i] }
    if (at === null) return null
    return i === at ? { part, r: net.up[i] } : p === part ? null : { part: p, r: net.up[i] }
  })
  const wrong = at === null || right ? [] : [at]
  const settled = () => {
    if (right) { setLine([...line, pal]); react('correct') } else { setHearts(h => h - 1); react('oops'); setSaid(blunder(pal, net, on, wrong)) }
    const over = !right && hearts <= 1
    if (over) { setBest(b => Math.max(b, line.length)); return }
    timer.current = window.setTimeout(() => { setK(k + 1); setQ(askRound(k + 1, pal)); setAt(null); setSaid(null) }, right ? 350 : 1700)
  }
  const again = () => { setK(0); setQ(askRound(0)); setAt(null); setHearts(3); setLine([]); setSaid(null) }
  return <>
    <div className="mb-3 flex items-center justify-between px-1 font-extrabold text-muted">
      <span className="num">Parade <b className="font-display text-xl text-ink">{line.length}</b>{best > 0 && <> · best {best}</>}</span>
      <span aria-label={`${hearts} hearts left`} className="flex gap-1 text-2xl leading-none">{[0, 1, 2].map(i => <motion.span key={i} animate={{ scale: i < hearts ? 1 : .8, opacity: i < hearts ? 1 : .22 }} style={{ color: '#ff6b6b' }}>♥</motion.span>)}</span>
    </div>
    <Queue pals={line} slots={5} />
    <div className="mt-3"><PiSays pi={pi}>{said ?? <>Where {/s$/.test(pal.words[part]) ? 'do' : 'does'} {pal.name}’s <b className="text-ink">{pal.words[part]}</b> go? Tap the square.</>}</PiSays></div>
    <Board>
      <BoxStage key={k} quick pal={pal} net={net} on={on} folded={at !== null} wrong={wrong} onSquare={i => { if (at === null) { setAt(i); sfx.stamp() } }} onEvent={(e, n) => hear(e, n, pal)} onSettled={settled} />
    </Board>
    <div className="mt-3 flex min-h-24 items-center justify-center">
      {hearts === 0 ? <Btn tone="mint" className="w-full text-xl" onClick={again}>{line.length} in the parade. Go again?</Btn>
        : at === null && <motion.svg key={k} viewBox="-46 -46 92 92" width={72} height={72} initial={{ scale: 0, rotate: -40 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 380, damping: 14 }}><StickerArt pal={pal} part={part} /></motion.svg>}
    </div>
  </>
}
