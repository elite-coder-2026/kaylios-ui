import { describe, expect, it } from 'vitest'
import { constrained, link, manual, milestone, summary, workTask } from './testTasks.ts'
import { validateProject } from './validateProject.ts'

const parents = (tasks: ReturnType<typeof validateProject>['tasks']): Record<string, string | null> =>
  Object.fromEntries(tasks.map(({ id, parentId }) => [id, parentId]))

describe('tasks', () => {
  it('accepts good data without copying it', () => {
    const tasks = [summary('S'), workTask('A', 60, { parentId: 'S' }), milestone('M')]
    const dependencies = [link('A', 'M')]
    const checked = validateProject(tasks, dependencies)
    expect(checked.problems).toEqual([])
    checked.tasks.forEach((task, index) => expect(task).toBe(tasks[index]))
    expect(checked.dependencies).toEqual(dependencies)
  })

  it('keeps the first of two tasks with the same ID', () => {
    const { tasks, problems } = validateProject([workTask('A', 60), workTask('A', 90)], [])
    expect(tasks).toEqual([workTask('A', 60)])
    expect(problems).toMatchObject([{ record: 'task', id: 'A', message: expect.stringMatching(/already has this ID/) }])
  })

  it.each([
    ['no duration', workTask('A', 0)],
    ['a negative duration', workTask('A', -5)],
    ['a duration that is not a number', workTask('A', Number.NaN)],
    ['a manual start without an offset', workTask('A', 60, manual('2026-03-02T09:00'))],
    ['a constraint that is not a date', milestone('A', constrained('mustStartOn', 'Monday'))],
    ['a date outside the supported years', workTask('A', 60, manual('2300-01-01T09:00:00Z'))],
  ])('skips a task with %s', (_name, task) => {
    const { tasks, problems } = validateProject([task, workTask('B', 60)], [link('A', 'B')])
    expect(tasks.map(({ id }) => id)).toEqual(['B'])
    expect(problems.map(({ record }) => record)).toEqual(['task', 'dependency'])
  })

  it('keeps a task with bad progress or a bad baseline', () => {
    const { tasks, problems } = validateProject(
      [
        workTask('A', 60, { progress: 140 }),
        workTask('B', 60, { progress: Number.NaN }),
        workTask('C', 60, { baseline: { start: 'x', end: 'y' } }),
      ],
      [],
    )
    expect(tasks).toMatchObject([{ progress: 100 }, { progress: 0 }, { baseline: undefined }])
    expect(problems).toHaveLength(3)
  })
})

describe('parents', () => {
  it('moves tasks without a usable parent to the top level', () => {
    const { tasks, problems } = validateProject(
      [workTask('A', 60, { parentId: 'gone' }), workTask('B', 60, { parentId: 'A' }), summary('S'), summary('T', 'S')],
      [],
    )
    expect(parents(tasks)).toEqual({ A: null, B: null, S: null, T: 'S' })
    expect(problems.map(({ id }) => id)).toEqual(['A', 'B'])
  })

  it('opens a parent cycle at one place and keeps everything below it', () => {
    const { tasks, problems } = validateProject(
      [workTask('leaf', 60, { parentId: 'X' }), summary('X', 'Y'), summary('Y', 'Z'), summary('Z', 'X'), summary('self', 'self')],
      [],
    )
    expect(parents(tasks)).toEqual({ leaf: 'X', X: null, Y: 'Z', Z: 'X', self: null })
    expect(problems.map(({ id }) => id)).toEqual(['X', 'self'])
  })
})

describe('dependencies', () => {
  const tasks = [workTask('A', 60), workTask('B', 60), summary('S')]

  it.each([
    ['a missing task', link('A', 'gone'), /does not exist/],
    ['a summary', link('S', 'B'), /summaries cannot/],
    ['the task itself', link('A', 'A'), /to itself/],
    ['a lag that is not a number', link('A', 'B', 'SS', Number.NaN), /lag/],
    ['the same connection', { ...link('A', 'B'), id: 'other' }, /repeats/],
    ['the same ID', { ...link('B', 'A'), id: 'A-FS-B' }, /already has this ID/],
  ])('skips a dependency with %s', (_name, bad, message) => {
    const { dependencies, problems } = validateProject(tasks, [link('A', 'B'), bad])
    expect(dependencies).toEqual([link('A', 'B')])
    expect(problems).toMatchObject([{ record: 'dependency', id: bad.id, message: expect.stringMatching(message) }])
  })

  it('allows two types between the same tasks', () => {
    expect(validateProject(tasks, [link('A', 'B', 'SS'), link('A', 'B', 'FF')]).problems).toEqual([])
  })
})
