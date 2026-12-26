import { parseIso } from '../../date-range-picker/calendarModel'
import type { CalendarEvent, EventId, EventSpan, Recurrence } from '../EventCalendar.types'
import { isValidTimeZone, parseInstant } from './zonedTime'

export type EventProblemCode =
  | 'duplicate-id'
  | 'invalid-date'
  | 'invalid-time-zone'
  | 'invalid-order'
  | 'invalid-recurrence'

export interface EventProblem {
  eventId: EventId
  code: EventProblemCode
  message: string
}

export interface ValidatedEvents<TMeta> {
  events: CalendarEvent<TMeta>[]
  /** One for each skipped event. */
  problems: EventProblem[]
}

type Finding = Omit<EventProblem, 'eventId'>

const checkSpan = (span: EventSpan): Finding | null => {
  if (span.kind === 'allDay') {
    const { startDate, endDate } = span
    if (parseIso(startDate) === null || parseIso(endDate) === null) {
      return {
        code: 'invalid-date',
        message: `expected real dates as YYYY-MM-DD, got ${startDate} and ${endDate}`,
      }
    }
    return endDate > startDate
      ? null
      : {
          code: 'invalid-order',
          message: `endDate ${endDate} is exclusive, so it must be after startDate ${startDate}`,
        }
  }
  const start = parseInstant(span.start)
  const end = parseInstant(span.end)
  if (start === null || end === null) {
    return {
      code: 'invalid-date',
      message: `expected UTC ISO instants, got ${span.start} and ${span.end}`,
    }
  }
  if (!isValidTimeZone(span.timeZone)) {
    return { code: 'invalid-time-zone', message: `unknown IANA time zone ${span.timeZone}` }
  }
  return end >= start
    ? null
    : { code: 'invalid-order', message: `end ${span.end} is before start ${span.start}` }
}

const isWholeBetween = (value: number, min: number, max: number): boolean =>
  Number.isInteger(value) && value >= min && value <= max

const ruleProblem = (rule: Recurrence): string | null => {
  if (!isWholeBetween(rule.interval, 1, 9999)) return 'interval must be a whole number from 1 to 9999'
  if (rule.end.type === 'count' && !isWholeBetween(rule.end.count, 1, Number.MAX_SAFE_INTEGER)) {
    return 'count must be a positive whole number'
  }
  if (rule.end.type === 'until' && parseIso(rule.end.date) === null) {
    return `until must be a real date as YYYY-MM-DD, got ${rule.end.date}`
  }
  if (rule.frequency === 'weekly') {
    return rule.weekdays.length > 0 && rule.weekdays.every((day) => isWholeBetween(day, 0, 6))
      ? null
      : 'weekdays must list at least one day from 0 to 6'
  }
  if (rule.frequency !== 'monthly') return null
  if (rule.on.type === 'dayOfMonth') {
    return isWholeBetween(rule.on.day, 1, 31) ? null : 'the day of the month must be from 1 to 31'
  }
  const { ordinal, weekday } = rule.on
  return (ordinal === 'last' || isWholeBetween(ordinal, 1, 5)) && isWholeBetween(weekday, 0, 6)
    ? null
    : 'the monthly weekday must be from 0 to 6, and its position from 1 to 5 or last'
}

const checkRecurrence = (recurrence: Recurrence): Finding | null => {
  const problem = ruleProblem(recurrence)
  if (problem) return { code: 'invalid-recurrence', message: problem }
  for (const [key, { span }] of Object.entries(recurrence.overrides ?? {})) {
    const finding = span ? checkSpan(span) : null
    if (finding) return { ...finding, message: `override ${key}: ${finding.message}` }
  }
  return null
}

const checkEvent = (event: CalendarEvent): Finding | null =>
  checkSpan(event) ?? (event.recurrence ? checkRecurrence(event.recurrence) : null)

/** Separates events that can be shown from those that must be skipped. The first use of an id wins. */
export const validateEvents = <TMeta>(
  candidates: readonly CalendarEvent<TMeta>[],
): ValidatedEvents<TMeta> => {
  const ids = new Set<EventId>()
  const events: CalendarEvent<TMeta>[] = []
  const problems: EventProblem[] = []
  for (const event of candidates) {
    const finding: Finding | null = ids.has(event.id)
      ? { code: 'duplicate-id', message: 'another event already uses this id' }
      : checkEvent(event)
    if (finding) {
      problems.push({ eventId: event.id, ...finding })
    } else {
      ids.add(event.id)
      events.push(event)
    }
  }
  return { events, problems }
}
