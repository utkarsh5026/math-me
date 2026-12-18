import confetti from 'canvas-confetti'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Btn, Card, Chip, PageTitle, PALETTE, Segmented, type Tone } from '../components/ui'
import { Icon } from '../components/icons'
import Mascot, { usePi } from '../components/Mascot'
import { getData } from '../lib/storage'
import { loadWords, type Dict } from '../lib/words'

/**
 * Word square prototypes (dev-only lab, see .claude/commands/prototype-mode.md).
 *
 * Fill a small grid so every row and every column is a word. Three looks:
 *  - Tray: some letters are given; the rest wait as candy tiles in a tray.
 *  - Jelly: no letters given; the grid is split into jelly patches and each
 *    patch shows only which letters go inside it.
 *  - Counters: type letters; a bubble on every row and column counts how many
 *    words still fit it, so the tightest line shows itself.
 *
 * Fake boards only (picked from the real word lists by hand). Nothing here is
 * saved, scored or checked for a unique solution; the real mode's generator
 * will keep only boards with exactly one answer.
 */

type Look = 'tray' | 'jelly' | 'counters'
type Size = 3 | 4 | 5
type Line = { kind: 'row' | 'col'; i: number }
type LineState = 'open' | 'good' | 'bad'

// Each board: the answer's rows. 3×3 and 4×4 use different words across and down; 5×5 is a classic square (same words both ways), since no 5×5 of everyday words has ten different ones.
const BOARDS: Record<Size, { rows: string[]; given: [number, number][]; regions: number[][] }> = {
  3: {
    rows: ['CAT', 'AGO', 'PEN'], // down: CAP AGE TON
    given: [[0, 0], [1, 1], [2, 2]],
    regions: [[0, 0, 1], [0, 2, 1], [2, 2, 1]],
  },
  4: {
    rows: ['SHOP', 'LINE', 'IDEA', 'DESK'], // down: SLID HIDE ONES PEAK
    given: [[0, 0], [0, 3], [1, 1], [2, 2], [3, 0], [3, 3]],
    regions: [[0, 0, 1, 1], [0, 2, 2, 1], [0, 2, 3, 1], [2, 3, 3, 3]],
  },
  5: {
    rows: ['ALTER', 'LEAVE', 'TAKES', 'EVENT', 'RESTS'], // the same five down
    given: [[0, 0], [1, 1], [2, 2], [3, 3], [4, 4], [0, 4], [4, 0], [1, 3], [3, 1]],
    regions: [[0, 0, 0, 1, 1], [0, 2, 2, 1, 1], [0, 2, 3, 3, 1], [4, 2, 2, 3, 3], [4, 4, 4, 4, 3]],
  },
}
const REGION_TONES: Tone[] = ['pink', 'sky', 'lime', 'orange', 'lilac']

// ---- Sounds (proposed; would move into sfx when built) ----
let ctx: AudioContext | null = null
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)())
function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', vol = 0.16, to?: number) {
  const c = ac(), o = c.createOscillator(), g = c.createGain()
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
const soundOn = () => { try { return getData().sound } catch { return false } }
const NOTES = [523, 587, 659, 784, 880, 988, 1047] // C major pentatonic-ish, low to high
const snd = {
  /** A tile lands: a short wooden plink, higher the fuller its row is. */
  plink(fill = 0) { if (!soundOn()) return; const f = NOTES[Math.min(fill, NOTES.length - 1)]; tone(f, 0, 0.07, 'triangle', 0.14); tone(f * 2, 0, 0.04, 'sine', 0.05) },
  /** A jelly letter lands: a soft downward squish. */
  squish() { if (!soundOn()) return; tone(420, 0, 0.12, 'sine', 0.16, 220); tone(900, 0.02, 0.05, 'triangle', 0.04) },
  /** A row or column becomes a word: a quick major triad. */
  chime(n = 0) { if (!soundOn()) return; const b = 523 * Math.pow(2, Math.min(n, 9) / 12); tone(b, 0, 0.14, 'triangle'); tone(b * 1.26, 0.05, 0.14, 'triangle', 0.13); tone(b * 1.5, 0.1, 0.2, 'triangle', 0.12) },
  /** A full line that isn't a word: a soft low bonk (gentler than sfx.wrong, since it is a normal step). */
  bonk() { if (!soundOn()) return; tone(200, 0, 0.12, 'square', 0.06, 150); tone(150, 0.07, 0.14, 'square', 0.05) },
  /** A counter reaches one word: a bright tick. */
  tick() { if (!soundOn()) return; tone(1320, 0, 0.05, 'triangle', 0.1); tone(1760, 0.04, 0.08, 'triangle', 0.08) },
  /** The square is solved: one rising note per row, then per column, then a sparkle. */
  win(n: number) { if (!soundOn()) return; for (let i = 0; i < n * 2; i++) tone(NOTES[i % NOTES.length] * (i >= n ? 1.5 : 1), i * 0.11, 0.16, 'triangle', 0.13); tone(2093, n * 0.22 + 0.05, 0.4, 'sine', 0.08) },
}

// ---- Board helpers ----
const empty = (n: number) => Array.from({ length: n }, () => Array<string | null>(n).fill(null))
const lineCells = (l: Line, n: number): [number, number][] => Array.from({ length: n }, (_, k) => (l.kind === 'row' ? [l.i, k] : [k, l.i]))
const allLines = (n: number): Line[] => [...Array.from({ length: n }, (_, i) => ({ kind: 'row' as const, i })), ...Array.from({ length: n }, (_, i) => ({ kind: 'col' as const, i }))]
const key = (l: Line) => `${l.kind}${l.i}`

/** How many words of the list fit a line with some letters fixed. */
function fits(dict: Dict | null, pattern: (string | null)[]): number | null {
  if (!dict) return null
  let c = 0
  outer: for (const w of dict.all) {
    for (let k = 0; k < pattern.length; k++) if (pattern[k] && pattern[k] !== w[k].toUpperCase()) continue outer
    c++
  }
  return c
}

function useDicts() {
  const [d, setD] = useState<Record<number, Dict> | null>(null)
  useEffect(() => { loadWords().then(setD) }, [])
  return d
}

function lineState(grid: (string | null)[][], l: Line, n: number, dict: Dict | null, answer: string[]): LineState {
  const letters = lineCells(l, n).map(([r, c]) => grid[r][c])
  if (letters.some(x => !x)) return 'open'
  const w = letters.join('')
  const right = l.kind === 'row' ? answer[l.i] : answer.map(r => r[l.i]).join('')
  return (dict ? dict.has(w.toLowerCase()) : w === right) ? 'good' : 'bad'
}

// ---- The shared play board ----

interface TrayTile { id: number; ch: string; at: [number, number] | null }

function makeTray(size: Size): TrayTile[] {
  const b = BOARDS[size]
  const isGiven = (r: number, c: number) => b.given.some(([gr, gc]) => gr === r && gc === c)
  const out: TrayTile[] = []
  b.rows.forEach((row, r) => [...row].forEach((ch, c) => { if (!isGiven(r, c)) out.push({ id: out.length, ch, at: null }) }))
  // A fixed shuffle so the tray doesn't spell the answer.
  return out.map((t, i) => ({ t, k: (i * 7 + 3) % out.length })).sort((a, b2) => a.k - b2.k).map(x => x.t)
}

function Board({ look, size, onWin }: { look: Look; size: Size; onWin: () => void }) {
  const n = size
  const b = BOARDS[size]
  const dicts = useDicts()
  const dict = dicts ? dicts[n] : null
  const isGiven = (r: number, c: number) => look !== 'jelly' && b.given.some(([gr, gc]) => gr === r && gc === c)
  const [tray, setTray] = useState<TrayTile[]>(() => makeTray(size))
  const [jelly, setJelly] = useState<(string | null)[][]>(() => empty(n))
  const [typed, setTyped] = useState<(string | null)[][]>(() => empty(n))
  const [sel, setSel] = useState<number | null>(null) // tray tile id
  const [cell, setCell] = useState<[number, number] | null>(null) // jelly / counters cursor
  const [shake, setShake] = useState<Record<string, number>>({})
  const [hint, setHint] = useState(0)
  const [won, setWon] = useState(false)
  const [sweep, setSweep] = useState(-1)
  const [pi, react] = usePi('think')
  const prev = useRef<Record<string, LineState>>({})

  // Reset when the look or size changes.
  useEffect(() => {
    setTray(makeTray(size)); setJelly(empty(n)); setTyped(empty(n)); setSel(null); setCell(null); setHint(0); setWon(false); setSweep(-1); prev.current = {}
  }, [look, size, n])

  const grid = useMemo(() => {
    const g = empty(n)
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
      if (isGiven(r, c)) g[r][c] = b.rows[r][c]
      else if (look === 'jelly') g[r][c] = jelly[r][c]
      else if (look === 'counters') g[r][c] = typed[r][c]
    }
    if (look === 'tray') for (const t of tray) if (t.at) g[t.at[0]][t.at[1]] = t.ch
    return g
  }, [tray, jelly, typed, look, n, b])

  const states = useMemo(() => Object.fromEntries(allLines(n).map(l => [key(l), lineState(grid, l, n, dict, b.rows)])) as Record<string, LineState>, [grid, n, dict, b])

  // React to lines turning good or bad.
  useEffect(() => {
    let goods = 0, newGood = false, newBad = false
    for (const l of allLines(n)) {
      const k = key(l), s = states[k]
      if (s === 'good') goods++
      if (s !== prev.current[k]) {
        if (s === 'good') newGood = true
        if (s === 'bad') { newBad = true; setShake(x => ({ ...x, [k]: (x[k] ?? 0) + 1 })) }
      }
    }
    if (newBad) { snd.bonk(); react('oops') } else if (newGood) { snd.chime(goods); react('correct') }
    prev.current = states
    if (!won && goods === 2 * n) {
      setWon(true)
      snd.win(n)
      react('party')
      for (let i = 0; i < 2 * n; i++) setTimeout(() => setSweep(i), i * 110)
      setTimeout(() => { setSweep(-1); confetti({ particleCount: 90, spread: 90, origin: { y: 0.45 }, disableForReducedMotion: true }); onWin() }, 2 * n * 110 + 80)
    }
  }, [states])

  const fillOf = (r: number) => grid[r].filter(Boolean).length

  // ---- Moves ----
  function tapCell(r: number, c: number) {
    if (won || isGiven(r, c)) return
    if (look === 'tray') {
      const here = tray.find(t => t.at && t.at[0] === r && t.at[1] === c)
      if (sel != null) {
        setTray(ts => ts.map(t => (t.id === sel ? { ...t, at: [r, c] } : here && t.id === here.id ? { ...t, at: null } : t)))
        setSel(null)
        snd.plink(fillOf(r) + (here ? 0 : 1))
      } else if (here) {
        setTray(ts => ts.map(t => (t.id === here.id ? { ...t, at: null } : t)))
      }
      return
    }
    setCell([r, c])
  }
  function tapTray(id: number) { if (!won) setSel(s => (s === id ? null : id)) }
  function putLetter(ch: string) {
    if (!cell || won) return
    const [r, c] = cell
    if (look === 'jelly') { setJelly(g => g.map((row, i) => row.map((x, j) => (i === r && j === c ? ch : x)))); snd.squish() } else { setTyped(g => g.map((row, i) => row.map((x, j) => (i === r && j === c ? ch : x)))); snd.plink(fillOf(r) + 1) }
    // Move the cursor along the row.
    const next = c + 1 < n ? [r, c + 1] : r + 1 < n ? [r + 1, 0] : null
    setCell(next as [number, number] | null)
  }
  function clearLetter() {
    if (!cell) return
    const [r, c] = cell
    const f = (g: (string | null)[][]) => g.map((row, i) => row.map((x, j) => (i === r && j === c ? null : x)))
    if (look === 'jelly') setJelly(f); else setTyped(f)
  }

  // ---- Demo buttons ----
  function fillRow(r: number, wrong = false) {
    const target = [...b.rows[r]]
    if (wrong) { const t = target[1]; target[1] = target[n - 1]; target[n - 1] = t; if (target.join('') === b.rows[r]) target.reverse() }
    if (look === 'tray') {
      setTray(ts => {
        const out = ts.map(t => ({ ...t, at: t.at && t.at[0] === r ? null : t.at }))
        for (let c = 0; c < n; c++) {
          if (isGiven(r, c)) continue
          const t = out.find(x => !x.at && x.ch === target[c])
          if (t) t.at = [r, c]
        }
        return [...out]
      })
    } else {
      const f = (g: (string | null)[][]) => g.map((row, i) => (i === r ? row.map((x, c) => (isGiven(r, c) ? x : target[c])) : row))
      if (look === 'jelly') setJelly(f); else setTyped(f)
    }
    snd.plink(n)
  }
  function solve() { for (let r = 0; r < n; r++) setTimeout(() => fillRow(r), r * 160) }
  function reset() { setTray(makeTray(size)); setJelly(empty(n)); setTyped(empty(n)); setSel(null); setCell(null); setHint(0); setWon(false); prev.current = {} }

  // ---- Counters (Counters look, and Tray's first hint step) ----
  const showCounts = look === 'counters' || (look === 'tray' && hint >= 1)
  const counts = useMemo(() => Object.fromEntries(allLines(n).map(l => [key(l), fits(dict, lineCells(l, n).map(([r, c]) => grid[r][c]))])) as Record<string, number | null>, [grid, dict, n])
  const tightest = useMemo(() => {
    let best: Line | null = null, bc = Infinity
    for (const l of allLines(n)) { const c = counts[key(l)]; if (states[key(l)] === 'open' && c != null && c < bc) { bc = c; best = l } }
    return best
  }, [counts, states, n])
  const lastGold = useRef<Record<string, number | null>>({})
  useEffect(() => {
    if (look !== 'counters') return
    for (const l of allLines(n)) { const k = key(l); if (counts[k] === 1 && lastGold.current[k] !== 1 && states[k] === 'open') snd.tick() }
    lastGold.current = counts
  }, [counts, look, n, states])

  function giveHint() {
    const h = Math.min(hint + 1, 3)
    setHint(h)
    react('aha')
    if (h === 3 && look === 'tray') {
      // Place one sure tile from the tightest line (here: the first open answer cell).
      for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) {
        if (isGiven(r, c) || grid[r][c] === b.rows[r][c]) continue
        const t = tray.find(x => !x.at && x.ch === b.rows[r][c])
        if (t) { setTray(ts => ts.map(x => (x.id === t.id ? { ...x, at: [r, c] } : x.at && x.at[0] === r && x.at[1] === c ? { ...x, at: null } : x))); snd.plink(n); return }
      }
    }
  }

  const cellPx = n === 3 ? 76 : n === 4 ? 62 : 52
  const inLine = (l: Line | null, r: number, c: number) => !!l && (l.kind === 'row' ? l.i === r : l.i === c)
  const swept = (r: number, c: number) => sweep >= 0 && (sweep < n ? sweep === r : sweep - n === c)
  const regionTone = (r: number, c: number) => REGION_TONES[b.regions[r][c]]

  // Jelly: letters still free in the cursor's patch.
  const jellyBag = (reg: number) => {
    const letters: string[] = []
    b.rows.forEach((row, r) => [...row].forEach((ch, c) => { if (b.regions[r][c] === reg) letters.push(ch) }))
    letters.sort()
    // Take out the ones already placed in that patch.
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (b.regions[r][c] === reg && jelly[r][c]) { const i = letters.indexOf(jelly[r][c]!); if (i >= 0) letters.splice(i, 1) }
    return letters
  }
  const curReg = cell ? b.regions[cell[0]][cell[1]] : null

  return (
    <div>
      <div className="mb-3 flex items-end justify-between">
        <Mascot {...pi} size={72} />
        <div className="text-right font-display text-sm font-bold text-muted">
          {look === 'tray' && 'Fill the gaps from the tray'}
          {look === 'jelly' && 'Each patch holds only its own letters'}
          {look === 'counters' && 'Bubbles count the words that still fit'}
        </div>
      </div>

      {/* The grid, with word pills / count bubbles on the right of rows and under columns. */}
      <Card className="mx-auto w-fit !p-4">
        <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${n}, ${cellPx}px) 44px` }}>
          {Array.from({ length: n }, (_, r) => (
            <RowFrag key={r}>
              {Array.from({ length: n }, (_, c) => {
                const ch = grid[r][c]
                const given = isGiven(r, c)
                const rs = states[`row${r}`], cs = states[`col${c}`]
                const good = rs === 'good' || cs === 'good'
                const bad = rs === 'bad' || cs === 'bad'
                const shakeKey = (shake[`row${r}`] ?? 0) + (shake[`col${c}`] ?? 0)
                const cursor = cell && cell[0] === r && cell[1] === c
                const hot = look === 'tray' && hint >= 2 && inLine(tightest, r, c)
                let face: string = 'var(--color-soft)', side: string = 'var(--color-line)', ink: string = 'var(--color-ink)'
                if (look === 'jelly') { const [f, s, t] = PALETTE[regionTone(r, c)]; face = f; side = s; ink = t }
                if (ch && look === 'tray') { const [f, s, t] = PALETTE[given ? 'lilac' : 'sun']; face = f; side = s; ink = t }
                if (ch && look === 'counters') { const [f, s, t] = PALETTE[given ? 'lilac' : 'white']; face = f; side = s; ink = t }
                if (good) { const [f, s, t] = PALETTE.mint; face = f; side = s; ink = t }
                if (bad && !good) { face = 'var(--color-coral-l)'; side = PALETTE.coral[1]; ink = 'var(--color-bad)' }
                if (swept(r, c)) { const [f, s, t] = PALETTE.sun; face = f; side = s; ink = t }
                return (
                  <motion.button
                    key={`${r}-${c}-${shakeKey}`}
                    onClick={() => tapCell(r, c)}
                    animate={bad && !good ? { x: [0, -6, 6, -4, 4, 0] } : swept(r, c) ? { scale: [1, 1.14, 1] } : good ? { scale: [1, 1.08, 1] } : { x: 0 }}
                    transition={{ duration: bad ? 0.28 : 0.26 }}
                    className="relative grid place-items-center rounded-2xl font-display font-bold"
                    style={{
                      width: cellPx, height: cellPx, fontSize: cellPx * 0.48,
                      background: face, color: ink,
                      boxShadow: ch || look === 'jelly' ? `0 4px 0 ${side}` : 'none',
                      border: !ch && look !== 'jelly' ? '2px dashed var(--color-line)' : undefined,
                      outline: cursor ? `3px solid ${PALETTE.violet[0]}` : hot ? `3px solid ${PALETTE.sun[0]}` : undefined,
                      outlineOffset: 2,
                    }}
                  >
                    {look === 'tray' && !given ? (
                      <AnimatePresence>
                        {ch && <motion.span key={tray.find(t => t.at && t.at[0] === r && t.at[1] === c)?.id} layoutId={`tile-${tray.find(t => t.at && t.at[0] === r && t.at[1] === c)?.id}`} initial={{ scale: 0.6 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 600, damping: 26 }}>{ch}</motion.span>}
                      </AnimatePresence>
                    ) : look === 'jelly' && ch ? (
                      <motion.span key={ch} initial={{ scaleY: 0.4, scaleX: 1.3 }} animate={{ scaleY: 1, scaleX: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 12 }}>{ch}</motion.span>
                    ) : (
                      <span>{ch}</span>
                    )}
                    {given && look === 'tray' && <span className="absolute right-1.5 top-1.5 size-1.5 rounded-full" style={{ background: PALETTE.lilac[1] }} />}
                  </motion.button>
                )
              })}
              <EndMark line={{ kind: 'row', i: r }} state={states[`row${r}`]} word={grid[r].join('')} count={showCounts ? counts[`row${r}`] : undefined} hot={look === 'tray' && hint >= 2 && tightest?.kind === 'row' && tightest.i === r} />
            </RowFrag>
          ))}
          {Array.from({ length: n }, (_, c) => (
            <EndMark key={c} line={{ kind: 'col', i: c }} state={states[`col${c}`]} word={grid.map(r => r[c]).join('')} count={showCounts ? counts[`col${c}`] : undefined} hot={look === 'tray' && hint >= 2 && tightest?.kind === 'col' && tightest.i === c} />
          ))}
        </div>
      </Card>

      {/* Input area */}
      <div className="mt-5">
        {look === 'tray' && (
          <div className="flex min-h-16 flex-wrap justify-center gap-2 rounded-3xl bg-soft p-3">
            {tray.filter(t => !t.at).map(t => (
              <motion.button
                key={t.id}
                layoutId={`tile-${t.id}`}
                onClick={() => tapTray(t.id)}
                animate={{ y: sel === t.id ? -8 : 0, rotate: sel === t.id ? -4 : 0 }}
                transition={{ type: 'spring', stiffness: 600, damping: 24 }}
                className="grid size-12 place-items-center rounded-2xl font-display text-2xl font-bold"
                style={{ background: PALETTE.sun[0], color: PALETTE.sun[2], boxShadow: `0 ${sel === t.id ? 8 : 4}px 0 ${PALETTE.sun[1]}` }}
              >{t.ch}</motion.button>
            ))}
            {tray.every(t => t.at) && <span className="self-center font-semibold text-muted">Tray empty. Tap a tile on the board to take it back.</span>}
          </div>
        )}
        {look === 'jelly' && (
          <div className="grid gap-2">
            {Array.from({ length: n }, (_, reg) => {
              const [f, s, t] = PALETTE[REGION_TONES[reg]]
              const on = curReg === reg
              return (
                <motion.div key={reg} animate={{ scale: on ? 1.02 : 1, opacity: curReg == null || on ? 1 : 0.55 }} className="flex items-center gap-2 rounded-2xl p-2" style={{ background: 'var(--color-soft)', outline: on ? `3px solid ${s}` : undefined }}>
                  <span className="size-5 rounded-full" style={{ background: f, boxShadow: `0 3px 0 ${s}` }} />
                  <div className="flex flex-wrap gap-1.5">
                    {jellyBag(reg).map((ch, i) => (
                      <motion.button key={ch + i} whileTap={{ scaleY: 0.7, scaleX: 1.15 }} disabled={!on} onClick={() => putLetter(ch)} className="grid size-10 place-items-center rounded-xl font-display text-xl font-bold disabled:cursor-default" style={{ background: f, color: t, boxShadow: `0 3px 0 ${s}` }}>{ch}</motion.button>
                    ))}
                  </div>
                </motion.div>
              )
            })}
            <div className="flex justify-center"><Btn tone="white" className="!px-4 !py-2 !text-base" onClick={clearLetter}>Clear cell</Btn></div>
          </div>
        )}
        {look === 'counters' && <Keyboard onKey={putLetter} onBack={clearLetter} />}
      </div>

      {/* Demo buttons */}
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <Btn tone="mint" className="!px-3 !py-2 !text-sm" onClick={() => fillRow(0)}>Word in row 1</Btn>
        <Btn tone="coral" className="!px-3 !py-2 !text-sm" onClick={() => fillRow(1, true)}>Not a word</Btn>
        {look === 'tray' && <Btn tone="sun" className="!px-3 !py-2 !text-sm" onClick={giveHint}>Hint {hint < 3 ? hint + 1 : 3}/3</Btn>}
        <Btn tone="violet" className="!px-3 !py-2 !text-sm" onClick={solve}>Solve</Btn>
        <Btn tone="white" className="!px-3 !py-2 !text-sm" onClick={reset}>Reset</Btn>
      </div>
      {look === 'tray' && hint > 0 && (
        <p className="mt-2 text-center text-sm font-semibold text-muted">
          {hint === 1 && 'Hint 1: every line shows how many words still fit it.'}
          {hint === 2 && 'Hint 2: the tightest line glows. Start there.'}
          {hint === 3 && 'Hint 3: one sure tile placed for you.'}
        </p>
      )}
    </div>
  )
}

function RowFrag({ children }: { children: ReactNode }) { return <>{children}</> }

/** What sits at the end of a row or under a column: a word pill once it is a word, or the count of words that still fit. */
function EndMark({ line, state, word, count, hot }: { line: Line; state: LineState; word: string; count?: number | null; hot?: boolean }) {
  const isRow = line.kind === 'row'
  const show = state === 'good' ? 'word' : count !== undefined ? 'count' : 'none'
  const tone: Tone = count === 0 ? 'coral' : count === 1 ? 'sun' : 'white'
  return (
    <div className={`grid place-items-center ${isRow ? '' : 'h-9'}`}>
      <AnimatePresence mode="popLayout">
        {show === 'word' && (
          <motion.span key="w" initial={{ scale: 0, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }} className="grid size-8 place-items-center rounded-full" style={{ background: PALETTE.mint[0], color: PALETTE.mint[2], boxShadow: `0 3px 0 ${PALETTE.mint[1]}` }} title={word}>
            <Icon name="check" size={16} weight={3} />
          </motion.span>
        )}
        {show === 'count' && (
          <motion.span key={`c${count}`} initial={{ scale: 0.5, y: -6 }} animate={{ scale: hot ? [1, 1.2, 1] : 1, y: 0 }} transition={hot ? { duration: 0.8, repeat: Infinity } : { type: 'spring', stiffness: 600, damping: 20 }} className="num grid h-8 min-w-8 place-items-center rounded-full px-1.5 font-display text-sm font-bold" style={{ background: PALETTE[tone][0], color: PALETTE[tone][2], boxShadow: `0 3px 0 ${PALETTE[tone][1]}`, border: tone === 'white' ? '2px solid var(--color-line)' : undefined }}>
            {count == null ? '…' : count > 99 ? '99+' : count}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

function Keyboard({ onKey, onBack }: { onKey: (ch: string) => void; onBack: () => void }) {
  const rows = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM']
  return (
    <div className="grid gap-1.5">
      {rows.map((r, i) => (
        <div key={r} className="flex justify-center gap-1">
          {[...r].map(ch => (
            <motion.button key={ch} whileTap={{ y: 3 }} onClick={() => onKey(ch)} className="h-11 w-8 rounded-lg bg-card font-display text-lg font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{ch}</motion.button>
          ))}
          {i === 2 && <motion.button whileTap={{ y: 3 }} onClick={onBack} className="h-11 rounded-lg bg-card px-2 font-display text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">Del</motion.button>}
        </div>
      ))}
    </div>
  )
}

// ---- Screens around the board ----

function Setup({ size, setSize, onStart }: { size: Size; setSize: (s: Size) => void; onStart: () => void }) {
  return (
    <div className="grid gap-4">
      <Card tone="lime" className="flex items-center gap-4">
        <MiniSquare />
        <div>
          <div className="font-display text-xl font-bold">Word square</div>
          <div className="font-semibold opacity-80">Every row and column a word</div>
        </div>
      </Card>
      <div className="flex flex-wrap gap-2">
        <Chip on={size === 3} onClick={() => setSize(3)} tone="lime">Easy 3×3</Chip>
        <Chip on={size === 4} onClick={() => setSize(4)} tone="lime">Medium 4×4</Chip>
        <Chip on={size === 5} onClick={() => setSize(5)} tone="lime">Hard 5×5</Chip>
      </div>
      <p className="text-sm font-semibold text-muted">{size === 5 ? 'Hard: the same five words read across and down.' : 'Different words across and down.'}</p>
      <Btn tone="lime" className="w-full !text-xl" onClick={onStart}>Start</Btn>
    </div>
  )
}

/** The Home card's little picture: a 3×3 of candy letters with a mint row and column. */
function MiniSquare() {
  const g = ['CAT', 'AGO', 'PEN']
  return (
    <div className="grid grid-cols-3 gap-0.5">
      {g.flatMap((row, r) => [...row].map((ch, c) => (
        <span key={`${r}${c}`} className="grid size-6 place-items-center rounded-md font-display text-xs font-bold" style={{ background: r === 0 || c === 0 ? PALETTE.mint[0] : PALETTE.white[0], color: r === 0 || c === 0 ? PALETTE.mint[2] : 'var(--color-ink)', boxShadow: `0 2px 0 ${r === 0 || c === 0 ? PALETTE.mint[1] : 'var(--color-side)'}` }}>{ch}</span>
      )))}
    </div>
  )
}

function Win({ size, onAgain }: { size: Size; onAgain: () => void }) {
  const b = BOARDS[size]
  const cols = Array.from({ length: size }, (_, c) => b.rows.map(r => r[c]).join(''))
  return (
    <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}>
      <Card className="mt-4 text-center">
        <div className="font-display text-2xl font-bold">Square solved!</div>
        <div className="my-2 flex justify-center gap-1 text-3xl">{[0, 1, 2].map(i => <motion.span key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.2 + i * 0.15, type: 'spring' }} style={{ color: PALETTE.sun[0] }}>★</motion.span>)}</div>
        <div className="grid grid-cols-2 gap-3 text-left text-sm">
          <div><div className="font-display font-bold text-muted">Across</div>{b.rows.map(w => <div key={w} className="font-display font-bold">{w}</div>)}</div>
          <div><div className="font-display font-bold text-muted">Down</div>{cols.map(w => <div key={w} className="font-display font-bold">{w}</div>)}</div>
        </div>
        <Btn tone="lime" className="mt-4 w-full" onClick={onAgain}>Next square</Btn>
      </Card>
    </motion.div>
  )
}

function SoundBoard() {
  return (
    <div className="flex flex-wrap gap-2">
      <Btn tone="white" className="!px-3 !py-2 !text-sm" onClick={() => snd.plink(1)}>Plink</Btn>
      <Btn tone="white" className="!px-3 !py-2 !text-sm" onClick={() => snd.squish()}>Squish</Btn>
      <Btn tone="white" className="!px-3 !py-2 !text-sm" onClick={() => snd.chime(2)}>Word chime</Btn>
      <Btn tone="white" className="!px-3 !py-2 !text-sm" onClick={() => snd.bonk()}>Bonk</Btn>
      <Btn tone="white" className="!px-3 !py-2 !text-sm" onClick={() => snd.tick()}>One-fits tick</Btn>
      <Btn tone="white" className="!px-3 !py-2 !text-sm" onClick={() => snd.win(4)}>Win</Btn>
    </div>
  )
}

export default function WordSquareProto() {
  const [look, setLook] = useState<Look>('tray')
  const [screen, setScreen] = useState<'setup' | 'play'>('play')
  const [size, setSize] = useState<Size>(4)
  const [won, setWon] = useState(false)
  const [round, setRound] = useState(0)
  useEffect(() => setWon(false), [look, size])
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="Word square" sub="Three looks. Every row and every column must be a word." back="/lab" />
      <div className="mb-3 flex flex-wrap gap-2">
        <Segmented value={look} onChange={setLook} options={[{ v: 'tray', label: 'Tray' }, { v: 'jelly', label: 'Jelly' }, { v: 'counters', label: 'Counters' }]} />
        <Segmented value={screen} onChange={setScreen} options={[{ v: 'setup', label: 'Setup' }, { v: 'play', label: 'Play' }]} />
      </div>
      {screen === 'setup'
        ? <Setup size={size} setSize={setSize} onStart={() => setScreen('play')} />
        : <>
            <div className="mb-3 flex gap-2">
              {([3, 4, 5] as Size[]).map(s => <Chip key={s} on={size === s} onClick={() => setSize(s)} tone="lime">{s}×{s}</Chip>)}
            </div>
            <Board key={`${look}-${size}-${round}`} look={look} size={size} onWin={() => setWon(true)} />
            {won && <Win size={size} onAgain={() => { setWon(false); setRound(r => r + 1) }} />}
          </>}
      <div className="mt-8">
        <div className="mb-2 font-display font-bold text-muted">Proposed sounds</div>
        <SoundBoard />
      </div>
    </div>
  )
}
