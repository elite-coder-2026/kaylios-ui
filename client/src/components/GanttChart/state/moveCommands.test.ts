import { describe, expect, it } from 'vitest'
import { scheduleOf } from '../engine/changeSet.ts'
import { startSchedule } from '../engine/schedule.ts'
import { at, officeCalendar } from '../engine/testCalendars.ts'
import { constrained, link, manual, milestone, summary, workTask } from '../engine/testTasks.ts'
import type { Dependency, GanttTask } from '../engine/types.ts'
import { setDuration } from './commands'
import type { Command, CommandResult } from './commands'
import { inOrder, moveTo } from './moveCommands'

const DAY = 480
const setup = (tasks: readonly GanttTask[], dependencies: readonly Dependency[] = []) => {
  const base = { dependencies, calendar: officeCalendar(), projectStart: '2026-03-02T09:00:00Z' }
  const reschedule = (next: readonly GanttTask[]) => scheduleOf(startSchedule({ ...base, tasks: next }))
  const { calendar } = startSchedule({ ...base, tasks })
  const run = (command: Command): CommandResult =>
    command({
      tasks,
      dependencies,
      schedule: reschedule(tasks),
      calendar: calendar.ok ? calendar.calendar : null,
      createId: () => 'new',
      reschedule,
    })
  /** The starts after a command, or the reason why it was refused. */
  const starts = (command: Command): string => {
    const result = run(command)
    if (!result.ok) return result.reason
    const schedule = reschedule(result.tasks)
    return result.tasks
      .filter(({ kind }) => kind !== 'summary')
      .map(({ id }) => `${id} ${new Date(schedule?.tasks.get(id)?.start ?? 0).toISOString().slice(5, 16)}`)
      .join(', ')
  }
  const taskAfter = (command: Command, id: string) => {
    const result = run(command)
    return result.ok ? result.tasks.find((task) => task.id === id) : undefined
  }
  const notes = (command: Command) => {
    const result = run(command)
    return result.ok ? result.notes : [result.reason]
  }
  return { run, starts, taskAfter, notes }
}
const MON = at('2026-03-02T09:00:00Z')
const TUE = at('2026-03-03T09:00:00Z')
const WED = at('2026-03-04T09:00:00Z')
const THU = at('2026-03-05T09:00:00Z')

describe('moveTo with one task', () => {
  it('sets the earliest start and says so', () => {
    const { taskAfter, notes } = setup([workTask('A', DAY)])
    const scheduling = taskAfter(moveTo('A', WED), 'A')
    expect(scheduling).toMatchObject({ scheduling: { mode: 'auto', constraint: { type: 'startNoEarlierThan' } } })
    expect(notes(moveTo('A', WED))).toEqual(['It will start no earlier than this date.'])
  })

  it('keeps the rule of a task that must start on a date', () => {
    const { taskAfter, notes, starts } = setup([workTask('A', DAY, constrained('mustStartOn', '2026-03-03T09:00:00Z'))])
    expect(taskAfter(moveTo('A', THU), 'A')).toMatchObject({ scheduling: { constraint: { type: 'mustStartOn' } } })
    expect(starts(moveTo('A', THU))).toBe('A 03-05T09:00')
    expect(notes(moveTo('A', THU))).toEqual(['It must start on this date.'])
  })

  it('keeps a manual task manual', () => {
    const { taskAfter, starts, notes } = setup([workTask('A', DAY, manual('2026-03-02T09:00:00Z'))])
    expect(taskAfter(moveTo('A', THU), 'A')).toMatchObject({ scheduling: { mode: 'manual' } })
    expect(starts(moveTo('A', THU))).toBe('A 03-05T09:00')
    expect(notes(moveTo('A', THU))).toEqual([])
  })

  it('refuses a task with a deadline', () => {
    const { starts } = setup([workTask('A', DAY, constrained('finishNoLaterThan', '2026-03-06T17:00:00Z'))])
    expect(starts(moveTo('A', TUE))).toMatch(/“A” has a deadline/)
  })

  it('stops where a dependency lets it, and names the task that holds it back', () => {
    const { run, notes, starts } = setup([workTask('A', 2 * DAY), workTask('B', DAY)], [link('A', 'B')])
    expect(starts(moveTo('B', TUE))).toBe('A 03-02T09:00, B 03-04T09:00')
    expect(notes(moveTo('B', TUE))?.[0]).toBe('Held back by its dependency on “A”.')
    // It was there already, so it gets no constraint that nobody asked for.
    const result = run(moveTo('B', TUE))
    expect(result.ok && result.tasks[1]).toEqual(workTask('B', DAY))
  })

  it('stops at the start of the project', () => {
    const { starts, notes } = setup([workTask('A', DAY, constrained('startNoEarlierThan', '2026-03-04T09:00:00Z'))])
    const early = moveTo('A', at('2026-02-25T09:00:00Z'))
    expect(starts(early)).toBe('A 03-02T09:00')
    expect(notes(early)?.[0]).toBe('It cannot start before the project does.')
  })

  it('refuses a task that is gone', () => {
    expect(setup([]).starts(moveTo('A', TUE))).toBe('This task does not exist any more.')
  })
})

describe('moveTo with a summary', () => {
  it('moves everything in it by the same working time, also over a weekend', () => {
    const { starts } = setup([
      summary('S'),
      workTask('A', DAY, { parentId: 'S' }),
      workTask('B', DAY, { parentId: 'S', ...constrained('startNoEarlierThan', '2026-03-05T09:00:00Z') }),
      workTask('Out', DAY),
    ])
    // Three working days: Monday to Thursday, and Thursday to Tuesday.
    expect(starts(moveTo('S', THU))).toBe('A 03-05T09:00, B 03-10T09:00, Out 03-02T09:00')
  })

  it('leaves tasks that follow others without a date of their own', () => {
    const { taskAfter, starts } = setup(
      [summary('S'), workTask('A', DAY, { parentId: 'S' }), workTask('B', DAY, { parentId: 'S' })],
      [link('A', 'B')],
    )
    expect(starts(moveTo('S', TUE))).toBe('A 03-03T09:00, B 03-04T09:00')
    expect(taskAfter(moveTo('S', TUE), 'B')).toEqual(workTask('B', DAY, { parentId: 'S' }))
  })

  it('reaches tasks and milestones in summaries inside it', () => {
    const { starts } = setup(
      [summary('S'), summary('T', 'S'), workTask('A', DAY, { parentId: 'T' }), milestone('M', { parentId: 'T' })],
      [link('A', 'M')],
    )
    expect(starts(moveTo('S', TUE))).toBe('A 03-03T09:00, M 03-03T17:00')
  })

  it('leaves locked tasks where they are', () => {
    const { starts } = setup([
      summary('S'),
      workTask('A', DAY, { parentId: 'S' }),
      workTask('Locked', DAY, { parentId: 'S', readOnly: true }),
    ])
    expect(starts(moveTo('S', WED))).toBe('A 03-04T09:00, Locked 03-02T09:00')
  })

  it('stops as a whole when one task cannot go further back', () => {
    const { starts, notes } = setup(
      [
        workTask('First', DAY),
        summary('S'),
        workTask('A', DAY, { parentId: 'S', ...constrained('startNoEarlierThan', '2026-03-05T09:00:00Z') }),
        workTask('B', DAY, { parentId: 'S', ...constrained('startNoEarlierThan', '2026-03-06T09:00:00Z') }),
      ],
      [link('First', 'A')],
    )
    // A can go back two days, to Tuesday. B goes the same two days, not three.
    expect(starts(moveTo('S', MON))).toBe('First 03-02T09:00, A 03-03T09:00, B 03-04T09:00')
    expect(notes(moveTo('S', MON))).toEqual(['“A”: Held back by its dependency on “First”.'])
  })

  it('keeps manual tasks and fixed starts in step', () => {
    const { starts, taskAfter } = setup([
      summary('S'),
      workTask('A', DAY, { parentId: 'S', ...manual('2026-03-02T09:00:00Z') }),
      workTask('B', DAY, { parentId: 'S', ...constrained('mustStartOn', '2026-03-03T09:00:00Z') }),
    ])
    expect(starts(moveTo('S', TUE))).toBe('A 03-03T09:00, B 03-04T09:00')
    expect(taskAfter(moveTo('S', TUE), 'B')).toMatchObject({ scheduling: { constraint: { type: 'mustStartOn' } } })
  })

  it('refuses when a task in it has a deadline, when all are locked, and when it is empty', () => {
    const deadline = constrained('finishNoLaterThan', '2026-03-20T17:00:00Z')
    expect(setup([summary('S'), workTask('A', DAY, { parentId: 'S', ...deadline })]).starts(moveTo('S', TUE))).toMatch(/“A” in “S” has a deadline/)
    expect(setup([summary('S'), workTask('A', DAY, { parentId: 'S', readOnly: true })]).starts(moveTo('S', TUE))).toMatch(/read-only/)
    expect(setup([summary('S')]).starts(moveTo('S', TUE))).toMatch(/no tasks in it/)
  })
})

it('inOrder makes one action of a move and a new duration', () => {
  const { starts, run } = setup([workTask('A', DAY), workTask('B', DAY)], [link('A', 'B')])
  const both = inOrder(moveTo('A', TUE), setDuration('A', 2 * DAY))
  expect(starts(both)).toBe('A 03-03T09:00, B 03-05T09:00')
  expect(run(both)).toMatchObject({ ok: true, label: 'Move “A”' })
  expect(run(inOrder(moveTo('A', TUE), setDuration('A', 0)))).toMatchObject({ ok: false })
})
