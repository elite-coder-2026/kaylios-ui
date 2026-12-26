import { describe, expect, it } from 'vitest'
import { layoutOverlaps } from './overlapLayout'
import { spansOverlap } from './ranges'
import { createRandom } from './testRandom'

const DAY = 1440
const at = (hours: number, minutes = 0): number => hours * 60 + minutes

/** Each event as `name: column+columnSpan/columnCount`. */
const place = (events: Record<string, [number, number]>, minLength = 20): string[] =>
  layoutOverlaps(
    Object.entries(events).map(([name, [start, end]]) => ({ name, start, end })),
    { minLength, limit: DAY },
  ).map(({ item, column, columnSpan, columnCount }) => `${item.name}: ${column}+${columnSpan}/${columnCount}`)

describe('layoutOverlaps', () => {
  it('returns nothing for an empty day', () => {
    expect(place({})).toEqual([])
  })

  it('gives disjoint events the full width', () => {
    expect(place({ a: [at(9), at(10)], b: [at(11), at(12)] })).toEqual(['a: 0+1/1', 'b: 0+1/1'])
  })

  it('gives touching events the full width', () => {
    expect(place({ a: [at(9), at(10)], b: [at(10), at(11)] })).toEqual(['a: 0+1/1', 'b: 0+1/1'])
  })

  it('puts a nested event beside the outer one', () => {
    expect(place({ inner: [at(10), at(11)], outer: [at(9), at(12)] })).toEqual([
      'outer: 0+1/2',
      'inner: 1+1/2',
    ])
  })

  it('reuses the lowest free column in a chain', () => {
    expect(place({ a: [at(9), at(11)], b: [at(10), at(13)], c: [at(12), at(14)] })).toEqual([
      'a: 0+1/2',
      'b: 1+1/2',
      'c: 0+1/2',
    ])
  })

  it('gives identical events a column each, in their original order', () => {
    expect(place({ a: [at(9), at(10)], b: [at(9), at(10)], c: [at(9), at(10)] })).toEqual([
      'a: 0+1/3',
      'b: 1+1/3',
      'c: 2+1/3',
    ])
  })

  it('puts the longest of equal starts first', () => {
    expect(place({ short: [at(9), at(10)], long: [at(9), at(12)] })).toEqual([
      'long: 0+1/2',
      'short: 1+1/2',
    ])
  })

  it('widens an event into free columns on its right, up to the next blocker', () => {
    expect(
      place({
        a: [at(9), at(13)],
        b: [at(9), at(10)],
        c: [at(9), at(10)],
        d: [at(9), at(11)],
        e: [at(12), at(13)],
      }),
    ).toEqual(['a: 0+1/4', 'd: 1+1/4', 'b: 2+1/4', 'c: 3+1/4', 'e: 1+3/4'])
    expect(
      place({ a: [at(9), at(10)], b: [at(9), at(10)], c: [at(9), at(12)], d: [at(9), at(13)], e: [at(11), at(12)] }),
    ).toEqual(['d: 0+1/4', 'c: 1+1/4', 'a: 2+1/4', 'b: 3+1/4', 'e: 2+2/4'])
  })

  it('separates short events that touch, because their minimum heights overlap', () => {
    expect(place({ a: [at(9), at(9, 5)], b: [at(9, 5), at(10)] })).toEqual(['a: 0+1/2', 'b: 1+1/2'])
    expect(place({ a: [at(9), at(9, 5)], b: [at(9, 20), at(10)] })).toEqual(['a: 0+1/1', 'b: 0+1/1'])
  })

  it('returns the visual extent, and keeps it inside the day', () => {
    const [noon, late] = layoutOverlaps(
      [
        { start: at(12), end: at(12) },
        { start: at(23, 55), end: DAY },
      ],
      { minLength: 20, limit: DAY },
    )
    expect(noon).toMatchObject({ start: at(12), end: at(12, 20) })
    expect(late).toMatchObject({ start: at(23, 40), end: DAY })
  })

  it('never lets events cover each other, and never leaves room unused on the right', () => {
    const random = createRandom(7)
    for (let round = 0; round < 200; round += 1) {
      const items = Array.from({ length: 1 + random(60) }, () => {
        const start = random(DAY)
        return { start, end: Math.min(DAY, start + random(240)) }
      })
      const placed = layoutOverlaps(items, { minLength: 20, limit: DAY })
      expect(placed).toHaveLength(items.length)
      for (const a of placed) {
        const rivals = placed.filter((b) => b !== a && spansOverlap(a, b))
        for (const b of rivals) {
          expect(b.columnCount).toBe(a.columnCount)
          expect(a.column + a.columnSpan <= b.column || b.column + b.columnSpan <= a.column).toBe(true)
        }
        const right = a.column + a.columnSpan
        const blocked = rivals.some((b) => b.column === right)
        expect(right === a.columnCount || blocked).toBe(true)
      }
    }
  })
})
