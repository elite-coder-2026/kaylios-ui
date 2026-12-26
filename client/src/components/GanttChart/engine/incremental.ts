import { placeTask } from './forward.ts'
import type { Conflict, ForwardContext, Placement } from './forward.ts'
import type { Graph } from './graph.ts'
import { finishRun, prepareProject, startSchedule } from './schedule.ts'
import type { Project, SchedulePasses, ScheduleRun } from './schedule.ts'
import type { GanttTask } from './types.ts'
import { checkTask } from './validateProject.ts'

const isSameConflict = (a: Conflict, b: Conflict | undefined): boolean => {
  if (a.type !== b?.type) return false
  if (a.type === 'nonWorkingStart' || b.type === 'nonWorkingStart') return true
  if (a.minutes !== b.minutes) return false
  return a.type !== 'dependency' || (b.type === 'dependency' && a.dependencyId === b.dependencyId)
}

const isSamePosition = (a: Placement, b: Placement): boolean =>
  a.start === b.start && a.end === b.end && a.milestoneSide === b.milestoneSide

const hasSameConflicts = (a: Placement, b: Placement): boolean =>
  a.conflicts.length === b.conflicts.length && a.conflicts.every((conflict, index) => isSameConflict(conflict, b.conflicts[index]))

/**
 * The graph with changed tasks swapped in, for the most common edits: those that change neither the
 * dependencies nor which tasks there are. Null when anything needs to be checked again in full.
 */
const swapTasks = ({ project: old, result }: ScheduleRun, graph: Graph, project: Project): Graph | null => {
  if (project.dependencies !== old.dependencies || project.tasks.length !== old.tasks.length) return null
  if (result.problems.length > 0) return null
  const isSafe = project.tasks.every((task, index) => {
    const before = old.tasks[index]
    if (task === before) return true
    if (task.id !== before?.id || task.kind !== before.kind || task.parentId !== before.parentId) return false
    return checkTask(task).messages.length === 0
  })
  return isSafe ? { ...graph, tasks: project.tasks } : null
}

/** Places only the tasks that changed, and those after them for as long as something moves. */
const placeChanged = (
  { context: { graph: oldGraph }, placements: oldPlacements }: SchedulePasses,
  context: ForwardContext,
  order: readonly number[],
): (Placement | null)[] => {
  const { graph } = context
  const isStructureSame = graph.incoming === oldGraph.incoming
  const oldIndexOf = (index: number, { id }: GanttTask): number | undefined => (isStructureSame ? index : oldGraph.indexOf.get(id))
  const hasSameLinks = (index: number, oldIndex: number): boolean => {
    if (isStructureSame) return true
    const links = graph.incoming[index] ?? []
    const oldLinks = oldGraph.incoming[oldIndex] ?? []
    return links.length === oldLinks.length && links.every(({ dependency }, at) => dependency === oldLinks[at]?.dependency)
  }

  const isAffected = graph.tasks.map(() => false)
  const placements: (Placement | null)[] = graph.tasks.map(() => null)
  for (const index of order) {
    const task = graph.tasks[index]
    if (!task) continue
    const oldIndex = oldIndexOf(index, task)
    const old = oldIndex === undefined ? null : (oldPlacements[oldIndex] ?? null)
    const isUnchanged =
      !isAffected[index] && oldIndex !== undefined && oldGraph.tasks[oldIndex] === task && hasSameLinks(index, oldIndex)
    if (isUnchanged) {
      placements[index] = old
      continue
    }
    const placement = placeTask(context, index, placements)
    const hasMoved = !placement || !old || !isSamePosition(placement, old)
    placements[index] = !hasMoved && hasSameConflicts(placement, old) ? old : placement
    if (!hasMoved) continue
    for (const { to } of graph.outgoing[index] ?? []) isAffected[to] = true
  }
  return placements
}

/**
 * Schedules a project after an edit. The result is the same as scheduling from scratch, but early
 * dates are only worked out again where the edit can have an effect, and entries that did not
 * change stay the same objects. Records count as unchanged when they are the same objects, so an
 * edit must replace a record instead of changing it.
 */
export const updateSchedule = (previous: ScheduleRun, project: Project): ScheduleRun => {
  if (project.calendar !== previous.project.calendar) return startSchedule(project)
  const { calendar, passes } = previous
  if (!passes || project.projectStart !== previous.project.projectStart) return startSchedule(project, calendar)

  const swapped = swapTasks(previous, passes.context.graph, project)
  if (swapped) {
    const context = { ...passes.context, graph: swapped }
    const placements = placeChanged(passes, context, passes.order)
    const data = { tasks: project.tasks, dependencies: previous.data.dependencies }
    return finishRun({ project, calendar, data, context, order: passes.order, placements, problems: [] }, previous)
  }
  const prepared = prepareProject(project, calendar)
  if (!prepared.ok) return prepared.run
  const placements = placeChanged(passes, prepared.context, prepared.order)
  return finishRun({ ...prepared, project, calendar, placements }, previous)
}
