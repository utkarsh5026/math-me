import { useEffect, useMemo, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { Btn, Chip, PageTitle, Segmented } from '../components/ui'
import { makeCanvas, useShow } from '../components/show/stage'
import { bestPlay, dealRun, GLYPH, layCard, lineState, lineText, OP_POINTS, OPS, PERKS, WILD_VALUES, type Hand, type PerkId, type Placed } from '../lib/deckrun'
import { useTheme } from '../lib/theme'
import { DeckShow, showHeight, type Look, type Tell } from './deckrun-show'
import { play } from './deckrun-sound'

/**
 * Lab: Deck Run on a card table, three ways (docs/feel, Deck Run). The rules,
 * hands, points and par are the real ones; nothing is saved.
 */
const LOOKS: { v: Look; label: string }[] = [{ v: 'dealer', label: 'Dealer' }, { v: 'folk', label: 'Card folk' }, { v: 'tower', label: 'Chip tower' }]
const ABOUT: Record<Look, string> = {
  dealer: 'Pi deals from across the table. Cards spin, slide and snap down, and your chips pile up in front of you.',
  folk: 'The cards are alive, ten different ones. They hop to the line and jump when they score.',
  tower: 'Banking lifts Pi on your chips towards a bell. The bell hangs at par, so you see how close you got.',
}
type Card = ['num' | 'op', number, number?]
interface Demo { id: number; hand: Hand; quick: boolean; lay: Card[]; then?: (s: DeckShow) => void; wait?: number }

const deal = () => { const r = dealRun(); return r.hands[Math.floor(Math.random() * r.hands.length)] }
/** Every line of a hand that lands on the target, or the first card the rules refuse. */
function search(hand: Hand, perks: ReadonlySet<PerkId>) {
  const exact: { points: number; line: Placed[] }[] = []
  let no: { line: Placed[]; card: Card } | null = null
  const go = (line: Placed[]) => {
    const st = lineState(hand, line, perks)
    if (st.exact) exact.push({ points: st.points, line })
    for (const kind of ['num', 'op'] as const) for (let i = 0; i < hand[kind === 'num' ? 'nums' : 'ops'].length; i++) {
      const next = layCard(hand, line, perks, { kind, i })
      if (Array.isArray(next)) go(next); else if ((next === 'below' || next === 'split') && !no) no = { line, card: [kind, i] }
    }
  }
  go([]); exact.sort((a, b) => a.points - b.points)
  return { exact, no: no as { line: Placed[]; card: Card } | null }
}
const cards = (line: readonly Placed[]): Card[] => line.map(c => (c.kind === 'num' ? ['num', c.i, c.v] : ['op', c.i]))

const JUMPS = [['deal', 'Deal'], ['order', 'Wrong kind of card'], ['no', "Doesn't fit"], ['exact', 'On target'], ['par', 'Bank at par'], ['perks', 'Bank with perks'], ['short', 'Bank under par'], ['pass', 'Pass']] as const
type Jump = (typeof JUMPS)[number][0]

export default function DeckRunTable() {
  const [look, setLook] = useState<Look>('dealer')
  const [faces, setFaces] = useState(false)
  const [perks, setPerks] = useState<PerkId[]>([])
  const [demo, setDemo] = useState<Demo>(() => ({ id: 0, hand: deal(), quick: false, lay: [] }))
  const next = (d: Partial<Demo> = {}) => setDemo(e => ({ id: e.id + 1, hand: deal(), quick: false, lay: [], ...d }))
  const jump = (j: Jump) => {
    let mine = perks
    if (j === 'perks') { mine = ['primes', 'times', 'finish']; setPerks(mine) } else if (j !== 'deal' && perks.includes('wild7')) { mine = perks.filter(p => p !== 'wild7'); setPerks(mine) }
    const held = new Set(mine)
    if (j === 'deal') { next(); return }
    for (;;) {
      const hand = deal(), { exact, no } = search(hand, held)
      if (!exact.length) continue
      const best = exact[exact.length - 1], worst = exact[0], five = best.line.length >= 5
      if (j === 'no') { if (!no) continue; next({ hand, quick: true, lay: cards(no.line), then: s => s.lay(...no.card) }); return }
      if (j === 'order') { const l = cards(best.line); next({ hand, quick: true, lay: l.slice(0, 1), then: s => s.lay('num', hand.nums.findIndex((_, i) => i !== l[0][1])) }); return }
      if (j === 'pass') { next({ hand, quick: true, then: s => s.pass() }); return }
      if (!five || (j === 'short' && worst.points === best.points)) continue
      if (j === 'exact') { const l = cards(best.line); next({ hand, quick: true, lay: l.slice(0, -1), then: s => s.lay(...l[l.length - 1]) }); return }
      next({ hand, quick: true, lay: cards((j === 'short' ? worst : best).line), then: s => s.bank() }); return
    }
  }
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Deck Run's table" sub="Three ways. Real rules, nothing is saved." back="/lab" />
      <div className="mb-2 flex justify-center"><Segmented value={look} options={LOOKS} onChange={v => { setLook(v); setDemo(e => ({ id: e.id + 1, hand: e.hand, quick: false, lay: [] })) }} /></div>
      <p className="mb-2 min-h-11 text-center text-[15px] font-semibold text-muted">{ABOUT[look]}</p>
      <div className="mb-3 flex justify-center"><Chip on={faces || look === 'folk'} tone="sun" onClick={() => setFaces(f => !f)}>Living cards</Chip></div>
      <Game key={`${look}${demo.id}${perks.join()}`} look={look} faces={faces} demo={demo} perks={perks} onNext={() => next()} />
      <h2 className="mb-2 mt-6 font-display text-lg font-bold">Jump to a moment</h2>
      <div className="flex flex-wrap gap-2">{JUMPS.map(([v, label]) => <Chip key={v} on={false} onClick={() => jump(v)}>{label}</Chip>)}</div>
      <h2 className="mb-2 mt-5 font-display text-lg font-bold">Perks you hold</h2>
      <div className="flex flex-wrap gap-2">{PERKS.map(p => <Chip key={p.id} tone="sky" on={perks.includes(p.id)} onClick={() => { setPerks(l => (l.includes(p.id) ? l.filter(x => x !== p.id) : [...l, p.id])); setDemo(e => ({ id: e.id + 1, hand: e.hand, quick: true, lay: [] })) }}>{p.name}</Chip>)}</div>
    </div>
  )
}

function Game({ look, faces, demo, perks, onNext }: { look: Look; faces: boolean; demo: Demo; perks: PerkId[]; onNext: () => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', { hand } = demo
  const held = useMemo(() => new Set(perks), [perks]), par = useMemo(() => bestPlay(hand, held)!, [hand, held])
  const show = useRef<DeckShow | null>(null), cv = useShow(show)
  const [line, setLine] = useState<readonly Placed[]>([])
  const [state, setState] = useState<DeckShow['state']>('play')
  const [turned, setTurned] = useState(false)
  const [msg, setMsg] = useState('')
  const [wild, setWild] = useState<number | null>(null)
  const st = lineState(hand, line, held)
  const sync = () => { const s = show.current; if (s) { setLine(s.line); setState(s.state); setTurned(s.turned) } }

  useEffect(() => {
    const tell = (e: Tell) => {
      play(e)
      if (e.k === 'no') setMsg(e.why === 'below' ? 'That would go below 0' : 'That doesn’t divide exactly')
      else if (e.k === 'order') setMsg(e.wants === 'op' ? 'An operator goes next' : 'A number goes next')
      else if (e.k === 'lay') setMsg('')
      else if (e.k === 'done') sync()
    }
    const s = new DeckShow({ hand, perks: held, look, faces, quick: demo.quick, calm, dark, tell, make: makeCanvas })
    show.current = s
    for (const c of demo.lay) s.lay(...c)
    sync()
    const t = demo.then ? window.setTimeout(() => { demo.then!(s); sync() }, 700) : 0
    return () => { clearTimeout(t); if (show.current === s) show.current = null }
    // One show per hand. The theme, the motion setting and the faces are handed over below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demo, look, held])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])
  useEffect(() => { if (show.current) show.current.o.faces = faces }, [faces])

  const lay = (kind: 'num' | 'op', i: number, v?: number) => {
    if (kind === 'num' && v === undefined && hand.nums[i] === 7 && held.has('wild7') && st.wantsNum && state === 'play') { setWild(i); return }
    setWild(null); show.current?.lay(kind, i, v); sync()
  }
  const undo = () => { setWild(null); show.current?.undo(); setMsg(''); sync() }
  const bank = () => { show.current?.bank(); sync() }
  const pass = () => { setWild(null); show.current?.pass(); setMsg(''); sync() }
  const tap = () => { const s = show.current; if (!s) return; if (s.state === 'score') s.finish(); else if (s.state === 'done') s.turn(); sync() }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.key === 'Enter' && (e.target as Element).closest?.('button'))) return
      if (e.key === 'Enter') { e.preventDefault(); if (state === 'play') { if (st.exact) bank() } else if (state === 'score' || (!turned && st.points < par.points)) tap(); else onNext(); return }
      if (state !== 'play') return
      if (wild !== null) { if (e.key === 'Escape') setWild(null); else if (/^[0-9]$/.test(e.key)) lay('num', wild, e.key === '0' ? 10 : +e.key); return }
      if (e.key === 'Backspace') undo()
      else if (/^[1-5]$/.test(e.key)) lay('num', +e.key - 1)
      else { const op = ({ '+': '+', '-': '-', '*': '*', x: '*', '/': '/' } as const)[e.key as '+'], i = hand.ops.findIndex((o, k) => o === op && !line.some(c => c.kind === 'op' && c.i === k)); if (op && i >= 0) { e.preventDefault(); lay('op', i) } }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const best = st.points === par.points && line.length > 0, used = (kind: 'num' | 'op', i: number) => line.some(c => c.kind === kind && c.i === i)
  // Where the buttons go never changes with the show, only with the hand.
  const spots = useMemo(() => { const s = new DeckShow({ hand, perks: held, look, quick: true }); return { num: hand.nums.map((_, i) => s.spot('num', i)), op: hand.ops.map((_, i) => s.spot('op', i)) } }, [hand, held, look])
  return (<>
    <div className="relative mx-auto w-full max-w-[430px] select-none">
      <canvas ref={cv} role="img" onClick={tap} aria-label={`Make ${hand.target}. Your line: ${st.vals.length ? lineText(st.vals, st.ops) : 'empty'}`}
        className="block w-full cursor-pointer rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `1000 / ${showHeight(1000)}`, touchAction: 'manipulation' }} />
      {state === 'play' && (['num', 'op'] as const).map(kind => spots[kind].map((at, i) => !used(kind, i) && (
        <button key={`${kind}${i}`} type="button" onClick={() => lay(kind, i)} aria-label={kind === 'num' ? `Number ${hand.nums[i]}` : `Operator ${GLYPH[hand.ops[i]]}`} className="absolute rounded-xl" style={at} />
      )))}
      {wild !== null && (
        <div className="absolute inset-x-2 bottom-2 rounded-2xl bg-card p-2 shadow-[0_4px_0_var(--color-side)]">
          <p className="mb-1 text-center text-sm font-bold text-muted">Play the wild 7 as…</p>
          <div className="flex flex-wrap justify-center gap-1.5">
            {WILD_VALUES.map(v => <button key={v} type="button" onClick={() => lay('num', wild, v)} className="num size-9 rounded-xl bg-soft font-display font-bold text-ink">{v}</button>)}
            <button type="button" onClick={() => setWild(null)} className="h-9 rounded-xl px-2 text-sm font-bold text-muted">Cancel</button>
          </div>
        </div>
      )}
    </div>
    <p className="mt-3 min-h-6 text-center text-sm font-bold" aria-live="polite">
      {msg ? <span className="text-coral">{msg}</span> : state === 'done' ? (best ? 'Par! The best line there is.' : `Par is ${par.points}. ${turned ? `${lineText(par.nums, par.ops)} = ${hand.target}` : 'Tap the table to turn Pi’s line over.'}`) : perks.length ? <span className="text-muted">{PERKS.filter(p => held.has(p.id)).map(p => p.name).join(' · ')}</span> : <span className="text-muted">Land exactly on {hand.target}, left to right.</span>}
    </p>
    <div className="mt-2 flex items-center gap-2">
      {state === 'done' ? <Btn className="w-full" onClick={onNext}>Next hand</Btn> : <>
        <Btn tone="white" silent className="!px-3 !py-2.5 text-base" onClick={undo} disabled={!line.length || state !== 'play'}>Undo</Btn>
        <Btn tone="white" silent className="!px-3 !py-2.5 text-base" onClick={pass} disabled={state !== 'play'}>Pass</Btn>
        <Btn tone={st.exact ? 'mint' : 'white'} silent className="flex-1" disabled={!st.exact || state !== 'play'} onClick={bank}>{st.exact ? `Bank ${st.points} points` : `Land on ${hand.target}`}</Btn>
      </>}
    </div>
    <p className="mt-3 text-center text-xs font-semibold text-muted">Points: the number on each card, {OPS.map(o => `${GLYPH[o]} ${OP_POINTS[o]}`).join(', ')}.</p>
  </>)
}
