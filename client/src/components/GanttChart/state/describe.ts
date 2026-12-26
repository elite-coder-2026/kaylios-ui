import type { Conflict } from '../engine/forward.ts'
import type { ScheduledTask } from '../engine/rollup.ts'
import type { ProjectData, ScheduleFailure } from '../engine/schedule.ts'
import type { GanttTask } from '../engine/types.ts'
import { formatDuration } from './durationText'
import type { GanttFormats } from './formats'

export const nameOf = ({ tasks }: ProjectData, id: string | undefined): string => tasks.find((task) => task.id === id)?.name ?? ''

export const describeConflict = (conflict: Conflict, data: ProjectData, dayMinutes: number): string => {
  if (conflict.type === 'nonWorkingStart') return 'Its date is not working time, so it starts at the next working minute.'
  const amount = formatDuration(conflict.minutes, dayMinutes)
  switch (conflict.type) {
    case 'beforeProjectStart':
      return `It starts ${amount} before the project does.`
    case 'deadline':
      return `It ends ${amount} after its deadline.`
    case 'dependency': {
      const link = data.dependencies.find(({ id }) => id === conflict.dependencyId)
      return `Its date is fixed, but it depends on “${nameOf(data, link?.fromId)}” and should start ${amount} later.`
    }
  }
}

export const describeFailure = (failure: ScheduleFailure, data: ProjectData): string => {
  switch (failure.reason) {
    case 'calendar':
      return `There are no dates, because the working calendar is not valid. ${failure.messages.join(' ')}`
    case 'projectStart':
      return 'There are no dates, because the start of the project is not a valid date.'
    case 'outOfRange':
      return `There are no dates, because “${nameOf(data, failure.taskId)}” is too far in the past or the future.`
    case 'cycle': {
      const names = [...failure.taskIds, failure.taskIds[0]].map((id) => `“${nameOf(data, id)}”`)
      return `There are no dates, because these tasks depend on each other in a circle: ${names.join(' → ')}. Remove one of these dependencies.`
    }
  }
}

/** What a bar shows, in words. `conflicts` holds full sentences. */
export const describeBar = (task: GanttTask, entry: ScheduledTask, conflicts: string, formats: GanttFormats): string => {
  const { start, end, progress, isCritical } = entry
  const facts =
    task.kind === 'milestone'
      ? ['milestone', formats.formatDateTime(start), task.complete ? 'complete' : 'not complete']
      : [`${formats.formatDateTime(start)} to ${formats.formatDateTime(end)}`, `${formats.formatPercent(progress)} complete`]
  const parts = [task.name, ...facts, ...(isCritical ? ['critical'] : []), ...(conflicts === '' ? [] : [`conflict: ${conflicts}`])]
  return parts.join(', ')
}
