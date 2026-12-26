import { addDays, nightsBetween, parseIso } from '../../date-range-picker/calendarModel'
import type {
  CalendarDate,
  CalendarEvent,
  CalendarRange,
  EventBase,
  EventSpan,
  Occurrence,
  OccurrenceKey,
  OccurrenceOverride,
  Recurrence,
} from '../EventCalendar.types'
import { spansOverlap } from './ranges'
import { finalDate, isSeriesDate, seriesDates } from './recurrenceRule'
import type { DateSeries } from './recurrenceRule'
import { DAY_MS, instantToLocal, localToInstant, parseInstant, toIsoInstant } from './zonedTime'

export type RecurringEvent<TMeta = unknown> = CalendarEvent<TMeta> & { recurrence: Recurrence<TMeta> }

export const isRecurring = <TMeta>(event: CalendarEvent<TMeta>): event is RecurringEvent<TMeta> =>
  event.recurrence !== undefined

/** A recurring event with its time of day and zone applied to its dates. */
export interface Series<TMeta = unknown> extends DateSeries {
  /** The span of the occurrence on a date, before overrides. */
  spanOn: (date: CalendarDate) => EventSpan
  excluded: ReadonlySet<OccurrenceKey>
  overrides: ReadonlyMap<OccurrenceKey, OccurrenceOverride<TMeta>>
}

export const spanKey = (span: EventSpan): OccurrenceKey =>
  span.kind === 'timed' ? span.start : span.startDate

/** The same instant can be written in several ways, so keys are compared in one form. */
const normalizeKey = (kind: EventSpan['kind'], key: OccurrenceKey): OccurrenceKey | null => {
  if (kind === 'allDay') return parseIso(key)
  const instant = parseInstant(key)
  return instant === null ? null : toIsoInstant(instant)
}

const createSpanOn = (event: EventSpan): Series['spanOn'] => {
  if (event.kind === 'allDay') {
    const days = nightsBetween(event.startDate, event.endDate)
    return (date) => ({ kind: 'allDay', startDate: date, endDate: addDays(date, days) })
  }
  const { timeZone } = event
  const first = Date.parse(event.start)
  const duration = Date.parse(event.end) - first
  const local = instantToLocal(first, timeZone)
  return (date) => {
    // The first occurrence keeps its exact instant, which may be the second of two equal times.
    const start = date === local.date ? first : localToInstant({ date, minutes: local.minutes }, timeZone)
    return { kind: 'timed', start: toIsoInstant(start), end: toIsoInstant(start + duration), timeZone }
  }
}

export const createSeries = <TMeta>(event: RecurringEvent<TMeta>): Series<TMeta> => {
  const { recurrence } = event
  const startDate =
    event.kind === 'timed' ? instantToLocal(Date.parse(event.start), event.timeZone).date : event.startDate
  const normalize = (key: OccurrenceKey): OccurrenceKey[] => {
    const normalized = normalizeKey(event.kind, key)
    return normalized === null ? [] : [normalized]
  }
  return {
    rule: recurrence,
    startDate,
    finalDate: finalDate(recurrence, startDate),
    spanOn: createSpanOn(event),
    excluded: new Set((recurrence.excluded ?? []).flatMap(normalize)),
    overrides: new Map(
      Object.entries(recurrence.overrides ?? {}).flatMap(([key, override]) =>
        normalize(key).map((normalized) => [normalized, override] as const),
      ),
    ),
  }
}

/** The date of an occurrence within its series, or null when the series has no such occurrence. */
export const dateOfKey = (series: Series, key: OccurrenceKey): CalendarDate | null => {
  const { kind } = series.spanOn(series.startDate)
  const normalized = normalizeKey(kind, key)
  if (normalized === null) return null
  const near = normalized.slice(0, 10)
  // A UTC date and a local date differ by at most one day.
  const candidates = kind === 'allDay' ? [near] : [near, addDays(near, -1), addDays(near, 1)]
  return (
    candidates.find((date) => spanKey(series.spanOn(date)) === normalized && isSeriesDate(series, date)) ??
    null
  )
}

/** The event without its times and recurrence. */
export const baseOf = <TMeta>(event: CalendarEvent<TMeta>): EventBase<TMeta> => {
  if (event.kind === 'timed') {
    const { kind: _kind, start: _start, end: _end, timeZone: _zone, recurrence: _rule, ...base } = event
    return base
  }
  const { kind: _kind, startDate: _start, endDate: _end, recurrence: _rule, ...base } = event
  return base
}

const createOccurrence = <TMeta>(
  source: RecurringEvent<TMeta>,
  span: EventSpan,
  override: OccurrenceOverride<TMeta> | undefined,
): Occurrence<TMeta> => {
  const base = baseOf(source)
  const occurrenceKey = spanKey(span)
  return {
    // An occurrence key never contains the separator, so two events cannot produce the same key.
    key: `${occurrenceKey}|${source.id}`,
    occurrenceKey,
    source,
    event: {
      ...base,
      ...override?.details,
      title: override?.details?.title ?? base.title,
      ...(override?.span ?? span),
    },
  }
}

const isInRange = (span: EventSpan, range: CalendarRange): boolean =>
  span.kind === 'allDay'
    ? spansOverlap({ start: span.startDate, end: span.endDate }, { start: range.startDate, end: range.endDate })
    : spansOverlap(
        { start: Date.parse(span.start), end: Date.parse(span.end) },
        { start: Date.parse(range.start), end: Date.parse(range.end) },
      )

const expandSeries = <TMeta>(
  event: RecurringEvent<TMeta>,
  series: Series<TMeta>,
  range: CalendarRange,
): Occurrence<TMeta>[] => {
  const { spanOn, excluded, overrides } = series
  const first = spanOn(series.startDate)
  const days =
    first.kind === 'allDay'
      ? nightsBetween(first.startDate, first.endDate)
      : Math.ceil((Date.parse(first.end) - Date.parse(first.start)) / DAY_MS)
  // Two spare days on each side cover the difference between the event's zone and the shown one.
  const planned = seriesDates(series, addDays(range.startDate, -days - 2), addDays(range.endDate, 2)).flatMap(
    (date) => {
      const span = spanOn(date)
      const key = spanKey(span)
      const override = overrides.get(key)
      return excluded.has(key) || override?.span || !isInRange(span, range)
        ? []
        : [createOccurrence(event, span, override)]
    },
  )
  // Moved occurrences are looked up by where they are now, since their original may be far away.
  const moved = [...overrides].flatMap(([key, override]) => {
    if (!override.span || excluded.has(key) || !isInRange(override.span, range)) return []
    const date = dateOfKey(series, key)
    return date === null ? [] : [createOccurrence(event, spanOn(date), override)]
  })
  return [...planned, ...moved]
}

/** One occurrence as it appears, with overrides applied, or null if it does not take place. */
export const findOccurrence = <TMeta>(
  event: RecurringEvent<TMeta>,
  series: Series<TMeta>,
  key: OccurrenceKey,
): { date: CalendarDate; occurrence: Occurrence<TMeta> } | null => {
  const date = dateOfKey(series, key)
  if (date === null) return null
  const span = series.spanOn(date)
  if (series.excluded.has(spanKey(span))) return null
  return { date, occurrence: createOccurrence(event, span, series.overrides.get(spanKey(span))) }
}

interface CacheEntry<TMeta> {
  series: Series<TMeta>
  /** Recently used ranges, oldest first. */
  ranges: Map<string, readonly Occurrence<TMeta>[]>
}

const CACHED_RANGES = 8

export type Expander<TMeta> = (
  events: readonly CalendarEvent<TMeta>[],
  range: CalendarRange,
) => Occurrence<TMeta>[]

/**
 * Creates a function that lists every occurrence in a range. It remembers its results by event and
 * range, and returns the same objects for them, so unchanged events need not render again. Events
 * are treated as immutable: a changed event must be a new object.
 */
export const createExpander = <TMeta>(): Expander<TMeta> => {
  const recurring = new WeakMap<CalendarEvent<TMeta>, CacheEntry<TMeta>>()
  const single = new WeakMap<CalendarEvent<TMeta>, Occurrence<TMeta>>()

  const expandRecurring = (event: RecurringEvent<TMeta>, range: CalendarRange) => {
    const entry = recurring.get(event) ?? { series: createSeries(event), ranges: new Map() }
    recurring.set(event, entry)
    const id = `${range.start}|${range.end}|${range.startDate}|${range.endDate}`
    const result = entry.ranges.get(id) ?? expandSeries(event, entry.series, range)
    entry.ranges.delete(id)
    entry.ranges.set(id, result)
    const [oldest] = entry.ranges.keys()
    if (entry.ranges.size > CACHED_RANGES && oldest !== undefined) entry.ranges.delete(oldest)
    return result
  }

  const expandSingle = (event: CalendarEvent<TMeta>, range: CalendarRange) => {
    if (!isInRange(event, range)) return []
    const occurrence = single.get(event) ?? { key: `|${event.id}`, occurrenceKey: null, source: event, event }
    single.set(event, occurrence)
    return [occurrence]
  }

  return (events, range) =>
    events.flatMap((event) =>
      isRecurring(event) ? expandRecurring(event, range) : expandSingle(event, range),
    )
}

/** One event or occurrence by its key, wherever it is, or null if it does not take place. */
export const locateOccurrence = <TMeta>(
  event: CalendarEvent<TMeta>,
  occurrenceKey: OccurrenceKey | null,
): Occurrence<TMeta> | null => {
  if (!isRecurring(event)) return { key: `|${event.id}`, occurrenceKey: null, source: event, event }
  const series = createSeries(event)
  const key = occurrenceKey ?? spanKey(series.spanOn(series.startDate))
  return findOccurrence(event, series, key)?.occurrence ?? null
}
