import { backwardPass, findProjectEnd } from './backward.ts'
import { compileCalendar, isSupportedInstant } from './calendar.ts'
import type { CalendarResult, CompiledCalendar } from './calendar.ts'
import { datesOf, durationMs, forwardPass } from './forward.ts'
import type { ForwardContext, Placement } from './forward.ts'
import { buildGraph, sortGraph } from './graph.ts'
import { MINUTE_MS, parseInstant } from './instant.ts'
import type { EpochMs } from './instant.ts'
import { rollUp } from './rollup.ts'
import type { ScheduledTask } from './rollup.ts'
import type { Dependency, GanttTask, IsoInstant, TaskId, WorkCalendar } from './types.ts'
import { validateProject } from './validateProject.ts'
import type { DataProblem } from './validateProject.ts'

export interface Project<TMeta = unknown> {
  tasks: readonly GanttTask<TMeta>[]
  dependencies: readonly Dependency[]
  calendar: WorkCalendar
  projectStart: IsoInstant
}

export type ProjectData<TMeta = unknown> = Pick<Project<TMeta>, 'tasks' | 'dependencies'>

export interface Schedule {
  /** Summaries without any tasks have no dates, and so no entry. */
  tasks: ReadonlyMap<TaskId, ScheduledTask>
  /** When the last task ends. Null for a project without tasks. */
  projectEnd: EpochMs | null
}

export type ScheduleFailure =
  | { reason: 'calendar'; messages: string[] }
  | { reason: 'projectStart' }
  /** The tasks in the order of their dependencies. The last one leads back to the first. */
  | { reason: 'cycle'; taskIds: TaskId[] }
  /** The dates of this task are outside the supported years. */
  | { reason: 'outOfRange'; taskId: TaskId }

export type ScheduleResult = (
  | { ok: true; schedule: Schedule }
  | { ok: false; failure: ScheduleFailure }
) & {
  /** Records that were skipped or corrected. */
  problems: DataProblem[]
}

/** The passes behind a schedule. All lists follow the order of `context.graph.tasks`. */
export interface SchedulePasses {
  context: ForwardContext
  order: readonly number[]
  placements: readonly (Placement | null)[]
  lateEnds: readonly (number | null)[]
}

/** A schedule along with what is needed to update it after an edit. */
export interface ScheduleRun {
  project: Project
  calendar: CalendarResult
  /** The records that can be used, also when there is no schedule. */
  data: ProjectData
  result: ScheduleResult
  /** Null when the project could not be scheduled. */
  passes: SchedulePasses | null
}

interface Dates {
  start: EpochMs
  end: EpochMs
}

/** Throws a RangeError when the late dates are outside the supported years. */
const describeTask = (
  calendar: CompiledCalendar,
  task: GanttTask,
  placement: Placement,
  { start, end }: Dates,
  lateEnd: number,
): ScheduledTask => {
  const float = lateEnd - placement.end
  const late =
    float === 0
      ? { start, end }
      : datesOf(calendar, task, {
          ...placement,
          start: lateEnd - durationMs(task),
          end: lateEnd,
          milestoneSide: 'close',
        })
  return {
    start,
    end,
    earlyStart: start,
    earlyEnd: end,
    lateStart: late.start,
    lateEnd: late.end,
    floatMinutes: float / MINUTE_MS,
    isCritical: float <= 0,
    progress: task.kind === 'task' ? task.progress : task.kind === 'milestone' && task.complete ? 100 : 0,
    conflicts: placement.conflicts,
  }
}

const isSameSummary = (a: ScheduledTask, b: ScheduledTask): boolean =>
  a.start === b.start &&
  a.end === b.end &&
  a.lateStart === b.lateStart &&
  a.lateEnd === b.lateEnd &&
  a.floatMinutes === b.floatMinutes &&
  a.isCritical === b.isCritical &&
  a.progress === b.progress

export type PlacedProject = Pick<ScheduleRun, 'project' | 'calendar' | 'data'> &
  Omit<SchedulePasses, 'lateEnds'> & { problems: DataProblem[] }

/**
 * Turns placed tasks into a schedule: late dates, float, calendar dates and summaries. Entries of
 * the previous schedule that would come out the same are used again as the same objects.
 */
export const finishRun = (
  { project, calendar, data, context, order, placements, problems }: PlacedProject,
  previous: ScheduleRun | null,
): ScheduleRun => {
  const { graph } = context
  const projectEnd = findProjectEnd(placements)
  const lateEnds = projectEnd === null ? graph.tasks.map(() => null) : backwardPass({ ...context, projectEnd }, order)

  const oldPasses = previous?.passes ?? null
  const oldEntries = previous?.result.ok ? previous.result.schedule.tasks : null
  /** What the previous run says about a task, as long as its placement is still the same object. */
  const findOld = (index: number, task: GanttTask): { entry: ScheduledTask; isSame: boolean } | null => {
    const oldIndex = oldPasses?.context.graph.indexOf.get(task.id)
    const entry = oldEntries?.get(task.id)
    if (!oldPasses || oldIndex === undefined || !entry || oldPasses.placements[oldIndex] !== placements[index]) return null
    const isSame = oldPasses.context.graph.tasks[oldIndex] === task && oldPasses.lateEnds[oldIndex] === lateEnds[index]
    return { entry, isSame }
  }

  // All early dates come first, in dependency order, so that a failure names the task that caused it.
  const dates: (Dates | null)[] = graph.tasks.map(() => null)
  const reused: (ScheduledTask | null)[] = graph.tasks.map(() => null)
  const scheduled = new Map<TaskId, ScheduledTask>()
  let lastEnd = Number.NEGATIVE_INFINITY
  let current: TaskId = ''
  try {
    for (const index of order) {
      const task = graph.tasks[index]
      const placement = placements[index]
      if (!task || !placement) continue
      current = task.id
      const old = findOld(index, task)
      const placed = old ? old.entry : datesOf(context.calendar, task, placement)
      dates[index] = placed
      if (old?.isSame) reused[index] = old.entry
      lastEnd = Math.max(lastEnd, placed.end)
    }
    for (const [index, task] of graph.tasks.entries()) {
      const placement = placements[index]
      const placed = dates[index]
      const lateEnd = lateEnds[index]
      if (!placement || !placed || lateEnd === null || lateEnd === undefined) continue
      current = task.id
      scheduled.set(task.id, reused[index] ?? describeTask(context.calendar, task, placement, placed, lateEnd))
    }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    const failure: ScheduleFailure = { reason: 'outOfRange', taskId: current }
    return { project, calendar, data, result: { ok: false, failure, problems }, passes: null }
  }
  for (const [id, summary] of rollUp(graph.tasks, scheduled)) {
    const old = oldEntries?.get(id)
    scheduled.set(id, old && old.conflicts.length === 0 && isSameSummary(old, summary) ? old : summary)
  }
  return {
    project,
    calendar,
    data,
    result: { ok: true, schedule: { tasks: scheduled, projectEnd: projectEnd === null ? null : lastEnd }, problems },
    passes: { context, order, placements, lateEnds },
  }
}

/** Everything that has to be right before tasks can be placed. */
export type PreparedProject =
  | { ok: true; data: ProjectData; context: ForwardContext; order: readonly number[]; problems: DataProblem[] }
  | { ok: false; run: ScheduleRun }

export const prepareProject = (project: Project, calendar: CalendarResult): PreparedProject => {
  const checked = validateProject(project.tasks, project.dependencies)
  const { problems } = checked
  const fail = (failure: ScheduleFailure): PreparedProject => ({
    ok: false,
    run: { project, calendar, data: checked, result: { ok: false, failure, problems }, passes: null },
  })
  if (!calendar.ok) return fail({ reason: 'calendar', messages: calendar.problems })
  const start = parseInstant(project.projectStart)
  if (start === null || !isSupportedInstant(start)) return fail({ reason: 'projectStart' })
  const graph = buildGraph(checked)
  const sorted = sortGraph(graph)
  if (!sorted.ok) return fail({ reason: 'cycle', taskIds: sorted.cycle })
  const context = { graph, calendar: calendar.calendar, projectStart: calendar.calendar.positionOf(start) }
  return { ok: true, data: checked, context, order: sorted.order, problems }
}

/** Schedules from scratch. A calendar that is compiled already may be passed along. */
export const startSchedule = (project: Project, calendar = compileCalendar(project.calendar)): ScheduleRun => {
  const prepared = prepareProject(project, calendar)
  if (!prepared.ok) return prepared.run
  const placements = forwardPass(prepared.context, prepared.order)
  return finishRun({ ...prepared, project, calendar, placements }, null)
}

/** Checks a project and works out all of its dates. The input is not changed. */
export const scheduleProject = (project: Project): ScheduleResult => startSchedule(project).result
