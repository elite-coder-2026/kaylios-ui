import { addDays } from '../../date-range-picker/calendarModel'
import type { CalendarDate } from '../EventCalendar.types'
import type { Span } from './ranges'

export interface LaneSegment<T> {
  item: T
  /** The row within the week, from 0. The same on every day of the week. */
  lane: number
  /** Indexes into the week's visible dates. The end is exclusive. */
  startColumn: number
  endColumn: number
  /** Whether the event has days before or after this segment, including on hidden weekdays. */
  continuesBefore: boolean
  continuesAfter: boolean
}

export interface LimitedLanes<T> {
  visible: LaneSegment<T>[]
  /** For each date, how many events the "+N more" button stands for. */
  hiddenCounts: number[]
}

const clipToWeek = <T extends Span<CalendarDate>>(
  item: T,
  dates: readonly CalendarDate[],
): Omit<LaneSegment<T>, 'lane'>[] => {
  const covered = dates.filter((date) => date >= item.start && date < item.end)
  const first = covered[0]
  const last = covered.at(-1)
  if (first === undefined || last === undefined) return []
  const startColumn = dates.indexOf(first)
  return [
    {
      item,
      startColumn,
      endColumn: startColumn + covered.length,
      continuesBefore: item.start < first,
      continuesAfter: item.end > addDays(last, 1),
    },
  ]
}

/**
 * Gives each event one lane for the whole week. `dates` are the visible dates in order, and may
 * skip hidden weekdays. Longer events go first among equal starts, and ties keep their input order.
 */
export const assignLanes = <T extends Span<CalendarDate>>(
  items: readonly T[],
  dates: readonly CalendarDate[],
): LaneSegment<T>[] => {
  const laneEnds: number[] = []
  return items
    .flatMap((item) => clipToWeek(item, dates))
    .sort((a, b) => a.startColumn - b.startColumn || b.endColumn - a.endColumn)
    .map((segment) => {
      const free = laneEnds.findIndex((end) => end <= segment.startColumn)
      const lane = free === -1 ? laneEnds.length : free
      laneEnds[lane] = segment.endColumn
      return { ...segment, lane }
    })
}

/**
 * Keeps what fits in `maxLanes` rows. On a day with too many events the last row holds the
 * "+N more" button, so a segment in that row is hidden if it crosses any such day.
 */
export const limitLanes = <T>(
  segments: readonly LaneSegment<T>[],
  columnCount: number,
  maxLanes: number,
): LimitedLanes<T> => {
  const columns = Array.from({ length: columnCount }, (_, column) => column)
  const covers = (segment: LaneSegment<T>, column: number): boolean =>
    column >= segment.startColumn && column < segment.endColumn
  const overflowing = columns.map((column) =>
    segments.some((segment) => segment.lane >= maxLanes && covers(segment, column)),
  )
  const isVisible = (segment: LaneSegment<T>): boolean =>
    segment.lane < maxLanes - 1 ||
    (segment.lane === maxLanes - 1 &&
      !overflowing.slice(segment.startColumn, segment.endColumn).includes(true))
  const hidden = segments.filter((segment) => !isVisible(segment))
  return {
    visible: segments.filter(isVisible),
    hiddenCounts: columns.map((column) => hidden.filter((segment) => covers(segment, column)).length),
  }
}
