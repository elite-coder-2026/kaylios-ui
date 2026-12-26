import type { CalendarDate, CalendarRange } from '../EventCalendar.types'
import type { CalendarEntry } from './entries'
import { datesBetween } from './ranges'

export type AgendaRow<TMeta = unknown> =
  | { type: 'day'; id: string; date: CalendarDate }
  | { type: 'event'; id: string; date: CalendarDate; entry: CalendarEntry<TMeta> }

/** A heading for each day that has events, followed by its events. Longer events are on each of their days. */
export const createAgendaRows = <TMeta>(
  entries: readonly CalendarEntry<TMeta>[],
  { startDate, endDate }: Pick<CalendarRange, 'startDate' | 'endDate'>,
): AgendaRow<TMeta>[] => {
  const byDate = new Map(datesBetween(startDate, endDate).map((date) => [date, new Array<CalendarEntry<TMeta>>()]))
  for (const entry of entries) {
    const first = entry.dates.start > startDate ? entry.dates.start : startDate
    const last = entry.dates.end < endDate ? entry.dates.end : endDate
    for (const date of datesBetween(first, last)) byDate.get(date)?.push(entry)
  }
  return [...byDate].flatMap(([date, events]): AgendaRow<TMeta>[] =>
    events.length === 0
      ? []
      : [
          { type: 'day', id: date, date },
          ...events.map((entry) => ({ type: 'event' as const, id: `${date} ${entry.occurrence.key}`, date, entry })),
        ],
  )
}
