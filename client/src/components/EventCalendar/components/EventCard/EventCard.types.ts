import type { CalendarView, EventCalendarProps, Occurrence } from '../../EventCalendar.types'

export interface EventCardProps<TMeta> {
  occurrence: Occurrence<TMeta>
  hasConflict: boolean
  /** Whether a change to it is still being saved. */
  isPending: boolean
  view: CalendarView
  /**
   * A bar has one line. A block fills its container, and shows its time range. A row is a wide bar that
   * also shows its time range and location.
   */
  layout: 'bar' | 'block' | 'row'
  /** Whether the event goes on before or after this card. */
  continuesBefore: boolean
  continuesAfter: boolean
  tabIndex: 0 | -1
  /** Whether it can be moved and resized. */
  isEditable: boolean
  /** The keys of the grid cells this card belongs to, separated by spaces. */
  cells?: string
  renderEvent: EventCalendarProps<TMeta>['renderEvent']
}

