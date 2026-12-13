import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Btn, Card, PageTitle } from '../components/ui'
import { BadgeIcon, blast } from '../components/Celebrate'
import Mascot from '../components/Mascot'
import { Icon } from '../components/icons'
import { BADGES, buyFreeze, FREEZE_COST, levelInfo, TITLES } from '../lib/game'
import { streak, update, useData } from '../lib/storage'
import { dayKey } from '../lib/dates'
import { sfx } from '../lib/sound'

export default function Trophies() {
  const d = useData()
  const lv = levelInfo(d.xp)
  const got = BADGES.filter(b => d.badges[b.id]).length
  const today = d.sessions.filter(s => s.day === dayKey()).length
  const [bought, setBought] = useState(0)

  const buy = () => {
    if (buyFreeze()) { sfx.chest(); blast(0.5); setBought(b => b + 1) } else sfx.wrong()
  }

  return (
    <div>
      <PageTitle title="Trophies" back={false} sub="Level up by playing. Every solve and right answer earns XP; par, stars and proofs earn more." />

      <Card tone="violet" className="text-white">
        <div className="flex items-center gap-4">
          <motion.div initial={{ rotate: -10, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 300, damping: 12 }}
            className="grid size-20 shrink-0 place-items-center rounded-3xl bg-sun font-display text-4xl font-bold text-[#5c3d00] shadow-[0_5px_0_#d99a00]">{lv.level}</motion.div>
          <div className="min-w-0 flex-1">
            <div className="text-xs font-extrabold tracking-widest text-sun">LEVEL {lv.level}</div>
            <div className="font-display text-2xl font-bold">{lv.title}</div>
            <div className="mt-2 h-4 overflow-hidden rounded-full bg-[#5a3fe0]">
              <motion.div className="h-full rounded-full bg-sun" initial={{ width: 0 }} animate={{ width: `${(lv.into / lv.need) * 100}%` }} transition={{ duration: 1, ease: 'easeOut' }}
                style={{ boxShadow: 'inset 0 -4px 0 #d99a00' }} />
            </div>
            <div className="num mt-1 text-sm font-bold text-[#e4dcff]">{lv.into} / {lv.need} XP · {d.xp.toLocaleString()} total</div>
          </div>
        </div>
        <div className="mt-4 flex gap-1 overflow-x-auto pb-1">
          {TITLES.map((t, i) => (
            <span key={t} className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-extrabold ${i <= Math.floor((lv.level - 1) / 2) ? 'bg-sun text-[#5c3d00]' : 'bg-[#5a3fe0] text-[#b8a8f5]'}`}>{t}</span>
          ))}
        </div>
      </Card>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Card>
          <h2 className="font-display text-xl font-bold">Daily goal</h2>
          <p className="text-sm font-semibold text-muted">Play {d.dailyGoal} games a day to open the treasure chest.</p>
          <div className="mt-3 flex gap-2">
            {Array.from({ length: d.dailyGoal }, (_, i) => (
              <motion.div key={i} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: i * 0.1, type: 'spring' }}
                className={`grid h-12 flex-1 place-items-center rounded-2xl ${i < today ? 'bg-mint text-white shadow-[0_4px_0_#138a66]' : 'bg-soft text-lilac-d'}`}>
                <Icon name={i < today ? 'check' : 'star'} weight={3} />
              </motion.div>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-2 font-bold text-muted">
            Goal:
            {[2, 3, 5].map(g => (
              <button key={g} onClick={() => { sfx.tap(); update(dd => { dd.dailyGoal = g }) }} aria-pressed={d.dailyGoal === g}
                className={`rounded-xl px-3 py-1 font-display ${d.dailyGoal === g ? 'bg-violet text-white' : 'bg-soft'}`}>{g}</button>
            ))}
          </div>
        </Card>

        <Card tone="sky">
          <div className="flex items-start justify-between">
            <div>
              <h2 className="font-display text-xl font-bold text-[#063a52]">Streak freeze</h2>
              <p className="text-sm font-semibold text-[#0d4d6b]">Miss a day and a freeze is used for you, so your {streak(d.sessions)}-day streak survives.</p>
            </div>
            <motion.div key={bought} initial={{ rotate: -30, scale: 1.5 }} animate={{ rotate: 0, scale: 1 }} className="text-white"><Icon name="snow" size={44} weight={2.5} /></motion.div>
          </div>
          <div className="mt-3 flex items-center justify-between gap-3">
            <div className="font-bold text-[#063a52]">You own <span className="num text-2xl">{d.freezes}</span></div>
            <Btn tone="white" depth={5} onClick={buy} disabled={d.gems < FREEZE_COST} className="text-base">
              <span className="flex items-center gap-1.5">Buy · <Icon name="gem" size={18} className="text-[#2a9fd6]" />{FREEZE_COST}</span>
            </Btn>
          </div>
          <div className="mt-2 text-sm font-bold text-[#0d4d6b]">Your gems: <span className="num">{d.gems}</span></div>
        </Card>
      </div>

      <div className="mb-3 mt-7 flex items-baseline justify-between">
        <h2 className="font-display text-2xl font-bold">Badges</h2>
        <span className="num font-bold text-muted">{got}/{BADGES.length}</span>
      </div>
      {got === 0 && <div className="mb-3 flex items-center gap-3 font-bold text-muted"><Mascot mood="happy" size={56} />Finish any game to earn your first badge.</div>}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <AnimatePresence>
          {BADGES.map((b, i) => {
            const day = d.badges[b.id]
            return (
              <motion.div key={b.id} initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ delay: i * 0.03 }} whileHover={day ? { rotate: [0, -3, 3, 0] } : undefined}
                className={`flex flex-col items-center rounded-3xl p-4 text-center ${day ? 'bg-card shadow-[0_5px_0_var(--color-side)]' : 'bg-soft'}`}>
                <BadgeIcon badge={b} size={56} locked={!day} />
                <div className={`mt-2 font-display font-bold leading-tight ${day ? '' : 'text-muted'}`}>{b.title}</div>
                <div className="text-xs font-semibold text-muted">{b.desc}</div>
                {day && <div className="mt-1 text-[11px] font-extrabold text-mint-d">EARNED {day}</div>}
              </motion.div>
            )
          })}
        </AnimatePresence>
      </div>
    </div>
  )
}
