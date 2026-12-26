import { describe, expect, it } from 'vitest'
import { scheduleOf } from '../engine/changeSet.ts'
import { startSchedule } from '../engine/schedule.ts'
import type { ProjectData } from '../engine/schedule.ts'
import { at, officeCalendar } from '../engine/testCalendars.ts'
import { constrained, link, manual, milestone, summary, workTask } from '../engine/testTasks.ts'
import type { Dependency, GanttTask } from '../engine/types.ts'
import {
  addTask,
  deleteTasks,
  duplicate,
  indent,
  moveRows,
  outdent,
  rename,
  setAssignees,
  setComplete,
  setDuration,
  setEnd,
  setPredecessors,
  setProgress,
  setStart,
  shiftRows,
} from './commands'
import type { Command, CommandResult } from './commands'
import { buildTree } from './tree'

const DAY = 480
const run = (command: Command, tasks: readonly GanttTask[], dependencies: readonly Dependency[] = []): CommandResult => {
  const started = startSchedule({ tasks, dependencies, calendar: officeCalendar(), projectStart: '2026-03-02T09:00:00Z' })
  let next = 0
  return command({
    tasks,
    dependencies,
    schedule: scheduleOf(started),
    calendar: started.calendar.ok ? started.calendar.calendar : null,
    createId: () => `new${(next += 1)}`,
    reschedule: (changed) => scheduleOf(startSchedule({ ...started.project, tasks: changed })),
  })
}
/** The tree on one line: `S(AB)C`. */
const draw = ({ tasks }: ProjectData): string => {
  const { childrenOf } = buildTree(tasks)
  const show = (parentId: string | null): string =>
    (childrenOf.get(parentId) ?? []).map(({ id }) => (childrenOf.has(id) ? `${id}(${show(id)})` : id)).join('')
  return show(null)
}
const tree = (command: Command, tasks: readonly GanttTask[], dependencies?: Dependency[]): string => {
  const result = run(command, tasks, dependencies)
  return result.ok ? draw(result) : `refused: ${result.reason}`
}
const task = (id: string, parentId: string | null = null): GanttTask => workTask(id, DAY, { parentId })
const ids = (...list: string[]): Set<string> => new Set(list)

// S holds A and B, then come C and D.
const tasks = [summary('S'), task('A', 'S'), task('B', 'S'), task('C'), task('D')]

describe('indent and outdent', () => {
  it('puts a task at the end of the summary above it', () => {
    expect(tree(indent(ids('C')), tasks)).toBe('S(ABC)D')
    expect(tree(indent(ids('C', 'D')), tasks)).toBe('S(ABCD)')
  })

  it('turns the task above into a summary', () => {
    const result = run(indent(ids('D')), tasks)
    expect(result.ok && draw(result)).toBe('S(AB)C(D)')
    expect(result.ok && result.tasks.find(({ id }) => id === 'C')).toEqual(summary('C'))
    expect(result.ok && result.expandId).toBe('C')
  })

  it('explains why it cannot', () => {
    expect(tree(indent(ids('S')), tasks)).toMatch(/no task above it/)
    expect(tree(indent(ids('D')), tasks, [link('A', 'C')])).toMatch(/summaries cannot have dependencies/)
    expect(tree(outdent(ids('C')), tasks)).toMatch(/already at the top level/)
  })

  it('puts outdented tasks after their parent, in the same order', () => {
    expect(tree(outdent(ids('A', 'B')), tasks)).toBe('SABCD')
    expect(tree(outdent(ids('A')), tasks)).toBe('S(B)ACD')
  })

  it('works when children come before their parent in the list', () => {
    expect(tree(indent(ids('C')), tasks.toReversed())).toBe('D(C)S(BA)')
  })
})

describe('moving rows', () => {
  it('moves before, after and into other rows', () => {
    expect(tree(moveRows(ids('D'), 'A', 'before'), tasks)).toBe('S(DAB)C')
    expect(tree(moveRows(ids('A', 'B'), 'C', 'after'), tasks)).toBe('SCABD')
    expect(tree(moveRows(ids('C', 'D'), 'S', 'inside'), tasks)).toBe('S(ABCD)')
    expect(tree(moveRows(ids('S'), 'D', 'after'), tasks)).toBe('CDS(AB)')
    expect(tree(moveRows(ids('B'), 'S', 'inside'), tasks)).toBe('S(AB)CD')
  })

  it('takes a summary along with everything in it', () => {
    expect(tree(moveRows(ids('S', 'A'), 'C', 'after'), tasks)).toBe('CS(AB)D')
  })

  it('refuses to move a task into itself or into work', () => {
    expect(tree(moveRows(ids('S'), 'A', 'after'), tasks)).toMatch(/into itself/)
    expect(tree(moveRows(ids('D'), 'C', 'inside'), tasks)).toMatch(/not a summary/)
  })

  it('shifts rows past their neighbours', () => {
    expect(tree(shiftRows(ids('D'), 'up'), tasks)).toBe('S(AB)DC')
    expect(tree(shiftRows(ids('S'), 'down'), tasks)).toBe('CS(AB)D')
    expect(tree(shiftRows(ids('A'), 'up'), tasks)).toMatch(/already the first/)
    expect(tree(shiftRows(ids('A', 'D'), 'up'), tasks)).toMatch(/same level/)
  })
})

describe('adding, copying and deleting', () => {
  it('adds a task of one day beside another', () => {
    expect(tree(addTask('B', 'above'), tasks)).toBe('S(Anew1B)CD')
    expect(tree(addTask('S', 'below'), tasks)).toBe('S(AB)new1CD')
    const result = run(addTask(null, 'below'), [])
    expect(result.ok && result.tasks).toEqual([{ ...workTask('new1', DAY), name: 'New task' }])
    expect(result.ok && result.focusId).toBe('new1')
  })

  it('copies a summary with its tasks and the links between them', () => {
    const baseline = { start: '2026-03-02T09:00:00Z', end: '2026-03-03T09:00:00Z' }
    const result = run(
      duplicate(ids('S')),
      tasks.map((old) => (old.kind === 'task' && old.id === 'A' ? { ...old, baseline, readOnly: true } : old)),
      [link('A', 'B'), link('B', 'C')],
    )
    if (!result.ok) throw new Error(result.reason)
    expect(draw(result)).toBe('S(AB)new1(new2new3)CD')
    expect(result.tasks.find(({ id }) => id === 'new1')?.name).toBe('S (copy)')
    expect(result.tasks.find(({ id }) => id === 'new2')).toMatchObject({ name: 'A', baseline: undefined, readOnly: undefined })
    expect(result.dependencies.slice(2)).toEqual([{ ...link('A', 'B'), id: 'new4', fromId: 'new2', toId: 'new3' }])
  })

  it('deletes everything in a summary along with its dependencies', () => {
    const result = run(deleteTasks(ids('S')), tasks, [link('A', 'C'), link('C', 'D')])
    expect(result.ok && draw(result)).toBe('CD')
    expect(result.ok && result.dependencies).toEqual([link('C', 'D')])
  })
})

describe('changing a task', () => {
  const change = (command: Command, before: GanttTask): GanttTask | string => {
    const result = run(command, [before])
    return result.ok ? (result.tasks[0] ?? 'gone') : result.reason
  }
  const a = workTask('A', DAY)
  const wednesday = at('2026-03-04T09:00:00Z')
  const iso = '2026-03-04T09:00:00.000Z'

  it('changes names, durations, progress and assignees', () => {
    expect(change(rename('A', ' New '), a)).toEqual({ ...a, name: 'New' })
    expect(change(rename('A', ' '), a)).toMatch(/needs a name/)
    expect(change(setDuration('A', 60), a)).toEqual({ ...a, durationMinutes: 60 })
    expect(change(setDuration('A', 0), a)).toMatch(/more than 0/)
    expect(change(setProgress('A', 50), a)).toEqual({ ...a, progress: 50 })
    expect(change(setProgress('A', 101), a)).toMatch(/0 to 100/)
    expect(change(setComplete('A', true), milestone('A'))).toEqual({ ...milestone('A'), complete: true })
    expect(change(setAssignees('A', [{ id: 'x', name: 'Ana' }]), a)).toMatchObject({ assignees: [{ id: 'x', name: 'Ana' }] })
    expect(change(rename('gone', 'x'), a)).toMatch(/does not exist/)
  })

  it('keeps the kind of scheduling when the start changes', () => {
    const start = setStart('A', wednesday)
    expect(change(start, a)).toMatchObject(constrained('startNoEarlierThan', iso))
    expect(change(start, { ...a, ...manual('2026-03-02T09:00:00Z') })).toMatchObject(manual(iso))
    expect(change(start, { ...a, ...constrained('mustStartOn', '2026-03-02T09:00:00Z') })).toMatchObject(constrained('mustStartOn', iso))
    expect(change(start, { ...a, ...constrained('finishNoLaterThan', '2026-03-09T09:00:00Z') })).toMatch(/has a deadline/)
    expect(change(start, summary('A'))).toMatch(/come from the tasks/)
  })

  it('turns a new end into a new duration', () => {
    expect(change(setEnd('A', at('2026-03-04T12:00:00Z')), a)).toMatchObject({ durationMinutes: 2 * DAY + 180 })
    expect(change(setEnd('A', at('2026-03-02T09:00:00Z')), a)).toMatch(/some working time/)
  })
})

describe('predecessors', () => {
  const list = [task('A'), task('B'), task('C'), summary('S')]
  const links = [link('A', 'C'), link('B', 'C', 'SS', 60)]

  it('adds, changes and removes links, and keeps the IDs of those that stay', () => {
    const result = run(
      setPredecessors('C', [{ fromId: 'B', type: 'SS', lagMinutes: 0 }, { fromId: 'B', type: 'FF', lagMinutes: 0 }]),
      list,
      links,
    )
    expect(result.ok && result.dependencies).toEqual([link('B', 'C', 'SS'), { ...link('B', 'C', 'FF'), id: 'new1' }])
  })

  it.each([
    ['itself', 'C', /depend on itself/],
    ['a summary', 'S', /is a summary/],
    ['a task that depends on it', 'D', /circle/],
  ])('refuses %s', (_name, fromId, reason) => {
    const result = run(setPredecessors('C', [{ fromId, type: 'FS', lagMinutes: 0 }]), [...list, task('D')], [link('C', 'D')])
    expect(result.ok ? '' : result.reason).toMatch(reason)
  })

  it('refuses the same link twice', () => {
    const twice = { fromId: 'A', type: 'FS' as const, lagMinutes: 0 }
    expect(run(setPredecessors('C', [twice, twice]), list)).toMatchObject({ ok: false, reason: expect.stringMatching(/already have/) })
  })
})
