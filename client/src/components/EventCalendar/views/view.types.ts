import type { CalendarEntry } from '../core/entries'
import type { Interaction } from '../state/interaction'
import type { CalendarDate, CalendarView, EventCalendarProps, Weekday } from '../EventCalendar.types'

/** What every view receives. */
export interface ViewProps<TMeta> {
  view: CalendarView
  date: CalendarDate
  /** The accessible name of the view. */
  title: string
  /** The entries of the visible range, in display order. */
  entries: readonly CalendarEntry<TMeta>[]
  hiddenWeekdays: readonly Weekday[]
  interaction: Interaction<TMeta>
  onDateChange: (date: CalendarDate) => void
  renderEvent: EventCalendarProps<TMeta>['renderEvent']
}
