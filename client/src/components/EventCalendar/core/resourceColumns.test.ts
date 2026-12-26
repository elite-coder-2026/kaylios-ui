import { describe, expect, it } from 'vitest'
import type { CalendarEvent } from '../EventCalendar.types'
import { createEntries } from './entries'
import { createExpander } from './recurrence'
import { groupByResource, reassign } from './resourceColumns'
import { CHICAGO, rangeOf, timedSpan } from './testEvents'

const rooms = [
  { id: 'a', name: 'A' },
  { id: 'b', name: 'B' },
]
const event = (id: string, resourceIds?: string[]): CalendarEvent => ({
  id,
  title: id,
  resourceIds,
  ...timedSpan('2026-01-15 09:00', '2026-01-15 10:00'),
})
const group = (events: CalendarEvent[], resources = rooms) =>
  groupByResource(createEntries(createExpander()(events, rangeOf('2026-01-15', '2026-01-16')), CHICAGO, new Set()), resources).map(
    ({ id, entries }) => [id, entries.map(({ occurrence }) => occurrence.source.id)],
  )

describe('columns', () => {
  it('puts an event under each of its resources, and the rest under unassigned', () => {
    expect(group([event('one', ['a']), event('both', ['b', 'a', 'a']), event('none'), event('empty', [])])).toEqual([
      ['a', ['both', 'one']],
      ['b', ['both']],
      [null, ['empty', 'none']],
    ])
  })
  it('does not lose events whose resources are unknown', () => {
    expect(group([event('lost', ['gone']), event('half', ['gone', 'a'])])).toEqual([
      ['a', ['half']],
      ['b', []],
      [null, ['lost']],
    ])
  })
  it('has one column per resource id', () => {
    expect(group([], [...rooms, { id: 'a', name: 'Again' }]).map(([id]) => id)).toEqual(['a', 'b', null])
  })
})

it.each([
  [['a', 'c'], 'a', 'b', ['b', 'c']],
  [['a', 'b'], 'a', 'b', ['b']],
  [['a', 'b'], 'a', null, ['b']],
  [['a'], 'a', null, []],
  [[], null, 'b', ['b']],
  [['gone'], null, 'b', ['gone', 'b']],
  [['a'], 'a', 'a', ['a']],
])('moves %j from %s to %s', (ids, from, to, expected) => {
  expect(reassign(ids, from, to)).toEqual(expected)
})
