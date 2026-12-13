import { useState } from 'react'
import { Btn, Card, PageTitle, Segmented } from '../components/ui'
import { press, reach } from '../lib/glow'
import { sfx } from '../lib/sound'

/**
 * Glow: calmer bulb designs (prototype, dev only).
 *
 * The shipped bulbs use a blurred neon aura, a radial gradient and a flicker,
 * which pulls the eye away from the puzzle. Three quieter directions, all in
 * the app's mint (#22c493 face, #138a66 side) and all keeping the circuit:
 * wires, sparks and the neighbours switching as their spark lands.
 *
 *   A · Candy   solid mint marbles with the app's 3D bottom edge, like a Btn.
 *   B · Frosted a pale lamp with a small mint core behind frosted glass.
 *   C · LED     crisp rounded squares: filled when on, an empty outline when off.
 *
 * No aura, no flicker, nothing blurred. Every on/off takes about 0.2s.
 * Fake board only: nothing is saved and no XP is given.
 */

type Look = 'candy' | 'frost' | 'led'
const START = [1, 1, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1, 1, 1, 0, 1] // par 4
const N = 4, LAND_MS = 170
const pct = (x: number) => `${x * 100}%`

const ABOUT: Record<Look, string> = {
  candy: 'Solid mint marbles with the same chunky bottom edge as the app’s buttons. On: the colour pops out from the centre. Off: it sinks back into an empty socket. Flat colour, no glow.',
  frost: 'Pale frosted lamps with a small mint core inside. On: the core swells and the glass tints. Off: the core shrinks and the glass clears. The quietest of the three.',
  led: 'Crisp rounded squares, like an LED panel. On: a solid mint fill rises from the bottom. Off: it drains away, leaving only an outline. Highest contrast, no glow at all.',
}

const CSS = `
.gp { --land: ${LAND_MS}ms; position: relative; }
.gp .wire { position: absolute; border-radius: 999px; background: var(--wire); transition: background 150ms; pointer-events: none; }
.gp .wire.hot { background: #22c493; }
.gp .slot { position: absolute; display: grid; place-items: center; }
.gp .bulb { position: relative; width: 72%; height: 72%; border: 0; padding: 0; cursor: pointer; transition: transform 150ms, box-shadow 150ms, background 150ms, border-color 150ms; }
.gp .bulb.aim { transform: translateY(-2px); }
.gp .bulb.late { transition-delay: 0ms, var(--land), var(--land), var(--land); }
.gp .bulb > span { position: absolute; pointer-events: none; }
.gp .late > span { animation-delay: var(--land) !important; }
.gp .spark { position: absolute; display: grid; place-items: center; pointer-events: none; opacity: 0; }
.gp .spark::after { content: ''; width: 14%; height: 14%; border-radius: 50%; background: var(--spark); }
.gp .spark.R0 { animation: gpR0 ${LAND_MS}ms ease-in } .gp .spark.R1 { animation: gpR1 ${LAND_MS}ms ease-in }
.gp .spark.L0 { animation: gpL0 ${LAND_MS}ms ease-in } .gp .spark.L1 { animation: gpL1 ${LAND_MS}ms ease-in }
.gp .spark.D0 { animation: gpD0 ${LAND_MS}ms ease-in } .gp .spark.D1 { animation: gpD1 ${LAND_MS}ms ease-in }
.gp .spark.U0 { animation: gpU0 ${LAND_MS}ms ease-in } .gp .spark.U1 { animation: gpU1 ${LAND_MS}ms ease-in }
@keyframes gpR0 { from { opacity: 1 } to { opacity: 1; transform: translateX(100%) } } @keyframes gpR1 { from { opacity: 1 } to { opacity: 1; transform: translateX(100%) } }
@keyframes gpL0 { from { opacity: 1 } to { opacity: 1; transform: translateX(-100%) } } @keyframes gpL1 { from { opacity: 1 } to { opacity: 1; transform: translateX(-100%) } }
@keyframes gpD0 { from { opacity: 1 } to { opacity: 1; transform: translateY(100%) } } @keyframes gpD1 { from { opacity: 1 } to { opacity: 1; transform: translateY(100%) } }
@keyframes gpU0 { from { opacity: 1 } to { opacity: 1; transform: translateY(-100%) } } @keyframes gpU1 { from { opacity: 1 } to { opacity: 1; transform: translateY(-100%) } }
.gp .win { animation: gpWin 400ms ease-out both; }
@keyframes gpWin { 45% { transform: scale(1.1) } }

/* A · Candy */
.gp.candy { --wire: light-dark(#d6ece3, #24463f); --spark: #138a66; }
html.dark .gp.candy { --spark: #3fd9a6; }
.candy .bulb { border-radius: 50%; background: light-dark(#e6f4ee, #1d3530); box-shadow: 0 5px 0 light-dark(#c6e2d7, #0f221e); }
.candy .bulb.on { box-shadow: 0 5px 0 #138a66; }
.candy .fill { inset: 0; border-radius: 50%; background: #22c493; transform: scale(0); }
.candy .on > .fill { transform: none; }
.candy .socket { inset: 38%; border-radius: 50%; background: light-dark(#d2e9df, #172b27); }
.candy .hi { left: 22%; top: 16%; width: 24%; height: 14%; border-radius: 50%; background: #fff; opacity: 0; transform: rotate(-30deg); }
.candy .on > .hi { opacity: .45; }
.candy .ign0 > .fill { animation: cIn0 220ms cubic-bezier(.3, 1.5, .5, 1) both } .candy .ign1 > .fill { animation: cIn1 220ms cubic-bezier(.3, 1.5, .5, 1) both }
.candy .out0 > .fill { animation: cOut0 180ms ease-in both } .candy .out1 > .fill { animation: cOut1 180ms ease-in both }
@keyframes cIn0 { from { transform: scale(0) } to { transform: none } } @keyframes cIn1 { from { transform: scale(0) } to { transform: none } }
@keyframes cOut0 { from { transform: none } to { transform: scale(0) } } @keyframes cOut1 { from { transform: none } to { transform: scale(0) } }

/* B · Frosted */
.gp.frost { --wire: light-dark(#dcece6, #233a35); --spark: #22c493; }
.frost .bulb { border-radius: 50%; background: light-dark(#eef6f3, #1b2b28); box-shadow: inset 0 0 0 2px light-dark(#d5e8e0, #2a403a), 0 4px 0 light-dark(#d5e8e0, #0f1e1b); }
.frost .bulb.on { background: light-dark(#d3f8ea, #1f4a3f); box-shadow: inset 0 0 0 2px #22c493, 0 4px 0 light-dark(#9fdcc5, #0f221e); }
.frost .core { inset: 30%; border-radius: 50%; background: #22c493; transform: scale(.35); opacity: .0; }
.frost .on > .core { transform: none; opacity: 1; }
.frost .ign0 > .core { animation: fIn0 260ms ease-out both } .frost .ign1 > .core { animation: fIn1 260ms ease-out both }
.frost .out0 > .core { animation: fOut0 220ms ease-in both } .frost .out1 > .core { animation: fOut1 220ms ease-in both }
@keyframes fIn0 { from { transform: scale(.35); opacity: 0 } to { transform: none; opacity: 1 } } @keyframes fIn1 { from { transform: scale(.35); opacity: 0 } to { transform: none; opacity: 1 } }
@keyframes fOut0 { from { transform: none; opacity: 1 } to { transform: scale(.35); opacity: 0 } } @keyframes fOut1 { from { transform: none; opacity: 1 } to { transform: scale(.35); opacity: 0 } }

/* C · LED */
.gp.led { --wire: light-dark(#d6ece3, #24463f); --spark: #138a66; }
html.dark .gp.led { --spark: #3fd9a6; }
.led .wire { transform: scale(1, .55); }
.led .bulb { border-radius: 28%; background: var(--color-soft); box-shadow: inset 0 0 0 3px light-dark(#bfe0d3, #2c4a42); overflow: hidden; }
.led .bulb.on { box-shadow: inset 0 0 0 3px #138a66; }
.led .fill { inset: 0; background: #22c493; box-shadow: inset 0 -4px 0 #138a66, inset 0 0 0 3px #138a66; clip-path: inset(100% 0 0 0); }
.led .on > .fill { clip-path: inset(0); }
.led .ign0 > .fill { animation: lIn0 200ms ease-out both } .led .ign1 > .fill { animation: lIn1 200ms ease-out both }
.led .out0 > .fill { animation: lOut0 180ms ease-in both } .led .out1 > .fill { animation: lOut1 180ms ease-in both }
@keyframes lIn0 { from { clip-path: inset(100% 0 0 0) } to { clip-path: inset(0) } } @keyframes lIn1 { from { clip-path: inset(100% 0 0 0) } to { clip-path: inset(0) } }
@keyframes lOut0 { from { clip-path: inset(0) } to { clip-path: inset(0 0 100% 0) } } @keyframes lOut1 { from { clip-path: inset(0) } to { clip-path: inset(0 0 100% 0) } }

@media (prefers-reduced-motion: reduce) {
  .gp { --land: 0ms; }
  .gp .bulb, .gp .bulb > span, .gp .spark { animation: none !important; }
}
`

const PARTS: Record<Look, string[]> = { candy: ['socket', 'fill', 'hi'], frost: ['core'], led: ['fill'] }

export default function GlowProto() {
  const [look, setLook] = useState<Look>('candy')
  const [board, setBoard] = useState(START)
  const [presses, setPresses] = useState(0)
  const [last, setLast] = useState<number | null>(null)
  const [aim, setAim] = useState<number | null>(null)
  const won = board.every(v => v === 0)
  const parity = presses % 2
  const changed = last === null ? [] : reach(last, N)

  const tap = (pos: number) => {
    if (won) return
    setBoard(press(board, N, pos)!); setPresses(presses + 1); setLast(pos)
    sfx.tap(); window.setTimeout(() => sfx.correct(4), LAND_MS)
  }
  const reset = () => { setBoard(START); setPresses(0); setLast(null) }

  const wires = board.flatMap((_, pos) => {
    const r = Math.floor(pos / N), c = pos % N, hot = (q: number) => !won && aim !== null && (aim === pos || aim === q)
    return [
      ...(c < N - 1 ? [{ key: `h${pos}`, hot: hot(pos + 1), style: { left: pct((c + 0.5) / N), top: pct((r + 0.5) / N), width: pct(1 / N), height: 6, marginTop: -3 } }] : []),
      ...(r < N - 1 ? [{ key: `v${pos}`, hot: hot(pos + N), style: { left: pct((c + 0.5) / N), top: pct((r + 0.5) / N), height: pct(1 / N), width: 6, marginLeft: -3 } }] : []),
    ]
  })

  return (
    <div className="mx-auto max-w-xl">
      <style>{CSS}</style>
      <PageTitle title="Glow · calmer bulbs" sub="Three quieter ways to draw a lit bulb. Same board, same wires and sparks; only the bulbs change." back="/lab" />
      <div className="mb-3"><Segmented value={look} onChange={v => { setLook(v); reset() }} options={[{ v: 'candy', label: 'A · Candy' }, { v: 'frost', label: 'B · Frosted' }, { v: 'led', label: 'C · LED' }]} /></div>
      <p className="mb-4 font-semibold leading-relaxed text-body">{ABOUT[look]}</p>
      <Card className="p-4">
        <div role="group" aria-label="Prototype board" onPointerLeave={() => setAim(null)}
          className={`gp ${look} mx-auto aspect-square w-full max-w-md select-none rounded-2xl bg-soft shadow-[inset_0_3px_0_var(--color-side)]`}>
          <div className="absolute inset-[3%]">
            {wires.map(w => <span key={w.key} aria-hidden className={`wire${w.hot ? ' hot' : ''}`} style={w.style} />)}
            {board.map((on, pos) => {
              const r = Math.floor(pos / N), c = pos % N
              let cls = `bulb ${on ? 'on' : 'off'}`
              if (changed.includes(pos)) cls += ` ${on ? 'ign' : 'out'}${parity}${pos === last ? '' : ' late'}`
              if (!won && pos === aim) cls += ' aim'
              if (won) cls += ' win'
              return (
                <div key={pos} className="slot" style={{ left: pct(c / N), top: pct(r / N), width: pct(1 / N), height: pct(1 / N) }}>
                  <button type="button" className={cls} onClick={() => tap(pos)} style={won ? { animationDelay: `${(r + c) * 60 + LAND_MS}ms` } : undefined}
                    onPointerEnter={e => { if (e.pointerType === 'mouse') setAim(pos) }} onFocus={() => setAim(pos)} onBlur={() => setAim(null)}
                    aria-label={`Row ${r + 1}, column ${c + 1}, ${on ? 'lit' : 'dark'}`} aria-pressed={!!on}>
                    {PARTS[look].map(p => <span key={p} className={p} />)}
                  </button>
                </div>
              )
            })}
            {last !== null && changed.filter(q => q !== last).map(q => {
              const d = q - last, dir = d === 1 ? 'R' : d === -1 ? 'L' : d === N ? 'D' : 'U'
              return <span key={`${presses}-${q}`} aria-hidden className={`spark ${dir}${parity}`}
                style={{ left: pct((last % N) / N), top: pct(Math.floor(last / N) / N), width: pct(1 / N), height: pct(1 / N) }} />
            })}
          </div>
        </div>
        <div className="mt-4 flex gap-3">
          <Btn tone="white" onClick={reset} className="flex-1 px-3 text-base">Reset board</Btn>
          <Btn tone="mint" onClick={() => { setBoard(START.map(() => 0)); setLast(null); sfx.win() }} className="flex-1 px-3 text-base">Show win</Btn>
        </div>
        <p className="mt-3 text-center text-sm font-bold text-muted">{presses} presses · par 4 · hover a bulb to light its wires</p>
      </Card>
    </div>
  )
}
