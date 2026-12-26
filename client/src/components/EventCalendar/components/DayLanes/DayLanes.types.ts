import type { CalendarEntry } from '../../core/entries'
import type { LimitedLanes } from '../../core/monthLanes'
import type { CalendarDate, CalendarView, EventCalendarProps, Occurrence, ResourceId } from '../../EventCalendar.types'

export interface LaneItem<TMeta> {
  start: CalendarDate
  end: CalendarDate
  entry: CalendarEntry<TMeta>
}

export interface DayLanesProps<TMeta> {
  lanes: LimitedLanes<LaneItem<TMeta>>
  /** The visible dates of the row, and the column these lanes are for. */
  dates: readonly CalendarDate[]
  column: number
  /** The resource these lanes are for, in views that have them. */
  resourceId?: ResourceId | null
  maxLanes: number
  /** The area of the grid cells. */
  area: string
  view: CalendarView
  /** The date whose popover is open, if any. */
  openDate: CalendarDate | null
  /** Whether timed events belong in these lanes too. */
  showsTimed: boolean
  isEditable: (occurrence: Occurrence<TMeta>) => boolean
  onShowMore: (date: CalendarDate, anchor: HTMLElement) => void
  renderEvent: EventCalendarProps<TMeta>['renderEvent']
}

