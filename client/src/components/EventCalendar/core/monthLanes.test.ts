import { describe, expect, it } from 'vitest'
import { assignLanes, limitLanes } from './monthLanes'
import { datesBetween } from './ranges'
import { createRandom } from './testRandom'

/** Sunday 2026-03-01 to Saturday 2026-03-07. */
const WEEK = datesBetween('2026-03-01', '2026-03-08')
/** March days, with an exclusive end. */
type Days = [number, number]

const date = (day: number): string => new Date(Date.UTC(2026, 2, day)).toISOString().slice(0, 10)
const assign = (events: Record<string, Days>, dates: readonly string[] = WEEK) =>
  assignLanes(
    Object.entries(events).map(([name, [start, end]]) => ({ name, start: date(start), end: date(end) })),
    dates,
  )
/** Each segment as `name: lane [startColumn, endColumn)`. */
const lanes = (events: Record<string, Days>, dates?: readonly string[]): string[] =>
  assign(events, dates).map(
    ({ item, lane, startColumn, endColumn }) => `${item.name}: ${lane} [${startColumn}, ${endColumn})`,
  )
const limit = (events: Record<string, Days>, maxLanes: number) => {
  const { visible, hiddenCounts } = limitLanes(assign(events), WEEK.length, maxLanes)
  return { visible: visible.map(({ item }) => item.name), hiddenCounts }
}

describe('assignLanes', () => {
  it('shares a lane between disjoint and touching events', () => {
    expect(lanes({ a: [1, 3], touching: [3, 4], later: [6, 7] })).toEqual([
      'a: 0 [0, 2)',
      'touching: 0 [2, 3)',
      'later: 0 [5, 6)',
    ])
  })

  it('separates nested and identical events', () => {
    expect(lanes({ inner: [2, 3], outer: [1, 5], same: [2, 3] })).toEqual([
      'outer: 0 [0, 4)',
      'inner: 1 [1, 2)',
      'same: 2 [1, 2)',
    ])
  })

  it('reuses the lowest lane in a chain', () => {
    expect(lanes({ a: [1, 3], b: [2, 5], c: [4, 6] })).toEqual(['a: 0 [0, 2)', 'b: 1 [1, 4)', 'c: 0 [3, 5)'])
  })

  it('puts longer events first among equal starts', () => {
    expect(lanes({ short: [1, 2], long: [1, 4] })).toEqual(['long: 0 [0, 3)', 'short: 1 [0, 1)'])
  })

  it('clips an event that lasts several weeks and marks both sides', () => {
    const event: Record<string, Days> = { sprint: [-5, 20] }
    expect(assign(event)).toMatchObject([
      { lane: 0, startColumn: 0, endColumn: 7, continuesBefore: true, continuesAfter: true },
    ])
    expect(assign(event, datesBetween('2026-03-15', '2026-03-22'))).toMatchObject([
      { startColumn: 0, endColumn: 5, continuesBefore: true, continuesAfter: false },
    ])
  })

  it('does not mark an event that fills the week exactly', () => {
    expect(assign({ week: [1, 8] })).toMatchObject([{ continuesBefore: false, continuesAfter: false }])
  })

  it('leaves out events of other weeks', () => {
    expect(lanes({ before: [-3, 1], after: [8, 9] })).toEqual([])
  })

  it('closes the gap over hidden weekdays', () => {
    const weekdays = WEEK.slice(1, 6)
    expect(lanes({ sunday: [1, 2], trip: [1, 4] }, weekdays)).toEqual(['trip: 0 [0, 2)'])
    expect(assign({ trip: [1, 4] }, weekdays)).toMatchObject([
      { continuesBefore: true, continuesAfter: false },
    ])
  })
})

describe('limitLanes', () => {
  it('shows everything when it fits exactly', () => {
    expect(limit({ a: [1, 2], b: [1, 2], c: [1, 2] }, 3)).toEqual({
      visible: ['a', 'b', 'c'],
      hiddenCounts: [0, 0, 0, 0, 0, 0, 0],
    })
  })

  it('gives the last row to the button when a day overflows', () => {
    expect(limit({ a: [1, 2], b: [1, 2], c: [1, 2], d: [1, 2] }, 3)).toEqual({
      visible: ['a', 'b'],
      hiddenCounts: [2, 0, 0, 0, 0, 0, 0],
    })
  })

  it('hides a multi-day event on all its days when one of them overflows', () => {
    expect(limit({ long: [1, 6], middle: [1, 5], short: [3, 4] }, 2)).toEqual({
      visible: ['long'],
      hiddenCounts: [1, 1, 2, 1, 0, 0, 0],
    })
  })

  it('shows only the button when there is one row', () => {
    expect(limit({ a: [1, 3], b: [2, 3], c: [5, 6] }, 1)).toEqual({
      visible: ['c'],
      hiddenCounts: [1, 2, 0, 0, 0, 0, 0],
    })
  })

  it('counts more than 50 events on one day', () => {
    const events = Object.fromEntries(Array.from({ length: 55 }, (_, index) => [`e${index}`, [4, 5] as Days]))
    expect(limit(events, 3).hiddenCounts).toEqual([0, 0, 0, 53, 0, 0, 0])
  })

  it('accounts for every event, without overlaps or a covered button', () => {
    const random = createRandom(11)
    for (let round = 0; round < 200; round += 1) {
      const events = Object.fromEntries(
        Array.from({ length: random(25) }, (_, index): [string, Days] => {
          const start = random(9) - 1
          return [`e${index}`, [start, start + 1 + random(6)]]
        }),
      )
      const maxLanes = 1 + random(5)
      const segments = assign(events)
      const { visible, hiddenCounts } = limitLanes(segments, WEEK.length, maxLanes)
      WEEK.forEach((day, column) => {
        const shown = visible.filter((segment) => segment.startColumn <= column && segment.endColumn > column)
        const onDay = segments.filter(({ item }) => item.start <= day && item.end > day)
        const hidden = hiddenCounts[column] ?? 0
        expect(shown.length + hidden).toBe(onDay.length)
        expect(new Set(shown.map(({ lane }) => lane)).size).toBe(shown.length)
        expect(shown.every(({ lane }) => lane < (hidden > 0 ? maxLanes - 1 : maxLanes))).toBe(true)
      })
    }
  })
})
