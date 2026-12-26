import { addDays, addMonths, monthOf, nightsBetween } from '../../date-range-picker/calendarModel'
import type {
  Attendee,
  CalendarDate,
  CalendarEvent,
  EventDetails,
  EventDraft,
  EventPatch,
  EventSpan,
  MonthlyRule,
  RecurrenceRule,
  ResourceId,
  Weekday,
} from '../EventCalendar.types'
import { isSameSpan } from './dragMath'
import { editSingle } from './recurrenceScope'
import { instantToLocal, localToInstant, MINUTE_MS, toIsoInstant } from './zonedTime'
import type { EpochMs } from './zonedTime'

export interface RepeatValues {
  frequency: 'none' | RecurrenceRule['frequency']
  /** Text, so that it can be empty while typing. */
  interval: string
  weekdays: Weekday[]
  on: MonthlyRule
  endType: 'never' | 'count' | 'until'
  count: string
  until: CalendarDate
}

/** What the editor's fields hold. Times are wall-clock times in the event's own zone. */
export interface EditorValues<TMeta = unknown> {
  title: string
  isAllDay: boolean
  startDate: CalendarDate
  startMinutes: number
  /** The last day of an all-day event, and the day a timed event ends on. */
  endDate: CalendarDate
  endMinutes: number
  timeZone: string
  repeat: RepeatValues
  location: string
  resourceIds: ResourceId[]
  attendees: Attendee[]
  /** Typed into the attendee field, but not added yet. */
  attendeeText: string
  color: string | undefined
  description: string
  meta: TMeta | undefined
}

export type EditorErrors = Partial<
  Record<'title' | 'end' | 'interval' | 'weekdays' | 'count' | 'until' | 'attendees', string>
>

const DEFAULT_START = 9 * 60
const CONVERTED_MINUTES = 60
const ORDINALS = [1, 2, 3, 4, 5] as const
const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const

export const weekdayOf = (date: CalendarDate): Weekday => WEEKDAYS[new Date(date).getUTCDay()] ?? 0

/** The monthly rules that match a date: by day, by weekday, and by last weekday if it is one. */
export const monthlyOptions = (date: CalendarDate): MonthlyRule[] => {
  const day = Number(date.slice(8))
  const weekday = weekdayOf(date)
  const isLast = monthOf(addDays(date, 7)) !== monthOf(date)
  return [
    { type: 'dayOfMonth', day },
    { type: 'weekday', ordinal: ORDINALS[Math.floor((day - 1) / 7)] ?? 'last', weekday },
    ...(isLast ? [{ type: 'weekday', ordinal: 'last', weekday } as const] : []),
  ]
}

export const monthlyKey = (on: MonthlyRule): string =>
  on.type === 'dayOfMonth' ? `day-${on.day}` : `${on.ordinal}-${on.weekday}`

const spanFields = (span: EventSpan, shownZone: string) => {
  if (span.kind === 'allDay') {
    return {
      isAllDay: true,
      startDate: span.startDate,
      startMinutes: DEFAULT_START,
      endDate: addDays(span.endDate, -1),
      endMinutes: DEFAULT_START + CONVERTED_MINUTES,
      timeZone: shownZone,
    }
  }
  const start = instantToLocal(Date.parse(span.start), span.timeZone)
  const end = instantToLocal(Date.parse(span.end), span.timeZone)
  return {
    isAllDay: false,
    startDate: start.date,
    startMinutes: start.minutes,
    endDate: end.date,
    endMinutes: end.minutes,
    timeZone: span.timeZone,
  }
}

const repeatFields = (rule: RecurrenceRule | undefined, startDate: CalendarDate): RepeatValues => ({
  frequency: rule?.frequency ?? 'none',
  interval: String(rule?.interval ?? 1),
  weekdays: rule?.frequency === 'weekly' ? rule.weekdays : [weekdayOf(startDate)],
  on: rule?.frequency === 'monthly' ? rule.on : { type: 'dayOfMonth', day: Number(startDate.slice(8)) },
  endType: rule?.end.type ?? 'never',
  count: rule?.end.type === 'count' ? String(rule.end.count) : '10',
  until: rule?.end.type === 'until' ? rule.end.date : addMonths(startDate, 3),
})

/** The fields for an event, or for one occurrence together with the rule of its series. */
export const createEditorValues = <TMeta>(
  event: EventDraft<TMeta> | CalendarEvent<TMeta>,
  rule: RecurrenceRule | undefined,
  shownZone: string,
): EditorValues<TMeta> => {
  const span = spanFields(event, shownZone)
  return {
    ...span,
    title: event.title,
    repeat: repeatFields(rule, span.startDate),
    location: event.location ?? '',
    resourceIds: event.resourceIds ?? [],
    attendees: event.attendees ?? [],
    attendeeText: '',
    color: event.color,
    description: event.description ?? '',
    meta: event.meta,
  }
}

const startInstant = ({ startDate, startMinutes, timeZone }: EditorValues): EpochMs =>
  localToInstant({ date: startDate, minutes: startMinutes }, timeZone)
const endInstant = ({ endDate, endMinutes, timeZone }: EditorValues): EpochMs =>
  localToInstant({ date: endDate, minutes: endMinutes }, timeZone)

/** A rule that followed the old start date follows the new one. Any other rule stays. */
const followStart = (repeat: RepeatValues, from: CalendarDate, to: CalendarDate): RepeatValues => {
  const isOwnWeekday = repeat.weekdays.length === 1 && repeat.weekdays[0] === weekdayOf(from)
  const index = monthlyOptions(from).findIndex((on) => monthlyKey(on) === monthlyKey(repeat.on))
  const options = monthlyOptions(to)
  return {
    ...repeat,
    weekdays: isOwnWeekday ? [weekdayOf(to)] : repeat.weekdays,
    on: index < 0 ? repeat.on : (options[index] ?? options[1] ?? repeat.on),
  }
}

/** Moving the start moves the end too, so that the event keeps its length. */
export const changeStart = <TMeta>(
  values: EditorValues<TMeta>,
  start: { startDate?: CalendarDate; startMinutes?: number },
): EditorValues<TMeta> => {
  const moved = { ...values, ...start }
  const repeat = followStart(values.repeat, values.startDate, moved.startDate)
  if (values.isAllDay) {
    return { ...moved, repeat, endDate: addDays(values.endDate, nightsBetween(values.startDate, moved.startDate)) }
  }
  const length = endInstant(values) - startInstant(values)
  const end = instantToLocal(startInstant(moved) + length, values.timeZone)
  return { ...moved, repeat, endDate: end.date, endMinutes: end.minutes }
}

/** A timed event becomes the days it touches, and an all-day event becomes one hour. */
export const changeAllDay = <TMeta>(values: EditorValues<TMeta>, isAllDay: boolean): EditorValues<TMeta> => {
  if (isAllDay === values.isAllDay) return values
  if (isAllDay) {
    const endsAtMidnight = values.endMinutes === 0 && values.endDate > values.startDate
    return { ...values, isAllDay, endDate: endsAtMidnight ? addDays(values.endDate, -1) : values.endDate }
  }
  const end = values.startMinutes + CONVERTED_MINUTES
  return {
    ...values,
    isAllDay,
    endDate: end >= 1440 ? addDays(values.startDate, 1) : values.startDate,
    endMinutes: end % 1440,
  }
}

export const spanOfValues = (values: EditorValues): EventSpan =>
  values.isAllDay
    ? { kind: 'allDay', startDate: values.startDate, endDate: addDays(values.endDate, 1) }
    : {
        kind: 'timed',
        start: toIsoInstant(startInstant(values)),
        end: toIsoInstant(endInstant(values)),
        timeZone: values.timeZone,
      }

const ruleOfValues = ({ repeat }: EditorValues): RecurrenceRule | null => {
  const interval = Number(repeat.interval)
  const end = (): RecurrenceRule['end'] => {
    if (repeat.endType === 'count') return { type: 'count', count: Number(repeat.count) }
    return repeat.endType === 'until' ? { type: 'until', date: repeat.until } : { type: 'never' }
  }
  switch (repeat.frequency) {
    case 'none':
      return null
    case 'weekly':
      return { frequency: 'weekly', weekdays: repeat.weekdays.toSorted((a, b) => a - b), interval, end: end() }
    case 'monthly':
      return { frequency: 'monthly', on: repeat.on, interval, end: end() }
    case 'daily':
    case 'yearly':
      return { frequency: repeat.frequency, interval, end: end() }
  }
}

/** Reads "Ana", "ana@example.com" or "Ana <ana@example.com>". Known people keep their id. */
export const parseAttendee = (text: string, people: readonly Attendee[]): Attendee | null => {
  const trimmed = text.trim()
  const [, before = trimmed, bracketed] = /^(.*?)<([^<>]*)>$/.exec(trimmed) ?? []
  const typedName = before.trim()
  const email = (bracketed ?? (typedName.includes('@') ? typedName : undefined))?.trim()
  if (email !== undefined && !/^[^\s@]+@[^\s@]+$/.test(email)) return null
  const name = typedName || email
  if (!name) return null
  const same = (a: string | undefined, b: string | undefined): boolean =>
    a !== undefined && b !== undefined && a.toLowerCase() === b.toLowerCase()
  const known = people.find((person) => (email === undefined ? same(person.name, name) : same(person.email, email)))
  if (known) return { ...known, status: 'pending' }
  return { id: (email ?? name).toLowerCase(), name, ...(email === undefined ? {} : { email }), status: 'pending' }
}

export const addTypedAttendee = <TMeta>(values: EditorValues<TMeta>, people: readonly Attendee[]): EditorValues<TMeta> => {
  if (values.attendeeText.trim() === '') return { ...values, attendeeText: '' }
  const attendee = parseAttendee(values.attendeeText, people)
  if (!attendee) return values
  const isListed = values.attendees.some(({ id }) => id === attendee.id)
  return { ...values, attendeeText: '', attendees: isListed ? values.attendees : [...values.attendees, attendee] }
}

const isWholeUpTo = (text: string, max: number): boolean => /^\d+$/.test(text.trim()) && Number(text) >= 1 && Number(text) <= max

/** An event whose time was not touched may keep a length that could not be chosen now. */
export const validateEditor = (
  values: EditorValues,
  initial: EditorValues,
  people: readonly Attendee[],
  { minMinutes, maxMinutes }: { minMinutes: number; maxMinutes: number },
): EditorErrors => {
  const errors: EditorErrors = {}
  const { repeat } = values
  if (values.title.trim() === '') errors.title = 'Enter a title.'
  if (values.isAllDay) {
    if (values.endDate < values.startDate) errors.end = 'The end cannot be before the start.'
  } else if (initial.isAllDay || !isSameSpan(spanOfValues(values), spanOfValues(initial)) || endInstant(values) < startInstant(values)) {
    const minutes = (endInstant(values) - startInstant(values)) / MINUTE_MS
    if (minutes <= 0) errors.end = 'The end must be after the start.'
    else if (minutes < minMinutes) errors.end = `The event must last at least ${minMinutes} minutes.`
    else if (minutes > maxMinutes) errors.end = `The event can last ${maxMinutes} minutes at most.`
  }
  if (repeat.frequency !== 'none') {
    if (!isWholeUpTo(repeat.interval, 999)) errors.interval = 'Enter a whole number from 1 to 999.'
    if (repeat.frequency === 'weekly' && repeat.weekdays.length === 0) errors.weekdays = 'Choose at least one day.'
    if (repeat.endType === 'count' && !isWholeUpTo(repeat.count, 9999)) errors.count = 'Enter a whole number from 1 to 9999.'
    if (repeat.endType === 'until' && repeat.until < values.startDate) errors.until = 'This cannot be before the start.'
  }
  if (addTypedAttendee(values, people).attendeeText !== '') {
    errors.attendees = 'Enter a name, an email address, or both as Name <email>.'
  }
  return errors
}

const isSame = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b)

export const isDirty = (values: EditorValues, initial: EditorValues): boolean => {
  const { meta, ...rest } = values
  const { meta: initialMeta, ...initialRest } = initial
  return meta !== initialMeta || !isSame(rest, initialRest)
}

const detailsOf = <TMeta>(values: EditorValues<TMeta>): EventDetails<TMeta> => ({
  title: values.title.trim(),
  description: values.description.trim() || undefined,
  location: values.location.trim() || undefined,
  color: values.color,
  resourceIds: values.resourceIds.length > 0 ? values.resourceIds : undefined,
  attendees: values.attendees.length > 0 ? values.attendees : undefined,
  meta: values.meta,
})

/** Only what differs from the initial values. Null when nothing does. */
export const createPatch = <TMeta>(
  values: EditorValues<TMeta>,
  initial: EditorValues<TMeta>,
): EventPatch<TMeta> | null => {
  const [next, before] = [detailsOf(values), detailsOf(initial)]
  const details: Partial<EventDetails<TMeta>> = {}
  const keep = <K extends keyof EventDetails<TMeta>>(key: K) => {
    if (key === 'meta' ? next[key] !== before[key] : !isSame(next[key], before[key])) details[key] = next[key]
  }
  for (const key of ['title', 'description', 'location', 'color', 'resourceIds', 'attendees', 'meta'] as const) keep(key)
  const [span, oldSpan] = [spanOfValues(values), spanOfValues(initial)]
  const [rule, oldRule] = [ruleOfValues(values), ruleOfValues(initial)]
  const isMoved =
    !isSameSpan(span, oldSpan) || (span.kind === 'timed' && oldSpan.kind === 'timed' && span.timeZone !== oldSpan.timeZone)
  const patch: EventPatch<TMeta> = {
    ...(Object.keys(details).length > 0 ? { details } : {}),
    ...(isMoved ? { span } : {}),
    ...(isSame(rule, oldRule) ? {} : { recurrence: rule }),
  }
  return Object.keys(patch).length > 0 ? patch : null
}

/** A new event. A repeating one starts on the first date that its rule matches. */
export const createDraft = <TMeta>(values: EditorValues<TMeta>): EventDraft<TMeta> => {
  const { title, ...details } = detailsOf(values)
  const draft: CalendarEvent<TMeta> = { id: '', title, ...spanOfValues(values) }
  // Fields without a value are left out, not set to undefined.
  if (details.description) draft.description = details.description
  if (details.location) draft.location = details.location
  if (details.color) draft.color = details.color
  if (details.resourceIds) draft.resourceIds = details.resourceIds
  if (details.attendees) draft.attendees = details.attendees
  if (details.meta !== undefined) draft.meta = details.meta
  const { id: _id, ...event } = editSingle(draft, { recurrence: ruleOfValues(values) })
  return event
}
