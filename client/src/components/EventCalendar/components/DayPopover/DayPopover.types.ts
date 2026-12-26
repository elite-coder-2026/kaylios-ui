import type { CalendarEntry } from '../../core/entries'
import type { CalendarDate, CalendarView, EventCalendarProps } from '../../EventCalendar.types'

export interface DayPopoverProps<TMeta> {
  date: CalendarDate
  /** The resource whose events these are, in views that have them. */
  resourceName?: string
  /** The events of that date. */
  entries: readonly CalendarEntry<TMeta>[]
  anchor: HTMLElement
  view: CalendarView
  onClose: () => void
  renderEvent: EventCalendarProps<TMeta>['renderEvent']
}
