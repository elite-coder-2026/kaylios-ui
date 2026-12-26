import type { CalendarLocale } from '../../date-range-picker/calendarModel'
import type { CalendarView, Weekday } from '../EventCalendar.types'

export const VIEW_LABELS: Record<CalendarView, string> = {
  month: 'Month',
  week: 'Week',
  day: 'Day',
  agenda: 'Agenda',
  resource: 'Resources',
}

/** What "next" and "previous" move by. */
export const VIEW_STEPS: Record<CalendarView, string> = {
  month: 'month',
  week: 'week',
  day: 'day',
  agenda: 'month',
  resource: 'day',
}

/** The view to show without a `view` prop, which must be one the user can also switch back to. */
export const selectView = (wanted: CalendarView, availableViews: readonly CalendarView[]): CalendarView =>
  availableViews.includes(wanted) ? wanted : (availableViews[0] ?? wanted)

/** Weekday names in the order of the calendar's columns. */
export const selectWeekdayNames = (
  { firstDay, weekdays }: CalendarLocale,
  weekStartsOn: Weekday,
): CalendarLocale['weekdays'] => {
  const offset = (weekStartsOn - firstDay + 7) % 7
  return [...weekdays.slice(offset), ...weekdays.slice(0, offset)]
}

export const selectFirstWeekday = (dates: CalendarLocale, requested: Weekday | undefined): Weekday => {
  const weekdays: Weekday[] = [0, 1, 2, 3, 4, 5, 6]
  return requested ?? weekdays[dates.firstDay] ?? 0
}

