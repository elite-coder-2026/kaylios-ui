import type { DaySegment } from './daySegments'
import { layoutOverlaps } from './overlapLayout'
import type { PlacedSpan } from './overlapLayout'
import { instantToAxis } from './timeAxis'
import type { AxisDay, TimeAxis } from './timeAxis'

/** The shortest event height, in axis minutes, that still fits one line of text. */
export const MIN_EVENT_MINUTES = 30

interface AxisSegment<TMeta> {
  segment: DaySegment<TMeta>
  start: number
  end: number
}

export interface DayColumn<TMeta = unknown> {
  placed: PlacedSpan<AxisSegment<TMeta>>[]
  /** Events that lie entirely outside the visible hours. */
  earlierCount: number
  laterCount: number
}

export const layoutDayColumn = <TMeta>(
  segments: readonly DaySegment<TMeta>[],
  axis: TimeAxis,
  day: AxisDay,
  timeZone: string,
): DayColumn<TMeta> => {
  const onAxis = segments.map((segment) => {
    const start = instantToAxis(axis, day, segment.start, 'start', timeZone)
    // An event without length ends where it starts, also at the edge of a gap.
    const end = segment.end === segment.start ? start : instantToAxis(axis, day, segment.end, 'end', timeZone)
    return { segment, start, end }
  })
  const isEarlier = ({ start, end }: AxisSegment<TMeta>): boolean => start < 0 && end <= 0
  const isLater = ({ start }: AxisSegment<TMeta>): boolean => start >= axis.length
  const visible = onAxis
    .filter((item) => !isEarlier(item) && !isLater(item))
    .map((item) => ({ ...item, start: Math.max(0, item.start), end: Math.min(axis.length, item.end) }))
  return {
    placed: layoutOverlaps(visible, { minLength: MIN_EVENT_MINUTES, limit: axis.length }),
    earlierCount: onAxis.filter(isEarlier).length,
    laterCount: onAxis.filter(isLater).length,
  }
}
