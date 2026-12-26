import { beforeEach, describe, expect, it, vi } from 'vitest'
import { applyChangeSet, scheduleOf } from '../engine/changeSet.ts'
import type { ChangeSet } from '../engine/changeSet.ts'
import { scheduleProject } from '../engine/schedule.ts'
import type { Project } from '../engine/schedule.ts'
import { at, officeCalendar } from '../engine/testCalendars.ts'
import { link, summary, workTask } from '../engine/testTasks.ts'
import type { TaskId } from '../engine/types.ts'
import { addTask, deleteTasks, indent, rename, setDuration, setPredecessors, setProgress } from './commands'
import type { Command } from './commands'
import { createGanttStore } from './ganttStore'
import type { GanttStore, StoreOptions } from './ganttStore'

const DAY = 480
const start: Project = {
  tasks: [workTask('A', DAY), workTask('B', DAY), workTask('C', DAY)],
  dependencies: [link('A', 'B')],
  calendar: officeCalendar(),
  projectStart: '2026-03-02T09:00:00Z',
}

interface Save {
  changes: ChangeSet
  succeed: () => Promise<void>
  fail: (message?: string) => Promise<void>
}

/** An application whose saves end when the test says so. */
const setup = (project = start, options: Partial<StoreOptions> = {}) => {
  const store = createGanttStore(project)
  const saves: Save[] = []
  const announce = vi.fn<(message: string) => void>()
  let saved = project
  const flush = async (): Promise<void> => {
    for (let turn = 0; turn < 5; turn += 1) await Promise.resolve()
  }
  store.setOptions({
    canChange: undefined,
    readOnly: false,
    announce,
    whenSettled: (task) => task(),
    onChange: (changes) =>
      new Promise((resolve, reject) => {
        saves.push({
          changes,
          succeed: async () => {
            const applied = applyChangeSet(saved, changes)
            if (!applied.ok) throw new Error(applied.message)
            saved = { ...saved, tasks: applied.tasks, dependencies: applied.dependencies }
            store.receive(saved)
            resolve()
            await flush()
          },
          fail: async (message = '') => {
            reject(new Error(message))
            await flush()
          },
        })
      }),
    ...options,
  })
  return { store, saves, announce, save: (index: number) => saves[index] ?? expect.unreachable(), receive: (next: Project) => {
    saved = next
    store.receive(next)
  } }
}

const run = (store: GanttStore, ...commands: Command[]): void => {
  for (const command of commands) expect(store.execute(command)).toMatchObject({ ok: true })
}
/** Names and days, such as `A1 B2`. */
const show = (store: GanttStore): string =>
  store
    .getState()
    .run.data.tasks.map((task) => `${task.name}${task.kind === 'task' ? task.durationMinutes / DAY : '*'}`)
    .join(' ')
const labels = (steps: readonly { label: string }[]): string[] => steps.map(({ label }) => label)
const notices = (store: GanttStore): string[] => store.getState().notices.map(({ text }) => text)
const lastChanged = (id: TaskId) => rename(id, `${id}!`)

const checkSchedule = (store: GanttStore): void => {
  const { run: current } = store.getState()
  expect(current.result).toEqual(scheduleProject(current.project))
}

let app = setup()
beforeEach(() => {
  app = setup()
})

describe('editing', () => {
  it('shows a change at once, and sends it with what the scheduler moved', () => {
    run(app.store, setDuration('A', 2 * DAY))
    expect(show(app.store)).toBe('A2 B1 C1')
    expect(app.saves).toHaveLength(1)
    expect(app.save(0).changes.moved.map(({ id }) => id)).toEqual(['A', 'B'])
    expect(app.announce).toHaveBeenLastCalledWith('Change the duration of “A”. 1 other task moved.')
  })

  it('does not send a change that changes nothing', () => {
    run(app.store, rename('A', 'A'))
    expect(app.saves).toHaveLength(0)
    expect(app.store.getState().undo).toHaveLength(0)
  })

  it('refuses changes when it is read-only, locked or not allowed', () => {
    const readOnly = setup(start, { readOnly: true })
    expect(readOnly.store.execute(lastChanged('A'))).toMatchObject({ ok: false, reason: expect.stringMatching(/chart is read-only/) })
    const noCallback = setup(start, { onChange: undefined })
    expect(noCallback.store.canEdit()).toBe(false)
    const locked = setup({ ...start, tasks: [workTask('A', DAY, { readOnly: true }), workTask('B', DAY), workTask('C', DAY)] })
    expect(locked.store.execute(lastChanged('A'))).toMatchObject({ ok: false, reason: '“A” is read-only.' })
    expect(locked.store.execute(setPredecessors('A', [{ fromId: 'C', type: 'FS', lagMinutes: 0 }])).ok).toBe(false)
    const strict = setup(start, { canChange: ({ moved }) => moved.length === 0 || 'The dates are final.' })
    expect(strict.store.execute(setDuration('A', 60))).toEqual({ ok: false, reason: 'The dates are final.' })
    expect(strict.store.execute(lastChanged('A')).ok).toBe(true)
    expect(strict.saves).toHaveLength(1)
  })

  it('refuses a change that leaves the supported years', () => {
    expect(app.store.execute(setDuration('A', 1e9))).toMatchObject({ ok: false, reason: expect.stringMatching(/“A” would be too far/) })
    expect(show(app.store)).toBe('A1 B1 C1')
  })
})

describe('undo', () => {
  it('takes back one action with all of its effects', () => {
    const original = scheduleOf(app.store.getState().run)
    run(app.store, setDuration('A', 3 * DAY), deleteTasks(new Set(['A', 'C'])))
    expect(show(app.store)).toBe('B1')
    app.store.undo()
    expect(show(app.store)).toBe('A3 B1 C1')
    expect(app.store.getState().run.data.dependencies).toEqual(start.dependencies)
    app.store.undo()
    expect(scheduleOf(app.store.getState().run)).toEqual(original)
    expect(app.announce).toHaveBeenLastCalledWith('Undone: Change the duration of “A”. 1 other task moved.')
    expect(app.store.undo()).toEqual({ ok: false, reason: 'There is nothing to undo.' })
    app.store.redo()
    app.store.redo()
    expect(show(app.store)).toBe('B1')
    checkSchedule(app.store)
  })

  it('treats indenting several tasks as one step', () => {
    run(app.store, setPredecessors('B', []), indent(new Set(['B', 'C'])))
    expect(show(app.store)).toBe('A* B1 C1')
    app.store.undo()
    expect(app.store.getState().run.data.tasks).toEqual(start.tasks)
  })

  it('forgets what could be redone after a new change', () => {
    run(app.store, lastChanged('A'))
    app.store.undo()
    run(app.store, lastChanged('B'))
    expect(app.store.getState().redo).toEqual([])
  })

  it('is saved like any other change', async () => {
    run(app.store, setDuration('A', 2 * DAY))
    app.store.undo()
    await app.save(0).succeed()
    expect(show(app.store)).toBe('A1 B1 C1')
    await app.save(1).succeed()
    expect(app.save(1).changes.moved.map(({ id }) => id)).toEqual(['A', 'B'])
    expect(app.store.getState()).toMatchObject({ pending: [], notices: [] })
    expect(show(app.store)).toBe('A1 B1 C1')
  })

  it('comes back when the undo cannot be saved', async () => {
    run(app.store, lastChanged('A'), lastChanged('B'))
    await app.save(0).succeed()
    await app.save(1).succeed()
    app.store.undo()
    await app.save(2).fail()
    expect(show(app.store)).toBe('A!1 B!1 C1')
    expect(labels(app.store.getState().undo)).toEqual(['Rename “A”', 'Rename “B”'])
    expect(app.store.getState().redo).toEqual([])
    expect(notices(app.store)).toEqual(['This could not be saved and was undone: Undo: Rename “B”.'])
  })
})

describe('saving', () => {
  it('sends one change at a time, in order', async () => {
    run(app.store, lastChanged('A'), lastChanged('B'), lastChanged('C'))
    expect(app.saves).toHaveLength(1)
    await app.save(0).succeed()
    expect(app.saves).toHaveLength(2)
    await app.save(1).succeed()
    await app.save(2).succeed()
    expect(app.saves.flatMap(({ changes }) => changes.tasks.map(({ after }) => after?.name))).toEqual(['A!', 'B!', 'C!'])
    expect(app.store.getState().pending).toEqual([])
    expect(show(app.store)).toBe('A!1 B!1 C!1')
    expect(app.store.getState().undo).toHaveLength(3)
  })

  it('takes back a failed change with the ones that need it, and keeps the others', async () => {
    run(app.store, setDuration('A', 2 * DAY), rename('B', 'Bee'), setProgress('A', 50), setDuration('C', 3 * DAY))
    await app.save(0).fail('The server is down.')
    expect(show(app.store)).toBe('A1 Bee1 C3')
    checkSchedule(app.store)
    expect(notices(app.store)).toEqual([
      'This could not be saved and was undone: Change the duration of “A”. The server is down. These changes needed it and were undone too: Change the progress of “A”.',
    ])
    expect(app.announce).toHaveBeenLastCalledWith(notices(app.store)[0])
    expect(labels(app.store.getState().undo)).toEqual(['Rename “B”', 'Change the duration of “C”'])
    await app.save(1).succeed()
    await app.save(2).succeed()
    expect(app.saves).toHaveLength(3)
    expect(show(app.store)).toBe('A1 Bee1 C3')
  })

  it('takes back everything that was done with a task that could not be added', async () => {
    const outcome = app.store.execute(addTask('C', 'below'))
    const id = outcome.ok ? (outcome.focusId ?? '') : ''
    run(app.store, setPredecessors('C', [{ fromId: id, type: 'FS', lagMinutes: 0 }]), lastChanged('A'))
    await app.save(0).fail()
    expect(show(app.store)).toBe('A!1 B1 C1')
    expect(app.store.getState().run.data.dependencies).toEqual(start.dependencies)
  })

  it('takes back a link that is only possible because another one was deleted', async () => {
    run(app.store, setPredecessors('B', []), setPredecessors('A', [{ fromId: 'B', type: 'FS', lagMinutes: 0 }]))
    await app.save(0).fail()
    expect(app.store.getState().run.data.dependencies).toEqual(start.dependencies)
    expect(app.store.getState().run.result.ok).toBe(true)
    expect(app.store.getState().pending).toEqual([])
    expect(notices(app.store)[0]).toMatch(/needed it and were undone too: Change the predecessors of “A”/)
  })

  it('handles an onChange that throws at once', async () => {
    const { store } = setup(start, {
      onChange: () => {
        throw new Error('Broken.')
      },
    })
    store.execute(lastChanged('A'))
    await vi.waitFor(() => expect(notices(store)[0]).toMatch(/Broken\./))
    expect(show(store)).toBe('A1 B1 C1')
  })

  it('lets a notice be dismissed, and replaces refusals', () => {
    app.store.refuse('No.')
    app.store.refuse('Still no.')
    expect(notices(app.store)).toEqual(['Still no.'])
    app.store.dismiss(app.store.getState().notices[0]?.id ?? 0)
    expect(notices(app.store)).toEqual([])
  })
})

describe('new data from the application', () => {
  it('keeps unsaved changes on top', () => {
    run(app.store, setDuration('A', 2 * DAY), lastChanged('B'))
    app.receive({ ...start, tasks: [...start.tasks, workTask('D', DAY)] })
    expect(show(app.store)).toBe('A2 B!1 C1 D1')
    checkSchedule(app.store)
  })

  it('drops undo steps that no longer apply, and keeps the rest', async () => {
    run(app.store, lastChanged('A'), lastChanged('B'), lastChanged('C'))
    for (const index of [0, 1, 2]) await app.save(index).succeed()
    app.store.undo()
    await app.save(3).succeed()
    const { tasks } = app.store.getState().run.data
    app.receive({ ...start, tasks: tasks.map((task) => (task.id === 'B' ? { ...task, name: 'Other' } : task)) })
    expect(labels(app.store.getState().undo)).toEqual(['Rename “A”'])
    expect(labels(app.store.getState().redo)).toEqual(['Rename “C”'])
    app.receive({ ...start, tasks: [summary('S')], dependencies: [] })
    expect(app.store.getState()).toMatchObject({ undo: [], redo: [] })
  })

  it('takes back a waiting change that no longer fits, and says so', () => {
    run(app.store, lastChanged('C'), lastChanged('A'))
    app.receive({ ...start, tasks: start.tasks.slice(1), dependencies: [] })
    expect(show(app.store)).toBe('B1 C!1')
    expect(notices(app.store)).toEqual(['The project was changed by someone else. This was undone: Rename “A”.'])
    expect(app.store.getState().pending).toHaveLength(1)
  })

  it('does nothing when the data is the same', () => {
    const listener = vi.fn<() => void>()
    app.store.subscribe(listener)
    app.store.receive({ ...start })
    expect(listener).not.toHaveBeenCalled()
  })

  it('schedules again when the calendar or the project start changes', () => {
    const startOfB = () => scheduleOf(app.store.getState().run)?.tasks.get('B')?.start
    expect(startOfB()).toBe(at('2026-03-03T09:00:00Z'))
    app.receive({ ...start, projectStart: '2026-06-01T09:00:00Z' })
    expect(startOfB()).toBe(at('2026-06-02T09:00:00Z'))
    checkSchedule(app.store)
    // The project starts on Monday at 14:30 in Kolkata, so A ends on Tuesday at 14:30.
    app.receive({ ...start, calendar: officeCalendar({ timeZone: 'Asia/Kolkata' }) })
    expect(startOfB()).toBe(at('2026-03-03T14:30:00+05:30'))
    checkSchedule(app.store)
  })
})
