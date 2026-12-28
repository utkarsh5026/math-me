import { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PALETTE, type Tone } from './ui'
import { Icon } from './icons'
import { CHUNK, chunks, tilesRight } from '../lib/memory'
import { sfx } from '../lib/sound'

/** Digit span's Chunks in the Snap look: candy tiles that hold three digits each. */
const TONES: Tone[] = ['sky', 'sun', 'pink', 'lime', 'orange', 'lilac']
const tone = (i: number) => PALETTE[TONES[i % TONES.length]]
const spring = { type: 'spring', stiffness: 500, damping: 26 } as const

/** Digits dropping into the current tile. A full tile flies up to join the blank ones you are holding. */
export function TileShow({ seq, pos }: { seq: string; pos: number }) {
  const all = chunks(seq), cur = Math.max(0, Math.floor(pos / CHUNK)), shown = pos - cur * CHUNK
  const [face, side] = tone(cur), full = shown === all[cur].length - 1
  return (
    <>
      <div className="absolute inset-x-4 top-4 flex flex-wrap justify-center gap-2">
        {all.map((c, i) => {
          const now = pos >= 0 && i === cur
          return <motion.span key={i} animate={{ scale: now ? 1.15 : 1 }} transition={spring} className="h-4 rounded-md"
            style={{ width: 12 * c.length, background: pos >= 0 && i < cur ? tone(i)[0] : 'var(--color-line)', outline: now ? `2px solid ${side}` : undefined }} />
        })}
      </div>
      <AnimatePresence mode="popLayout">
        {pos >= 0 && (
          <motion.div key={cur} data-testid="tile" initial={{ y: 60, scale: 0.6, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} exit={{ y: -110, scale: 0.15, opacity: 0 }} transition={spring}>
            <motion.div animate={full ? { scale: [1, 1.1, 1], gap: '0px' } : { gap: '8px' }} transition={{ duration: 0.25 }} className="flex rounded-3xl p-3" style={{ background: face, boxShadow: `0 7px 0 ${side}` }}>
              {[...all[cur]].map((x, k) => (
                <div key={k} className="grid h-28 w-[4.6rem] place-items-center rounded-2xl" style={{ background: k <= shown ? 'transparent' : 'rgba(255,255,255,.4)' }}>
                  {k <= shown && <motion.span initial={{ y: -70, scale: 0.4, opacity: 0 }} animate={{ y: 0, scale: 1, opacity: 1 }} transition={{ ...spring, damping: 18 }} className="num text-8xl font-bold leading-none text-deep">{x}</motion.span>}
                </div>
              ))}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

/** The same tiles, to type into. With `check` they show the right digits, and mark each tile that slipped. */
export function TileSlots({ seq, input, check = false }: { seq: string; input: string; check?: boolean }) {
  const right = tilesRight(seq, input)
  return (
    <div className="flex flex-wrap justify-center gap-x-2.5 gap-y-3" data-testid={check ? 'answer' : 'recall'}>
      {chunks(seq).map((c, i) => {
        const [face, side] = tone(i), bad = check && !right[i]
        return (
          <motion.div key={i} animate={{ x: bad ? [0, -7, 7, -5, 5, 0] : 0 }} transition={{ duration: 0.35 }} className="relative">
            <div className="flex gap-1 rounded-2xl p-1.5" style={{ background: face, boxShadow: `0 4px 0 ${side}`, outline: bad ? '4px solid var(--color-coral)' : undefined }}>
              {[...c].map((x, k) => {
                const at = i * CHUNK + k, v = check ? x : input[at]
                const fill = check ? (input[at] !== x ? '#fff' : undefined) : v ? undefined : at === input.length ? 'rgba(255,255,255,.75)' : 'rgba(255,255,255,.35)'
                return (
                  <span key={k} className="num grid h-12 w-[1.7rem] place-items-center rounded-lg text-3xl font-bold text-deep" style={{ background: fill }}>
                    {v && <motion.span initial={{ y: -16, scale: 0.5 }} animate={{ y: 0, scale: 1 }} transition={spring}>{v}</motion.span>}
                  </span>
                )
              })}
            </div>
            {check && <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full text-white" style={{ background: bad ? PALETTE.coral[1] : PALETTE.mint[1] }}><Icon name={bad ? 'x' : 'check'} size={14} weight={3} /></span>}
          </motion.div>
        )
      })}
    </div>
  )
}

/** Where the card's six digits lie before they group: x, y. */
const LOOSE = [[6, 34], [58, 4], [108, 46], [160, 8], [212, 40], [262, 12]]

/** The chunking card: six loose digits spring together into two tiles. Tap them to see it again. */
export function ChunkCard({ title, onTry, onSkip }: { title: string; onTry: () => void; onSkip: () => void }) {
  const [on, setOn] = useState(false)
  const [run, setRun] = useState(0)
  useEffect(() => {
    const t = setTimeout(() => { setOn(true); sfx.trio() }, 1500)
    return () => clearTimeout(t)
  }, [run])
  return (
    <Card className="text-center">
      <h1 className="font-display text-2xl font-bold">{title}</h1>
      <button type="button" aria-label="Play it again" onClick={() => { setOn(false); setRun(r => r + 1) }} className="relative mx-auto mt-4 block h-28 w-[300px]">
        {[0, 1].map(g => (
          <motion.span key={g} className="absolute top-3 h-[76px] w-[140px] rounded-2xl" initial={false} animate={{ opacity: on ? 1 : 0, scale: on ? 1 : 0.5 }} transition={spring}
            style={{ left: g * 160, background: tone(g)[0], boxShadow: `0 6px 0 ${tone(g)[1]}` }} />
        ))}
        {[...'472916'].map((x, i) => (
          <motion.span key={i} className={`num absolute left-0 top-0 w-9 text-center text-6xl font-bold leading-none ${on ? 'text-deep' : 'text-ink'}`} initial={false}
            animate={on ? { x: Math.floor(i / 3) * 160 + 14 + (i % 3) * 38, y: 20, rotate: 0 } : { x: LOOSE[i][0], y: LOOSE[i][1], rotate: i % 2 ? 12 : -10 }}
            transition={{ type: 'spring', stiffness: 320, damping: 20, delay: on ? (i % 3) * 0.04 : 0 }}>{x}</motion.span>
        ))}
      </button>
      <p className="mt-1 font-display text-xl font-bold" aria-live="polite">{on ? 'Now it’s two things to hold.' : 'Six things to hold.'}</p>
      <p className="mt-1 font-semibold text-muted">Say it like a number: “four seventy-two, nine sixteen”.</p>
      <Btn tone="mint" className="mt-4 w-full" onClick={onTry} autoFocus>Try it in chunks</Btn>
      <button type="button" onClick={() => { sfx.tap(); onSkip() }} className="mt-3 px-4 py-1 font-bold text-muted">Not now</button>
    </Card>
  )
}
