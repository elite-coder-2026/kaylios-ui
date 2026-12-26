import { addDays } from '../../date-range-picker/calendarModel'
import type { CalendarDate, EventSpan } from '../EventCalendar.types'
import type { Span } from './ranges'
import { instantToLocal, startOfDay } from './zonedTime'
import type { EpochMs } from './zonedTime'

// These functions expect a span that has passed `validateEvents`.

/** When the event takes place. An all-day event fills its dates in the shown time zone. */
export const eventInstants = (span: EventSpan, timeZone: string): Span<EpochMs> =>
  span.kind === 'timed'
    ? { start: Date.parse(span.start), end: Date.parse(span.end) }
    : { start: startOfDay(span.startDate, timeZone), end: startOfDay(span.endDate, timeZone) }

/** The dates the event touches. An event that ends at midnight does not touch the next date. */
export const eventDates = (span: EventSpan, timeZone: string): Span<CalendarDate> => {
  if (span.kind === 'allDay') return { start: span.startDate, end: span.endDate }
  const { start, end } = eventInstants(span, timeZone)
  const endDate = instantToLocal(end, timeZone).date
  const endsAtDayStart = end > start && end === startOfDay(endDate, timeZone)
  return {
    start: instantToLocal(start, timeZone).date,
    end: endsAtDayStart ? endDate : addDays(endDate, 1),
  }
}
