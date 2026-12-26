import { describe, expect, it } from 'vitest'
import { link, summary, workTask } from '../engine/testTasks.ts'
import { formatDuration, parseDuration } from './durationText'
import { formatPredecessors, parsePredecessors } from './predecessors'
import { buildTree, visibleRows } from './tree'

const DAY = 480

describe('durations', () => {
  it.each([
    ['2d', 960],
    ['1.5d', 720],
    ['4h', 240],
    ['90m', 90],
    ['90 min', 90],
    ['1D 4H 30M', 750],
    ['3', 1440],
  ])('reads "%s"', (text, minutes) => expect(parseDuration(text, DAY)).toEqual({ ok: true, value: minutes }))

  it.each(['', 'soon', '2 weeks', '4h later', '-2d', '0d', '2dd'])('refuses "%s"', (text) =>
    expect(parseDuration(text, DAY).ok).toBe(false),
  )

  it.each([
    [960, '2d'],
    [750, '1d 4h 30m'],
    [5, '5m'],
    [0, '0d'],
  ])('writes %i minutes, and reads it back', (minutes, text) => {
    expect(formatDuration(minutes, DAY)).toBe(text)
    if (minutes > 0) expect(parseDuration(text, DAY)).toEqual({ ok: true, value: minutes })
  })
})

describe('predecessors', () => {
  // Row 1 is S, 2 is A inside it, 3 is B and 4 is C.
  const tree = buildTree([workTask('A', DAY, { parentId: 'S' }), summary('S'), workTask('B', DAY), workTask('C', DAY)])

  it('reads row numbers, types and lag', () => {
    expect(parsePredecessors('2FS+2d, 3ss; 4 FF - 90m, 2sf+1.5h, 3', tree, DAY)).toEqual({
      ok: true,
      value: [
        { fromId: 'A', type: 'FS', lagMinutes: 960 },
        { fromId: 'B', type: 'SS', lagMinutes: 0 },
        { fromId: 'C', type: 'FF', lagMinutes: -90 },
        { fromId: 'A', type: 'SF', lagMinutes: 90 },
        { fromId: 'B', type: 'FS', lagMinutes: 0 },
      ],
    })
    expect(parsePredecessors(' ', tree, DAY)).toEqual({ ok: true, value: [] })
  })

  it.each([
    ['2XX', /“2XX” is not a row number/],
    ['2FS+', /“2FS\+” is not/],
    ['3, B', /“B” is not/],
    ['9', /no row 9/],
    ['0', /no row 0/],
  ])('says what is wrong with "%s"', (text, message) =>
    expect(parsePredecessors(text, tree, DAY)).toEqual({ ok: false, message: expect.stringMatching(message) }),
  )

  it('writes them in the order of the rows', () => {
    const links = [link('C', 'X', 'SS'), link('A', 'X', 'FS', 960), link('B', 'X', 'FF', -90), link('B', 'X', 'SF', 120)]
    expect(formatPredecessors(links, tree, DAY)).toBe('2FS+2d, 3FF-90m, 3SF+2h, 4SS')
  })
})

describe('tree', () => {
  const tree = buildTree([summary('S'), summary('T', 'S'), workTask('A', DAY, { parentId: 'T' }), workTask('B', DAY)])
  const names = (expanded: Set<string> | null) => visibleRows(tree, expanded).map(({ task, number }) => `${number}${task.id}`)

  it('describes every row', () => {
    expect(tree.rows.map(({ level, position, siblingCount }) => [level, position, siblingCount])).toEqual([[1, 1, 2], [2, 1, 1], [3, 1, 1], [1, 2, 2]])
  })

  it('hides what is in closed summaries, and keeps the row numbers', () => {
    expect(names(null)).toEqual(['1S', '2T', '3A', '4B'])
    expect(names(new Set(['S']))).toEqual(['1S', '2T', '4B'])
    expect(names(new Set(['T']))).toEqual(['1S', '4B'])
  })
})
