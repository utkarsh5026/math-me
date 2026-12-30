import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'motion/react'
import { makeCanvas, mayPlay, useShow } from '../components/show/stage'
import { useTilt } from '../components/show/tilt'
import { Btn, Card, Chip, PageTitle, Segmented } from '../components/ui'
import { DOT_NAMES } from '../components/Prism'
import { coloursOf, deal, groups, isOver, LEVELS, SPEC, tap, xorOf, type Level, type Run } from '../lib/dots'
import { sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { DotsGem, H, W } from './dotsGem'
import { SHAPES, type Look } from './dotsGemArt'
import { hear } from './dotsGemSound'

/**
 * Lab: three gems for Dots, playable with the real rules (docs/feel, Dots).
 * Nothing is saved.
 */
const LOOKS: { v: Look; label: string; about: string; ink: string }[] = [
  { v: 'cut', label: 'Cut gem', about: 'A real cut gem that turns towards your finger. Light and glass, nobody in it.', ink: '#ffffff' },
  { v: 'face', label: 'With a face', about: 'The gem is somebody. Colours puff it up, a pair makes it giggle, and it twirls on its rope when it is clear.', ink: '#4a2c00' },
  { v: 'bugs', label: 'Fireflies', about: 'Every light is a firefly. One waits in its own room of the lantern, and when a second one comes they leave together. Each group in a row puts a couple on the branch.', ink: '#ffffff' },
]
const MOMENTS = [['group', 'A group'], ['one', 'One colour left'], ['back', 'Take one back'], ['run', 'Eight in a row'], ['dusk', 'The deck runs out'], ['last', 'The last group']] as const
type Moment = (typeof MOMENTS)[number][0]

const slots = (r: Run) => r.table.flatMap((c, i) => (c === null ? [] : [i]))
const play = (r: Run, picks: readonly number[]) => picks.reduce((a, s) => tap(a, s).run, r)
/** Two or more cards that leave a single colour lit, and no group on the way. */
function nearly(r: Run): number[] {
  const all = slots(r), ok: number[][] = []
  for (let m = 1; m < 1 << all.length; m++) {
    const p = all.filter((_, i) => (m >> i) & 1), x = xorOf(p.map(s => r.table[s]!))
    if (p.length > 1 && x && !(x & (x - 1)) && p.every((_, i) => i === 0 || xorOf(p.slice(0, i).map(s => r.table[s]!)))) ok.push(p)
  }
  return ok.sort((a, b) => a.length - b.length)[0] ?? []
}
/** A game played on with real groups until the next one empties the deck, or until only the last one is left. */
function towards(level: Level, last: boolean): Run {
  let r = deal(Math.random, level)
  for (;;) { const t = play(r, groups(r.table)[0]); if (last ? !r.deck.length : !t.deck.length) return { ...r, combo: 0 }; r = t }
}

interface Scene { id: number; run: Run; level: Level; picks: readonly number[] }

export default function DotsGemLab() {
  const [look, setLook] = useState<Look>('bugs')
  const [shapes, setShapes] = useState(true)
  const [scene, setScene] = useState<Scene>(() => ({ id: 0, run: deal(Math.random, 'Hard'), level: 'Hard', picks: [] }))
  const to = (level: Level, run: Run, picks: readonly number[] = []) => setScene(s => ({ id: s.id + 1, run, level, picks }))
  const { level } = scene
  const moment = (m: Moment) => {
    const r = deal(Math.random, level)
    if (m === 'group') to(level, r, groups(r.table).at(-1))
    else if (m === 'one') to(level, r, nearly(r))
    else if (m === 'back') { const p = groups(r.table).at(-1)!.slice(0, 2); to(level, { ...r, combo: 5 }, [...p, p[1]]) }
    else if (m === 'run') to(level, { ...r, combo: 7 }, groups(r.table)[0])
    else { const q = towards(level, m === 'last'); to(level, q, m === 'last' ? slots(q) : groups(q.table)[0]) }
  }
  const at = LOOKS.find(l => l.v === look)!

  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Dots: three gems" sub="The real rules, nothing is saved. Play it, or jump to a moment." back="/lab" />
      <Segmented value={look} onChange={v => { setLook(v); setScene(s => ({ ...s, id: s.id + 1, picks: [] })) }} options={LOOKS.map(l => ({ v: l.v, label: l.label }))} />
      <p className="my-3 min-h-12 text-center text-sm font-semibold text-muted">{at.about}</p>
      <Stage key={`${scene.id}${look}`} scene={scene} look={look} ink={at.ink} shapes={shapes} onAgain={() => to(level, deal(Math.random, level))} />
      <div className="mt-6 flex flex-wrap justify-center gap-2">{MOMENTS.map(([m, label]) => <Chip key={m} on={false} onClick={() => moment(m)}>{label}</Chip>)}</div>
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
        {LEVELS.map(lv => <Chip key={lv} on={lv === level} onClick={() => to(lv, deal(Math.random, lv))}>{lv}</Chip>)}
        <Chip on={shapes} onClick={() => setShapes(!shapes)}>{shapes ? 'Shapes: on' : 'Shapes: off'}</Chip>
      </div>
      <Card className="mt-5">
        <p className="font-semibold text-body">I’d pick <b>Fireflies</b>. Two of a kind leaving together shows the rule without a word of it. With a face is the funniest, and Cut gem is the calmest to read against the clock.</p>
      </Card>
    </div>
  )
}

function Stage({ scene, look, ink, shapes, onAgain }: { scene: Scene; look: Look; ink: string; shapes: boolean; onAgain: () => void }) {
  const calm = !!useReducedMotion(), dark = useTheme() === 'dark', show = useRef<DotsGem | null>(null), cv = useShow(show)
  const [run, setRun] = useState(scene.run)
  const [ended, setEnded] = useState(false)
  const now = useRef(scene.run)
  const k = SPEC[scene.level].colours, n = SPEC[scene.level].table, odd = xorOf(run.sel.map(s => run.table[s]!))
  const tilt = useTilt(at => { if (show.current) show.current.tilt = at }, calm)

  useEffect(() => {
    const r = scene.run
    now.current = r
    const s = new DotsGem({ k, table: r.table, look, combo: r.combo, last: !r.deck.length, shapes, calm, dark, make: makeCanvas, tell: e => { if (mayPlay()) hear(e, look, true); if (e.k === 'end') setEnded(true) } })
    show.current = s
    // The theme, the motion setting and the shapes are handed over below, so changing one never restarts a game.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, look, k])
  useEffect(() => { show.current?.setLook(dark, calm) }, [dark, calm])
  useEffect(() => { show.current?.setShapes(shapes) }, [shapes])

  const press = (slot: number) => {
    const s = show.current
    if (!s?.ready(slot)) return
    const t = tap(now.current, slot)
    now.current = t.run; setRun(t.run); s.play(slot, t)
  }
  const go = useRef(press)
  useEffect(() => { go.current = press })
  // A moment plays itself, at the pace of a quick player.
  useEffect(() => {
    const ts = scene.picks.map((s, i) => window.setTimeout(() => go.current(s), 850 + i * 520))
    const key = (e: KeyboardEvent) => { if (!e.metaKey && !e.ctrlKey && !e.altKey && Number(e.key) >= 1 && Number(e.key) <= n) go.current(Number(e.key) - 1) }
    window.addEventListener('keydown', key)
    return () => { ts.forEach(clearTimeout); window.removeEventListener('keydown', key) }
  }, [scene, n])

  const left = run.deck.length + slots(run).length
  const point = (e: { clientX: number; clientY: number; currentTarget: Element }) => { if (!show.current) return; const b = e.currentTarget.getBoundingClientRect(), near = (v: number) => Math.max(-1, Math.min(1, v)); show.current.finger = { x: near(((e.clientX - b.left) / b.width) * 2 - 1), y: near(((e.clientY - b.top) / b.height) * 2 - 0.5) } }
  const says = isOver(run) ? '' : !run.deck.length && !run.sel.length ? 'Everything left is one group' : !run.sel.length ? 'Pick cards so every colour is even' : `Still odd: ${coloursOf(odd, k).length}`
  return (
    <div className="select-none">
      <div className="mb-2 flex justify-between font-display font-bold text-muted"><span><span className="num">{left}</span> cards left</span><span>{run.combo > 1 ? `×${run.combo} in a row` : `${run.groups} groups`}</span></div>
      <div className="relative" onPointerMove={point} onPointerDown={point} onPointerLeave={e => { if (e.pointerType === 'mouse' && show.current) show.current.finger = null }}>
        <canvas ref={cv} role="img" className="block w-full rounded-3xl shadow-[0_6px_0_var(--color-side)]" style={{ aspectRatio: `${W} / ${H}` }}
          aria-label={odd ? `In the gem: ${coloursOf(odd, k).map(c => `${DOT_NAMES[c]} ${SHAPES[c]}`).join(', ')}` : 'The gem is clear'} />
        <p className="pointer-events-none absolute inset-x-0 text-center font-display text-[15px] font-bold" style={{ top: '44.4%', color: dark ? '#fff' : ink, textShadow: ink === '#ffffff' || dark ? '0 1px 3px rgba(40,10,40,0.55)' : undefined }} aria-live="polite">{says}</p>
        {run.table.map((c, i) => c !== null && (
          <button key={i} type="button" aria-pressed={run.sel.includes(i)} aria-label={`Card ${i + 1}: ${coloursOf(c, k).map(x => `${DOT_NAMES[x]} ${SHAPES[x]}`).join(', ')}`}
            onClick={() => press(i)} className="absolute touch-manipulation rounded-2xl" style={DotsGem.spot(n, i)} />
        ))}
        {ended && <div className="absolute inset-x-0 flex justify-center" style={{ top: '78%' }}><Btn tone="sun" onClick={onAgain}>New deck</Btn></div>}
        {tilt.can && <button type="button" onClick={() => { sfx.tap(); void tilt.toggle() }} className="absolute -bottom-3 right-2 min-h-9 rounded-full border-2 border-line bg-card px-3 font-display text-sm font-bold text-ink shadow-[0_3px_0_var(--color-side)]">{tilt.refused ? 'Your phone said no' : tilt.on ? 'Tilt: on' : 'Tilt to look round'}</button>}
      </div>
    </div>
  )
}
