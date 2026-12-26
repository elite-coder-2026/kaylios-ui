import { describe, expect, it } from 'vitest'
import { officeCalendar } from '../engine/testCalendars.ts'
import { link, summary, workTask } from '../engine/testTasks.ts'
import type { Dependency, GanttTask } from '../engine/types.ts'
import type { Command } from './commands'
import { parseSignedDuration } from './durationText'
import { createGanttStore } from './ganttStore'
import { addLink, changeLink, removeLink } from './linkCommands'
import { buildTree, shownRows, visibleRows } from './tree'

const DAY = 480
const tasks: GanttTask[] = [
  summary('S'),
  workTask('A', DAY, { parentId: 'S' }),
  workTask('B', DAY, { parentId: 'S' }),
  workTask('C', DAY),
  workTask('Locked', DAY, { readOnly: true }),
]
const setup = (dependencies: readonly Dependency[] = [link('A', 'B'), link('B', 'C')]) => {
  const store = createGanttStore({ tasks, dependencies, calendar: officeCalendar(), projectStart: '2026-03-02T09:00:00Z' })
  store.setOptions({
    canChange: undefined,
    readOnly: false,
    announce: () => undefined,
    whenSettled: (task) => task(),
    onChange: () => new Promise(() => undefined),
  })
  const links = () => store.getState().run.data.dependencies.map(({ fromId, type, toId, lagMinutes }) => `${fromId} ${type} ${toId} ${lagMinutes}`)
  /** What the preview and the change itself say. They must agree. */
  const refusal = (command: Command): string | null => {
    const preview = store.preview(command)
    const before = links()
    const outcome = store.execute(command)
    expect(preview.ok).toBe(outcome.ok)
    if (outcome.ok || preview.ok) return null
    expect(preview.reason).toBe(outcome.reason)
    expect(links()).toEqual(before)
    return outcome.reason
  }
  return { store, links, refusal }
}

describe('addLink', () => {
  it('adds a link without lag, as one step that can be undone', () => {
    const { store, links, refusal } = setup()
    expect(refusal(addLink({ fromId: 'A', toId: 'C', type: 'SS' }))).toBeNull()
    expect(links()).toEqual(['A FS B 0', 'B FS C 0', 'A SS C 0'])
    store.undo()
    expect(links()).toEqual(['A FS B 0', 'B FS C 0'])
  })

  it.each([
    ['a duplicate', 'A', 'B', '“A” and “B” already have a dependency of this type.'],
    ['a link to itself', 'A', 'A', '“A” cannot depend on itself.'],
    ['a link to a summary', 'C', 'S', '“S” is a summary, and summaries cannot have dependencies.'],
    ['a link from a summary', 'S', 'C', '“S” is a summary, and summaries cannot have dependencies.'],
    ['a circle', 'C', 'A', '“C” already depends on “A”, so this would make a circle.'],
    ['a locked task', 'A', 'Locked', '“Locked” is read-only.'],
    ['a task that is gone', 'A', 'Gone', 'One of the tasks does not exist any more.'],
  ])('refuses %s', (_, fromId, toId, reason) => {
    expect(setup().refusal(addLink({ fromId, toId, type: 'FS' }))).toBe(reason)
  })

  it('allows another type between the same tasks, and a locked task before others', () => {
    const { refusal } = setup()
    expect(refusal(addLink({ fromId: 'A', toId: 'B', type: 'FF' }))).toBeNull()
    expect(refusal(addLink({ fromId: 'Locked', toId: 'C', type: 'FS' }))).toBeNull()
  })
})

describe('changeLink and removeLink', () => {
  it('change type and lag in one step', () => {
    const { store, links, refusal } = setup()
    expect(refusal(changeLink('A-FS-B', 'SF', -DAY))).toBeNull()
    expect(links()).toEqual(['A SF B -480', 'B FS C 0'])
    store.undo()
    expect(links()).toEqual(['A FS B 0', 'B FS C 0'])
  })

  it('refuse a type that is there already, locked tasks and links that are gone', () => {
    const { refusal } = setup([link('A', 'B'), link('A', 'B', 'SS'), link('A', 'Locked')])
    expect(refusal(changeLink('A-FS-B', 'SS', 0))).toMatch(/already have a dependency of this type/)
    expect(refusal(changeLink('A-FS-B', 'FS', DAY))).toBeNull()
    expect(refusal(changeLink('A-FS-Locked', 'FS', DAY))).toBe('“Locked” is read-only.')
    expect(refusal(removeLink('A-FS-Locked'))).toBe('“Locked” is read-only.')
    expect(refusal(removeLink('gone'))).toBe('This dependency does not exist any more.')
    expect(refusal(changeLink('gone', 'FS', 0))).toBe('This dependency does not exist any more.')
  })

  it('delete only the one link', () => {
    const { links, refusal } = setup()
    expect(refusal(removeLink('A-FS-B'))).toBeNull()
    expect(links()).toEqual(['B FS C 0'])
  })
})

it.each([
  ['2d', 960],
  ['+4h', 240],
  ['-1d 4h', -720],
  ['− 30m', -30],
  ['-0.5', -240],
  ['', 0],
  ['0', 0],
  ['-0d', 0],
])('parseSignedDuration reads “%s”', (text, value) => {
  expect(parseSignedDuration(text, DAY)).toEqual({ ok: true, value })
})
it.each(['-', 'soon', '--1d', '2x'])('parseSignedDuration refuses “%s”', (text) => {
  expect(parseSignedDuration(text, DAY).ok).toBe(false)
})

it('shownRows gives tasks in closed summaries the row of the outermost closed one', () => {
  const nested = [summary('S'), summary('T', 'S'), workTask('A', DAY, { parentId: 'T' }), workTask('B', DAY)]
  const rowsWith = (open: string[]) => Object.fromEntries(shownRows(nested, visibleRows(buildTree(nested), new Set(open))))
  expect(rowsWith(['S', 'T'])).toEqual({ S: 0, T: 1, A: 2, B: 3 })
  expect(rowsWith(['S'])).toEqual({ S: 0, T: 1, A: 1, B: 2 })
  expect(rowsWith(['T'])).toEqual({ S: 0, T: 0, A: 0, B: 1 })
})
