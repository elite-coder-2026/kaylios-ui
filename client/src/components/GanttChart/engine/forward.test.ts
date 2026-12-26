import { describe, expect, it } from 'vitest'
import { createRandom } from '../../EventCalendar/core/testRandom'
import { datesOf, forwardPass } from './forward.ts'
import type { Conflict } from './forward.ts'
import { buildGraph, sortGraph } from './graph.ts'
import { toIsoInstant } from './instant.ts'
import { at, compiled, officeCalendar } from './testCalendars.ts'
import { inCase } from './testCase.ts'
import { constrained, link, manual, milestone, summary, workTask } from './testTasks.ts'
import type { Dependency, DependencyType, GanttTask } from './types.ts'
import { validateProject } from './validateProject.ts'
import { addWorkingMinutes, nextWorkingMinute, previousWorkingEnd, workingMinutesBetween } from './workingTime.ts'

const HOUR = 60
const DAY = 480
const calendar = compiled(officeCalendar())

interface Placed {
  start: string
  end: string
  conflicts: Conflict[]
}

/** 2026-03-02 is a Monday. */
const place = (tasks: GanttTask[], dependencies: Dependency[] = [], projectStart = '2026-03-02T09:00:00Z') => {
  const checked = validateProject(tasks, dependencies)
  expect(checked.problems).toEqual([])
  const graph = buildGraph(checked)
  const sorted = sortGraph(graph)
  if (!sorted.ok) throw new Error(`Cycle: ${sorted.cycle.join()}`)
  const context = { graph, calendar, projectStart: calendar.positionOf(at(projectStart)) }
  const placed = new Map<string, Placed>()
  forwardPass(context, sorted.order).forEach((placement, index) => {
    const task = graph.tasks[index]
    if (!task || !placement) return
    const { start, end } = datesOf(calendar, task, placement)
    placed.set(task.id, { start: toIsoInstant(start), end: toIsoInstant(end), conflicts: placement.conflicts })
  })
  return placed
}

/** `Tue 3 09:00 > Wed 4 17:00`, all in March 2026. */
const read = (placed: Map<string, Placed>, id: string): string => {
  const { start, end } = placed.get(id) ?? { start: '', end: '' }
  const show = (text: string): string => {
    const weekday = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][new Date(text).getUTCDay()]
    return `${weekday} ${Number(text.slice(8, 10))} ${text.slice(11, 16)}`
  }
  return start === end ? show(start) : `${show(start)} > ${show(end)}`
}

describe('tasks without dependencies', () => {
  it('starts at the project start', () => {
    expect(read(place([workTask('A', DAY)]), 'A')).toBe('Mon 2 09:00 > Mon 2 17:00')
  })

  it('moves a project start on a weekend to Monday', () => {
    const placed = place([workTask('A', DAY), milestone('M')], [], '2026-03-07T12:00:00Z')
    expect(read(placed, 'A')).toBe('Mon 9 09:00 > Mon 9 17:00')
    expect(read(placed, 'M')).toBe('Mon 9 09:00')
  })

  it('does not place summaries', () => {
    expect(place([summary('S'), workTask('A', DAY, { parentId: 'S' })]).has('S')).toBe(false)
  })
})

describe('dependency types', () => {
  // A runs from Tuesday 9:00 to Wednesday 17:00. B lasts one day.
  const run = (type: DependencyType, lag: number): string =>
    read(
      place(
        [workTask('A', 2 * DAY, constrained('startNoEarlierThan', '2026-03-03T09:00:00Z')), workTask('B', DAY)],
        [link('A', 'B', type, lag)],
      ),
      'B',
    )

  it.each<[DependencyType, number, string]>([
    ['FS', 0, 'Thu 5 09:00 > Thu 5 17:00'],
    ['FS', 2 * DAY, 'Mon 9 09:00 > Mon 9 17:00'],
    ['FS', -DAY, 'Wed 4 09:00 > Wed 4 17:00'],
    ['FS', HOUR, 'Thu 5 10:00 > Fri 6 10:00'],
    ['SS', 0, 'Tue 3 09:00 > Tue 3 17:00'],
    ['SS', DAY + HOUR, 'Wed 4 10:00 > Thu 5 10:00'],
    ['SS', -HOUR, 'Mon 2 16:00 > Tue 3 16:00'],
    ['FF', 0, 'Wed 4 09:00 > Wed 4 17:00'],
    ['FF', DAY, 'Thu 5 09:00 > Thu 5 17:00'],
    ['FF', -HOUR, 'Tue 3 16:00 > Wed 4 16:00'],
    ['SF', 0, 'Mon 2 09:00 > Mon 2 17:00'],
    ['SF', 2 * DAY, 'Wed 4 09:00 > Wed 4 17:00'],
    ['SF', HOUR, 'Mon 2 10:00 > Tue 3 10:00'],
  ])('%s with a lag of %i minutes', (type, lag, expected) => expect(run(type, lag)).toBe(expected))

  it('never starts before the project, however long the lead', () => {
    expect(run('FS', -20 * DAY)).toBe('Mon 2 09:00 > Mon 2 17:00')
    expect(run('SF', -DAY)).toBe('Mon 2 09:00 > Mon 2 17:00')
  })

  it.each([
    // A starts on Thursday the 5th at 9:00, which leaves room before it. B lasts one day.
    [-HOUR, 'Tue 3 16:00 > Wed 4 16:00'],
    [-DAY, 'Tue 3 09:00 > Tue 3 17:00'],
    [0, 'Wed 4 09:00 > Wed 4 17:00'],
  ])('SF with a lead that the project start does not cut off: %i minutes', (lag, expected) => {
    const late = workTask('A', 2 * DAY, constrained('startNoEarlierThan', '2026-03-05T09:00:00Z'))
    expect(read(place([late, workTask('B', DAY)], [link('A', 'B', 'SF', lag)]), 'B')).toBe(expected)
  })

  it('takes the latest of several limits', () => {
    const placed = place(
      [workTask('A', DAY), workTask('B', 3 * DAY), workTask('C', DAY)],
      [link('A', 'C'), link('B', 'C'), link('B', 'C', 'SS')],
    )
    expect(read(placed, 'C')).toBe('Thu 5 09:00 > Thu 5 17:00')
  })
})

describe('milestones', () => {
  // A ends on Friday at 17:00.
  const week = workTask('A', 5 * DAY)

  it('sit where the work before them finishes, without delaying what follows', () => {
    const placed = place([week, milestone('M'), milestone('N'), workTask('B', DAY)], [link('A', 'M'), link('M', 'N'), link('N', 'B')])
    expect(read(placed, 'M')).toBe('Fri 6 17:00')
    expect(read(placed, 'N')).toBe('Fri 6 17:00')
    expect(read(placed, 'B')).toBe('Mon 9 09:00 > Mon 9 17:00')
  })

  it('sit where work starts when that is what they wait for', () => {
    const placed = place([week, workTask('B', DAY), milestone('M')], [link('A', 'B'), link('B', 'M', 'SS')])
    expect(read(placed, 'M')).toBe('Mon 9 09:00')
  })

  it('take the later side when finished work and a date meet at a weekend', () => {
    const held = milestone('M', constrained('startNoEarlierThan', '2026-03-09T09:00:00Z'))
    expect(read(place([week, held], [link('A', 'M')]), 'M')).toBe('Mon 9 09:00')
  })

  it('may be fixed at the close of a day, but not on a weekend', () => {
    const placed = place([
      milestone('close', manual('2026-03-06T17:00:00Z')),
      milestone('weekend', manual('2026-03-07T12:00:00Z')),
    ])
    expect(read(placed, 'close')).toBe('Fri 6 17:00')
    expect(placed.get('close')?.conflicts).toEqual([])
    expect(read(placed, 'weekend')).toBe('Mon 9 09:00')
    expect(placed.get('weekend')?.conflicts).toEqual([{ type: 'nonWorkingStart' }])
  })
})

describe('constraints and conflicts', () => {
  const first = workTask('A', 2 * DAY)

  it('uses a start-no-earlier-than date only when it is the latest limit', () => {
    const run = (date: string) =>
      read(place([first, workTask('B', DAY, constrained('startNoEarlierThan', date))], [link('A', 'B')]), 'B')
    expect(run('2026-03-02T09:00:00Z')).toBe('Wed 4 09:00 > Wed 4 17:00')
    expect(run('2026-03-05T11:00:00Z')).toBe('Thu 5 11:00 > Fri 6 11:00')
    expect(run('2026-03-07T00:00:00Z')).toBe('Mon 9 09:00 > Mon 9 17:00')
  })

  it.each([
    ['a manual task', manual('2026-03-03T09:00:00Z')],
    ['a must-start-on task', constrained('mustStartOn', '2026-03-03T09:00:00Z')],
  ])('keeps the date of %s and reports the dependency', (_name, scheduling) => {
    const placed = place([first, workTask('B', DAY, scheduling), workTask('C', DAY)], [link('A', 'B'), link('B', 'C')])
    expect(read(placed, 'B')).toBe('Tue 3 09:00 > Tue 3 17:00')
    expect(placed.get('B')?.conflicts).toEqual([{ type: 'dependency', dependencyId: 'A-FS-B', minutes: DAY }])
    expect(read(placed, 'C')).toBe('Wed 4 09:00 > Wed 4 17:00')
  })

  it('does not pull a fixed task back when there is room before it', () => {
    const placed = place([first, workTask('B', DAY, manual('2026-03-05T09:00:00Z'))], [link('A', 'B')])
    expect(read(placed, 'B')).toBe('Thu 5 09:00 > Thu 5 17:00')
    expect(placed.get('B')?.conflicts).toEqual([])
  })

  it('starts fixed work on a weekend at the next working minute and reports it', () => {
    const placed = place([workTask('A', DAY, manual('2026-03-07T10:00:00Z')), workTask('B', DAY, manual('2026-03-06T17:00:00Z'))])
    expect(read(placed, 'A')).toBe('Mon 9 09:00 > Mon 9 17:00')
    expect(read(placed, 'B')).toBe('Mon 9 09:00 > Mon 9 17:00')
    expect(placed.get('A')?.conflicts).toEqual([{ type: 'nonWorkingStart' }])
    expect(placed.get('B')?.conflicts).toEqual([{ type: 'nonWorkingStart' }])
  })

  it('reports a fixed task before the project start', () => {
    const placed = place([workTask('A', DAY, manual('2026-02-27T13:00:00Z'))])
    expect(read(placed, 'A')).toBe('Fri 27 13:00 > Mon 2 13:00')
    expect(placed.get('A')?.conflicts).toEqual([{ type: 'beforeProjectStart', minutes: 4 * HOUR }])
  })

  it('reports a missed deadline without moving the task', () => {
    const run = (date: string) => place([workTask('A', 5 * DAY, constrained('finishNoLaterThan', date))]).get('A')
    expect(run('2026-03-06T17:00:00Z')?.conflicts).toEqual([])
    expect(run('2026-03-08T12:00:00Z')?.conflicts).toEqual([])
    expect(run('2026-03-05T17:00:00Z')?.conflicts).toEqual([{ type: 'deadline', minutes: DAY }])
    expect(run('2026-03-05T17:00:00Z')?.start).toBe('2026-03-02T09:00:00.000Z')
  })
})

describe('random projects', () => {
  it('places every task as early as possible, and no earlier', () => {
    const random = createRandom(42)
    const types: DependencyType[] = ['FS', 'SS', 'FF', 'SF']
    const projectStart = at('2026-03-02T09:00:00Z')
    let checked = 0
    for (let round = 0; round < 100; round += 1) {
      inCase(`seed 42, round ${round}`, () => {
        const count = 3 + random(15)
        const tasks = Array.from({ length: count }, (_, index) => workTask(String(index), 30 * (1 + random(60))))
        const dependencies = tasks.slice(1).flatMap((_, index) =>
          Array.from(new Set([random(index + 1), random(index + 1)])).map((from) =>
            link(String(from), String(index + 1), types[random(4)], 30 * (random(41) - 20)),
          ),
        )
        const placed = place(tasks, dependencies)
        for (const { id, durationMinutes } of tasks) {
          const start = at(placed.get(id)?.start ?? '')
          const end = at(placed.get(id)?.end ?? '')
          expect(nextWorkingMinute(calendar, start)).toBe(start)
          expect(previousWorkingEnd(calendar, end)).toBe(end)
          expect(addWorkingMinutes(calendar, start, durationMinutes)).toBe(end)

          // How much working time is left between the task and each of its limits.
          const slack = dependencies
            .filter(({ toId }) => toId === id)
            .map(({ fromId, type, lagMinutes }) => {
              const from = at(placed.get(fromId)?.[type.startsWith('F') ? 'end' : 'start'] ?? '')
              return workingMinutesBetween(calendar, from, type.endsWith('F') ? end : start) - lagMinutes
            })
          slack.push(workingMinutesBetween(calendar, projectStart, start))
          expect(Math.min(...slack)).toBe(0)
          checked += 1
        }
      })
    }
    expect(checked).toBeGreaterThan(500)
  })
})
