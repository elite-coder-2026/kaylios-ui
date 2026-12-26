import { addDays, addMonths, monthOf, nightsBetween } from '../../date-range-picker/calendarModel'
import type {
  CalendarDate,
  CalendarEvent,
  EventBase,
  EventDraft,
  EventPatch,
  EventSpan,
  OccurrenceKey,
  OccurrenceOverride,
  Recurrence,
  RecurrenceEnd,
  RecurrenceRule,
  RecurrenceScope,
} from '../EventCalendar.types'
import { baseOf, createSeries, dateOfKey, findOccurrence, spanKey } from './recurrence'
import type { RecurringEvent, Series } from './recurrence'
import { dateInMonth, dateInYear, firstMatchingDate, isSeriesDate, monthsBetween, seriesDates } from './recurrenceRule'
import { instantToLocal, localToInstant, toIsoInstant } from './zonedTime'

export interface OccurrenceTarget {
  occurrenceKey: OccurrenceKey
  scope: RecurrenceScope
}

export type OccurrenceEdit<TMeta = unknown> =
  /** The repeat rule belongs to the series, so one occurrence cannot change it. */
  | { occurrenceKey: OccurrenceKey; scope: 'one'; patch: Omit<EventPatch<TMeta>, 'recurrence'> }
  | { occurrenceKey: OccurrenceKey; scope: 'following' | 'all'; patch: EventPatch<TMeta> }

export interface EditResult<TMeta = unknown> {
  updated: CalendarEvent<TMeta>
  /** The new series split off by "this and following". */
  created: EventDraft<TMeta> | null
}

const DAY_MINUTES = 1440

type Overrides<TMeta> = Map<OccurrenceKey, OccurrenceOverride<TMeta>>

interface Exceptions<TMeta> {
  excluded: OccurrenceKey[]
  overrides: Overrides<TMeta>
}

const withRecurrence = <TMeta>(
  base: EventBase<TMeta>,
  span: EventSpan,
  rule: RecurrenceRule,
  { excluded, overrides }: Exceptions<TMeta>,
): RecurringEvent<TMeta> => {
  const recurrence: Recurrence<TMeta> = { ...ruleOnly(rule) }
  if (excluded.length > 0) recurrence.excluded = excluded
  if (overrides.size > 0) recurrence.overrides = Object.fromEntries(overrides)
  return { ...base, ...span, recurrence }
}

/** Drops the exceptions that a full recurrence carries next to its rule. */
const ruleOnly = (rule: RecurrenceRule | Recurrence): RecurrenceRule => {
  const { interval, end } = rule
  switch (rule.frequency) {
    case 'daily':
    case 'yearly':
      return { frequency: rule.frequency, interval, end }
    case 'weekly':
      return { frequency: 'weekly', weekdays: rule.weekdays, interval, end }
    case 'monthly':
      return { frequency: 'monthly', on: rule.on, interval, end }
  }
}

const exceptionsOf = <TMeta>({ excluded, overrides }: Series<TMeta>): Exceptions<TMeta> => ({
  excluded: [...excluded],
  overrides: new Map(overrides),
})

const filterExceptions = <TMeta>(
  series: Series<TMeta>,
  keep: (date: CalendarDate) => boolean,
): Exceptions<TMeta> => {
  const isKept = (key: OccurrenceKey): boolean => {
    const date = dateOfKey(series, key)
    return date !== null && keep(date)
  }
  return {
    excluded: [...series.excluded].filter(isKept),
    overrides: new Map([...series.overrides].filter(([key]) => isKept(key))),
  }
}

/** Whether anything still takes place. Only series that end can run out. */
const takesPlace = (event: RecurringEvent): boolean => {
  const series = createSeries(event)
  if (series.finalDate === null) return true
  // Looked up a stretch at a time, because the first occurrence usually settles it.
  let from = series.startDate
  while (from <= series.finalDate) {
    const to = addDays(from, 366 * series.rule.interval)
    const dates = seriesDates(series, from, to)
    if (dates.some((date) => !series.excluded.has(spanKey(series.spanOn(date))))) return true
    if (to <= from || to >= '9999-12-31') return false
    from = to
  }
  return false
}

/* ---------- Moving a series ---------- */

interface Wall {
  date: CalendarDate
  /** Null for all-day. */
  minutes: number | null
}

const wallOf = (span: EventSpan): Wall =>
  span.kind === 'timed' ? instantToLocal(Date.parse(span.start), span.timeZone) : { date: span.startDate, minutes: null }

/** Applies the movement from `shown` to `next` to an occurrence's original position. */
const moveWall = (original: Wall, shown: Wall, next: Wall): Wall => {
  if (original.minutes === null || shown.minutes === null || next.minutes === null) {
    return { date: addDays(original.date, nightsBetween(shown.date, next.date)), minutes: next.minutes }
  }
  const total =
    original.minutes + nightsBetween(shown.date, next.date) * DAY_MINUTES + next.minutes - shown.minutes
  const days = Math.floor(total / DAY_MINUTES)
  return { date: addDays(original.date, days), minutes: total - days * DAY_MINUTES }
}

const lengthOf = (span: EventSpan): number =>
  span.kind === 'timed'
    ? Date.parse(span.end) - Date.parse(span.start)
    : nightsBetween(span.startDate, span.endDate)

/** Builds a span with the kind and zone of `like`, starting at a wall-clock position. */
const spanAt = ({ date, minutes }: Wall, length: number, like: EventSpan): EventSpan => {
  if (like.kind === 'allDay') return { kind: 'allDay', startDate: date, endDate: addDays(date, length) }
  const start = localToInstant({ date, minutes: minutes ?? 0 }, like.timeZone)
  return {
    kind: 'timed',
    start: toIsoInstant(start),
    end: toIsoInstant(start + length),
    timeZone: like.timeZone,
  }
}

const isSameSpan = (a: EventSpan, b: EventSpan): boolean =>
  a.kind === 'timed' && b.kind === 'timed'
    ? Date.parse(a.start) === Date.parse(b.start) && lengthOf(a) === lengthOf(b) && a.timeZone === b.timeZone
    : a.kind === b.kind && spanKey(a) === spanKey(b) && lengthOf(a) === lengthOf(b)

/** Rewrites a rule so that it matches `to` wherever it matched `from`. */
const shiftRule = (rule: RecurrenceRule, from: CalendarDate, to: CalendarDate): RecurrenceRule => {
  const days = nightsBetween(from, to)
  if (days === 0) return rule
  if (rule.frequency === 'weekly') {
    return {
      ...rule,
      weekdays: rule.weekdays.map((weekday) => toWeekday(weekday + days)).sort((a, b) => a - b),
    }
  }
  if (rule.frequency !== 'monthly') return rule
  const day = Number(to.slice(8))
  if (rule.on.type === 'dayOfMonth') return { ...rule, on: { type: 'dayOfMonth', day } }
  const weekday = toWeekday(rule.on.weekday + days)
  const isLast = monthOf(addDays(to, 7)) !== monthOf(to)
  const ordinal = rule.on.ordinal === 'last' && isLast ? 'last' : ORDINALS[Math.floor((day - 1) / 7)]
  return { ...rule, on: { type: 'weekday', ordinal: ordinal ?? 'last', weekday } }
}

const ORDINALS = [1, 2, 3, 4, 5] as const
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const
const toWeekday = (value: number) => WEEKDAYS[((value % 7) + 7) % 7] ?? 0

/** Finds where each date of a series goes when `from` moves to `to`. Without a rule, all move alike. */
const createDateMap = (rule: RecurrenceRule | null, from: CalendarDate, to: CalendarDate) => {
  const days = nightsBetween(from, to)
  return (date: CalendarDate): CalendarDate | null => {
    if (days === 0) return date
    if (rule?.frequency === 'monthly') {
      return dateInMonth(addMonths(monthOf(date), monthsBetween(from, to)), rule.on)
    }
    if (rule?.frequency === 'yearly') {
      const years = Number(to.slice(0, 4)) - Number(from.slice(0, 4))
      return dateInYear(addMonths(monthOf(date), years * 12), to)
    }
    return addDays(date, days)
  }
}

const shiftEnd = (
  end: RecurrenceEnd,
  series: Series,
  mapDate: (date: CalendarDate) => CalendarDate | null,
  days: number,
): RecurrenceEnd => {
  if (end.type !== 'until' || days === 0) return end
  const last = seriesDates(series, series.startDate, addDays(end.date, 1)).at(-1)
  return { type: 'until', date: (last && mapDate(last)) ?? addDays(end.date, days) }
}

const omitKeys = <T extends object>(source: T, keys: readonly string[]): Partial<T> => {
  const result: Partial<T> = { ...source }
  for (const key of keys) Reflect.deleteProperty(result, key)
  return result
}

/** The edited occurrence must show what the user entered, so the edit replaces its own overrides. */
const mergeEditedOverride = <TMeta>(
  override: OccurrenceOverride<TMeta>,
  patch: EventPatch<TMeta>,
): OccurrenceOverride<TMeta> | null => {
  const details = omitKeys(override.details ?? {}, Object.keys(patch.details ?? {}))
  const span = override.span && spanOnly(patch.span ?? override.span)
  const merged: OccurrenceOverride<TMeta> = {}
  if (Object.keys(details).length > 0) merged.details = details
  if (span) merged.span = span
  return Object.keys(merged).length > 0 ? merged : null
}

const editAll = <TMeta>(
  event: RecurringEvent<TMeta>,
  occurrenceKey: OccurrenceKey,
  patch: EventPatch<TMeta>,
): CalendarEvent<TMeta> | null => {
  const series = createSeries(event)
  const found = findOccurrence(event, series, occurrenceKey)
  if (!found) return null
  const { date, occurrence } = found
  const shown = occurrence.event
  const next = patch.span ?? shown

  if (patch.recurrence === null) {
    return { ...baseOf(shown), ...patch.details, title: patch.details?.title ?? shown.title, ...spanOnly(next) }
  }

  const original = series.spanOn(date)
  const isMoved = patch.span !== undefined && !isSameSpan(shown, patch.span)
  const target = isMoved ? moveWall(wallOf(original), wallOf(shown), wallOf(next)) : wallOf(original)
  // The rule date and the wall date differ only where a clock change skips midnight.
  const days = nightsBetween(wallOf(original).date, target.date)
  const movedDate = addDays(date, days)
  const like = isMoved ? next : original
  const length =
    like.kind === original.kind && lengthOf(shown) === lengthOf(next) && shown.kind === next.kind
      ? lengthOf(original)
      : lengthOf(next)

  const shiftedRule = shiftRule(series.rule, date, movedDate)
  const mapDate = createDateMap(patch.recurrence ? null : shiftedRule, date, movedDate)
  const rule = patch.recurrence ?? {
    ...shiftedRule,
    end: shiftEnd(series.rule.end, series, mapDate, days),
  }

  const firstMoved = seriesDates(series, series.startDate, addDays(date, 1)).map(mapDate).find((d) => d !== null)
  const earliest = firstMoved ?? movedDate
  const startDate = firstMatchingDate(rule, earliest) ?? earliest
  // On a day that skips the series' time, the original already sits later than the series does.
  const keepsTime = days === 0 && target.minutes === wallOf(original).minutes
  const seriesWall = keepsTime ? wallOf(event) : target
  const start = spanAt({ date: startDate, minutes: seriesWall.minutes }, length, like)
  const keepsStart = !isMoved && startDate === series.startDate
  const usesExactStart = isMoved && startDate === movedDate && isSameSpan(shown, original)
  const span = keepsStart ? spanOnly(event) : usesExactStart ? spanOnly(next) : start

  const base: EventBase<TMeta> = { ...baseOf(event), ...patch.details, title: patch.details?.title ?? event.title }
  const moved = createSeries(withRecurrence(base, span, rule, { excluded: [], overrides: new Map() }))
  const moveKey = (key: OccurrenceKey): OccurrenceKey[] => {
    const from = dateOfKey(series, key)
    const to = from === null ? null : mapDate(from)
    return to !== null && isSeriesDate(moved, to) ? [spanKey(moved.spanOn(to))] : []
  }
  const editedKey = spanKey(original)
  const overrides = [...series.overrides].flatMap(([key, override]) => {
    const kept = key === editedKey ? mergeEditedOverride(override, patch) : override
    return kept ? moveKey(key).map((to) => [to, kept] as const) : []
  })
  return withRecurrence(base, span, rule, {
    excluded: [...series.excluded].flatMap(moveKey),
    overrides: new Map(overrides),
  })
}

const spanOnly = (span: EventSpan): EventSpan =>
  span.kind === 'timed'
    ? { kind: 'timed', start: span.start, end: span.end, timeZone: span.timeZone }
    : { kind: 'allDay', startDate: span.startDate, endDate: span.endDate }

/* ---------- Splitting a series ---------- */

interface Split<TMeta> {
  /** Null when nothing takes place before the split. */
  before: RecurringEvent<TMeta> | null
  /** The occurrence at the split and all later ones. */
  after: RecurringEvent<TMeta>
}

const splitSeries = <TMeta>(
  event: RecurringEvent<TMeta>,
  occurrenceKey: OccurrenceKey,
  keepsRule: boolean,
): Split<TMeta> | null => {
  const series = createSeries(event)
  const date = dateOfKey(series, occurrenceKey)
  if (date === null) return null
  const { end } = series.rule
  const earlier = seriesDates(series, series.startDate, date)
  const previous = earlier.at(-1)
  if (previous === undefined) return { before: null, after: event }

  const base = baseOf(event)
  const before = withRecurrence(
    base,
    spanOnly(event),
    {
      ...series.rule,
      end:
        end.type === 'count'
          ? { type: 'count', count: earlier.length }
          : { type: 'until', date: addDays(date, -1) },
    },
    filterExceptions(series, (other) => other < date),
  )

  // A start on a day that skips the series' time would fix the later, shifted time for good. The new
  // series then starts one occurrence sooner, with that occurrence excluded.
  const isShifted = wallOf(series.spanOn(date)).minutes !== wallOf(event).minutes
  const startsSooner = isShifted && keepsRule
  const { excluded, overrides } = filterExceptions(series, (other) => other >= date)
  const after = withRecurrence(
    base,
    series.spanOn(startsSooner ? previous : date),
    {
      ...series.rule,
      end:
        end.type === 'count'
          ? { type: 'count', count: end.count - earlier.length + (startsSooner ? 1 : 0) }
          : end,
    },
    {
      excluded: startsSooner ? [spanKey(series.spanOn(previous)), ...excluded] : excluded,
      overrides,
    },
  )
  return { before: takesPlace(before) ? before : null, after }
}

/* ---------- Public operations ---------- */

const editOne = <TMeta>(
  event: RecurringEvent<TMeta>,
  occurrenceKey: OccurrenceKey,
  patch: EventPatch<TMeta>,
): CalendarEvent<TMeta> | null => {
  const series = createSeries(event)
  const found = findOccurrence(event, series, occurrenceKey)
  if (!found) return null
  const key = spanKey(series.spanOn(found.date))
  const exceptions = exceptionsOf(series)
  const current = exceptions.overrides.get(key)
  const details = { ...current?.details, ...patch.details }
  const span = patch.span ?? current?.span
  const override: OccurrenceOverride<TMeta> = {}
  if (Object.keys(details).length > 0) override.details = details
  if (span) override.span = spanOnly(span)
  if (Object.keys(override).length > 0) exceptions.overrides.set(key, override)
  return withRecurrence(baseOf(event), spanOnly(event), series.rule, exceptions)
}

/** Applies an edit to a recurring event. Null means the occurrence no longer exists. */
export const editOccurrence = <TMeta>(
  event: RecurringEvent<TMeta>,
  { occurrenceKey, scope, patch }: OccurrenceEdit<TMeta>,
): EditResult<TMeta> | null => {
  if (scope === 'one') {
    const updated = editOne(event, occurrenceKey, patch)
    return updated && { updated, created: null }
  }
  const split = scope === 'following' ? splitSeries(event, occurrenceKey, !patch.recurrence) : null
  if (!split?.before) {
    const updated = editAll(event, occurrenceKey, patch)
    return updated && { updated, created: null }
  }
  const after = editAll(split.after, occurrenceKey, patch)
  if (!after) return null
  const { id: _id, ...created } = after
  return { updated: split.before, created }
}

export type DeleteResult<TMeta = unknown> =
  | { type: 'update'; event: CalendarEvent<TMeta> }
  /** Nothing would be left, so the event itself goes. */
  | { type: 'delete' }

/** Deletes occurrences of a recurring event. Null means the occurrence no longer exists. */
export const deleteOccurrence = <TMeta>(
  event: RecurringEvent<TMeta>,
  { occurrenceKey, scope }: OccurrenceTarget,
): DeleteResult<TMeta> | null => {
  const series = createSeries(event)
  const found = findOccurrence(event, series, occurrenceKey)
  if (!found) return null
  if (scope === 'all') return { type: 'delete' }
  if (scope === 'following') {
    const before = splitSeries(event, occurrenceKey, true)?.before
    return before ? { type: 'update', event: before } : { type: 'delete' }
  }
  const key = spanKey(series.spanOn(found.date))
  const { excluded, overrides } = exceptionsOf(series)
  overrides.delete(key)
  const updated = withRecurrence(baseOf(event), spanOnly(event), series.rule, {
    excluded: [...excluded, key],
    overrides,
  })
  return takesPlace(updated) ? { type: 'update', event: updated } : { type: 'delete' }
}

/** Applies an edit to an event that does not repeat, which may make it repeat. */
export const editSingle = <TMeta>(
  event: CalendarEvent<TMeta>,
  { details, span, recurrence }: EventPatch<TMeta>,
): CalendarEvent<TMeta> => {
  const base: EventBase<TMeta> = { ...baseOf(event), ...details, title: details?.title ?? event.title }
  const next = spanOnly(span ?? event)
  if (!recurrence) return { ...base, ...next }
  const wall = wallOf(next)
  const startDate = firstMatchingDate(recurrence, wall.date) ?? wall.date
  const start = startDate === wall.date ? next : spanAt({ ...wall, date: startDate }, lengthOf(next), next)
  return withRecurrence(base, start, recurrence, { excluded: [], overrides: new Map() })
}
