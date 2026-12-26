import { describe, expect, it } from 'vitest'
import type { DependencyType } from '../engine/types.ts'
import { crossesArea, drawLink, edgesOf, middleOf, routeLink, sideAt, sidesOf, typeBetween } from './linkRouting'
import type { BarSide, LinkEnd, Point } from './linkRouting'
import { createTimeScale } from './timeScale'

const end = (x: number, row: number, side: BarSide): LinkEnd => ({ x, row, side })
const text = (points: readonly Point[]) => points.map(({ x, y }) => `${x},${y}`).join(' ')

it('the ends of the bars and the type stand for each other', () => {
  for (const type of ['FS', 'SS', 'FF', 'SF'] satisfies DependencyType[]) {
    const { from, to } = sidesOf(type)
    expect(typeBetween(from, to)).toBe(type)
  }
  expect(sidesOf('FS')).toEqual({ from: 'end', to: 'start' })
  expect(sidesOf('SF')).toEqual({ from: 'start', to: 'end' })
})

// Rows are 36 high, and the middle of a bar is at 16.
describe('routeLink', () => {
  it('goes straight down where there is room', () => {
    expect(text(routeLink(end(100, 0, 'end'), end(200, 2, 'start')))).toBe('100,16 110,16 110,88 200,88')
  })

  it('goes around both bars when the same ends are linked', () => {
    expect(text(routeLink(end(100, 0, 'start'), end(60, 1, 'start')))).toBe('100,16 50,16 50,52 60,52')
    expect(text(routeLink(end(100, 0, 'end'), end(180, 1, 'end')))).toBe('100,16 190,16 190,52 180,52')
  })

  it('goes back between two rows when the next bar starts too early, downwards and upwards', () => {
    expect(text(routeLink(end(100, 0, 'end'), end(100, 2, 'start')))).toBe('100,16 110,16 110,36 90,36 90,88 100,88')
    expect(text(routeLink(end(100, 3, 'end'), end(40, 1, 'start')))).toBe('100,124 110,124 110,108 30,108 30,52 40,52')
    expect(text(routeLink(end(100, 0, 'start'), end(150, 1, 'end')))).toBe('100,16 90,16 90,36 160,36 160,52 150,52')
  })

  it('always has right angles, and leaves and enters bars from outside', () => {
    const sides: BarSide[] = ['start', 'end']
    for (const fromSide of sides) {
      for (const toSide of sides) {
        for (const x of [0, 85, 95, 100, 105, 115, 400]) {
          for (const row of [0, 1, 3, 9]) {
            const points = routeLink(end(100, 2, fromSide), end(x, row, toSide))
            points.slice(1).forEach((point, index) => {
              const before = points[index]
              expect(point.x === before?.x || point.y === before?.y).toBe(true)
            })
            const [first, second] = points
            const [last, beforeLast] = points.toReversed()
            expect(Math.sign((second?.x ?? 0) - (first?.x ?? 0))).toBe(fromSide === 'end' ? 1 : -1)
            expect(Math.sign((beforeLast?.x ?? 0) - (last?.x ?? 0))).toBe(toSide === 'end' ? 1 : -1)
            expect([first, last]).toEqual([{ x: 100, y: middleOf(2) }, { x, y: middleOf(row) }])
          }
        }
      }
    }
  })
})

it('drawLink ends in an arrow that points at the bar', () => {
  expect(drawLink([{ x: 0, y: 10 }, { x: 50.4, y: 10 }], 'start')).toBe('M0 10L50 10M45 5L50 10L45 15')
  expect(drawLink([{ x: 90, y: 10 }, { x: 50, y: 10 }], 'end')).toBe('M90 10L50 10M55 5L50 10L55 15')
})

it('crossesArea looks at the whole route, not only at its corners', () => {
  const area = { left: 0, right: 100, top: 100, bottom: 200 }
  expect(crossesArea([{ x: 50, y: 0 }, { x: 50, y: 900 }], area)).toBe(true)
  expect(crossesArea([{ x: 150, y: 0 }, { x: 150, y: 900 }], area)).toBe(false)
  // The box around this route covers the area, but the route goes past it.
  expect(crossesArea([{ x: -50, y: 0 }, { x: -50, y: 900 }, { x: 500, y: 900 }], area)).toBe(false)
})

it('edgesOf follows the drawing of bars and milestones', () => {
  const scale = createTimeScale('day', 0, 10 * 86_400_000)
  expect(edgesOf(scale, 'task', { start: 86_400_000, end: 2 * 86_400_000 })).toEqual({ start: 40, end: 80 })
  expect(edgesOf(scale, 'task', { start: 86_400_000, end: 86_400_000 + 60_000 })).toEqual({ start: 40, end: 44 })
  expect(edgesOf(scale, 'milestone', { start: 86_400_000, end: 86_400_000 })).toEqual({ start: 30, end: 50 })
})

it('sideAt takes the nearest end, and nothing far away', () => {
  const edges = { start: 100, end: 200 }
  expect([70, 85, 140, 160, 215, 230].map((x) => sideAt(edges, x))).toEqual([null, 'start', 'start', 'end', 'end', null])
})
