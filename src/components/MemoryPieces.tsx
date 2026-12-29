import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { Btn, Card, PALETTE, type Tone } from './ui'
import { sfx } from '../lib/sound'

/** Chunks' card. Its two threes have the colours the first two threes of wagons have on the train. */
const THREES: Tone[] = ['sky', 'sun']
const tone = (i: number) => PALETTE[THREES[i]]
const spring = { type: 'spring', stiffness: 500, damping: 26 } as const

/** Where the card's six digits lie before they group: x, y. */
const LOOSE = [[6, 34], [58, 4], [108, 46], [160, 8], [212, 40], [262, 12]]

/** The chunking card: six loose digits spring together into two threes of coupled wagons. Tap them to see it again. */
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
          <motion.span key={g} className="absolute top-2 block h-[92px] w-[140px]" style={{ left: g * 160 }} initial={false} animate={{ opacity: on ? 1 : 0, scale: on ? 1 : 0.5 }} transition={spring}>
            <span className="absolute inset-x-3 top-[66px] h-2 bg-deep" />
            {[0, 1, 2].map(k => (
              <span key={k} className="absolute top-0 block h-[72px] w-[44px] rounded-xl" style={{ left: k * 48, background: tone(g)[0], boxShadow: `0 6px 0 ${tone(g)[1]}` }}>
                {[5, 25].map(x => <span key={x} className="absolute top-[70px] block size-3.5 rounded-full border-[3px] border-deep bg-[#fff3d6]" style={{ left: x }} />)}
              </span>
            ))}
          </motion.span>
        ))}
        {[...'472916'].map((x, i) => (
          <motion.span key={i} className={`num absolute left-0 top-0 w-9 text-center text-6xl font-bold leading-none ${on ? 'text-deep' : 'text-ink'}`} initial={false}
            animate={on ? { x: Math.floor(i / 3) * 160 + 4 + (i % 3) * 48, y: 14, rotate: 0 } : { x: LOOSE[i][0], y: LOOSE[i][1], rotate: i % 2 ? 12 : -10 }}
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
