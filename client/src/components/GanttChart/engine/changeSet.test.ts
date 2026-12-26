import { describe, expect, it } from 'vitest'
import { createRandom } from '../../EventCalendar/core/testRandom'
import { applyChangeSet, diffData, findMoved, isEqualData, scheduleOf, validateChangeSet } from './changeSet.ts'
import type { ChangeSet } from './changeSet.ts'
import { startSchedule } from './schedule.ts'
import type { Project, ProjectData } from './schedule.ts'
import { officeCalendar } from './testCalendars.ts'
import { inCase } from './testCase.ts'
import { link, summary, workTask } from './testTasks.ts'

const DAY = 480
const project: Project = {
  tasks: [workTask('A', DAY), workTask('B', DAY), summary('S'), workTask('C', DAY, { parentId: 'S' })],
  dependencies: [link('A', 'B'), link('B', 'C')],
  calendar: officeCalendar(),
  projectStart: '2026-03-02T09:00:00Z',
}
const longerA: ProjectData = { ...project, tasks: project.tasks.map((task) => (task.id === 'A' ? workTask('A', 2 * DAY) : task)) }

const fullChange = (after: ProjectData): ChangeSet => ({
  ...diffData<unknown>(project, after),
  moved: findMoved(scheduleOf(startSchedule(project)), scheduleOf(startSchedule({ ...project, ...after }))),
})
const ids = (data: ProjectData): string => data.tasks.map(({ id }) => id).join('')
const apply = (data: ProjectData, changes: ChangeSet): ProjectData => {
  const result = applyChangeSet(data, changes)
  if (!result.ok) throw new Error(result.message)
  return result
}

it('compares data the way JSON would', () => {
  expect(isEqualData({ a: 1, b: undefined }, { a: 1 })).toBe(true)
  expect(isEqualData({ a: [{ b: 1 }] }, { a: [{ b: 2 }] })).toBe(false)
  expect(isEqualData([], {})).toBe(false)
  expect(isEqualData(new Date(0), new Date(0))).toBe(false)
})

describe('a change set', () => {
  it('holds what the user altered and what the scheduler moved', () => {
    const changes = fullChange(longerA)
    expect(changes.tasks).toEqual([{ before: workTask('A', DAY), after: workTask('A', 2 * DAY) }])
    expect(changes.moved.map(({ id }) => id).sort()).toEqual(['A', 'B', 'C', 'S'])
    expect(changes.moved.find(({ id }) => id === 'B')).toEqual({
      id: 'B',
      before: { start: '2026-03-03T09:00:00.000Z', end: '2026-03-03T17:00:00.000Z' },
      after: { start: '2026-03-04T09:00:00.000Z', end: '2026-03-04T17:00:00.000Z' },
    })
  })

  it('survives JSON', () => {
    const changes: ChangeSet = JSON.parse(JSON.stringify(fullChange(longerA)))
    expect(apply(project, changes).tasks).toEqual(longerA.tasks)
  })

  it('moves as few rows as possible', () => {
    const reordered = { ...project, tasks: [project.tasks[3], project.tasks[0], project.tasks[1], project.tasks[2]].flatMap((task) => task ?? []) }
    expect(diffData(project, reordered).order).toEqual([{ id: 'C', beforeId: 'A' }])
  })

  it('takes one project to any other and back', () => {
    const random = createRandom(5)
    for (let round = 0; round < 300; round += 1) {
      inCase(`seed 5, round ${round}`, () => {
        const version = (): ProjectData => {
          const chosen = Array.from({ length: 12 }, (_, index) => ({ id: String(index), key: random(1000) }))
            .filter(() => random(3) > 0)
            .sort((a, b) => a.key - b.key)
          return { tasks: chosen.map(({ id }) => workTask(id, DAY * (1 + random(2)))), dependencies: chosen.slice(1).map(({ id }, index) => link(chosen[index]?.id ?? '', id)) }
        }
        const [before, after] = [version(), version()]
        const there = apply(before, diffData(before, after))
        expect(there.tasks).toEqual(after.tasks)
        expect(new Set(there.dependencies)).toEqual(new Set(after.dependencies))
        expect(apply(after, diffData(after, before)).tasks).toEqual(before.tasks)
      })
    }
  })
})

describe('applyChangeSet', () => {
  it('keeps lists and records that do not change', () => {
    const next = apply(project, diffData(project, longerA))
    expect(next.dependencies).toBe(project.dependencies)
    expect(next.tasks[1]).toBe(project.tasks[1])
  })

  it('does nothing the second time', () => {
    const changes = fullChange({ tasks: project.tasks.slice(1).toReversed(), dependencies: project.dependencies.slice(1) })
    const once = apply(project, changes)
    expect(ids(once)).toBe('CSB')
    expect(apply(once, changes)).toEqual(once)
  })

  it('refuses when somebody else changed the record', () => {
    const other = { ...project, tasks: [workTask('A', 3 * DAY), ...project.tasks.slice(1)] }
    expect(applyChangeSet(other, diffData(project, longerA))).toEqual({ ok: false, message: expect.stringMatching(/"A"/) })
  })

  it('leaves records alone that the chart had to skip', () => {
    const withBad = { ...project, tasks: [...project.tasks, workTask('bad', -1), workTask('P', DAY, { progress: 400 })] }
    const corrected = { ...workTask('P', DAY), progress: 100 }
    const changes: ChangeSet = { tasks: [{ before: corrected, after: { ...corrected, progress: 50 } }], dependencies: [], moved: [], order: [] }
    const next = apply(withBad, changes)
    expect(ids(next)).toBe('ABSCbadP')
    expect(next.tasks.at(-1)).toMatchObject({ progress: 50 })
  })
})

describe('validateChangeSet', () => {
  it('returns the new project and its schedule', () => {
    const result = validateChangeSet(project, fullChange(longerA))
    expect(result.ok && result.data.tasks).toEqual(longerA.tasks)
    expect(result.ok && result.schedule.tasks.size).toBe(4)
  })

  it.each<[string, ProjectData, RegExp]>([
    ['a dependency to a missing task', { ...project, dependencies: [...project.dependencies, link('A', 'gone')] }, /not valid/],
    ['a summary with a dependency', { ...project, dependencies: [...project.dependencies, link('A', 'S')] }, /summaries/],
    ['a cycle', { ...project, dependencies: [...project.dependencies, link('C', 'A')] }, /cycle/],
  ])('refuses %s', (_name, after, message) => {
    expect(validateChangeSet(project, fullChange(after))).toEqual({ ok: false, message: expect.stringMatching(message) })
  })

  it('refuses dates that do not follow from the change', () => {
    const changes = fullChange(longerA)
    expect(validateChangeSet(project, { ...changes, moved: changes.moved.slice(1) })).toMatchObject({ ok: false })
    expect(validateChangeSet(project, { ...changes, moved: changes.moved.toReversed() })).toMatchObject({ ok: true })
  })
})
