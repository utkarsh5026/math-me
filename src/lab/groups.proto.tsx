import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { AnimatePresence, LayoutGroup, motion } from 'motion/react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { Hearts, PiSays } from '../components/KeysPieces'
import { Icon } from '../components/icons'
import { usePi } from '../components/Mascot'
import { loadWords } from '../lib/words'
import { getData } from '../lib/storage'
import { buzz, sfx } from '../lib/sound'
import { decoys, judge, LEVELS, makeBoard, makePool, RULE_IDS, RULES, type Board, type Level, type RuleId } from './groups.logic'

/**
 * Groups (word sorting by rule), lab prototype. Two directions:
 *
 *  - Tiles: a 4×4 grid of word tiles. Tap four, press Group. A right group
 *    flies up into a coloured band that names its rule and lights up the
 *    letters that show it.
 *  - Bins: four rule bins under a pile of words. Easy names every bin, Medium
 *    two, Hard none ("?"). Tap a word, then a bin. A bin checks itself when it
 *    holds four.
 *
 * Boards are real: made by ./groups.logic.ts from the everyday word list and
 * checked against the whole rule book, so there is exactly one way to sort
 * every board. Nothing here is saved, and no XP is given.
 */

const HEARTS = 3
const TONES: Tone[] = ['sun', 'mint', 'sky', 'pink']
type Dir = 'tiles' | 'bins'

/** Proposed new sound: four words snap into a group. Four quick triangle plucks up C major (C6 E6 G6 C7), then a soft low thud. */
function sortSound() {
  if (!getData().sound) return
  try {
    const ctx = new AudioContext()
    const tone = (f: number, at: number, len: number, type: OscillatorType, vol: number, to?: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = type; o.frequency.setValueAtTime(f, ctx.currentTime + at)
      if (to) o.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + at + len)
      g.gain.setValueAtTime(vol, ctx.currentTime + at); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + len)
      o.connect(g).connect(ctx.destination); o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + len + 0.02)
    }
    ;[1046, 1318, 1568, 2093].forEach((f, i) => tone(f, i * 0.035, 0.06, 'triangle', 0.08))
    tone(190, 0.16, 0.12, 'sine', 0.16, 110)
  } catch { /* no audio */ }
}

/** A word with the letters that show its rule lit up. ABC words climb like stairs, ZYX words go down, mirror words get a mirror line. */
function Word({ w, rule, tone, size = 'md' }: { w: string; rule?: RuleId; tone?: Tone; size?: 'md' | 'sm' }) {
  const marks = rule ? new Set(RULES[rule].marks(w)) : new Set<number>()
  const stairs = rule === 'abc' ? -1 : rule === 'zyx' ? 1 : 0
  const mid = w.length / 2
  return (
    <span className={`relative inline-flex font-display font-bold uppercase tracking-wide ${size === 'md' ? 'text-[15px]' : 'text-[13px]'}`}>
      {[...w].map((c, i) => (
        <motion.span key={i} initial={false}
          animate={{ y: stairs && rule ? stairs * (i - mid) * 1.5 : 0 }}
          transition={{ type: 'spring', stiffness: 500, damping: 26, delay: i * 0.03 }}
          className={`inline-block rounded-md px-[1px] ${marks.has(i) && !stairs && rule !== 'mirror' ? 'bg-card/90 text-ink' : ''}`}
          style={marks.has(i) && tone && rule !== 'mirror' && !stairs ? { boxShadow: `0 2px 0 ${PALETTE[tone][1]}` } : undefined}>{c}</motion.span>
      ))}
      {rule === 'mirror' && <span className="absolute inset-y-[-2px] left-1/2 w-0 border-l-2 border-dashed border-current opacity-60" />}
    </span>
  )
}

/** A solved group: its rule, then its four words with the rule lit up. */
function Band({ rule, words, tone, trap }: { rule: RuleId; words: string[]; tone: Tone; trap?: string[] }) {
  const [face, side, ink] = PALETTE[tone]
  return (
    <motion.div layout initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 26 }}
      className="rounded-2xl px-3 py-2 text-center" style={{ background: face, color: ink, boxShadow: `0 4px 0 ${side}` }}>
      <div className="font-display text-sm font-bold">{RULES[rule].name}</div>
      <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
        {words.map(w => <span key={w} className="relative"><Word w={w} rule={rule} tone={tone} size="sm" />
          {trap?.includes(w) && <span className="absolute -right-2 -top-2 text-[10px]" title="trap">★</span>}</span>)}
      </div>
    </motion.div>
  )
}

/** The rule chips over the board: shown rules by name, hidden ones as "?". */
function RuleChips({ board, solved }: { board: Board; solved: number[] }) {
  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {board.rules.map((r, i) => {
        const open = i < board.shown || solved.includes(i)
        return <span key={r} className={`rounded-full px-2.5 py-1 text-xs font-bold ${solved.includes(i) ? 'line-through opacity-50' : ''}`}
          style={{ background: open ? PALETTE[TONES[i]][0] : 'var(--color-soft)', color: open ? PALETTE[TONES[i]][2] : 'var(--color-muted)' }}>
          {open ? RULES[r].name : '? hidden rule'}
        </span>
      })}
    </div>
  )
}

/** What Pi says after a wrong group: one away, a trap (the four share a rule but it isn't a group), or just no. */
function wrongLine(board: Board, pick: string[]): string {
  const j = judge(board, pick)
  const shared = RULE_IDS.find(id => pick.every(w => RULES[id].test(w)))
  if (shared) return `They do all fit "${RULES[shared].name}", but one of them is needed somewhere else. A trap!`
  if ('closest' in j && j.closest === 3) return 'One away! Three of those belong together.'
  return 'Not a group. Look at the letters, not the meaning.'
}

function useGame(board: Board) {
  const [solved, setSolved] = useState<number[]>([])
  const [hearts, setHearts] = useState(HEARTS)
  const [line, setLine] = useState('Find four words that share a letter rule.')
  const [pi, react] = usePi('focus')
  const lost = hearts <= 0, won = solved.length === 4
  const left = board.words.filter(w => !solved.some(i => board.groups[i].includes(w)))
  /** `allowed`: which answer groups this pick may be (Bins: a named bin takes only its own group). */
  const tryGroup = (pick: string[], allowed?: number[]): boolean => {
    const j = judge(board, pick)
    if ('group' in j && (!allowed || allowed.includes(j.group))) {
      sortSound(); buzz(20)
      const next = [...solved, j.group]
      setSolved(next)
      if (next.length === 4) { sfx.win(); react('party'); setLine(hearts === HEARTS ? 'Sorted with no slips! Three stars.' : 'Sorted!') }
      else { react('correct'); setLine(`${RULES[board.rules[j.group]].name}! ${4 - next.length} groups to go.`) }
      return true
    }
    sfx.wrong(); buzz(80); react('oops')
    const h = hearts - 1
    setHearts(h)
    const own = allowed?.length === 1 ? allowed[0] : undefined
    setLine(h <= 0 ? 'Out of hearts. Here is how the board sorts.'
      : 'group' in j ? `Right four, wrong bin! Those are "${RULES[board.rules[j.group]].name}".`
        : own !== undefined && pick.every(w => RULES[board.rules[own]].test(w))
          ? `All four fit "${RULES[board.rules[own]].name}", but one of them is needed in another bin.`
          : wrongLine(board, pick))
    return false
  }
  return { solved, hearts, line, pi, lost, won, left, tryGroup }
}

/** Direction A: tap four tiles, press Group. */
function Tiles({ board }: { board: Board }) {
  const g = useGame(board)
  const [pick, setPick] = useState<string[]>([])
  const [order, setOrder] = useState(board.words)
  const [shake, setShake] = useState(0)
  const toggle = (w: string) => { sfx.tap(); setPick(p => p.includes(w) ? p.filter(x => x !== w) : p.length < 4 ? [...p, w] : p) }
  const done = g.won || g.lost
  const shown = done ? [...g.solved, ...[0, 1, 2, 3].filter(i => !g.solved.includes(i))] : g.solved
  return (
    <LayoutGroup>
      <div className="mb-2 flex items-center justify-between"><RuleChips board={board} solved={g.solved} /><Hearts n={g.hearts} of={HEARTS} /></div>
      <div className="mb-2 grid gap-2">{shown.map(i => <Band key={i} rule={board.rules[i]} words={board.groups[i]} tone={TONES[i]} trap={board.traps} />)}</div>
      {!done && <motion.div key={shake} animate={shake ? { x: [0, -8, 8, -5, 5, 0] } : {}} transition={{ duration: 0.3 }} className="grid grid-cols-4 gap-2">
        {order.filter(w => g.left.includes(w)).map(w => {
          const on = pick.includes(w)
          return <motion.button layout key={w} onClick={() => toggle(w)} whileTap={{ scale: 0.94 }}
            transition={{ type: 'spring', stiffness: 700, damping: 30 }}
            className="flex h-14 items-center justify-center rounded-2xl"
            style={{ background: on ? PALETTE.violet[0] : 'var(--color-card)', color: on ? '#fff' : 'var(--color-ink)', boxShadow: `0 ${on ? 2 : 4}px 0 ${on ? PALETTE.violet[1] : 'var(--color-side)'}`, transform: on ? 'translateY(2px)' : undefined }}>
            <Word w={w} />
          </motion.button>
        })}
      </motion.div>}
      <div className="my-3"><PiSays pi={g.pi}>{g.line}</PiSays></div>
      {!done && <div className="grid grid-cols-3 gap-2">
        <Btn tone="white" onClick={() => setOrder(o => [...o].sort(() => Math.random() - 0.5))}>Shuffle</Btn>
        <Btn tone="white" onClick={() => setPick([])} disabled={!pick.length}>Clear</Btn>
        <Btn tone="mint" disabled={pick.length !== 4} onClick={() => { if (!g.tryGroup(pick)) setShake(s => s + 1); setPick([]) }}>Group</Btn>
      </div>}
    </LayoutGroup>
  )
}

/** Direction B: tap a word, then a bin. A bin checks itself at four. */
function Bins({ board }: { board: Board }) {
  const g = useGame(board)
  const [held, setHeld] = useState<string | null>(null)
  const [bins, setBins] = useState<string[][]>([[], [], [], []])
  const [bounce, setBounce] = useState(-1)
  /** Which answer group sits in each bin once it's right (Hard bins take whichever group you build). */
  const [owner, setOwner] = useState<(number | null)[]>([null, null, null, null])
  const inBin = new Set(bins.flat())
  const pile = g.left.filter(w => !inBin.has(w) && !owner.some((o, i) => o !== null && bins[i].includes(w)))
  const done = g.won || g.lost
  /** When the board ends, which group each bin shows: its own, or (for "?" bins) the next unsorted one. */
  const reveal = useMemo(() => {
    const out = [...owner]
    const spare = [0, 1, 2, 3].filter(i => i >= board.shown && !owner.includes(i))
    for (let b = 0; b < 4; b++) if (out[b] === null) out[b] = b < board.shown ? b : spare.shift() ?? null
    return out
  }, [owner, board.shown])
  const drop = (b: number) => {
    if (!held || owner[b] !== null || bins[b].length >= 4) return
    sfx.tap()
    const nb = bins.map((x, i) => i === b ? [...x, held] : x.filter(w => w !== held))
    setBins(nb); setHeld(null)
    if (nb[b].length === 4) {
      const allowed = b < board.shown ? [b] : [0, 1, 2, 3].filter(i => i >= board.shown && !g.solved.includes(i))
      const j = judge(board, nb[b])
      if (g.tryGroup(nb[b], allowed)) setOwner(o => o.map((x, i) => i === b ? ('group' in j ? j.group : x) : x))
      else { setBounce(b); setTimeout(() => { setBins(bb => bb.map((x, i) => i === b ? [] : x)); setBounce(-1) }, 350) }
    }
  }
  const back = (w: string) => { if (!done) { sfx.tap(); setBins(bb => bb.map(x => x.filter(y => y !== w))) } }
  return (
    <LayoutGroup>
      <div className="mb-2 flex items-center justify-between"><span className="text-sm font-bold text-muted">{4 - g.solved.length} bins to fill</span><Hearts n={g.hearts} of={HEARTS} /></div>
      <div className="mb-3 flex min-h-24 flex-wrap justify-center gap-2 rounded-3xl bg-soft p-3">
        {!done && pile.map(w => (
          <motion.button layout layoutId={`w-${w}`} key={w} onClick={() => { sfx.tap(); setHeld(h => h === w ? null : w) }} whileTap={{ scale: 0.94 }}
            className="rounded-2xl px-3 py-2"
            style={{ background: held === w ? PALETTE.violet[0] : 'var(--color-card)', color: held === w ? '#fff' : 'var(--color-ink)', boxShadow: `0 3px 0 ${held === w ? PALETTE.violet[1] : 'var(--color-side)'}` }}>
            <Word w={w} />
          </motion.button>
        ))}
        {done && <span className="self-center font-bold text-muted">{g.won ? 'All sorted.' : 'Here is how it sorts.'}</span>}
      </div>
      <div className="grid grid-cols-2 gap-2">
        {[0, 1, 2, 3].map(b => {
          const o = done ? reveal[b] : owner[b]
          const named = o !== null ? board.rules[o] : b < board.shown ? board.rules[b] : null
          const tone = TONES[o ?? b]
          const [face, side, ink] = PALETTE[tone]
          const words = done && o !== null ? board.groups[o] : bins[b]
          return (
            <motion.button key={b} onClick={() => drop(b)} animate={bounce === b ? { x: [0, -8, 8, -5, 5, 0] } : {}} transition={{ duration: 0.3 }}
              className="flex min-h-32 flex-col items-center gap-1 rounded-3xl p-2"
              style={{ background: named || owner[b] !== null ? face : 'var(--color-card)', color: named || owner[b] !== null ? ink : 'var(--color-ink)', boxShadow: `0 4px 0 ${named || owner[b] !== null ? side : 'var(--color-side)'}`, outline: held && owner[b] === null ? `2px dashed ${side}` : undefined }}>
              <span className="font-display text-sm font-bold">{named ? RULES[named].name : '?'}</span>
              {named && <span className="text-[11px] font-semibold opacity-80">{RULES[named].hint}</span>}
              <div className="flex flex-wrap justify-center gap-1">
                {words.map(w => (
                  <motion.span layout layoutId={`w-${w}`} key={w} onClick={e => { e.stopPropagation(); if (owner[b] === null) back(w) }}
                    className="rounded-xl bg-card/70 px-2 py-1 text-ink"><Word w={w} rule={o !== null ? named ?? undefined : undefined} tone={tone} size="sm" /></motion.span>
                ))}
              </div>
              {owner[b] === null && !done && <span className="mt-auto text-xs font-bold opacity-60">{bins[b].length}/4</span>}
            </motion.button>
          )
        })}
      </div>
      <div className="mt-3"><PiSays pi={g.pi}>{g.line}</PiSays></div>
    </LayoutGroup>
  )
}

/** Every rule this level can use, with an example, so Hard's hidden rules are never a guess from nowhere. */
function RuleBook({ level }: { level: Level }) {
  return (
    <Card className="mb-3">
      <div className="mb-2 font-display font-bold">Rule book · {level}</div>
      <ul className="grid gap-1.5">{LEVELS[level].rules.map(id => (
        <li key={id} className="flex items-center justify-between gap-2 text-sm">
          <span><b>{RULES[id].name}</b> <span className="text-muted">· {RULES[id].hint}</span></span>
          <span className="rounded-lg bg-soft px-2 py-0.5"><Word w={RULES[id].example.toLowerCase()} rule={id} tone="sun" size="sm" /></span>
        </li>
      ))}</ul>
    </Card>
  )
}

function Note({ children }: { children: ReactNode }) {
  return <div className="mt-4 rounded-2xl bg-soft p-3 text-sm font-semibold leading-snug text-body">{children}</div>
}

export default function GroupsProto() {
  const [dir, setDir] = useState<Dir>('bins')
  const [level, setLevel] = useState<Level>('easy')
  const [pool, setPool] = useState<string[] | null>(null)
  const [board, setBoard] = useState<Board | null>(null)
  const [n, setN] = useState(0)
  const [book, setBook] = useState(false)
  useEffect(() => { loadWords().then(d => setPool(makePool([3, 4, 5, 6].flatMap(k => d[k as 3].common)))) }, [])
  useEffect(() => { if (pool) setBoard(makeBoard(level, pool, Math.random)) }, [pool, level, n])
  const info = useMemo(() => board && { decoys: decoys(board).length }, [board])
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Groups" sub="Sort 16 words into 4 groups by letter rules." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={dir} onChange={setDir} options={[{ v: 'tiles', label: 'A · Tiles' }, { v: 'bins', label: 'B · Bins' }]} />
        <Segmented value={level} onChange={setLevel} options={[{ v: 'easy', label: 'Easy' }, { v: 'medium', label: 'Medium' }, { v: 'hard', label: 'Hard' }]} />
      </div>
      <div className="mb-3 flex flex-wrap gap-2">
        <Chip on={false} onClick={() => setN(x => x + 1)}><Icon name="refresh" size={16} /> New board</Chip>
        <Chip on={book} onClick={() => setBook(b => !b)}><Icon name="book" size={16} /> Rule book</Chip>
        <Chip on={false} onClick={sortSound}>♪ Group sound (new)</Chip>
        <Chip on={false} onClick={() => sfx.wrong()}>♪ Wrong</Chip>
        <Chip on={false} onClick={() => sfx.win()}>♪ Board done</Chip>
      </div>
      <AnimatePresence>{book && <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}><RuleBook level={level} /></motion.div>}</AnimatePresence>
      {!board ? <p className="font-bold text-muted">Making a board…</p>
        : dir === 'tiles' ? <Tiles key={`${n}-${level}-t-${board.words.join()}`} board={board} /> : <Bins key={`${n}-${level}-b-${board.words.join()}`} board={board} />}
      {board && info && <Note>
        This board: {board.rules.map(r => RULES[r].name).join(', ')}. Traps (fit two of its rules): {board.traps.join(', ').toUpperCase() || 'none'}.
        Other groups of four that share a rule but can't be finished: {info.decoys}. Checked: only one way to sort all 16.
        {' '}{LEVELS[level].shown === 4 ? 'Easy shows every rule.' : LEVELS[level].shown === 2 ? 'Medium shows two rules; the other two show once you sort them.' : 'Hard shows no rules until you sort them.'}
      </Note>}
    </div>
  )
}
