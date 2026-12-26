import { describe, expect, it } from 'vitest'
import type { EventSpan } from '../EventCalendar.types'
import { applyMoveKey } from './moveKeys'
import type { MoveKeyOptions } from './moveKeys'
import { CHICAGO, timedSpan } from './testEvents'

const options: MoveKeyOptions = {
  limits: { timeZone: CHICAGO, slotMinutes: 15, minMinutes: 15, maxMinutes: Number.POSITIVE_INFINITY },
  hiddenWeekdays: [],
  hasTimeAxis: true,
  isRightToLeft: false,
  defaultMinutes: 540,
}
const press = (span: EventSpan, keys: string, changes: Partial<MoveKeyOptions> = {}) => {
  const shiftKey = keys.startsWith('Shift+')
  return applyMoveKey(span, { key: keys.replace('Shift+', ''), shiftKey }, { ...options, ...changes })
}
const meeting = timedSpan('2026-01-16 09:00', '2026-01-16 10:00')
const trip: EventSpan = { kind: 'allDay', startDate: '2026-01-12', endDate: '2026-01-14' }

describe('with a time axis', () => {
  it.each([
    ['ArrowDown', '2026-01-16 09:15', '2026-01-16 10:15'],
    ['ArrowUp', '2026-01-16 08:45', '2026-01-16 09:45'],
    ['ArrowRight', '2026-01-17 09:00', '2026-01-17 10:00'],
    ['ArrowLeft', '2026-01-15 09:00', '2026-01-15 10:00'],
    ['Shift+ArrowDown', '2026-01-16 09:00', '2026-01-16 10:15'],
    ['Shift+ArrowUp', '2026-01-16 09:00', '2026-01-16 09:45'],
    ['Shift+ArrowRight', '2026-01-16 09:00', '2026-01-17 10:00'],
  ])('%s', (keys, start, end) => {
    expect(press(meeting, keys)).toEqual(timedSpan(start, end))
  })

  it('has no rows for all-day events', () => {
    expect(press(trip, 'ArrowDown')).toBeNull()
  })
})

it('moves by weeks without a time axis', () => {
  expect(press(meeting, 'ArrowDown', { hasTimeAxis: false })).toEqual(timedSpan('2026-01-23 09:00', '2026-01-23 10:00'))
  expect(press(trip, 'Shift+ArrowDown', { hasTimeAxis: false })).toEqual({ ...trip, endDate: '2026-01-21' })
})

it('mirrors left and right, and skips hidden weekdays', () => {
  expect(press(meeting, 'ArrowRight', { isRightToLeft: true })).toEqual(timedSpan('2026-01-15 09:00', '2026-01-15 10:00'))
  expect(press(meeting, 'ArrowRight', { hiddenWeekdays: [0, 6] })).toEqual(timedSpan('2026-01-19 09:00', '2026-01-19 10:00'))
})

it('switches between all day and one hour', () => {
  expect(press(meeting, 'a')).toEqual({ kind: 'allDay', startDate: '2026-01-16', endDate: '2026-01-17' })
  expect(press(trip, 'A')).toEqual(timedSpan('2026-01-12 09:00', '2026-01-12 10:00'))
})

it('ignores other keys', () => {
  expect(press(meeting, 'x')).toBeNull()
})
