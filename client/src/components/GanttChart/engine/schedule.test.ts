import { describe, expect, it } from 'vitest'
import { createRandom } from '../../EventCalendar/core/testRandom'
import { toIsoInstant } from './instant.ts'
import type { ScheduledTask } from './rollup.ts'
import { scheduleProject } from './schedule.ts'
import type { Project, Schedule } from './schedule.ts'
import { compiled, everyDay, officeCalendar } from './testCalendars.ts'
import { inCase } from './testCase.ts'
import { constrained, link, manual, milestone, summary, workTask } from './testTasks.ts'
import type { Dependency, DependencyType, GanttTask, Scheduling } from './types.ts'
import { addWorkingMinutes } from './workingTime.ts'

const DAY = 480
/** 2026-03-02 is a Monday. */
const project = (tasks: GanttTask[], dependencies: Dependency[] = [], changes: Partial<Project> = {}): Project => ({
  tasks,
  dependencies,
  calendar: officeCalendar(),
  projectStart: '2026-03-02T09:00:00Z',
  ...changes,
})

const run = (tasks: GanttTask[], dependencies: Dependency[] = [], changes: Partial<Project> = {}): Schedule => {
  const result = scheduleProject(project(tasks, dependencies, changes))
  if (!result.ok) throw new Error(JSON.stringify(result.failure))
  expect(result.problems).toEqual([])
  return result.schedule
}

const get = (schedule: Schedule, id: string): ScheduledTask => {
  const task = schedule.tasks.get(id)
  if (!task) throw new Error(`${id} is not scheduled`)
  return task
}

const floatDays = (schedule: Schedule): Record<string, number> =>
  Object.fromEntries([...schedule.tasks].map(([id, { floatMinutes }]) => [id, floatMinutes / DAY]))
const criticalIds = (schedule: Schedule): string => [...schedule.tasks].flatMap(([id, { isCritical }]) => (isCritical ? [id] : [])).join('')
/** Day and hour in March 2026, such as `06 17:00`. */
const show = (instant: number): string => toIsoInstant(instant).slice(8, 16).replace('T', ' ')

describe('float and the critical path', () => {
  // Days: A3 leads to B4 and C2. B leads to D1, C to E5, and D and E to F2.
  // A C E F takes 12 days. A B D F takes 10.
  const tasks = [workTask('A', 3 * DAY), workTask('B', 4 * DAY), workTask('C', 2 * DAY), workTask('D', DAY), workTask('E', 5 * DAY), workTask('F', 2 * DAY)]
  const links = [link('A', 'B'), link('A', 'C'), link('B', 'D'), link('C', 'E'), link('D', 'F'), link('E', 'F')]

  it('matches a network worked out by hand', () => {
    const schedule = run(tasks, links)
    expect(floatDays(schedule)).toEqual({ A: 0, B: 2, C: 0, D: 2, E: 0, F: 0 })
    expect(criticalIds(schedule)).toBe('ACEF')
    const b = get(schedule, 'B')
    expect([b.earlyStart, b.earlyEnd, b.lateStart, b.lateEnd].map(show)).toEqual(['05 09:00', '10 17:00', '09 09:00', '12 17:00'])
    expect([b.start, b.end]).toEqual([b.earlyStart, b.earlyEnd])
    expect(show(schedule.projectEnd ?? 0)).toBe('17 17:00')
  })

  it('finds parallel critical paths', () => {
    const longer = tasks.map((task) => (task.id === 'D' ? workTask('D', 3 * DAY) : task))
    expect(criticalIds(run(longer, links))).toBe('ABCDEF')
  })

  it('gives a task nobody waits for the time until the project ends', () => {
    expect(floatDays(run([workTask('A', 5 * DAY), workTask('B', DAY)]))).toEqual({ A: 0, B: 4 })
  })

  it.each<[DependencyType, number, number, number]>([
    // A lasts 2 days and B 3. Z lasts 10 and sets the end. The floats of A and B are worked out by hand.
    ['FS', DAY, 4, 4],
    ['SS', DAY, 6, 6],
    ['FF', 2 * DAY, 6, 6],
    // B may end on day 10 at the latest, so A may start on day 9. The project's end stops A sooner.
    ['SF', DAY, 8, 7],
  ])('works back through %s dependencies with lag', (type, lag, a, b) => {
    const schedule = run([workTask('A', 2 * DAY), workTask('B', 3 * DAY), workTask('Z', 10 * DAY)], [link('A', 'B', type, lag)])
    expect(floatDays(schedule)).toEqual({ A: a, B: b, Z: 0 })
  })

  it('gives negative float to everything that leads to a missed deadline', () => {
    const schedule = run(
      [
        workTask('A', 3 * DAY),
        workTask('B', 2 * DAY, constrained('finishNoLaterThan', '2026-03-05T17:00:00Z')),
        workTask('C', 2 * DAY),
        workTask('D', DAY),
      ],
      [link('A', 'B'), link('B', 'C')],
    )
    expect(floatDays(schedule)).toEqual({ A: -1, B: -1, C: 0, D: 6 })
    expect(criticalIds(schedule)).toBe('ABC')
    expect(show(get(schedule, 'B').lateEnd)).toBe('05 17:00')
    expect(show(get(schedule, 'B').end)).toBe('06 17:00')
    expect(get(schedule, 'B').conflicts).toEqual([{ type: 'deadline', minutes: DAY }])
  })

  it('makes a task critical when a deadline leaves it no room', () => {
    const schedule = run([workTask('A', DAY, constrained('finishNoLaterThan', '2026-03-02T17:00:00Z')), workTask('B', 5 * DAY)])
    expect(criticalIds(schedule)).toBe('AB')
  })

  it('makes the work before a fixed task critical when it finishes too late for it', () => {
    const schedule = run([workTask('A', 3 * DAY), workTask('B', DAY, manual('2026-03-03T09:00:00Z'))], [link('A', 'B')])
    expect(floatDays(schedule)).toEqual({ A: -1, B: 1 })
  })

  it('keeps the late date of a critical milestone equal to its date', () => {
    const schedule = run([workTask('A', 5 * DAY), milestone('M'), workTask('B', DAY)], [link('A', 'M'), link('M', 'B')])
    const { start, end, lateStart, lateEnd } = get(schedule, 'M')
    expect([start, end, lateStart, lateEnd].map(show)).toEqual(Array(4).fill('06 17:00'))
  })
})

describe('summaries', () => {
  it('take their dates, float and progress from everything below them', () => {
    const schedule = run(
      [
        summary('all'),
        summary('inner', 'all'),
        workTask('A', 3 * DAY, { parentId: 'inner', progress: 100 }),
        workTask('B', DAY, { parentId: 'inner', progress: 0 }),
        workTask('C', 4 * DAY, { parentId: 'all', progress: 50 }),
        milestone('M', { parentId: 'all', complete: true, ...manual('2026-03-13T17:00:00Z') }),
      ],
      [link('A', 'B')],
    )
    const inner = get(schedule, 'inner')
    expect([inner.start, inner.end].map(show)).toEqual(['02 09:00', '05 17:00'])
    expect(inner.progress).toBe(75)
    const all = get(schedule, 'all')
    expect([all.start, all.end].map(show)).toEqual(['02 09:00', '13 17:00'])
    expect(all.progress).toBe((3 * 100 + 4 * 50) / 8)
    expect(all).toMatchObject({ floatMinutes: 0, isCritical: true, conflicts: [] })
    expect(inner).toMatchObject({ floatMinutes: 6 * DAY, isCritical: false })
  })

  it('may come after their children in the list', () => {
    expect(show(get(run([workTask('A', DAY, { parentId: 'S' }), summary('S')]), 'S').end)).toBe('02 17:00')
  })

  it('have no dates when they are empty', () => {
    const schedule = run([summary('S'), summary('T', 'S'), workTask('A', DAY)])
    expect([...schedule.tasks.keys()]).toEqual(['A'])
  })

  it('have no progress when they only hold milestones', () => {
    expect(get(run([summary('S'), milestone('M', { parentId: 'S', complete: true })]), 'S').progress).toBe(0)
  })
})

describe('clock changes', () => {
  // Every night from 0:00 to 4:00 in Chicago. A fills Saturday night. B lasts 8 hours, which takes it
  // past the days around the change, where a mistake with one offset could hide a mistake with another.
  const calendar = officeCalendar({ timeZone: 'America/Chicago', week: everyDay([{ start: '00:00', end: '04:00' }]) })
  const dates = (projectStart: string, type: DependencyType, lag: number): string[] => {
    const schedule = run([workTask('A', 240), workTask('B', 480)], [link('A', 'B', type, lag)], { calendar, projectStart })
    const b = get(schedule, 'B')
    return [get(schedule, 'A').end, b.start, b.end].map((instant) => toIsoInstant(instant).slice(5, 16))
  }

  it.each<[DependencyType, number, string, string]>([
    // Sunday has 3 working hours, because 2:00 to 3:00 is skipped.
    // From 1:00 on Sunday there are 2 hours left. Monday has 4, and Tuesday the last 2, until 2:00.
    ['FS', 60, '03-08T07:00', '03-10T07:00'],
    // Two hours into Sunday it is 3:00. 1 hour is left, Monday has 4, and Tuesday the last 3.
    ['SS', 360, '03-08T08:00', '03-10T08:00'],
  ])('carries %s with lag over the skipped hour in spring', (type, lag, start, end) => {
    expect(dates('2026-03-07T00:00:00-06:00', type, lag)).toEqual(['03-07T10:00', start, end])
  })

  it.each<[DependencyType, number, string, string]>([
    // Sunday has 5 working hours, because 1:00 to 2:00 comes twice.
    // From the first 1:00 there are 4 hours left, and Monday has the other 4.
    ['FS', 60, '11-01T06:00', '11-02T10:00'],
    // Two hours into Sunday it is 1:00 for the second time. 3 hours are left, Monday has 4, and Tuesday 1.
    ['SS', 360, '11-01T07:00', '11-03T07:00'],
  ])('carries %s with lag over the repeated hour in autumn', (type, lag, start, end) => {
    expect(dates('2026-10-31T00:00:00-05:00', type, lag)).toEqual(['10-31T09:00', start, end])
  })
})

describe('results', () => {
  it('handles an empty project and a single task', () => {
    expect(run([])).toEqual({ tasks: new Map(), projectEnd: null })
    expect(criticalIds(run([workTask('A', 1)]))).toBe('A')
  })

  it('handles minutes and years in the same project', () => {
    const schedule = run([workTask('A', 5), workTask('B', 10 * 260 * DAY)], [link('A', 'B')])
    expect(show(get(schedule, 'A').end)).toBe('02 09:05')
    expect(new Date(get(schedule, 'B').end).getUTCFullYear()).toBe(2036)
  })

  it('says why it cannot schedule', () => {
    const task = workTask('A', DAY)
    const failure = (input: Project) => {
      const result = scheduleProject(input)
      return result.ok ? null : result.failure
    }
    expect(failure(project([task], [], { calendar: officeCalendar({ week: everyDay([]) }) }))).toMatchObject({ reason: 'calendar' })
    expect(failure(project([task], [], { projectStart: 'soon' }))).toEqual({ reason: 'projectStart' })
    expect(failure(project([task], [], { projectStart: '2500-01-01T00:00:00Z' }))).toEqual({ reason: 'projectStart' })
    expect(failure(project([task, workTask('B', 1e9)]))).toEqual({ reason: 'outOfRange', taskId: 'B' })
    expect(failure(project([task, workTask('B', DAY)], [link('A', 'B'), link('B', 'A')]))).toMatchObject({
      reason: 'cycle',
      taskIds: expect.arrayContaining(['A', 'B']),
    })
  })

  it('reports skipped records along with the schedule', () => {
    const result = scheduleProject(project([workTask('A', DAY), workTask('A', DAY)]))
    expect(result.ok).toBe(true)
    expect(result.problems).toHaveLength(1)
  })

  it('does not change its input', () => {
    const input = project([summary('S'), workTask('A', DAY, { parentId: 'S' }), workTask('B', DAY, { parentId: 'gone' })], [link('A', 'B')])
    const copy = structuredClone(input)
    scheduleProject(input)
    expect(input).toEqual(copy)
  })
})

describe('random projects', () => {
  it('lets a task slip by its float, and by no more', () => {
    const calendar = compiled(officeCalendar())
    const random = createRandom(99)
    const types: DependencyType[] = ['FS', 'SS', 'FF', 'SF']
    let withFloat = 0
    for (let round = 0; round < 80; round += 1) {
      inCase(`seed 99, round ${round}`, () => {
        const tasks = Array.from({ length: 3 + random(12) }, (_, index) => workTask(String(index), 30 * (1 + random(60))))
        const links = tasks.slice(1).flatMap((_, index) =>
          [...new Set([random(index + 1), random(index + 1)])].map((from) =>
            link(String(from), String(index + 1), types[random(4)], 30 * (random(41) - 20)),
          ),
        )
        const schedule = run(tasks, links)
        for (const [id, { start, floatMinutes, isCritical }] of schedule.tasks) {
          expect(floatMinutes).toBeGreaterThanOrEqual(0)
          expect(isCritical).toBe(floatMinutes === 0)
          if (floatMinutes > 0) withFloat += 1
          const endAfterSlipping = (minutes: number): number => {
            const date = toIsoInstant(addWorkingMinutes(calendar, start, minutes))
            const scheduling: Scheduling = { mode: 'auto', constraint: { type: 'startNoEarlierThan', date } }
            return run(tasks.map((task) => (task.id === id ? { ...task, scheduling } : task)), links).projectEnd ?? 0
          }
          expect(endAfterSlipping(floatMinutes)).toBe(schedule.projectEnd)
          expect(endAfterSlipping(floatMinutes + 1)).toBeGreaterThan(schedule.projectEnd ?? 0)
        }
      })
    }
    expect(withFloat).toBeGreaterThan(200)
  })
})
