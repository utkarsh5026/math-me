import { Suspense, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { SharedContext, type SharedGameState } from './shared'
import { CalendarPage, ShareBox, Stamp, Strip, Versus, Week } from './DailyPieces'
import GameLoader from './GameLoader'
import { dateLabel, puzzleNumber, saveSolve, TITLE, type DayResult, type Solve } from '../lib/dailyPuzzle'
import { codeOf, toLink, type Shared } from '../lib/sharedBoard'
import { update, useData } from '../lib/storage'
import { PAGES } from '../routes'

/**
 * Plays a shared board on its game's own page. `day` is set when the board is
 * that day's Daily Puzzle, so its first solve is saved as the day's result;
 * `friend` when it came from a challenge link.
 */
export default function SharedGame({ shared, day, friend }: { shared: Shared; day: string | null; friend: Solve | null }) {
  const nav = useNavigate(), d = useData()
  const { mode } = shared, code = useMemo(() => codeOf(shared), [shared])
  const [last, setLast] = useState<DayResult | null>(null)
  // The daily's stamp and link show the solve that counts, which is the first.
  const counted = (day !== null && d.dailyPuzzle[day]) || last
  const label = day !== null ? `DAILY #${puzzleNumber(day)}` : friend ? "A FRIEND'S BOARD" : 'CHALLENGE'
  const state: SharedGameState = {
    shared, kicker: `${label} · ${TITLE[mode].toUpperCase()}`,
    strip: <Strip label={`${label} · ${TITLE[mode].toUpperCase()}`} friend={friend} />,
    paid: d.sharedPaid[code],
    finish: (r, xp) => { const result = { ...r, mode }; setLast(result); update(x => { saveSolve(x, { code, xp, day, result }) }) },
    leave: () => nav(`/${mode}`), moreLabel: `Play more ${TITLE[mode]}`,
    page: score => (
      <CalendarPage left={day !== null ? dateLabel(day) : 'CHALLENGE'} right={day !== null ? `DAILY #${puzzleNumber(day)}` : TITLE[mode].toUpperCase()}>
        <div className="px-5 pt-5 pb-5">
          {score}
          {counted && <Stamp r={counted} land className="absolute top-[calc(clamp(200px,35dvh,300px)-4px)] right-3" />}
          {day !== null && counted && last && (counted.stars !== last.stars || counted.moves !== last.moves || counted.ms !== last.ms) &&
            <p className="mt-4 text-center text-sm font-bold text-muted">Your first solve is the one that counts today, so the stamp stays.</p>}
          {day !== null && !friend && <div className="mt-5"><Week today={day} /></div>}
        </div>
      </CalendarPage>
    ),
    after: counted && last && <>
      {friend && <Versus you={last} friend={friend} />}
      <ShareBox mode={mode} r={counted} day={day} link={toLink(shared, counted)} />
    </>,
  }
  const { Page } = PAGES[`/${mode}`]
  return <SharedContext value={state}><Suspense fallback={<GameLoader />}><Page /></Suspense></SharedContext>
}
