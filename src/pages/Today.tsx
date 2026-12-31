import { useMemo, useState } from 'react'
import { Btn, PageTitle } from '../components/ui'
import Mascot from '../components/Mascot'
import SharedGame from '../components/SharedGame'
import { CalendarPage, ShareBox, solveText, Stamp, Week } from '../components/DailyPieces'
import { dateLabel, puzzleNumber, TITLE } from '../lib/dailyPuzzle'
import { dailyBoard, toLink } from '../lib/sharedBoard'
import { dayKey } from '../lib/dates'
import { getData } from '../lib/storage'

/** The Daily Puzzle: today's board, or its stamped page if it is already solved. The day is fixed on opening, so midnight never swaps a board in play. */
export default function Today() {
  const [day] = useState(() => dayKey())
  const shared = useMemo(() => dailyBoard(day), [day])
  const [done] = useState(() => getData().dailyPuzzle[day])
  const [again, setAgain] = useState(false)
  if (!done || again) return <SharedGame shared={shared} day={day} friend={null} />
  return (
    <div className="mx-auto max-w-md">
      <PageTitle title="Today's page" sub="Solved! A new board comes tomorrow." />
      <div className="space-y-4">
        <CalendarPage left={dateLabel(day)} right={`DAILY #${puzzleNumber(day)}`}>
          <div className="p-5 text-center">
            <div className="flex justify-center"><Mascot mood="proud" size={92} /></div>
            <h2 className="mt-1 font-display text-3xl font-bold">{TITLE[shared.mode]}</h2>
            <p className="font-semibold text-muted">{solveText(done)}</p>
            <Stamp r={done} className="absolute top-14 right-3" />
            <div className="mt-5"><Week today={day} /></div>
          </div>
        </CalendarPage>
        <ShareBox mode={shared.mode} r={done} day={day} link={toLink(shared, done)} />
        <div className="text-center">
          <Btn tone="white" className="w-full" onClick={() => setAgain(true)}>Play it again</Btn>
          <p className="mt-3 text-sm font-bold text-muted">Just for fun: your first solve is the one that counts.</p>
        </div>
      </div>
    </div>
  )
}
