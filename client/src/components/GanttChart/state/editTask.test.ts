import { describe, expect, it } from 'vitest'
import { officeCalendar } from '../engine/testCalendars.ts'
import { constrained, link, milestone, summary, workTask } from '../engine/testTasks.ts'
import type { GanttTask } from '../engine/types.ts'
import { rename, setDuration } from './commands'
import type { Command } from './commands'
import { editTask, setKind, setMeta, setScheduling } from './editTask'
import { createGanttStore } from './ganttStore'

const DAY = 480
const baseline = { start: '2026-03-02T09:00:00Z', end: '2026-03-02T17:00:00Z' }
const tasks: GanttTask[] = [
  summary('S'),
  workTask('A', DAY, { parentId: 'S', progress: 100, baseline, meta: { note: 'x' }, ...constrained('mustStartOn', '2026-03-03T09:00:00Z') }),
  workTask('B', 2 * DAY),
  milestone('M', { complete: true }),
  summary('Empty'),
]
const setup = () => {
  const store = createGanttStore({ tasks, dependencies: [link('B', 'M')], calendar: officeCalendar(), projectStart: '2026-03-02T09:00:00Z' })
  store.setOptions({ canChange: undefined, readOnly: false, announce: () => undefined, whenSettled: (task) => task(), onChange: () => new Promise(() => undefined) })
  const taskOf = (id: string) => store.getState().run.data.tasks.find((task) => task.id === id)
  const refusal = (command: Command) => {
    const outcome = store.execute(command)
    return outcome.ok ? null : outcome.reason
  }
  return { store, taskOf, refusal }
}

describe('setKind', () => {
  it('turns a finished task into a completed milestone, and keeps dates, baseline and meta', () => {
    const { taskOf, refusal } = setup()
    expect(refusal(setKind('A', 'milestone'))).toBeNull()
    expect(taskOf('A')).toEqual(
      milestone('A', { parentId: 'S', complete: true, baseline, meta: { note: 'x' }, ...constrained('mustStartOn', '2026-03-03T09:00:00Z') }),
    )
  })

  it('turns a milestone into a task of one day, and an empty summary into one too', () => {
    const { taskOf, refusal } = setup()
    expect(refusal(setKind('M', 'task'))).toBeNull()
    expect(taskOf('M')).toEqual(workTask('M', DAY, { progress: 100 }))
    expect(refusal(setKind('Empty', 'task'))).toBeNull()
    expect(taskOf('Empty')).toEqual(workTask('Empty', DAY))
  })

  it('refuses what cannot be', () => {
    const { refusal } = setup()
    expect(refusal(setKind('S', 'task'))).toMatch(/always a summary/)
    expect(refusal(setKind('B', 'summary'))).toMatch(/cannot have dependencies/)
    expect(refusal(setKind('M', 'summary'))).toMatch(/cannot have dependencies/)
    expect(refusal(setKind('gone', 'task'))).toMatch(/does not exist/)
    expect(refusal(setKind('A', 'summary'))).toBeNull()
  })
})

it('setScheduling and setMeta change only that', () => {
  const { taskOf, refusal } = setup()
  expect(refusal(setScheduling('B', { mode: 'manual', start: '2026-03-04T09:00:00Z' }))).toBeNull()
  expect(refusal(setMeta('B', { note: 'y' }))).toBeNull()
  expect(taskOf('B')).toEqual(workTask('B', 2 * DAY, { scheduling: { mode: 'manual', start: '2026-03-04T09:00:00Z' }, meta: { note: 'y' } }))
  expect(refusal(setScheduling('S', { mode: 'auto' }))).toMatch(/come from the tasks in it/)
})

it('editTask is one step, and does nothing when one part is refused', () => {
  const { store, taskOf, refusal } = setup()
  expect(refusal(editTask('B', [rename('B', 'Walls'), setDuration('B', 0)]))).toMatch(/more than 0/)
  expect(taskOf('B')).toBe(tasks[2])
  expect(refusal(editTask('B', [rename('B', 'Walls'), setDuration('B', DAY)]))).toBeNull()
  expect(taskOf('B')).toMatchObject({ name: 'Walls', durationMinutes: DAY })
  expect(store.getState().undo.map(({ label }) => label)).toEqual(['Edit “B”'])
  store.undo()
  expect(taskOf('B')).toEqual(tasks[2])
})
