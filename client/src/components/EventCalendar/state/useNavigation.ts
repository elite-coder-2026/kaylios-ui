import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { parseIso } from '../../date-range-picker/calendarModel'
import { todayIn } from '../core/zonedTime'
import type { CalendarDate, CalendarView, EventCalendarProps } from '../EventCalendar.types'
import { navigationReducer } from './navigationReducer'
import type { NavigationAction, Position } from './navigationReducer'
import { selectView } from './selectors'

type Options = Pick<
  EventCalendarProps,
  'view' | 'defaultView' | 'onViewChange' | 'date' | 'defaultDate' | 'onDateChange'
> & {
  availableViews: readonly CalendarView[]
  timeZone: string
}

const usableDate = (date: CalendarDate | undefined): CalendarDate | null =>
  date === undefined ? null : parseIso(date)

/** The view and date on screen. Each is controlled by its prop, or kept here without one. */
export const useNavigation = ({
  view,
  defaultView = 'month',
  onViewChange,
  date,
  defaultDate,
  onDateChange,
  availableViews,
  timeZone,
}: Options): [Position, (action: NavigationAction) => void] => {
  const [own, setOwn] = useState<Position>(() => ({
    view: defaultView,
    date: usableDate(defaultDate) ?? todayIn(timeZone),
  }))
  const shownView = view ?? selectView(own.view, availableViews)
  const shownDate = usableDate(date) ?? own.date

  // Several calls may come before the next render, such as two calls through the ref handle.
  const latest = useRef({ view: shownView, date: shownDate, onViewChange, onDateChange, controlled: { view, date } })
  useLayoutEffect(() => {
    latest.current = { view: shownView, date: shownDate, onViewChange, onDateChange, controlled: { view, date } }
  })

  const navigate = useCallback((action: NavigationAction) => {
    const { controlled, ...current } = latest.current
    const next = navigationReducer({ view: current.view, date: current.date }, action)
    const kept = {
      view: controlled.view === undefined ? next.view : current.view,
      date: controlled.date === undefined ? next.date : current.date,
    }
    latest.current = { ...latest.current, ...kept }
    setOwn(kept)
    if (next.view !== current.view) current.onViewChange?.(next.view)
    if (next.date !== current.date) current.onDateChange?.(next.date)
  }, [])

  return [{ view: shownView, date: shownDate }, navigate]
}
