import { addDays, addMonths } from '../../date-range-picker/calendarModel'
import type { CalendarDate, CalendarView, Weekday } from '../EventCalendar.types'

const isHidden = (date: CalendarDate, hidden: readonly Weekday[]): boolean => {
  const weekday = new Date(date).getUTCDay()
  return hidden.some((day) => day === weekday)
}

/** Drops hidden weekdays, unless that would leave nothing. */
export const visibleDates = (dates: readonly CalendarDate[], hidden: readonly Weekday[]): CalendarDate[] => {
  const shown = dates.filter((date) => !isHidden(date, hidden))
  return shown.length > 0 ? shown : [...dates]
}

/** The date itself, or the nearest one in a direction that is not on a hidden weekday. */
export const skipHidden = (
  date: CalendarDate,
  direction: 1 | -1,
  hidden: readonly Weekday[],
): CalendarDate => {
  for (let offset = 0; offset < 7; offset += 1) {
    const candidate = addDays(date, offset * direction)
    if (!isHidden(candidate, hidden)) return candidate
  }
  return date
}

/** The date reached by pressing "next" (1) or "previous" (-1). */
export const stepDate = (
  view: CalendarView,
  date: CalendarDate,
  direction: 1 | -1,
  hidden: readonly Weekday[] = [],
): CalendarDate => {
  switch (view) {
    case 'month':
    case 'agenda':
      return addMonths(date, direction)
    case 'week':
      return addDays(date, 7 * direction)
    case 'day':
    case 'resource':
      return skipHidden(addDays(date, direction), direction, hidden)
  }
}
