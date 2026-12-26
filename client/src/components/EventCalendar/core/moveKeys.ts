import { addDays, nightsBetween } from '../../date-range-picker/calendarModel'
import type { CalendarDate, EventSpan, Weekday } from '../EventCalendar.types'
import { convertToAllDay, convertToTimed, nudgeEnd, nudgeEndDays, nudgeStart, shiftDays } from './dragMath'
import type { DragLimits } from './dragMath'
import { eventDates } from './eventSpans'
import { skipHidden } from './navigation'
import { localToInstant } from './zonedTime'

export interface MoveKeyOptions {
  limits: DragLimits
  hiddenWeekdays: readonly Weekday[]
  /** Whether up and down move timed events by slots. They move by weeks otherwise. */
  hasTimeAxis: boolean
  isRightToLeft: boolean
  /** The time of day that an all-day event starts at when it becomes a timed one. */
  defaultMinutes: number
}

export const defaultTimedSpan = (date: CalendarDate, { limits, defaultMinutes }: MoveKeyOptions): EventSpan =>
  convertToTimed(localToInstant({ date, minutes: defaultMinutes }, limits.timeZone), limits)

const moveDays = (span: EventSpan, days: number, { limits, hiddenWeekdays }: MoveKeyOptions): EventSpan => {
  const { start } = eventDates(span, limits.timeZone)
  const target = skipHidden(addDays(start, days), days > 0 ? 1 : -1, hiddenWeekdays)
  return shiftDays(span, nightsBetween(start, target), limits)
}

/** What a key does to an event in move mode, or null when it does nothing. */
export const applyMoveKey = (
  span: EventSpan,
  { key, shiftKey }: { key: string; shiftKey: boolean },
  options: MoveKeyOptions,
): EventSpan | null => {
  const { limits, hasTimeAxis } = options
  const forward = options.isRightToLeft ? -1 : 1
  const byDays = (days: number) => (shiftKey ? nudgeEndDays(span, days, limits) : moveDays(span, days, options))
  const byRow = (direction: 1 | -1): EventSpan | null => {
    if (!hasTimeAxis) return byDays(7 * direction)
    if (span.kind === 'allDay') return null
    return shiftKey ? nudgeEnd(span, direction, limits) : nudgeStart(span, direction, limits)
  }
  switch (key) {
    case 'ArrowRight':
      return byDays(forward)
    case 'ArrowLeft':
      return byDays(-forward)
    case 'ArrowDown':
      return byRow(1)
    case 'ArrowUp':
      return byRow(-1)
    case 'a':
    case 'A':
      return span.kind === 'timed' ? convertToAllDay(span, limits) : defaultTimedSpan(span.startDate, options)
    default:
      return null
  }
}
