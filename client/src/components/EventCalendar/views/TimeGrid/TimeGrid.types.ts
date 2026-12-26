import type { Ref } from 'react'
import type { CalendarEntry } from '../../core/entries'
import type { DayColumn as DayColumnLayout } from '../../core/dayColumn'
import type { AxisDay, TimeAxis } from '../../core/timeAxis'
import type { BusinessHours, CalendarDate, CalendarView, EventCalendarProps, Occurrence, ResourceId } from '../../EventCalendar.types'
import type { ViewProps } from '../view.types'

export interface TimeGridHandle {
  /** Minutes after 00:00. */
  scrollToTime: (minutes: number) => void
}

/** What the views with a time axis receive. */
export interface TimeAxisProps<TMeta> extends ViewProps<TMeta> {
  dayStart: number
  dayEnd: number
  businessHours: readonly BusinessHours[] | undefined
  ref: Ref<TimeGridHandle>
}

export interface TimeGridProps<TMeta> extends TimeAxisProps<TMeta> {
  /** The visible dates, without hidden weekdays. */
  dates: readonly CalendarDate[]
}

export interface GridColumn<TMeta> {
  date: CalendarDate
  /** Null for events without a resource, and absent when columns are days. */
  resourceId?: ResourceId | null
  heading: string
  /** The accessible name of the heading. */
  label: string
  color?: string
  entries: readonly CalendarEntry<TMeta>[]
}

export interface ColumnGridProps<TMeta> extends TimeAxisProps<TMeta> {
  columns: readonly GridColumn<TMeta>[]
  /** How to use the grid with the keyboard. */
  hint: string
}

export interface DayColumnProps<TMeta> {
  day: AxisDay
  resourceId: ResourceId | null | undefined
  /** The key of the cell that holds the column. */
  cells: string
  axis: TimeAxis
  column: DayColumnLayout<TMeta>
  /** Lines at these positions. */
  hourPositions: readonly number[]
  businessHours: readonly BusinessHours[] | undefined
  isToday: boolean
  view: CalendarView
  isEditable: (occurrence: Occurrence<TMeta>) => boolean
  renderEvent: EventCalendarProps<TMeta>['renderEvent']
}
