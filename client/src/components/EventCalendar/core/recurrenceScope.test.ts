import { addDays } from '../../date-range-picker/calendarModel'
import { describe, expect, it } from 'vitest'
import type { CalendarEvent, EventPatch, Recurrence, RecurrenceRule, RecurrenceScope } from '../EventCalendar.types'
import { createExpander } from './recurrence'
import type { RecurringEvent } from './recurrence'
import { deleteOccurrence, editOccurrence, editSingle } from './recurrenceScope'
import { allDaySeries, CHICAGO, instant, NEVER, rangeOf, starts, timedSeries, timedSpan } from './testEvents'
import { createRandom } from './testRandom'
import { validateEvents } from './validateEvents'

const daily: Recurrence = { frequency: 'daily', interval: 1, end: NEVER }
const counted = (count: number): Recurrence => ({ ...daily, end: { type: 'count', count } })
const at = (day: number, time = '09:00'): string => `2026-01-${String(day).padStart(2, '0')} ${time}`
const standup = (recurrence: Recurrence) => timedSeries(at(1), at(1, '10:00'), recurrence)
const allStarts = (event: CalendarEvent): string[] => starts(event, '2020-01-01', '2030-01-01')

/** Edits, and returns the resulting events with the split-off series given an id. */
const edit = (
  event: RecurringEvent,
  scope: 'following' | 'all',
  occurrenceKey: string,
  patch: EventPatch,
): [CalendarEvent, CalendarEvent | null] => {
  const result = editOccurrence(event, { scope, occurrenceKey, patch })
  if (!result) throw new Error('The occurrence does not exist')
  const created = result.created && { ...result.created, id: 'created' }
  expect(validateEvents(created ? [result.updated, created] : [result.updated]).problems).toEqual([])
  return [result.updated, created]
}
const titles = (event: CalendarEvent, from: string, to: string): string[] =>
  createExpander()([event], rangeOf(from, to)).map((occurrence) => occurrence.event.title)

describe('this event', () => {
  it('adds an override and leaves the series alone', () => {
    const event = standup(counted(3))
    const result = editOccurrence(event, {
      scope: 'one',
      occurrenceKey: instant(at(2)),
      patch: { details: { title: 'Retro' }, span: timedSpan(at(2, '14:00'), at(2, '15:00')) },
    })
    expect(result?.created).toBeNull()
    expect(result && allStarts(result.updated)).toEqual([at(1), at(2, '14:00'), at(3)])
    expect(result && titles(result.updated, '2026-01-02', '2026-01-03')).toEqual(['Retro'])
    expect(event.recurrence.overrides).toBeUndefined()
  })

  it('merges with an earlier override', () => {
    const occurrenceKey = instant(at(2))
    const event = standup({ ...counted(3), overrides: { [occurrenceKey]: { details: { title: 'Retro' } } } })
    const result = editOccurrence(event, { scope: 'one', occurrenceKey, patch: { details: { location: 'Room 1' } } })
    expect(result?.updated.recurrence?.overrides).toEqual({
      [occurrenceKey]: { details: { title: 'Retro', location: 'Room 1' } },
    })
  })
})

describe('all events', () => {
  it('moves the series by as much as the edited occurrence moved', () => {
    const [updated] = edit(standup(counted(3)), 'all', instant(at(2)), { span: timedSpan(at(3, '11:00'), at(3, '11:30')) })
    expect(allStarts(updated)).toEqual([at(2, '11:00'), at(3, '11:00'), at(4, '11:00')])
    expect(updated).toMatchObject({ end: instant(at(2, '11:30')) })
  })

  it('moves exclusions and overrides with it', () => {
    const event = standup({ ...counted(4), excluded: [instant(at(2))], overrides: { [instant(at(3))]: { details: { title: 'Retro' } } } })
    const [updated] = edit(event, 'all', instant(at(1)), { span: timedSpan(at(1, '15:00'), at(1, '16:00')) })
    expect(allStarts(updated)).toEqual([at(1, '15:00'), at(3, '15:00'), at(4, '15:00')])
    expect(titles(updated, '2026-01-03', '2026-01-04')).toEqual(['Retro'])
  })

  it('shows the edited occurrence as entered, even where it had its own changes', () => {
    const occurrenceKey = instant(at(2))
    const event = standup({
      ...counted(3),
      overrides: { [occurrenceKey]: { details: { title: 'Retro', location: 'Attic' }, span: timedSpan(at(2, '12:00'), at(2, '13:00')) } },
    })
    const [updated] = edit(event, 'all', occurrenceKey, { details: { title: 'Sync' }, span: timedSpan(at(2, '14:00'), at(2, '15:00')) })
    expect(allStarts(updated)).toEqual([at(1, '11:00'), at(2, '14:00'), at(3, '11:00')])
    expect(titles(updated, '2026-01-01', '2026-01-04')).toEqual(['Sync', 'Sync', 'Sync'])
    const [, second] = createExpander()([updated], rangeOf('2026-01-01', '2026-01-04')).sort((a, b) => (a.occurrenceKey ?? '').localeCompare(b.occurrenceKey ?? ''))
    expect(second?.event.location).toBe('Attic')
  })

  it('moves the weekdays of a weekly rule', () => {
    const event = timedSeries('2026-01-05 09:00', '2026-01-05 10:00', { frequency: 'weekly', weekdays: [1, 6], interval: 1, end: { type: 'count', count: 4 } })
    const [updated] = edit(event, 'all', instant('2026-01-12 09:00'), { span: timedSpan('2026-01-13 09:00', '2026-01-13 10:00') })
    expect(allStarts(updated)).toEqual(['2026-01-06 09:00', '2026-01-11 09:00', '2026-01-13 09:00', '2026-01-18 09:00'])
  })

  it('moves the day of a monthly rule, and the until date with the last occurrence', () => {
    const event = allDaySeries('2026-01-15', '2026-01-16', { frequency: 'monthly', on: { type: 'dayOfMonth', day: 15 }, interval: 1, end: { type: 'until', date: '2026-03-15' } })
    const [updated] = edit(event, 'all', '2026-02-15', { span: { kind: 'allDay', startDate: '2026-02-20', endDate: '2026-02-21' } })
    expect(allStarts(updated)).toEqual(['2026-01-20', '2026-02-20', '2026-03-20'])
  })

  it('moves the weekday of a monthly rule', () => {
    const event = allDaySeries('2026-01-30', '2026-01-31', { frequency: 'monthly', on: { type: 'weekday', ordinal: 'last', weekday: 5 }, interval: 1, end: { type: 'count', count: 3 } })
    const [updated] = edit(event, 'all', '2026-02-27', { span: { kind: 'allDay', startDate: '2026-02-26', endDate: '2026-02-27' } })
    expect(allStarts(updated)).toEqual(['2026-01-29', '2026-02-26', '2026-03-26'])
  })

  it('moves a yearly event over the end of February without landing on a leap day', () => {
    const event = allDaySeries('2024-02-28', '2024-02-29', { frequency: 'yearly', interval: 1, end: { type: 'count', count: 3 } })
    const [updated] = edit(event, 'all', '2025-02-28', { span: { kind: 'allDay', startDate: '2025-03-01', endDate: '2025-03-02' } })
    expect(allStarts(updated)).toEqual(['2024-03-01', '2025-03-01', '2026-03-01'])
  })

  it('keeps the clock time in a new time zone', () => {
    const [updated] = edit(standup(counted(2)), 'all', instant(at(2)), { span: timedSpan(at(2), at(2, '10:00'), 'Europe/Berlin') })
    expect(allStarts(updated)).toEqual([at(1), at(2)])
    expect(updated).toMatchObject({ timeZone: 'Europe/Berlin', start: instant(at(1), 'Europe/Berlin') })
  })

  it('converts between timed and all-day, keeping exclusions', () => {
    const event = standup({ ...counted(3), excluded: [instant(at(2))] })
    const [allDay] = edit(event, 'all', instant(at(3)), { span: { kind: 'allDay', startDate: '2026-01-03', endDate: '2026-01-04' } })
    expect(allStarts(allDay)).toEqual(['2026-01-01', '2026-01-03'])
    expect(allDay).not.toHaveProperty('timeZone')
    const back = edit(allDaySeries('2026-01-01', '2026-01-02', { ...counted(3), excluded: ['2026-01-02'] }), 'all', '2026-01-01', { span: timedSpan(at(1, '13:00'), at(1, '14:00')) })
    expect(allStarts(back[0])).toEqual([at(1, '13:00'), at(3, '13:00')])
  })

  it('applies a new rule, and drops exceptions that no longer match', () => {
    const event = standup({ ...daily, excluded: [instant(at(6)), instant(at(8))] })
    const recurrence: RecurrenceRule = { frequency: 'weekly', weekdays: [2, 5], interval: 1, end: { type: 'count', count: 3 } }
    const [updated] = edit(event, 'all', instant(at(3)), { recurrence })
    expect(allStarts(updated)).toEqual([at(2), at(9)])
    expect(updated.recurrence?.excluded).toEqual([instant(at(6))])
  })

  it('stops repeating at the edited occurrence', () => {
    const [updated] = edit(standup(daily), 'all', instant(at(5)), { recurrence: null, details: { title: 'Once' } })
    expect(updated).toEqual({ id: 'series', title: 'Once', ...timedSpan(at(5), at(5, '10:00')) })
  })
})

describe('this and following', () => {
  it('ends the original and starts a new series', () => {
    const [updated, created] = edit(standup(daily), 'following', instant(at(3)), {
      details: { title: 'New' },
      span: timedSpan(at(3, '13:00'), at(3, '14:00')),
    })
    expect(allStarts(updated)).toEqual([at(1), at(2)])
    expect(created && starts(created, '2026-01-01', '2026-01-06')).toEqual([at(3, '13:00'), at(4, '13:00'), at(5, '13:00')])
    expect(updated.title).toBe('Standup')
    expect(created?.title).toBe('New')
    expect(editOccurrence(standup(daily), { scope: 'following', occurrenceKey: instant(at(3)), patch: {} })?.created).not.toHaveProperty('id')
  })

  it('divides a count, including excluded occurrences', () => {
    const [updated, created] = edit(standup({ ...counted(6), excluded: [instant(at(2)), instant(at(5))] }), 'following', instant(at(4)), {})
    expect(allStarts(updated)).toEqual([at(1), at(3)])
    expect(created && allStarts(created)).toEqual([at(4), at(6)])
    expect(updated.recurrence).toMatchObject({ end: { count: 3 }, excluded: [instant(at(2))] })
    expect(created?.recurrence).toMatchObject({ end: { count: 3 }, excluded: [instant(at(5))] })
  })

  it('gives overrides after the split to the new series', () => {
    const override = (title: string) => ({ details: { title } })
    const event = standup({ ...counted(5), overrides: { [instant(at(2))]: override('Early'), [instant(at(4))]: override('Late') } })
    const [updated, created] = edit(event, 'following', instant(at(3)), { span: timedSpan(at(3, '12:00'), at(3, '13:00')) })
    expect(updated.recurrence?.overrides).toEqual({ [instant(at(2))]: override('Early') })
    expect(created?.recurrence?.overrides).toEqual({ [instant(at(4, '12:00'))]: override('Late') })
  })

  it('changes the whole series when nothing takes place earlier', () => {
    const first = edit(standup(counted(3)), 'following', instant(at(1)), { details: { title: 'New' } })
    expect(first).toMatchObject([{ id: 'series', title: 'New' }, null])
    const excluded = edit(standup({ ...counted(3), excluded: [instant(at(1))] }), 'following', instant(at(2)), { details: { title: 'New' } })
    expect(excluded).toMatchObject([{ id: 'series', title: 'New' }, null])
  })

  it('keeps a skipped time when split on the day that skips it', () => {
    const event = timedSeries('2026-03-06 02:30', '2026-03-06 03:00', counted(5))
    const [updated, created] = edit(event, 'following', instant('2026-03-08 03:30'), { details: { title: 'New' } })
    expect(allStarts(updated)).toEqual(['2026-03-06 02:30', '2026-03-07 02:30'])
    expect(created && allStarts(created)).toEqual(['2026-03-08 03:30', '2026-03-09 02:30', '2026-03-10 02:30'])
  })

  it('keeps a skipped time when only the end changes on that day', () => {
    const event = timedSeries('2026-03-06 02:30', '2026-03-06 03:00', counted(4))
    const [updated] = edit(event, 'all', instant('2026-03-08 03:30'), { span: timedSpan('2026-03-08 03:30', '2026-03-08 04:30') })
    expect(allStarts(updated)).toEqual(['2026-03-06 02:30', '2026-03-07 02:30', '2026-03-08 03:30', '2026-03-09 02:30'])
    expect(updated).toMatchObject({ end: instant('2026-03-06 03:30') })
  })

  it('never changes what is shown when the edit is empty', () => {
    const random = createRandom(31)
    const rules: RecurrenceRule[] = [
      { frequency: 'daily', interval: 2, end: NEVER },
      { frequency: 'weekly', weekdays: [0, 1, 4], interval: 2, end: { type: 'until', date: '2026-12-20' } },
      { frequency: 'weekly', weekdays: [3], interval: 1, end: { type: 'count', count: 40 } },
      { frequency: 'monthly', on: { type: 'dayOfMonth', day: 31 }, interval: 1, end: { type: 'count', count: 9 } },
      { frequency: 'monthly', on: { type: 'weekday', ordinal: 'last', weekday: 0 }, interval: 2, end: NEVER },
      { frequency: 'yearly', interval: 1, end: NEVER },
    ]
    const listed = (event: CalendarEvent) => starts(event, '2025-12-01', '2029-01-01')
    for (let round = 0; round < 120; round += 1) {
      const rule = rules[round % rules.length] ?? daily
      const day = addDays('2026-01-01', random(60))
      const time = ['00:15', '01:30', '02:30', '23:45'][random(4)] ?? ''
      const plain = timedSeries(`${day} ${time}`, `${day} ${time}`, rule)
      const occurrences = createExpander()([plain], rangeOf('2025-12-01', '2029-01-01'))
      const keyAt = (index: number): string => occurrences[index]?.occurrenceKey ?? ''
      const excluded = [keyAt(random(occurrences.length)), keyAt(random(occurrences.length))]
      const event = { ...plain, recurrence: { ...rule, excluded } }
      const remaining = createExpander()([event], rangeOf('2025-12-01', '2029-01-01'))
      const target = remaining[random(remaining.length)]?.occurrenceKey
      if (!target) continue
      const label = JSON.stringify({ rule, day, time, target })
      const [split, created] = edit(event, 'following', target, {})
      expect([...listed(split), ...(created ? listed(created) : [])].sort(), label).toEqual(listed(event))
      expect(listed(edit(event, 'all', target, {})[0]), label).toEqual(listed(event))
    }
  })
})

describe('deleting', () => {
  const remove = (event: RecurringEvent, scope: RecurrenceScope, day: number) =>
    deleteOccurrence(event, { scope, occurrenceKey: instant(at(day)) })
  const left = (event: RecurringEvent, scope: RecurrenceScope, day: number): string[] | string => {
    const result = remove(event, scope, day)
    return result?.type === 'update' ? allStarts(result.event) : String(result?.type)
  }

  it('deletes one, following, or all', () => {
    expect(left(standup(counted(4)), 'one', 2)).toEqual([at(1), at(3), at(4)])
    expect(left(standup(counted(4)), 'following', 3)).toEqual([at(1), at(2)])
    expect(left(standup(daily), 'following', 3)).toEqual([at(1), at(2)])
    expect(left(standup(counted(4)), 'all', 2)).toBe('delete')
  })

  it('deletes the event when nothing would be left', () => {
    expect(left(standup(counted(1)), 'one', 1)).toBe('delete')
    expect(left(standup({ ...counted(2), excluded: [instant(at(1))] }), 'one', 2)).toBe('delete')
    expect(left(standup(daily), 'following', 1)).toBe('delete')
  })

  it('drops the override of a deleted occurrence', () => {
    const event = standup({ ...counted(3), overrides: { [instant(at(2))]: { details: { title: 'Retro' } } } })
    const result = remove(event, 'one', 2)
    expect(result?.type === 'update' && result.event.recurrence).not.toHaveProperty('overrides')
  })
})

describe('an occurrence that no longer exists', () => {
  it.each(['one', 'following', 'all'] as const)('reports it for %s', (scope) => {
    const event = standup({ ...counted(3), excluded: [instant(at(2))] })
    for (const occurrenceKey of [instant(at(2)), instant(at(9)), 'nonsense']) {
      expect(editOccurrence(event, { scope, occurrenceKey, patch: {} })).toBeNull()
      expect(deleteOccurrence(event, { scope, occurrenceKey })).toBeNull()
    }
  })
})

describe('editSingle', () => {
  const single: CalendarEvent = { id: 'one', title: 'One', ...timedSpan(at(1), at(1, '10:00')) }

  it('changes details and time', () => {
    const span = timedSpan(at(2), at(2, '10:00'))
    expect(editSingle(single, { details: { title: 'Two' }, span })).toEqual({ id: 'one', title: 'Two', ...span })
  })

  it('starts a series on the first date that matches its rule', () => {
    const recurrence: RecurrenceRule = { frequency: 'weekly', weekdays: [1], interval: 1, end: { type: 'count', count: 2 } }
    const event = editSingle(single, { recurrence })
    expect(event).toMatchObject({ start: instant(at(5)), end: instant(at(5, '10:00')), timeZone: CHICAGO })
    expect(allStarts(event)).toEqual([at(5), at(12)])
  })
})
