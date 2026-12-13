import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { PageTitle, PALETTE, type Tone } from '../components/ui'
import { Icon } from '../components/icons'
import { TRICKS } from '../lib/tricks'
import { useData } from '../lib/storage'
import { formatMs } from '../lib/dates'
import { sfx } from '../lib/sound'

const TONES: Record<string, Tone> = { Starter: 'lime', Core: 'sky', Advanced: 'pink' }

export default function Tricks() {
  const d = useData()
  const mastered = TRICKS.filter(t => d.best[`trick:${t.id}`] !== undefined).length
  return (
    <div>
      <PageTitle title="Trick Dojo" back={false} sub="Shortcuts explained from first principles: why they work, then a drill to make them automatic." />
      <div className="mb-6 flex items-center gap-3 rounded-3xl bg-card p-4 shadow-[0_5px_0_var(--color-side)]">
        <div className="num text-3xl font-bold text-violet-d">{mastered}<span className="text-lg text-muted">/{TRICKS.length}</span></div>
        <div className="flex-1">
          <div className="font-bold">tricks mastered</div>
          <div className="mt-1 h-3 overflow-hidden rounded-full bg-line"><motion.div className="h-full rounded-full bg-mint" initial={{ width: 0 }} animate={{ width: `${(mastered / TRICKS.length) * 100}%` }} /></div>
        </div>
      </div>
      {(['Starter', 'Core', 'Advanced'] as const).map(level => (
        <section key={level} className="mb-7">
          <h2 className="mb-3 font-display text-xl font-bold">{level}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {TRICKS.filter(t => t.level === level).map(t => {
              const best = d.best[`trick:${t.id}`]
              const [face, side, text] = PALETTE[TONES[level]]
              return (
                <motion.div key={t.id} whileHover={{ y: -3 }} whileTap={{ y: 3 }} className="rounded-3xl" style={{ boxShadow: `0 5px 0 ${best !== undefined ? side : 'var(--color-side)'}` }}>
                  <Link to={`/tricks/${t.id}`} onClick={() => sfx.tap()} className="flex h-full gap-3 rounded-3xl p-4" style={{ background: best !== undefined ? face : 'var(--color-card)', color: best !== undefined ? text : undefined }}>
                    <div className="flex-1">
                      <h3 className="font-display text-lg font-bold leading-tight">{t.title}</h3>
                      <p className="mt-1 text-sm font-semibold opacity-80">{t.tagline}</p>
                    </div>
                    {best !== undefined
                      ? <div className="flex flex-col items-center"><Icon name="star" size={26} fill="currentColor" weight={0} /><span className="num text-xs font-bold">{formatMs(best)}</span></div>
                      : <Icon name="back" className="rotate-180 self-center text-lilac-d" />}
                  </Link>
                </motion.div>
              )
            })}
          </div>
        </section>
      ))}
    </div>
  )
}
