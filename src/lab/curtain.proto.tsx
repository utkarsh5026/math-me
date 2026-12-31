import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { AnimatePresence } from 'motion/react'
import { RowMoves, Tape, TrickBanner } from '../components/CurtainPieces'
import { useBuddies } from '../components/buddies/useBuddies'
import { loadModels, loadPicture } from '../components/buddies/painter'
import wood from '../components/slide-wood.webp'
import { applyAll, generate, isSorted, LEVELS, RULES, solve, type Level, type Move } from '../lib/curtain'
import { hiss, tone } from '../lib/audio'
import { buzz, sfx } from '../lib/sound'
import { useTheme } from '../lib/theme'
import { useData } from '../lib/storage'
import bin from './blender/curtain.bin?url'
import paper from './blender/curtain-paper.webp'
import { FrontRow, ShadowPlay } from './blender/curtainShow'

/** Curtain's Blender looks, playable on the real rules. Nothing is saved. */
const LOOKS = [{ v: 'front', label: 'Front row' }, { v: 'shadow', label: 'Shadow play' }] as const
type Look = (typeof LOOKS)[number]['v']
const ABOUT: Record<Look, string> = {
  front: 'Ip’s small dark theatre. You watch from behind the audience, next to Pi. One spotlight finds each card. Velvet, brass and old boards.',
  shadow: 'A paper screen with a lantern behind it. The cards are paper puppets, and light shines through their numbers until a flap shuts them.',
}
const also = () => Promise.all([loadModels(bin), loadPicture('wood', wood), loadPicture('paper', paper)]).then(() => undefined)

export default function CurtainLab() {
  const [look, setLook] = useState<Look>(() => (location.hash === '#shadow' ? 'shadow' : 'front')), [level, setLevel] = useState<Level>('Easy')
  return (
    <div className="mx-auto max-w-xl">
      <PageTitle title="Curtain" sub="Two worlds to choose from. Play them, or jump to a moment." back="/lab" />
      <div className="mb-3 flex flex-wrap items-center gap-3"><Segmented value={look} onChange={setLook} options={[...LOOKS]} /><Segmented value={level} onChange={setLevel} options={LEVELS.map(v => ({ v, label: v }))} /></div>
      <Play key={`${look}${level}`} look={look} level={level} />
      <p className="mt-4 font-semibold text-muted">{ABOUT[look]}</p>
    </div>
  )
}

type Step = 'study' | 'trick' | 'blind' | 'peek' | 'reveal' | 'ok' | 'bad'
const SAY: Record<Step, string> = { study: 'Remember the row. Then Ip hides it and does a trick.', trick: 'Ip: Try and follow this!', blind: 'Your turn: smallest on the left.', peek: 'A quick peek.', reveal: 'Ta…', ok: 'Ta-da! You beat Ip.', bad: 'Ip: Ha! Fooled you!' }

function Play({ look, level }: { look: Look; level: Level }) {
  const dark = useTheme() === 'dark', on = useData().sound, { n } = RULES[level]
  const [board, setBoard] = useState(() => generate(level)), [step, setStep] = useState<Step>('study'), [moves, setMoves] = useState<Move[]>([]), [peeked, setPeeked] = useState(false), [said, setSaid] = useState<{ m: Move; i: number } | null>(null)
  const { canvas, show, live, failed } = useBuddies(() => (look === 'front' ? new FrontRow() : new ShadowPlay()), { now: true, dark, also })
  const row = useMemo(() => applyAll(board.row, moves), [board, moves]), timers = useRef<number[]>([])
  const later = (fn: () => void, s: number) => { timers.current.push(window.setTimeout(fn, s * 1000)) }, stop = () => { timers.current.forEach(clearTimeout); timers.current = [] }
  useEffect(() => stop, [])
  const cloth = useCallback(() => { if (!on) return; if (look === 'front') { hiss(0, 0.55, 0.1, 500, 1800); hiss(0.1, 0.4, 0.05, 2600, 700) } else { hiss(0, 0.12, 0.08, 3800, 1600); hiss(0.14, 0.1, 0.05, 3000, 1400) } }, [on, look])
  const flap = (i: number) => { if (look === 'front') sfx.curtainFlick(i); else if (on) { hiss(0, 0.045, 0.1, 2600, 900); tone(320 + i * 24, 0, 0.05, 'triangle', 0.05) } }
  useEffect(() => { show?.deal(board.shown) }, [show, board])

  const fresh = () => { stop(); setSaid(null); cloth(); show?.go('shut', 'wait'); setStep('study'); setMoves([]); setPeeked(false); later(() => { setBoard(b => generate(level, Math.random, b.shown)); cloth() }, live ? 0.6 : 0) }
  const hit = (m: Move, lit = false) => { show?.move(m, lit); if (m.k === 'swap') sfx.curtainSwap(); else if (m.k === 'rev') sfx.curtainRev(); else sfx.slide(n); buzz(8) }
  const hide = () => {
    if (step !== 'study') return
    setStep('trick'); show?.turn(true); show?.go('trick', 'cheeky'); for (let i = 0; i < n; i++) later(() => flap(i), i * 0.07)
    const t0 = n * 0.07 + 0.55; later(() => { sfx.curtainLights(); sfx.curtainAbra() }, t0 - 0.3)
    board.pi.forEach((m, i) => later(() => { hit(m, true); setSaid({ m, i }); sfx.curtainHit() }, t0 + 0.4 + i * 0.95))
    later(() => { setSaid(null); sfx.curtainYours(); setStep('blind'); show?.go('blind', 'wait') }, t0 + 0.4 + board.pi.length * 0.95)
  }
  const move = (m: Move) => { if (step !== 'blind') return; hit(m); setMoves(q => [...q, m]) }
  const undo = () => {
    const m = moves[moves.length - 1]; if (step !== 'blind' || !m) return
    sfx.tap(); show?.move(m.k === 'left' ? { k: 'right' } : m.k === 'right' ? { k: 'left' } : m); setMoves(q => q.slice(0, -1))
  }
  const peek = () => { if (step !== 'blind' || peeked) return; setPeeked(true); setStep('peek'); sfx.curtainPeek(); show?.go('peek', 'cross'); show?.turn(false, 0.04); later(() => show?.turn(true, 0.04), 1.25); later(() => { setStep('blind'); show?.go('blind', 'wait') }, 1.5) }
  const reveal = (good = isSorted(row)) => {
    setStep('reveal'); sfx.drumroll(700); show?.go('roll', 'plot')
    // The roll stops, a beat of silence, and only then the first card.
    const t0 = 1.15, gap = 0.27
    for (let i = 0; i < n; i++) later(() => { show?.up(i); sfx.plink(i) }, t0 + i * gap)
    later(() => { if (good) { show?.cheer(); sfx.tada(); setStep('ok') } else { show?.sorry(); sfx.womp(); if (look === 'front') cloth(); setStep('bad') } }, t0 + n * gap + 0.4)
  }
  const again = () => { stop(); setSaid(null); setMoves([]); setPeeked(false); setStep('study'); show?.deal(board.shown) }
  /** Straight to a moment: the row as Ip left it, sorted or not. */
  const jump = (to: 'trick' | 'ok' | 'bad') => {
    stop(); setSaid(null); setPeeked(false); show?.deal(to === 'trick' ? board.shown : board.row); if (to === 'trick') { setMoves([]); setStep('study'); later(() => jumpTrick.current(), 0.7); return }
    show?.turn(true, 0); const best = to === 'ok' ? solve(board.row) : solve(board.row).slice(1); best.forEach(m => show?.move(m)); setMoves(best); setStep('blind'); later(() => reveal(to === 'ok'), 0.7)
  }
  const jumpTrick = useRef(hide); useEffect(() => { jumpTrick.current = hide })
  const blind = step === 'blind', gapAt = (i: number) => (show ? show.gapAt(i, n) : 0.5)

  return (
    <div>
      <div className="relative aspect-[1.04] overflow-hidden rounded-[28px]" style={{ background: look === 'front' ? '#1c0813' : '#d98a3a' }}>
        <canvas ref={canvas} role="img" aria-label={step === 'study' || step === 'ok' || step === 'bad' ? `Cards: ${(step === 'study' ? board.shown : row).join(', ')}` : `${n} cards, face down`} className={`absolute inset-0 size-full ${live ? '' : 'opacity-0'}`} />
        <div className="absolute inset-x-0 top-9"><AnimatePresence>{said && <TrickBanner key={said.i} m={said.m} />}</AnimatePresence></div>
        {failed && <p className="p-6 font-bold text-white">This browser can’t show 3D.</p>}
      </div>
      <div className="relative mt-2 h-11">
        {step !== 'study' && step !== 'ok' && step !== 'bad' && Array.from({ length: n - 1 }, (_, i) => (
          <button key={i} type="button" aria-label={`Swap places ${i + 1} and ${i + 2}`} disabled={!blind} onClick={() => move({ k: 'swap', i })}
            onPointerEnter={e => { if (show && e.pointerType === 'mouse') show.hover = i }} onPointerLeave={() => { if (show) show.hover = null }}
            className="absolute top-0 grid h-11 w-10 -translate-x-1/2 place-items-center rounded-full bg-card font-display font-bold text-violet shadow-[0_4px_0_var(--color-side)] active:translate-y-0.5 disabled:opacity-50" style={{ left: `${gapAt(i) * 100}%` }}>⇄</button>
        ))}
        {(step === 'study' || step === 'ok' || step === 'bad') && <p className="grid h-full place-items-center text-center font-display text-lg font-bold" role="status">{SAY[step]}</p>}
      </div>
      {step === 'study' && <Btn tone="violet" className="mt-3 w-full" silent onClick={hide}>Hide the row</Btn>}
      {(step === 'ok' || step === 'bad') && <div className="mt-3 grid grid-cols-2 gap-3"><Btn tone="white" silent onClick={again}>Same row</Btn><Btn tone="violet" silent onClick={fresh}>Next row</Btn></div>}
      {(step === 'trick' || blind || step === 'peek' || step === 'reveal') && <div className="mt-3 grid gap-3">
        <RowMoves onMove={move} disabled={!blind} />
        <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-3">
          <Btn tone="white" depth={5} className="px-2 text-base" silent disabled={!blind || !moves.length} onClick={undo}>Undo</Btn>
          <Btn tone="white" depth={5} className="px-2 text-base" silent disabled={!blind || peeked} onClick={peek}>Peek</Btn>
          <Btn tone="sun" depth={5} className="px-2 text-base" silent disabled={!blind} onClick={() => reveal()}>Reveal</Btn>
        </div>
        <Tape title={`Your moves · par ${board.par}`} moves={moves} tone="lilac" />
      </div>}
      <Card className="mt-5">
        <h2 className="font-display font-bold">Jump to a moment</h2>
        <div className="mt-2 grid grid-cols-2 gap-3">
          <Btn tone="white" depth={4} className="px-2 text-base" silent onClick={fresh}>Curtain opens</Btn><Btn tone="white" depth={4} className="px-2 text-base" silent onClick={() => jump('trick')}>Ip’s trick</Btn>
          <Btn tone="white" depth={4} className="px-2 text-base" silent onClick={() => jump('ok')}>Sorted!</Btn><Btn tone="white" depth={4} className="px-2 text-base" silent onClick={() => jump('bad')}>Not sorted</Btn>
        </div>
      </Card>
    </div>
  )
}
