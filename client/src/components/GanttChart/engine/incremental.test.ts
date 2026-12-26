import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createRandom } from '../../EventCalendar/core/testRandom'
import { placeTask } from './forward.ts'
import { updateSchedule } from './incremental.ts'
import { scheduleProject, startSchedule } from './schedule.ts'
import type { Project, Schedule, ScheduleRun } from './schedule.ts'
import { everyDay, officeCalendar, OFFICE_HOURS } from './testCalendars.ts'
import { inCase } from './testCase.ts'
import { constrained, link, manual, milestone, summary, workTask } from './testTasks.ts'
import type { Dependency, DependencyType, GanttTask, WorkCalendar } from './types.ts'

// Counts the tasks that an update places again. Scheduling from scratch does not pass through here.
vi.mock('./forward.ts', async (load) => {
  const actual = await load<typeof import('./forward.ts')>()
  return { ...actual, placeTask: vi.fn<typeof actual.placeTask>(actual.placeTask) }
})
const placed = vi.mocked(placeTask)
beforeEach(() => {
  placed.mockClear()
})

const DAY = 480
const base = (tasks: GanttTask[], dependencies: Dependency[] = []): Project => ({
  tasks,
  dependencies,
  calendar: officeCalendar(),
  projectStart: '2026-03-02T09:00:00Z',
})

const replace = (project: Project, task: GanttTask): Project => ({
  ...project,
  tasks: project.tasks.map((old) => (old.id === task.id ? task : old)),
})

const scheduleOf = ({ result }: ScheduleRun): Schedule => {
  if (!result.ok) throw new Error(JSON.stringify(result.failure))
  return result.schedule
}

/** Updates, checks the result against scheduling from scratch, and returns it. */
const update = (run: ScheduleRun, project: Project): ScheduleRun => {
  const next = updateSchedule(run, project)
  expect(next.result).toEqual(scheduleProject(project))
  return next
}

describe('only what is affected', () => {
  // A leads to B and C, which lead to D. E stands alone and ends last.
  const project = base(
    [workTask('A', DAY), workTask('B', DAY), workTask('C', 3 * DAY), workTask('D', DAY), workTask('E', 20 * DAY)],
    [link('A', 'B'), link('A', 'C'), link('B', 'D'), link('C', 'D')],
  )
  const run = startSchedule(project)

  it.each([
    ['everything after a task that moves', workTask('A', 2 * DAY), 4],
    ['no further than a task that stays in place', workTask('B', 2 * DAY), 2],
    ['only the task itself when it does not move', workTask('A', DAY, { progress: 50 }), 1],
  ])('places %s', (_name, task, count) => {
    update(run, replace(project, task))
    expect(placed).toHaveBeenCalledTimes(count)
  })

  it('places only the end of a new dependency', () => {
    update(run, { ...project, dependencies: [...project.dependencies, link('D', 'E')] })
    expect(placed).toHaveBeenCalledTimes(1)
  })

  it('places nothing when a task without successors is deleted or rows change order', () => {
    update(run, { ...project, tasks: project.tasks.filter(({ id }) => id !== 'E') })
    update(run, { ...project, tasks: project.tasks.toReversed() })
    expect(placed).not.toHaveBeenCalled()
  })

  it('keeps the same objects for tasks that do not change', () => {
    const withSummary = base([summary('S'), workTask('F', DAY, { parentId: 'S' }), ...project.tasks], [...project.dependencies])
    const before = startSchedule(withSummary)
    const after = scheduleOf(update(before, replace(withSummary, workTask('B', 2 * DAY))))
    const changed = [...after.tasks].flatMap(([id, entry]) => (entry === scheduleOf(before).tasks.get(id) ? [] : [id]))
    expect(changed).toEqual(['B'])
  })

  it('works out late dates again for tasks that did not move', () => {
    const next = scheduleOf(update(run, replace(project, workTask('E', 21 * DAY))))
    expect(placed).toHaveBeenCalledTimes(1)
    expect(next.tasks.get('A')?.floatMinutes).toBe(16 * DAY)
    expect(scheduleOf(run).tasks.get('A')?.floatMinutes).toBe(15 * DAY)
  })
})

describe('edits that need more than an update', () => {
  const project = base([workTask('A', DAY), workTask('B', DAY)], [link('A', 'B')])
  const run = startSchedule(project)

  it('follows a new calendar and a new project start', () => {
    const later = update(run, { ...project, projectStart: '2026-04-01T09:00:00Z' })
    update(later, { ...later.project, calendar: officeCalendar({ week: everyDay(OFFICE_HOURS) }) })
  })

  it('reports a cycle and recovers from it', () => {
    const broken = update(run, { ...project, dependencies: [...project.dependencies, link('B', 'A')] })
    expect(broken.result).toMatchObject({ ok: false, failure: { reason: 'cycle' } })
    expect(update(broken, project).result.ok).toBe(true)
  })

  it('reports dates that are out of range and recovers from them', () => {
    const broken = update(run, replace(project, workTask('A', 1e9)))
    expect(broken.result).toMatchObject({ ok: false, failure: { reason: 'outOfRange', taskId: 'A' } })
    expect(update(broken, project).result.ok).toBe(true)
  })

  it('reports a task that an edit makes unusable', () => {
    const broken = update(run, replace(project, workTask('A', -1)))
    expect(broken.result.problems).toHaveLength(2)
    expect(update(broken, project).result.problems).toEqual([])
  })
})

describe('random edits', () => {
  const types: DependencyType[] = ['FS', 'SS', 'FF', 'SF']
  const calendars: WorkCalendar[] = [
    officeCalendar(),
    officeCalendar({ week: everyDay([{ start: '08:00', end: '12:00' }, { start: '13:00', end: '18:00' }]) }),
    officeCalendar({ timeZone: 'America/Chicago', exceptions: [{ date: '2026-03-06', intervals: [] }] }),
  ]

  it('always gives the same result as scheduling from scratch', () => {
    const SEED = 2026
    const random = createRandom(SEED)
    const pick = <T,>(items: readonly T[]): T | undefined => items[random(items.length)]
    let nextId = 0
    const date = (): string => new Date(Date.UTC(2026, 2, 2 + random(40), random(24))).toISOString()
    const scheduling = () =>
      [
        { scheduling: { mode: 'auto' as const } },
        manual(date()),
        constrained('startNoEarlierThan', date()),
        constrained('finishNoLaterThan', date()),
        constrained('mustStartOn', date()),
      ][random(5)]
    const newTask = (id: string, tasks: readonly GanttTask[]): GanttTask => {
      const parentId = random(2) === 0 ? null : (pick(tasks.filter(({ kind }) => kind === 'summary'))?.id ?? null)
      const kind = random(8)
      if (kind === 0) return summary(id, parentId)
      if (kind === 1) return milestone(id, { parentId, complete: random(2) === 0, ...scheduling() })
      return workTask(id, 30 * (1 + random(80)), { parentId, progress: random(101), ...scheduling() })
    }

    const edits: ((project: Project) => Project)[] = [
      // Change a task and keep its place in the tree. This is the most common edit, so it is listed twice.
      ...Array.from({ length: 2 }, () => (project: Project): Project => {
        const old = pick(project.tasks)
        if (old?.kind !== 'task') return project
        return replace(project, { ...old, durationMinutes: 30 * (1 + random(80)), progress: random(101), ...scheduling() })
      }),
      // Replace a task with one of any kind.
      (project) => replace(project, newTask(pick(project.tasks)?.id ?? '', project.tasks)),
      (project) => {
        nextId += 1
        return { ...project, tasks: project.tasks.toSpliced(random(project.tasks.length + 1), 0, newTask(`t${nextId}`, project.tasks)) }
      },
      // Leaves its dependencies and children behind, which the engine must cope with.
      (project) => ({ ...project, tasks: project.tasks.toSpliced(random(project.tasks.length), 1) }),
      // The direction is random, so some of these make a cycle.
      (project) => ({
        ...project,
        dependencies: [
          ...project.dependencies,
          { ...link(pick(project.tasks)?.id ?? '', pick(project.tasks)?.id ?? '', pick(types), 30 * (random(41) - 20)), id: `d${random(1e6)}` },
        ],
      }),
      ...Array.from({ length: 2 }, () => (project: Project): Project => ({
        ...project,
        dependencies: project.dependencies.toSpliced(random(project.dependencies.length + 1), 1),
      })),
      (project) => {
        const old = pick(project.dependencies)
        const lagMinutes = 30 * (random(41) - 20)
        return { ...project, dependencies: project.dependencies.map((dependency) => (dependency === old ? { ...old, lagMinutes } : dependency)) }
      },
      (project) => {
        const from = random(project.tasks.length)
        const moved = project.tasks[from]
        return moved ? { ...project, tasks: project.tasks.toSpliced(from, 1).toSpliced(random(project.tasks.length), 0, moved) } : project
      },
      (project) => (random(4) === 0 ? { ...project, projectStart: date() } : project),
      (project) => (random(4) === 0 ? { ...project, calendar: pick(calendars) ?? project.calendar } : project),
    ]

    const seen = { ok: 0, failed: 0, problems: 0 }
    const play = (size: number, steps: number, round: string, keepsCycles: boolean): void => {
      const tasks: GanttTask[] = []
      while (tasks.length < size) tasks.push(newTask(`s${tasks.length}`, tasks))
      const usable = tasks.filter(({ kind }) => kind !== 'summary')
      const dependencies = usable.slice(1).flatMap(({ id }, index) => {
        const from = usable[random(index + 1)]
        return from && random(3) > 0 ? [link(from.id, id, pick(types), 30 * (random(41) - 20))] : []
      })
      let run = startSchedule(base(tasks, dependencies))
      for (let step = 0; step < steps; step += 1) {
        const project = pick(edits)?.(run.project) ?? run.project
        const copy = step === 0 ? structuredClone(run.project) : null
        const before = run.project
        const next = inCase(`seed ${SEED}, ${round}, step ${step}`, () => update(run, project))
        if (copy) expect(before).toEqual(copy)
        seen[next.result.ok ? 'ok' : 'failed'] += 1
        if (next.result.problems.length > 0) seen.problems += 1
        if (next.result.ok || keepsCycles) run = next
      }
    }
    for (let round = 0; round < 60; round += 1) play(5 + random(25), 50, `round ${round}`, true)
    // The comparison only means something if every situation came up often.
    expect(seen.ok).toBeGreaterThan(1000)
    expect(seen.failed).toBeGreaterThan(100)
    expect(seen.problems).toBeGreaterThan(100)

    // In a large project a cycle would hardly ever be undone by chance, so the edit that made it is dropped.
    seen.ok = 0
    for (let round = 0; round < 3; round += 1) play(1000, 40, `large round ${round}`, false)
    expect(seen.ok).toBeGreaterThan(80)
  }, 30_000)
})
