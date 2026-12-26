import { describe, expect, it } from 'vitest'
import type { Attendee, CalendarEvent, RecurrenceRule } from '../EventCalendar.types'
import {
  addTypedAttendee,
  changeAllDay,
  changeStart,
  createDraft,
  createEditorValues,
  createPatch,
  isDirty,
  monthlyOptions,
  parseAttendee,
  validateEditor,
} from './editorForm'
import type { EditorValues } from './editorForm'
import { CHICAGO, NEVER, timedSpan } from './testEvents'

const meeting: CalendarEvent = { id: 'a', title: 'Review', ...timedSpan('2026-01-15 09:00', '2026-01-15 10:30') }
const trip: CalendarEvent = { id: 'b', title: 'Trip', kind: 'allDay', startDate: '2026-01-15', endDate: '2026-01-18' }
const valuesOf = (event: CalendarEvent, rule?: RecurrenceRule) => createEditorValues(event, rule, CHICAGO)
const limits = { minMinutes: 15, maxMinutes: 480 }
const check = (event: CalendarEvent, changes: Partial<EditorValues>) => {
  const initial = valuesOf(event)
  return validateEditor({ ...initial, ...changes }, initial, [], limits)
}

describe('fields', () => {
  it('shows a timed event in its own zone, and the last day of an all-day event', () => {
    const tokyo = valuesOf({ ...meeting, timeZone: 'Asia/Tokyo' })
    expect(tokyo).toMatchObject({ startDate: '2026-01-16', startMinutes: 0, endMinutes: 90, timeZone: 'Asia/Tokyo' })
    expect(valuesOf(trip)).toMatchObject({ isAllDay: true, startDate: '2026-01-15', endDate: '2026-01-17' })
  })

  it('moves the end with the start', () => {
    expect(changeStart(valuesOf(meeting), { startMinutes: 23 * 60 })).toMatchObject({ endDate: '2026-01-16', endMinutes: 30 })
    expect(changeStart(valuesOf(trip), { startDate: '2026-02-01' })).toMatchObject({ endDate: '2026-02-03' })
  })

  it('keeps the elapsed length across a clock change', () => {
    const long = valuesOf({ ...meeting, ...timedSpan('2026-03-07 00:00', '2026-03-07 05:00') })
    expect(changeStart(long, { startDate: '2026-03-08' })).toMatchObject({ endDate: '2026-03-08', endMinutes: 360 })
  })

  it('switches between all day and one hour', () => {
    const late = valuesOf({ ...meeting, ...timedSpan('2026-01-15 20:00', '2026-01-16 00:00') })
    expect(changeAllDay(late, true)).toMatchObject({ isAllDay: true, startDate: '2026-01-15', endDate: '2026-01-15' })
    expect(changeAllDay(valuesOf(trip), false)).toMatchObject({ startMinutes: 540, endDate: '2026-01-15', endMinutes: 600 })
  })

  it('lets a rule follow the start only when it came from the start', () => {
    const own = changeStart(valuesOf(meeting, { frequency: 'weekly', weekdays: [4], interval: 1, end: NEVER }), { startDate: '2026-01-16' })
    expect(own.repeat.weekdays).toEqual([5])
    const chosen = changeStart(valuesOf(meeting, { frequency: 'weekly', weekdays: [1, 4], interval: 1, end: NEVER }), { startDate: '2026-01-16' })
    expect(chosen.repeat.weekdays).toEqual([1, 4])
    const third = changeStart(
      valuesOf(meeting, { frequency: 'monthly', on: { type: 'weekday', ordinal: 3, weekday: 4 }, interval: 1, end: NEVER }),
      { startDate: '2026-01-06' },
    )
    expect(third.repeat.on).toEqual({ type: 'weekday', ordinal: 1, weekday: 2 })
  })

  it('offers the monthly rules that match a date', () => {
    expect(monthlyOptions('2026-01-29')).toEqual([
      { type: 'dayOfMonth', day: 29 },
      { type: 'weekday', ordinal: 5, weekday: 4 },
      { type: 'weekday', ordinal: 'last', weekday: 4 },
    ])
    expect(monthlyOptions('2026-01-15')).toHaveLength(2)
  })
})

describe('validation', () => {
  it.each<[string, CalendarEvent, Partial<EditorValues>, object]>([
    ['nothing wrong', meeting, {}, {}],
    ['a blank title', meeting, { title: '  ' }, { title: 'Enter a title.' }],
    ['an end at the start', meeting, { endMinutes: 540 }, { end: 'The end must be after the start.' }],
    ['a short event', meeting, { endMinutes: 545 }, { end: 'The event must last at least 15 minutes.' }],
    ['a long event', meeting, { endMinutes: 1200 }, { end: 'The event can last 480 minutes at most.' }],
    ['an early last day', trip, { endDate: '2026-01-14' }, { end: 'The end cannot be before the start.' }],
    ['an unreadable attendee', meeting, { attendeeText: 'Ana <nope>' }, { attendees: 'Enter a name, an email address, or both as Name <email>.' }],
  ])('%s', (_, event, changes, errors) => {
    expect(check(event, changes)).toEqual(errors)
  })

  it('checks the fields of a rule only when they are used', () => {
    const { repeat } = valuesOf(meeting)
    const bad = { ...repeat, interval: '0', weekdays: [], endType: 'count', count: 'x' } as const
    expect(check(meeting, { repeat: { ...bad, weekdays: [], frequency: 'none' } })).toEqual({})
    expect(Object.keys(check(meeting, { repeat: { ...bad, weekdays: [], frequency: 'weekly' } }))).toEqual(['interval', 'weekdays', 'count'])
    expect(check(meeting, { repeat: { ...repeat, frequency: 'daily', endType: 'until', until: '2026-01-14' } })).toHaveProperty('until')
  })

  it('accepts an unusual length that was there before', () => {
    const point = { ...meeting, ...timedSpan('2026-01-15 09:00', '2026-01-15 09:00') }
    expect(check(point, { title: 'New' })).toEqual({})
  })
})

describe('patch', () => {
  const patch = (event: CalendarEvent, changes: Partial<EditorValues>, rule?: RecurrenceRule) => {
    const initial = valuesOf(event, rule)
    return createPatch({ ...initial, ...changes }, initial)
  }

  it('holds only what changed', () => {
    expect(patch(meeting, {})).toBeNull()
    expect(patch(meeting, { title: ' New ' })).toEqual({ details: { title: 'New' } })
    expect(patch({ ...meeting, location: 'Room 1' }, { location: '' })).toEqual({ details: { location: undefined } })
    expect(patch(meeting, { endMinutes: 600 })).toEqual({ span: timedSpan('2026-01-15 09:00', '2026-01-15 10:00') })
  })

  it('keeps the clock time in a new zone', () => {
    expect(patch(meeting, { timeZone: 'Asia/Tokyo' })).toEqual({ span: timedSpan('2026-01-15 09:00', '2026-01-15 10:30', 'Asia/Tokyo') })
  })

  it('adds, changes and removes a rule', () => {
    const daily: RecurrenceRule = { frequency: 'daily', interval: 1, end: NEVER }
    const { repeat } = valuesOf(meeting, daily)
    expect(patch(meeting, { repeat })).toEqual({ recurrence: daily })
    expect(patch(meeting, { repeat }, daily)).toBeNull()
    expect(patch(meeting, { repeat: { ...repeat, endType: 'count', count: '3' } }, daily)).toEqual({ recurrence: { ...daily, end: { type: 'count', count: 3 } } })
    expect(patch(meeting, { repeat: { ...repeat, frequency: 'none' } }, daily)).toEqual({ recurrence: null })
  })

  it('does not move an event in the second round of a repeated hour', () => {
    const second: CalendarEvent = { ...meeting, start: '2026-11-01T07:30:00.000Z', end: '2026-11-01T08:30:00.000Z' }
    expect(patch(second, { title: 'New' })).toEqual({ details: { title: 'New' } })
  })
})

it('creates a draft without empty fields, on the first date of its rule', () => {
  const values = valuesOf(meeting)
  expect(createDraft(values)).toEqual({ title: 'Review', ...timedSpan('2026-01-15 09:00', '2026-01-15 10:30') })
  const mondays = { ...values.repeat, frequency: 'weekly', weekdays: [1] } as const
  expect(createDraft({ ...values, repeat: { ...mondays, weekdays: [1] } })).toMatchObject(timedSpan('2026-01-19 09:00', '2026-01-19 10:30'))
})

it('knows when something would be lost', () => {
  const values = valuesOf(meeting)
  expect(isDirty({ ...values }, values)).toBe(false)
  expect(isDirty({ ...values, attendeeText: 'A' }, values)).toBe(true)
  expect(isDirty({ ...values, meta: {} }, values)).toBe(true)
})

describe('attendees', () => {
  const ana: Attendee = { id: '7', name: 'Ana Silva', email: 'ana@example.com', status: 'accepted' }
  it.each([
    ['Ben', { id: 'ben', name: 'Ben', status: 'pending' }],
    ['ben@example.com', { id: 'ben@example.com', name: 'ben@example.com', email: 'ben@example.com', status: 'pending' }],
    ['Ben <Ben@example.com>', { id: 'ben@example.com', name: 'Ben', email: 'Ben@example.com', status: 'pending' }],
    ['ana silva', { ...ana, status: 'pending' }],
    ['A. <ANA@example.com>', { ...ana, status: 'pending' }],
    ['Ben <ben>', null],
    ['  ', null],
  ])('reads "%s"', (text, expected) => {
    expect(parseAttendee(text, [ana])).toEqual(expected)
  })

  it('does not list anyone twice', () => {
    const values = { ...valuesOf({ ...meeting, attendees: [ana] }), attendeeText: 'Ana Silva' }
    expect(addTypedAttendee(values, [ana])).toMatchObject({ attendeeText: '', attendees: [ana] })
  })
})
